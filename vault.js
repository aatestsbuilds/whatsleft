'use strict';
/* Encrypts everything the app saves, on this device, in Google Drive and in backup files.
   A random data key encrypts the data (AES-256-GCM). The password, slowed down by PBKDF2, encrypts that data key ("wrap").
   The password and the open key are never saved. Without the password the data cannot be recovered by anyone. */
window.Vault = (() => {
  const STORE = 'whats-left-sealed', ROUNDS = 600000, box = 'AES-GCM', C = crypto.subtle;
  let key = null, wrap = null, saving = Promise.resolve();
  const b64 = (b) => { let s = ''; new Uint8Array(b).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const utf = (s) => new TextEncoder().encode(s);
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const problem = (code, text) => Object.assign(new Error(text), { code });
  const bound = (w) => utf(JSON.stringify([w.kid, w.salt, w.rounds, w.iv, w.ct, w.at])); // ties the data to its wrap, so neither can be swapped
  const imported = (raw) => C.importKey('raw', raw, box, true, ['encrypt', 'decrypt']);

  async function fromPassword(password, salt, rounds) {
    const p = await C.importKey('raw', utf(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return C.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, p, { name: box, length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function makeWrap(k, password, kid) {
    const salt = random(16), iv = random(12), slow = await fromPassword(password, salt, ROUNDS);
    return { kid, salt: b64(salt), rounds: ROUNDS, iv: b64(iv), ct: b64(await C.encrypt({ name: box, iv }, slow, await C.exportKey('raw', k))), at: Date.now() };
  }
  async function openWrap(w, password) {
    const slow = await fromPassword(password, bytes(w.salt), w.rounds);
    let raw; try { raw = await C.decrypt({ name: box, iv: bytes(w.iv) }, slow, bytes(w.ct)); } catch (e) { throw problem('wrong', 'That password is not right.'); }
    return imported(raw);
  }
  function parse(text) {
    let f; try { f = JSON.parse(text); } catch (e) { throw problem('bad', 'This file could not be read.'); }
    const w = f && f.wrap;
    if (!f || f.app !== 'whats-left' || f.version !== 3 || !w || !['kid', 'salt', 'iv', 'ct'].every((k) => typeof w[k] === 'string') || !Number.isInteger(w.rounds) || w.rounds < 100000 || w.rounds > 5000000 || !Number.isSafeInteger(w.at)) throw problem('bad', 'This file could not be read.');
    return f;
  }
  async function decrypt(f, k) {
    try { return Core.clean(JSON.parse(new TextDecoder().decode(await C.decrypt({ name: box, iv: bytes(f.iv), additionalData: bound(f.wrap) }, k, bytes(f.ct))))); }
    catch (e) { throw problem('bad', 'The saved data is damaged or was changed by someone else.'); }
  }
  async function sealWith(k, w, state) {
    const iv = random(12), text = JSON.stringify(state);
    return JSON.stringify({ app: 'whats-left', version: 3, wrap: w, iv: b64(iv), ct: b64(await C.encrypt({ name: box, iv, additionalData: bound(w) }, k, utf(text))) });
  }
  const need = () => { if (!key) throw problem('locked', 'The app is locked.'); };

  return {
    get exists() { return !!localStorage.getItem(STORE); }, get open() { return !!key; }, get wrapAt() { return wrap ? wrap.at : 0; },
    async create(password) { const k = await C.generateKey({ name: box, length: 256 }, true, ['encrypt', 'decrypt']); wrap = await makeWrap(k, password, b64(random(12))); key = k; },
    async unlock(password) { const f = parse(localStorage.getItem(STORE)), k = await openWrap(f.wrap, password), s = await decrypt(f, k); key = k; wrap = f.wrap; return s; },
    async unlockRaw(secret) { const f = parse(localStorage.getItem(STORE)), k = await imported(bytes(secret)), s = await decrypt(f, k); key = k; wrap = f.wrap; return s; },
    async secret() { need(); return b64(await C.exportKey('raw', key)); },
    async seal(state) { need(); return sealWith(key, wrap, state); },
    // Saves in order, one at a time. The state is copied first, so later edits cannot slip into an earlier save.
    save(state) {
      need(); const k = key, w = wrap, copy = JSON.parse(JSON.stringify(state));
      const next = saving.catch(() => {}).then(async () => { localStorage.setItem(STORE, await sealWith(k, w, copy)); });
      saving = next; return next;
    },
    saved: () => saving,
    // Opens a file from Drive or a backup. `password` is only needed when it was locked by another device's key.
    async read(text, password) {
      const f = parse(text);
      if (key && f.wrap.kid === wrap.kid) return { state: await decrypt(f, key), wrap: f.wrap, adopt() { if (key && f.wrap.at > wrap.at) wrap = f.wrap; } };
      if (!password) throw problem('password', 'This was saved with a different password.');
      const k = await openWrap(f.wrap, password);
      return { state: await decrypt(f, k), wrap: f.wrap, adopt() { key = k; wrap = f.wrap; } };
    },
    // Opens a file with the data key itself, as kept in the user's Drive when Google reset is on.
    async readWith(text, secret) { const f = parse(text), k = await imported(bytes(secret)), state = await decrypt(f, k); return { state, adopt() { key = k; wrap = f.wrap; } }; },
    // Does this key open what is saved on this device? Leaves the app locked.
    async fits(secret) { try { await decrypt(parse(localStorage.getItem(STORE)), await imported(bytes(secret))); return true; } catch (e) { return false; } },
    get kid() { return wrap ? wrap.kid : ''; },
    isSealed: (text) => { try { parse(text); return true; } catch (e) { return false; } },
    // Locks the open data key with a PIN, for pin.js, which locks it a second time with this device's own key.
    async lockSecret(pin) { need(); return JSON.stringify(await makeWrap(key, pin, wrap.kid)); },
    async openSecret(text, pin) { return b64(await C.exportKey('raw', await openWrap(JSON.parse(text), pin))); },
    async openWith(password) { need(); await openWrap(wrap, password); }, // throws unless it is the current password
    async isSecret(secret) { need(); return secret === b64(await C.exportKey('raw', key)); },
    async change(old, password) { need(); await openWrap(wrap, old); await this.reset(password); },
    // Sets a new password without the old one. Only for someone who just proved it is them another way.
    async reset(password) { need(); const w = await makeWrap(key, password, wrap.kid); w.at = Math.max(w.at, wrap.at + 1); wrap = w; },
    lock() { key = null; wrap = null; },
    async erase() { key = null; wrap = null; await saving.catch(() => {}); localStorage.removeItem(STORE); }
  };
})();
