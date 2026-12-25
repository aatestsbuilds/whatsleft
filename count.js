'use strict';
/* Counts how many devices use the app, and nothing else. Once a month it adds 1 to a shared total for iPhone, Android,
   Windows or web, and once ever to the all-time total. No name, number or ID is sent, so a total cannot be traced to anyone.
   Settings has a switch to turn it off. */
window.Count = (() => {
  const KEY = 'whats-left-count', kinds = ['iphone', 'android', 'windows', 'web'];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = (x) => { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...x })); } catch (e) { /* try again next time */ } };
  let busy = false;
  return {
    get on() { return !read().off; },
    set(on) { write({ off: !on }); },
    async send(kind) {
      const had = read(), month = new Date().toISOString().slice(0, 7);
      if (busy || had.off || had.month === month || !kinds.includes(kind) || !window.CLOUD) return;
      busy = true;
      const one = { '.sv': { increment: 1 } }, stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
      try {
        const r = await fetch(`${window.CLOUD.db}/counts.json?print=silent`, { method: 'PATCH', signal: stop.signal, credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [`${month}/${kind}`]: one, ...(!had.ever && { [`total/${kind}`]: one }) }) });
        if (r.ok) write({ month, ever: true });
      } catch (e) { /* offline: counted another time */ } finally { clearTimeout(t); busy = false; }
    }
  };
})();
