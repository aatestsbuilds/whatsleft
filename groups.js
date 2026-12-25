'use strict';
/* Shared groups. Everything in a group (its name, people, expenses) is encrypted on this device with that group's own key
   before it is sent. The key travels only inside the invite, so neither Google nor the maker of this app can read a group.
   Each group uses its own random, nameless sign-in. The keys and sign-ins are kept in the app's own encrypted data;
   the group's contents are kept on this device exactly as received, still locked. */
window.Groups = (() => {
  const { key: API, db: DB } = window.CLOUD || {}, STORE = 'whats-left-group-', box = 'AES-GCM', C = crypto.subtle, NOW = { '.sv': 'timestamp' };
  const open = new Map(); // group id -> what is loaded while the app is unlocked
  let era = 0; // goes up at every lock, so work that was under way stops
  const b64 = (b) => { let s = ''; new Uint8Array(b).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const utf = (s) => new TextEncoder().encode(s), problem = (code, text) => Object.assign(new Error(text), { code });
  const show = () => { if (window.appGroups) window.appGroups(); };
  const recOf = (id) => { const s = window.appState(); return s && s.groups.find((x) => x.id === id); };

  /* ---------- network ---------- */
  async function ask(method, url, body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000); let r, j;
    try { r = await fetch(url, { method, signal: stop.signal, credentials: 'omit', cache: 'no-store', ...(body !== undefined && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) }); const s = await r.text(); j = s ? JSON.parse(s) : null; }
    catch (e) { throw problem('net', 'No connection. Try again when you are online.'); } finally { clearTimeout(t); }
    if (r.ok) return j;
    const why = String((j && j.error && (j.error.message || j.error)) || r.status);
    if (/expired|invalid.*token|could not parse auth/i.test(why) && r.status === 401) throw problem('stale', 'Please try again.');
    if (r.status === 401 || r.status === 403 || /USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN|TOKEN_EXPIRED/.test(why)) throw problem('denied', 'You no longer have access to this group.');
    throw problem('busy', 'The groups service is not answering right now. Try again later.');
  }
  const account = (what, body) => ask('POST', `https://identitytoolkit.googleapis.com/v1/accounts:${what}?key=${API}`, body);
  async function signUp() { const j = await account('signUp', { returnSecureToken: true }); return { uid: j.localId, pass: j.refreshToken, token: j.idToken, until: Date.now() + (j.expiresIn - 300) * 1000 }; }
  async function token(g) {
    if (g.token && g.until > Date.now()) return g.token;
    const j = await ask('POST', `https://securetoken.googleapis.com/v1/token?key=${API}`, { grant_type: 'refresh_token', refresh_token: g.pass });
    g.token = j.id_token; g.until = Date.now() + (j.expires_in - 300) * 1000; return g.token;
  }
  async function db(g, method, path, body, query = '') {
    for (let again = false; ; again = true) {
      const t = await token(g);
      try { return await ask(method, `${DB}/${path}.json?auth=${encodeURIComponent(t)}${query}`, body); }
      catch (e) { if (e.code !== 'stale' || again) throw e; g.token = ''; }
    }
  }

  /* ---------- contents ---------- */
  const bound = (g, id) => utf(g.id + '/' + id); // ties a record to its place, so records cannot be swapped around
  async function seal(g, id, data) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ct: b64(await C.encrypt({ name: box, iv, additionalData: bound(g, id) }, g.key, utf(JSON.stringify(data)))) }; }
  async function unseal(g, id, x) { try { return Split.clean(JSON.parse(new TextDecoder().decode(await C.decrypt({ name: box, iv: bytes(x.iv), additionalData: bound(g, id) }, g.key, bytes(x.ct))))); } catch (e) { return null; } }
  const keep = (g) => { if (open.get(g.id) !== g) return; try { localStorage.setItem(STORE + g.id, JSON.stringify({ items: g.items, queue: g.queue, last: g.last, owner: g.owner, shut: g.shut })); } catch (e) { g.error = 'This device is out of storage.'; } };
  async function load(rec) {
    let c = {}; try { c = JSON.parse(localStorage.getItem(STORE + rec.id)) || {}; } catch (e) { /* fetch it again */ }
    const g = { id: rec.id, uid: rec.uid, pass: rec.pass, key: await C.importKey('raw', bytes(rec.key), box, false, ['encrypt', 'decrypt']), items: c.items || {}, queue: c.queue || {}, last: c.last || 0, owner: c.owner || '', shut: !!c.shut, data: new Map(), error: '', token: '', until: 0 };
    for (const [id, x] of [...Object.entries(g.items), ...Object.entries(g.queue)]) g.data.set(id, await unseal(g, id, x));
    return g;
  }
  // Loads the groups in the app's data and forgets the ones that were left, here or on another device.
  let loading = Promise.resolve();
  const ready = () => loading = loading.catch(() => {}).then(async () => {
    const s = window.appState(), mine = era; if (!s) return;
    for (const rec of s.groups) if (!open.has(rec.id)) { const g = await load(rec); if (mine !== era) return; open.set(rec.id, g); }
    const ids = new Set(window.appState().groups.map((x) => x.id));
    [...open.keys()].forEach((id) => { if (!ids.has(id)) open.delete(id); });
    Object.keys(localStorage).filter((k) => k.startsWith(STORE) && !ids.has(k.slice(STORE.length))).forEach((k) => localStorage.removeItem(k));
  });

  async function sync(id) {
    const g = open.get(id), mine = era; if (!g || g.shut) return;
    if (g.busy) { g.again = true; return; }
    g.busy = true; let changed = false;
    try {
      for (let ids; (ids = Object.keys(g.queue).slice(0, 40)).length;) {
        const sent = {}, body = {}; ids.forEach((k) => { sent[k] = g.queue[k]; body[k] = { by: g.uid, at: NOW, iv: sent[k].iv, ct: sent[k].ct }; });
        await db(g, 'PATCH', `groups/${id}/items`, body, '&print=silent'); if (mine !== era) return;
        ids.forEach((k) => { if (g.queue[k] === sent[k]) { g.items[k] = { ...sent[k], by: g.uid, at: 0 }; delete g.queue[k]; } }); keep(g); changed = true;
      }
      if (!g.owner) g.owner = await db(g, 'GET', `groups/${id}/owner`) || '';
      const got = await db(g, 'GET', `groups/${id}/items`, undefined, `&orderBy="at"&startAt=${g.last}`) || {}; if (mine !== era) return;
      for (const [k, x] of Object.entries(got)) {
        if (!x || typeof x.iv !== 'string' || typeof x.ct !== 'string' || !Number.isSafeInteger(x.at)) continue;
        g.last = Math.max(g.last, x.at); if (g.items[k] && g.items[k].at === x.at) continue;
        const data = await unseal(g, k, x); if (mine !== era) return;
        g.items[k] = { by: String(x.by), at: x.at, iv: x.iv, ct: x.ct }; if (!g.queue[k]) g.data.set(k, data); changed = true;
      }
      if (g.error) changed = true; g.error = '';
    } catch (e) {
      if (mine !== era) return;
      if (e.code === 'denied') { g.shut = true; changed = true; } else if (g.error !== e.message) { g.error = e.message; changed = true; }
    } finally {
      g.busy = false; if (changed && mine === era) { keep(g); show(); }
      if (g.again) { g.again = false; if (mine === era) setTimeout(() => sync(id), 50); }
    }
  }
  const all = async () => { await ready(); await Promise.all([...open.keys()].map(sync)); };

  // Changes show at once and are kept until they are sent, so this works offline too.
  async function put(id, records) {
    const g = open.get(id); if (!g) throw problem('gone', 'This group is not open.');
    if (g.shut) throw problem('denied', 'You no longer have access to this group.');
    const sealed = await Promise.all(Object.entries(records).map(async ([k, d]) => { const c = Split.clean(d); if (!c) throw new Error('That could not be saved.'); return [k, c, await seal(g, k, c)]; }));
    if (open.get(id) !== g) throw problem('locked', 'The app was locked.');
    sealed.forEach(([k, c, x]) => { g.data.set(k, c); g.queue[k] = x; }); keep(g); show(); sync(id);
  }

  const newId = (kind) => kind + random(9);
  async function create(info, me, others) {
    const who = await signUp(), id = random(15), code = random(16), key = random(32), rec = { id, at: 0, key, uid: who.uid, pass: who.pass };
    const g = await load(rec); Object.assign(g, { token: who.token, until: who.until, owner: who.uid });
    await db(g, 'PATCH', '', { [`groups/${id}/owner`]: who.uid, [`gates/${id}`]: code, [`members/${id}/${who.uid}`]: { token: code, at: NOW } }, '&print=silent');
    if (!window.appState()) throw problem('locked', 'The app was locked.');
    open.set(id, g); window.appKeep(rec);
    await put(id, { info: { t: 'info', ...info, token: code }, [newId('p')]: { t: 'person', name: me, uid: who.uid }, ...Object.fromEntries(others.map((name) => [newId('p'), { t: 'person', name, uid: '' }])) });
    return id;
  }
  async function join(invite) {
    const had = recOf(invite.gid), used = 'This invite no longer works. Ask for a new one.';
    const enter = (g) => db(g, 'PUT', `members/${invite.gid}/${g.uid}`, { token: invite.token, at: NOW }, '&print=silent').catch((e) => { throw e.code === 'denied' ? problem('used', used) : e; });
    if (had) { await ready(); const g = open.get(invite.gid); if (g.shut) { await enter(g); g.shut = false; g.error = ''; keep(g); await sync(g.id); } return invite.gid; }
    const who = await signUp(), rec = { id: invite.gid, at: 0, key: invite.key, uid: who.uid, pass: who.pass }, g = await load(rec); Object.assign(g, { token: who.token, until: who.until });
    try {
      await enter(g);
      const x = await db(g, 'GET', `groups/${g.id}/items/info`), info = x && await unseal(g, 'info', x);
      if (!info || info.t !== 'info') { await db(g, 'DELETE', `members/${g.id}/${g.uid}`).catch(() => {}); throw problem('used', 'This invite is not complete. Copy all of it and try again.'); }
    } catch (e) { account('delete', { idToken: who.token }).catch(() => {}); throw e; }
    if (!window.appState()) throw problem('locked', 'The app was locked.');
    open.set(g.id, g); window.appKeep(rec); await sync(g.id); return g.id;
  }

  const newCode = () => random(16);
  // A new code makes every earlier invite useless.
  async function renew(id, extra = {}, records = {}) {
    const g = open.get(id), code = newCode(); await db(g, 'PATCH', '', { [`gates/${id}`]: code, ...extra }, '&print=silent');
    await put(id, { info: { ...g.data.get('info'), token: code }, ...records });
  }
  const expel = (id, pid) => { const p = open.get(id).data.get(pid); return renew(id, { [`members/${id}/${p.uid}`]: null }, { [pid]: { ...p, uid: '' } }); };
  const forget = (g) => { token(g).then((idToken) => account('delete', { idToken })).catch(() => {}); };
  async function leave(id) {
    const g = open.get(id); if (g.shut) return;
    const v = view(id); if (v.me) { await put(id, { [v.me]: { ...g.data.get(v.me), uid: '' } }); }
    for (let i = 0; i < 40 && (g.busy || Object.keys(g.queue).length) && !g.error && !g.shut; i++) await new Promise((r) => setTimeout(r, 250));
    if (Object.keys(g.queue).length) throw problem('net', 'Not everything was sent yet. Try again when you are online.');
    await db(g, 'DELETE', `members/${id}/${g.uid}`); forget(g);
  }
  async function destroy(id) { const g = open.get(id); if (g.shut) return; await db(g, 'PATCH', '', { [`groups/${id}`]: null, [`gates/${id}`]: null, [`members/${id}`]: null }, '&print=silent'); forget(g); }

  // Everything the screens need about one group.
  function view(id) {
    const g = open.get(id), rec = recOf(id); if (!g || !rec) return null;
    const list = [...g.data.entries()].filter((x) => x[1]).map(([k, d]) => ({ id: k, at: (g.items[k] || {}).at || Infinity, waiting: !!g.queue[k], ...d }));
    const info = g.data.get('info'), people = list.filter((x) => x.t === 'person').sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)), me = (people.find((p) => p.uid === g.uid) || {}).id || '';
    const entries = list.filter((x) => x.t === 'spend' || x.t === 'pay').sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.at - a.at || (a.id < b.id ? 1 : -1));
    return { id, info: info && info.t === 'info' ? info : null, people, entries, me, net: Split.balances(entries), owner: g.owner === g.uid, ownerUid: g.owner, shut: g.shut, error: g.error, waiting: Object.keys(g.queue).length > 0, invite: info && info.t === 'info' ? Split.invite(id, info.token, rec.key) : '' };
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && window.appState()) all(); });
  window.addEventListener('online', () => { if (window.appState()) all(); });
  setInterval(() => { if (!document.hidden && window.appState()) all(); }, 60000);
  return {
    on: !!(API && DB), ready, sync, all, put, create, join, renew, expel, leave, destroy, view, newId,
    lock() { era++; open.clear(); },
    wipe() { era++; open.clear(); Object.keys(localStorage).filter((k) => k.startsWith(STORE)).forEach((k) => localStorage.removeItem(k)); }
  };
})();
