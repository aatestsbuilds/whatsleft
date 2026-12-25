'use strict';
/* Keeps devices the same through one private file in the user's own Google Drive.
   Each device always holds its full data, so if two upload at once, the next sync brings back anything missed.
   The Windows and Android apps do the sign-in and keep the Google key; this file never sees it.
   The web version (iPhone) gets a pass from Google that lasts an hour and only reaches this app's own hidden folder. */
window.Sync = (() => {
  const FLAG = 'whats-left-google', FILE = 'whats-left.json', SPARE = 'whats-left-reset-key.json', app = window.GOOGLE || {};
  const phone = window.AndroidApp || null, pc = window.chrome && window.chrome.webview || null;
  const web = !phone && !pc && !!app.web, AUTH = 'https://accounts.google.com/o/oauth2/v2/auth', API = 'https://www.googleapis.com';
  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata', PASS = 'whats-left-pass', ASKED = 'whats-left-asked', RETRY = 'whats-left-retry';
  const waiting = {};
  let proved = 0; // when someone signed in to Google by hand while this app was locked or empty. Opening the app clears it.
  let locked = null, needs = false; // a Drive copy that needs the other device's password
  let info = {}, count = 0, busy = false, again = false, error = '', timer;
  try { info = JSON.parse(localStorage.getItem(FLAG)) || {}; } catch (e) { /* start signed out */ }
  const keep = () => localStorage.setItem(FLAG, JSON.stringify(info));
  const pass = () => { try { const p = JSON.parse(sessionStorage.getItem(PASS)); return p && p.until > Date.now() ? p.token : ''; } catch (e) { return ''; } };
  // Leaves for Google's page and comes back to this same address with a new pass.
  function visit(prompt) {
    const state = Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(ASKED, JSON.stringify({ state, quiet: prompt === 'none' }));
    location.assign(AUTH + '?' + new URLSearchParams({ client_id: app.web, redirect_uri: location.origin + location.pathname, response_type: 'token', scope: SCOPE, state, prompt, include_granted_scopes: 'false', ...(info.email && prompt === 'none' && { login_hint: info.email }) }));
  }
  function arrive() {
    const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('state')) return;
    let asked = null; try { asked = JSON.parse(sessionStorage.getItem(ASKED)); } catch (e) { /* not ours */ }
    history.replaceState(null, '', location.pathname); sessionStorage.removeItem(ASKED);
    if (!asked || asked.state !== q.get('state')) return; // a link someone else made
    if (!q.get('access_token')) { error = asked.quiet ? 'Reconnect to Google to keep syncing.' : 'Google sign-in was cancelled.'; return; }
    if (!(q.get('scope') || '').includes(SCOPE)) { error = "Sign in again and allow access to the app's own data in Google Drive."; return; }
    sessionStorage.setItem(PASS, JSON.stringify({ token: q.get('access_token'), until: Date.now() + (Number(q.get('expires_in')) - 120) * 1000 }));
    if (!info.on) { info = { on: true, first: true }; keep(); }
    if (!asked.quiet && (!Vault.exists || sessionStorage.getItem('whats-left-google-reset'))) proved = Date.now();
    if (!info.email || !asked.quiet) setTimeout(who);
    soon(100);
  }
  // Renews the pass before the password is typed, because going to Google reloads the app. At most once in 10 minutes.
  async function wake() {
    if (!web || !info.on || pass() || Date.now() - (+sessionStorage.getItem(RETRY) || 0) < 6e5) return;
    sessionStorage.setItem(RETRY, Date.now());
    try { await fetch(API + '/drive/v3/about', { mode: 'no-cors', cache: 'no-store' }); } catch (e) { return; } // offline: stay here
    if (!window.appState() && !document.querySelector('#main input')?.value) visit('none');
  }
  async function webDrive(m) {
    let status = 0, text = '';
    try {
      const r = await fetch(API + m.path, { method: m.method, cache: 'no-store', credentials: 'omit', headers: { Authorization: 'Bearer ' + pass(), ...(m.contentType && { 'Content-Type': m.contentType }) }, ...(m.body && { body: m.body }) });
      text = await r.text(); status = r.status;
    } catch (e) { /* no connection */ }
    window.appGoogle({ type: 'drive', call: m.call, status, text });
  }
  function webSend(m) {
    if (m.type === 'signin') visit('select_account');
    else if (m.type === 'signout') sessionStorage.removeItem(PASS);
    else webDrive(m);
  }
  const send = (m) => { if (web) { webSend(m); return; } const s = JSON.stringify({ kind: 'google', ...m }); if (phone) phone.google(s); else pc.postMessage(s); };
  const show = () => { if (window.appSync) window.appSync(); };
  const editing = () => !!document.querySelector('dialog[open]');

  function drive(method, path, body = '', contentType = '') {
    return new Promise((done, fail) => {
      const call = ++count, limit = setTimeout(() => { delete waiting[call]; fail(new Error('Google Drive took too long to answer.')); }, 90000);
      waiting[call] = (m) => {
        clearTimeout(limit); delete waiting[call];
        if (m.status >= 200 && m.status < 300) return done(m.text);
        if (m.status === 401 && web) { sessionStorage.removeItem(PASS); return fail(new Error('Reconnect to Google to keep syncing.')); }
        if (m.status === 401) { info.on = false; keep(); return fail(new Error('Sign in to Google again to keep syncing.')); }
        fail(new Error(m.status ? `Google Drive refused the request (${m.status}).` : 'No connection. It will try again by itself.'));
      };
      send({ type: 'drive', call, method, path, body, contentType });
    });
  }
  window.appGoogle = (m) => {
    if (m.type === 'drive') { if (waiting[m.call]) waiting[m.call](m); return; }
    if (!m.ok) { error = m.error || 'Sign-in did not finish.'; show(); window.appSignedIn(false); return; }
    info = { on: true, first: !(info.on && info.first === false) }; error = ''; proved = window.appState() ? 0 : Date.now(); keep(); show();
    who(); if (!window.appSignedIn(true)) run();
  };
  const who = () => drive('GET', '/drive/v3/about?fields=user(emailAddress)').then((t) => { info.email = JSON.parse(t).user.emailAddress; keep(); show(); }).catch(() => {});

  const plain = (s) => { const c = Core.clean(JSON.parse(JSON.stringify(s))); Core.LISTS.forEach((l) => c[l].sort((a, b) => a.id < b.id ? -1 : 1)); c.gone = Object.entries(c.gone).sort(); return JSON.stringify(c); };
  const same = (a, b) => plain(a) === plain(b);

  const files = async () => JSON.parse(await drive('GET', '/drive/v3/files?spaces=appDataFolder&pageSize=50&orderBy=createdTime&fields=files(id,name)&q=' + encodeURIComponent(`(name='${FILE}' or name='${SPARE}') and trashed=false`))).files;
  const text = (f) => drive('GET', `/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`);
  function create(name, body) {
    const b = 'part' + Core.newId();
    return drive('POST', '/upload/drive/v3/files?uploadType=multipart&fields=id', `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`, `multipart/related; boundary=${b}`);
  }
  /* Google reset. The spare key is the data key itself, kept in the app's hidden Drive folder only when the person
     turns this on. Whoever can sign in to that Google account can then open the data. */
  async function setSpare(on) {
    if (web && !pass()) throw new Error('Reconnect to Google first.');
    if (needs) throw new Error('First enter the password from your other device, under Sync my devices.');
    const old = (await files()).filter((f) => f.name === SPARE);
    if (on) await create(SPARE, JSON.stringify({ app: 'whats-left', kind: 'reset-key', kid: Vault.kid, key: await Vault.secret() }));
    for (const f of old) await drive('DELETE', `/drive/v3/files/${encodeURIComponent(f.id)}`);
    info.spare = on; keep();
  }
  // Finds the spare key that opens this account's data. Only after a sign-in made by hand in the last 10 minutes.
  async function findSpare() {
    if (Date.now() - proved > 6e5) throw new Error('Sign in to Google again.');
    const all = await files(), main = all.filter((f) => f.name === FILE)[0], spares = all.filter((f) => f.name === SPARE);
    if (!main) { api.signOut(); throw new Error('That Google account has no data from this app. Try again with the account you sync with.'); }
    info.spare = spares.length > 0; keep();
    if (!spares.length) throw new Error('Google reset was not turned on for this account, so Google cannot open your data. Try your PIN, or another device that still opens.');
    const body = await text(main);
    for (const f of spares) {
      let key; try { key = JSON.parse(await text(f)).key; } catch (e) { if (!(e instanceof SyntaxError)) throw e; continue; }
      try { const r = await Vault.readWith(body, key); return { key, ...r }; } catch (e) { /* made for older data */ }
    }
    throw new Error('The reset key in that Google account does not open its data.');
  }

  async function run() {
    if (web && info.on && !pass()) { if (window.appState() && !error) { error = 'Reconnect to Google to keep syncing.'; show(); } return; }
    if (!info.on || (Vault.exists && !Vault.open)) return;
    if (busy) { again = true; return; }
    if (editing()) { soon(5000); return; }
    busy = true;
    try {
      const all = await files(), list = all.filter((f) => f.name === FILE);
      info.spare = all.some((f) => f.name === SPARE); keep();
      const copies = []; let wrapAt = 0;
      for (const f of list) {
        const body = await text(f);
        try {
          const r = await Vault.read(body); copies.push(r.state);
          if (f === list[0]) { wrapAt = r.wrap.at; if (wrapAt > Vault.wrapAt) { r.adopt(); if (window.appState()) await Vault.save(window.appState()); } }
        } catch (e) {
          if (e.code === 'locked' || (Vault.exists && !Vault.open)) return;
          // Two devices can start at the same moment; the oldest file is the one everybody uses.
          if (e.code === 'password' && f !== list[0]) continue;
          if (e.code === 'password') { locked = body; needs = true; return; }
          throw new Error('The copy in Google Drive could not be read, so nothing was changed. If another device has a newer version of this app, update this one too.');
        }
      }
      needs = false; locked = null;
      if (Vault.exists && !Vault.open) return;
      if (editing()) { again = true; return; } // never change data under an open form
      const remote = copies.length ? copies.reduce(Core.merge) : null, mine = window.appState();
      if (mine || remote) {
        const next = !mine ? remote : !remote ? mine : Core.merge(info.first ? Core.join(mine, remote) : mine, remote);
        if (!mine || !same(mine, next)) window.appApply(next);
        if (!remote || !same(copies[0], next) || Vault.wrapAt > wrapAt) {
          const body = await Vault.seal(next);
          if (list.length) await drive('PATCH', `/upload/drive/v3/files/${encodeURIComponent(list[0].id)}?uploadType=media`, body, 'application/json');
          else await create(FILE, body);
        }
        info.first = false;
      }
      info.last = Date.now(); error = ''; keep();
    } catch (e) { error = e.message; }
    finally { busy = false; show(); if (again) { again = false; soon(3000); } }
  }
  // Opens the Drive copy with the password from the other device; this device then uses that password too.
  async function join(password) {
    const r = await Vault.read(locked, password), mine = window.appState();
    r.adopt(); needs = false; locked = null;
    if (mine) await Vault.save(mine); else window.appApply(r.state);
    soon(0);
  }
  function soon(ms = 300) { if (!info.on) return; clearTimeout(timer); timer = setTimeout(run, ms); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(0); });
  window.addEventListener('online', () => soon(0));
  setInterval(() => { if (!document.hidden) soon(0); }, 60000);
  soon(500);

  if (web) { arrive(); if (Vault.exists) window.addEventListener('load', wake); }
  const can = !!(phone || pc || web);
  const api = {
    soon, run, join, setSpare, findSpare, get fresh() { return Date.now() - proved < 6e5; }, get spare() { return info.spare; },
    done() { proved = 0; needs = false; locked = null; }, opened() { proved = 0; }, get needs() { return needs; }, get on() { return !!info.on; }, get ready() { return can && !!(web ? app.web : app.id); },
    signIn() { error = ''; send({ type: 'signin', id: app.id, secret: app.secret }); },
    get stale() { return web && !!info.on && !pass(); }, wake,
    async reconnect() { await Vault.saved().catch(() => {}); visit('select_account'); },
    signOut() { send({ type: 'signout' }); proved = 0; info = {}; error = ''; needs = false; locked = null; keep(); show(); },
    status: () => ({ error, email: info.email || '', last: info.last || 0 }),
    why: () => !can ? 'Syncing needs a one-time Google setup first.' : !app.id ? 'Syncing needs a one-time Google setup first.' : ''
  };
  return api;
})();
