/* Group rules: splitting, balances and who pays whom. No screen or network code, so tests/tests.html can check it alone.
   Amounts are whole minor units, as in core.js. What other people send is never trusted: `clean` checks every record. */
(function (root) {
  'use strict';
  const MAX = 1e13, MODES = ['equal', 'exact', 'percent', 'shares'], isId = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);

  /* Divides an amount by weights so that the parts always add up to it exactly. `unit` is the smallest coin: 1, or 100
     where a currency has no small coins. What is left after rounding down goes to the largest remainders, then by order. */
  function divide(amount, weights, unit = 1) {
    if (amount % unit) unit = 1;
    const total = weights.reduce((n, w) => n + w, 0), coins = amount / unit;
    if (!(total > 0) || weights.some((w) => !(w >= 0) || !Number.isSafeInteger(w))) throw new Error('Choose how to split it');
    const raw = weights.map((w) => BigInt(coins) * BigInt(w)), T = BigInt(total), parts = raw.map((r) => Number(r / T));
    let rest = coins - parts.reduce((n, p) => n + p, 0);
    raw.map((r, i) => [r % T, i]).filter((x) => weights[x[1]] > 0).sort((a, b) => a[0] === b[0] ? a[1] - b[1] : a[0] > b[0] ? -1 : 1).forEach(([, i]) => { if (rest > 0) { parts[i]++; rest--; } });
    return parts.map((p) => p * unit);
  }
  /* input: { personId: value }. equal: any value means included. exact: minor units. percent: hundredths of a percent. shares: whole shares. */
  function split(mode, amount, input, unit) {
    const ids = Object.keys(input).filter((k) => input[k] > 0), sum = ids.reduce((n, k) => n + input[k], 0);
    if (!ids.length) throw new Error('Choose at least one person');
    if (mode === 'exact') { if (sum !== amount) throw Object.assign(new Error('The parts do not add up to the total'), { off: amount - sum }); return Object.fromEntries(ids.map((k) => [k, input[k]])); }
    if (mode === 'percent' && sum !== 10000) throw Object.assign(new Error('The percentages do not add up to 100'), { off: 10000 - sum });
    const parts = divide(amount, ids.map((k) => mode === 'equal' ? 1 : input[k]), unit);
    return Object.fromEntries(ids.map((k, i) => [k, parts[i]]).filter((x) => x[1] > 0));
  }

  // Checks one record from the group. Returns null for anything that is not exactly right.
  function clean(d) {
    try {
      const fail = () => { throw new Error('bad'); }, str = (v, n) => typeof v === 'string' && v.trim() ? v.slice(0, n) : fail(), id = (v) => isId(v) ? v : fail();
      const amt = (v) => Number.isSafeInteger(v) && v > 0 && v <= MAX ? v : fail(), day = (v) => root.Core.isDate(v) ? v : fail();
      const parts = (m, total) => {
        const e = m && typeof m === 'object' && !Array.isArray(m) ? Object.entries(m) : fail();
        if (!e.length || e.length > 60 || e.reduce((n, [k, v]) => n + amt(v) + (isId(k) ? 0 : fail()), 0) !== total) fail();
        return Object.fromEntries(e.map(([k, v]) => [k, v]));
      };
      if (d.t === 'gone') return { t: 'gone' };
      if (d.t === 'info') return { t: 'info', name: str(d.name, 60), place: Object.prototype.hasOwnProperty.call(root.Core.PLACES, d.place) ? d.place : fail(), token: /^[\w-]{20,60}$/.test(d.token) ? d.token : fail() };
      if (d.t === 'person') return { t: 'person', name: str(d.name, 40), uid: d.uid ? id(d.uid) : '' };
      if (d.t === 'pay') return { t: 'pay', from: id(d.from), to: d.to !== d.from ? id(d.to) : fail(), amount: amt(d.amount), date: day(d.date) };
      if (d.t === 'spend') { const amount = amt(d.amount); return { t: 'spend', what: str(d.what, 60), amount, date: day(d.date), mode: MODES.includes(d.mode) ? d.mode : 'exact', paid: parts(d.paid, amount), split: parts(d.split, amount), ...(d.how && { how: Object.fromEntries(Object.entries(d.how).slice(0, 60).map(([k, v]) => [id(k), Number.isSafeInteger(v) && v > 0 && v <= 1e6 ? v : fail()])) }) }; }
    } catch (e) { /* not usable */ }
    return null;
  }

  // Positive: this person gets money back. Negative: this person owes. Always adds up to zero.
  function balances(list) {
    const net = {}, add = (k, n) => { net[k] = (net[k] || 0) + n; };
    list.forEach((x) => {
      if (x.t === 'spend') { Object.entries(x.paid).forEach(([k, v]) => add(k, v)); Object.entries(x.split).forEach(([k, v]) => add(k, -v)); }
      if (x.t === 'pay') { add(x.from, x.amount); add(x.to, -x.amount); }
    });
    return net;
  }
  // The few payments that settle everything: whoever owes most pays whoever is owed most.
  function settle(net) {
    const by = (sign) => Object.entries(net).filter((x) => x[1] * sign > 0).map(([k, v]) => [k, v * sign]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const owe = by(-1), get = by(1), out = [];
    while (owe.length && get.length) {
      const amount = Math.min(owe[0][1], get[0][1]); out.push({ from: owe[0][0], to: get[0][0], amount });
      owe[0][1] -= amount; get[0][1] -= amount;
      if (!owe[0][1]) owe.shift(); if (!get[0][1]) get.shift();
      owe.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); get.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    }
    return out;
  }

  /* What one group record means for my own accounts. My share is my spending, whoever paid. The rest only moves money:
     paying for others is money out, and someone else covering my share is money in, so the account changes by what I really paid. */
  function mine(x, me) {
    if (x.t === 'pay') return x.from === me ? { spend: 0, move: -x.amount } : x.to === me ? { spend: 0, move: x.amount } : { spend: 0, move: 0 };
    const share = x.split[me] || 0; return { spend: share, move: share - (x.paid[me] || 0) };
  }

  // An invite is three random codes: which group, permission to join, and the key that opens its contents.
  const INVITE = /([\w-]{20})\.([\w-]{22})\.([\w-]{43})(?![\w-])/;
  const invite = (gid, token, key) => `${gid}.${token}.${key}`;
  function readInvite(text) { const m = INVITE.exec(String(text)); return m ? { gid: m[1], token: m[2], key: m[3] } : null; }

  root.Split = { MODES, divide, split, clean, balances, settle, mine, invite, readInvite };
})(typeof window === 'undefined' ? globalThis : window);
