'use strict';
/* A 4-digit PIN that opens this device only. Four digits are easy to guess, so the PIN alone is never enough:
   the data key is locked with the PIN, then locked again with a key only this device has
   (Android Keystore, Windows account protection, or a browser key that cannot be exported).
   Five wrong tries remove the PIN, and the full password is needed again. */
window.Pin = (() => {
  const STORE = 'whats-left-pin', TRIES = 'whats-left-pin-tries', MAX = 5;
  const phone = window.AndroidApp || null, pc = window.chrome && window.chrome.webview || null, waiting = {};
  let count = 0;
  window.appDevice = (m) => { if (waiting[m.call]) { waiting[m.call](m.text); delete waiting[m.call]; } };
  const windows = (type, text) => new Promise((done) => { const call = ++count; waiting[call] = done; pc.postMessage(JSON.stringify({ kind: 'device', type, call, text })); });
  const db = (mode, use) => new Promise((done, fail) => {
    const open = indexedDB.open('whats-left-device', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => { const t = open.result.transaction('keys', mode), r = use(t.objectStore('keys')); t.oncomplete = () => { open.result.close(); done(r.result); }; t.onabort = t.onerror = () => fail(t.error); };
  });
  async function browser(type, text) {
    let k = await db('readonly', (s) => s.get('pin'));
    if (!k && type === 'open') return '';
    if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await db('readwrite', (s) => s.put(k, 'pin')); }
    const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (type === 'seal') { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(text))); }
    const [iv, ct] = text.split('.');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(iv) }, k, raw(ct)));
  }
  const device = async (type, text) => { try { return (phone ? phone[type === 'seal' ? 'deviceSeal' : 'deviceOpen'](text) : await (pc ? windows : browser)(type, text)) || ''; } catch (e) { return ''; } };
  const forget = () => { localStorage.removeItem(STORE); localStorage.removeItem(TRIES); };
  const problem = (text, code) => Object.assign(new Error(text), { code });

  return {
    forget, get on() { return !!localStorage.getItem(STORE); },
    check(pin, again) {
      if (!/^\d{4}$/.test(pin)) throw problem('Enter 4 digits.');
      if (/^(\d)\1{3}$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin)) throw problem('That PIN is easy to guess. Try another one.');
      if (pin !== again) throw problem('The two PINs are not the same.');
    },
    async set(pin) {
      const sealed = await device('seal', await Vault.lockSecret(pin));
      if (!sealed) throw problem('This device could not store a PIN safely, so none was set.');
      localStorage.removeItem(TRIES); localStorage.setItem(STORE, sealed);
    },
    // Gives back the data key. The try is counted before it is checked, so closing the app does not give a free one.
    async open(pin) {
      if (!/^\d{4}$/.test(pin)) throw problem('Enter your 4-digit PIN.');
      const text = await device('open', localStorage.getItem(STORE) || '');
      if (!text) { forget(); throw problem('The PIN no longer works on this device. Use your password.', 'gone'); }
      const n = (parseInt(localStorage.getItem(TRIES), 10) || 0) + 1; localStorage.setItem(TRIES, n);
      try { const secret = await Vault.openSecret(text, pin); localStorage.removeItem(TRIES); return secret; }
      catch (e) {
        if (n >= MAX) { forget(); throw problem('Wrong PIN 5 times, so it was removed. Use your password.', 'gone'); }
        throw problem(`That PIN is not right. ${MAX - n} ${MAX - n === 1 ? 'try' : 'tries'} left.`, 'wrong');
      }
    }
  };
})();
