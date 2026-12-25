/* Money rules. No screen code here, so tests/tests.html can check it alone.
   Amounts are whole minor units (paise, cents). Dates are 'YYYY-MM-DD' strings. */
(function (root) {
  'use strict';
  const REPEATS = { monthly: 1, quarterly: 3, yearly: 12, weekly: 0, once: 0 };
  const PLACES = { US: { name: 'United States', short: 'US', currency: 'USD', tz: 'America/Chicago' }, IN: { name: 'India', short: 'India', currency: 'INR', tz: 'Asia/Kolkata' } };
  const LISTS = ['tx', 'bills', 'cards', 'debts', 'banks', 'holds'];
  const REMIND = [30, 20, 10, 7, 5, 3, 1, 0];
  const MAX = 1e13;
  const pad = (n) => String(n).padStart(2, '0');
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const toUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fromUTC = (d) => d.toISOString().slice(0, 10);
  const isDate = (s) => typeof s === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(s) && !isNaN(toUTC(s)) && fromUTC(toUTC(s)) === s;
  const addDays = (iso, n) => { const d = toUTC(iso); d.setUTCDate(d.getUTCDate() + n); return fromUTC(d); };
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthEnd = (iso) => { const [y, m] = iso.split('-').map(Number); return `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`; };
  // anchor keeps a bill due on the 31st on the 31st again after a short month
  const addMonths = (iso, n, anchor) => {
    const [y, m, d] = iso.split('-').map(Number);
    const t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = (t % 12) + 1;
    return `${ny}-${pad(nm)}-${pad(Math.min(anchor || d, daysInMonth(ny, nm)))}`;
  };

  /* Each country keeps its own calendar: when it is 24 Dec in Chicago it can already be 25 Dec in India. */
  const fmts = {};
  function parts(ms, tz) {
    const f = fmts[tz] || (fmts[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }));
    return Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, p.value]));
  }
  const todayIn = (tz, ms = Date.now()) => { const p = parts(ms, tz); return `${p.year}-${p.month}-${p.day}`; };
  // The exact moment when a clock in `tz` shows this date and time.
  function moment(iso, hhmm, tz) {
    const [h, m] = hhmm.split(':').map(Number), want = toUTC(iso).getTime() + (h * 60 + m) * 6e4;
    let t = want;
    for (let i = 0; i < 2; i++) { const p = parts(t, tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
    return t;
  }

  // Returns null for anything unclear: "12,50" is refused, never read as 1250.
  function parseAmount(text, allowNegative) {
    const s = String(text).trim().replace(/\s/g, '');
    const ok = /^-?(\d+|\d{1,3}(,\d{2,3})*,\d{3})?(\.\d{0,2})?$/.test(s) && /\d/.test(s);
    if (!ok || (s[0] === '-' && !allowNegative)) return null;
    const v = Math.round(Number(s.replace(/,/g, '')) * 100);
    return Math.abs(v) <= MAX ? v : null;
  }

  /* State: flat lists whose records carry `place` ('US' or 'IN') and `at` (when last changed, for combining devices).
     tx.type: income | expense | have (money already owned, not income) | move (between own accounts) |
     out (card or loan payment, or held money given back; not a spend) | in (loan money received, not income).
     A tx with cardId and type expense was bought on that card, so no account moves.
     Otherwise it belongs to account `bankId`, or to the country's main account when that is missing.
     Money in `holds` sits in an account but is not the user's to spend, so no total includes it. */
  const main = (place) => 'bank-' + place, cash = (place) => 'cash-' + place;
  const builtIn = (place) => [{ id: main(place), place, at: 0, name: 'Bank account', kind: 'bank', opening: 0 }, { id: cash(place), place, at: 0, name: 'Cash', kind: 'cash', opening: 0 }];
  const pref = (tz) => ({ horizon: '30', tz, remindAt: '09:00', budget: 0, at: 0 });
  const blank = () => ({ version: 3, tx: [], bills: [], cards: [], debts: [], banks: [...builtIn('US'), ...builtIn('IN')], holds: [], prefs: { US: pref(PLACES.US.tz), IN: pref(PLACES.IN.tz) }, gone: {} });
  const now = (s, place, ms) => todayIn(s.prefs[place].tz, ms);
  const byId = (s, list, id) => s[list].find((x) => x.id === id);

  const bankOf = (t) => t.type === 'expense' && t.cardId ? null : t.bankId || main(t.place);
  const plus = (t) => t.type === 'income' || t.type === 'in' || t.type === 'have';
  const moveOf = (t, id) => (bankOf(t) === id ? (plus(t) ? t.amount : -t.amount) : 0) + (t.type === 'move' && t.toId === id ? t.amount : 0);
  // What is really in one account, held money included.
  const balance = (s, b) => s.tx.reduce((n, t) => n + moveOf(t, b.id), b.opening);
  const holdLeft = (s, h) => h.amount - s.tx.reduce((n, t) => t.holdId === h.id ? n + t.amount : n, 0);
  const heldIn = (s, id) => s.holds.reduce((n, h) => h.bankId === id ? n + Math.max(0, holdLeft(s, h)) : n, 0);
  const free = (s, b) => balance(s, b) - heldIn(s, b.id);
  // `kind` is 'bank' or 'cash'; without it, both. Held money is left out.
  const have = (s, place, kind) => s.banks.reduce((n, b) => b.place === place && (!kind || b.kind === kind) ? n + free(s, b) : n, 0);
  const held = (s, place) => s.banks.reduce((n, b) => b.place === place ? n + heldIn(s, b.id) : n, 0);
  const setBalance = (s, id, amount) => { const b = byId(s, 'banks', id); b.opening += amount - balance(s, b); };

  const cardMoves = (s, id) => s.tx.reduce((n, t) => t.cardId !== id ? n : t.type === 'expense' ? n + t.amount : n - t.amount, 0);
  const cardOwed = (s, c) => c.opening + cardMoves(s, c.id); // total due
  // Current due: this bill's amount, less what was paid towards it. Until a bill amount is entered, everything owed.
  function cardNow(s, c) {
    const all = Math.max(0, cardOwed(s, c));
    if (c.current === null || c.current === undefined) return all;
    return Math.max(0, Math.min(all, c.current - s.tx.reduce((n, t) => t.type === 'out' && t.cardId === c.id && t.forDue === c.due ? n + t.amount : n, 0)));
  }
  function limits(s, place) {
    const l = s.cards.filter((c) => c.place === place && c.limit), limit = l.reduce((n, c) => n + c.limit, 0), used = l.reduce((n, c) => n + cardOwed(s, c), 0);
    return { limit, used, left: limit - used };
  }
  const debtLeft = (s, d) => d.amount - s.tx.reduce((n, t) => t.debtId === d.id && t.role === 'pay' ? n + t.amount : n, 0);

  const nextDue = (b, from) => b.repeat === 'weekly' ? addDays(from, 7) : addMonths(from, REPEATS[b.repeat], b.anchor);
  const nextCardDue = (c, from) => addMonths(from, 1, c.anchor);
  // A card with nothing to pay now is never overdue; its due date rolls on, and the next bill amount is not known yet.
  function settle(s, ms) {
    s.cards.forEach((c) => { const t = now(s, c.place, ms); for (let i = 0; i < 600 && c.due < t && cardNow(s, c) <= 0; i++) { c.due = nextCardDue(c, c.due); c.current = null; } });
    return s;
  }

  // Every unpaid due date up to `until`; two missed months count twice.
  function occurrences(b, until) {
    if (b.paid) return [];
    const out = [];
    for (let d = b.due; d <= until && out.length < 600; d = nextDue(b, d)) { out.push(d); if (b.repeat === 'once') break; }
    return out;
  }

  function summary(s, place, ms, horizon = s.prefs[place].horizon) {
    const today = now(s, place, ms), until = horizon === 'month' ? monthEnd(today) : addDays(today, 30);
    const mine = (l) => s[l].filter((x) => x.place === place), items = [];
    const add = (kind, ref, name, amount, due, first) => items.push({ kind, ref, name, amount, due, first, overdue: !!due && due < today });
    let cardsLater = 0;
    mine('bills').forEach((b) => occurrences(b, until).forEach((d, i) => add('bill', b, b.name, b.amount, d, i === 0)));
    mine('cards').forEach((c) => { const all = Math.max(0, cardOwed(s, c)), o = cardNow(s, c), soon = o > 0 && c.due <= until; if (soon) add('card', c, c.name, o, c.due, true); cardsLater += all - (soon ? o : 0); });
    // A loan with no date could be asked for any day, so it counts now. One due after this period is reported as `later`.
    let later = 0;
    mine('debts').forEach((d) => { const l = debtLeft(s, d); if (d.dir !== 'owe' || l <= 0) return; if (d.due <= until) add('debt', d, d.person, l, d.due, true); else later += l; });
    const key = (i) => i.due || '9999';
    items.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
    const total = (k) => items.reduce((n, i) => i.kind === k ? n + i.amount : n, 0);
    const h = have(s, place), bills = total('bill'), cards = total('card'), debts = total('debt'), owed = bills + cards + debts;
    return { today, until, have: h, bank: have(s, place, 'bank'), cash: have(s, place, 'cash'), held: held(s, place), bills, cards, debts, owed, left: h - owed, later, cardsLater, items, overdue: items.filter((i) => i.overdue).length };
  }

  /* The only place the two countries meet: a read-only total for the Home screen, always for the next 30 days.
     r is rupees per dollar; without it there is no combined total. */
  function totals(s, r, ms) {
    const US = summary(s, 'US', ms, '30'), IN = summary(s, 'IN', ms, '30');
    const both = (k) => ({ usd: US[k] + Math.round(IN[k] / r), inr: IN[k] + Math.round(US[k] * r) });
    if (!r) return { US, IN, all: null };
    const have = both('have'), owed = both('owed');
    return { US, IN, all: { have, owed, left: { usd: have.usd - owed.usd, inr: have.inr - owed.inr } } };
  }

  function month(s, place, ym) {
    const tx = s.tx.filter((t) => t.place === place && t.date.startsWith(ym));
    const sum = (type) => tx.reduce((n, t) => t.type === type ? n + t.amount : n, 0);
    const cats = {};
    tx.forEach((t) => { if (t.type === 'expense') cats[t.category] = (cats[t.category] || 0) + t.amount; });
    return { tx, income: sum('income'), spent: sum('expense'), categories: Object.entries(cats).sort((a, b) => b[1] - a[1]) };
  }

  /* Everything the Analysis screen shows for one country. span: 'month', '3', '6', '12' or 'all'. `category` narrows spending. */
  function analyse(s, place, span, ms, category) {
    const today = now(s, place, ms), first = today.slice(0, 8) + '01', mine = s.tx.filter((t) => t.place === place && t.date <= today);
    const n = span === 'month' ? 1 : +span || 0, oldest = mine.reduce((d, t) => t.date < d ? t.date : d, today).slice(0, 8) + '01';
    const from = n ? addMonths(first, 1 - n) : oldest;
    const spend = (t) => t.type === 'expense' && (!category || t.category === category);
    const total = (a, b, f) => mine.reduce((x, t) => t.date >= a && t.date <= b && f(t) ? x + t.amount : x, 0);
    const income = (t) => t.type === 'income';
    // Compared with the same number of days just before, e.g. 1 to 25 December with 1 to 25 November.
    const before = n && oldest < from ? { from: addMonths(from, -n), to: addMonths(today, -n) } : null;
    if (before) { before.income = total(before.from, before.to, income); before.spent = total(before.from, before.to, spend); }
    const spots = [], end = monthEnd(today);
    if (span === 'month') for (let d = first; d <= today; d = addDays(d, 7)) { const e = d.slice(8) === '29' || addDays(d, 6) > end ? end : addDays(d, 6); spots.push({ from: d, to: e, unit: 'week' }); if (e === end) break; }
    else {
      const months = (+today.slice(0, 4) - +from.slice(0, 4)) * 12 + +today.slice(5, 7) - +from.slice(5, 7) + 1;
      if (months > 24) for (let y = +from.slice(0, 4); y <= +today.slice(0, 4); y++) spots.push({ from: `${y}-01-01`, to: `${y}-12-31`, unit: 'year' });
      else for (let d = from; d <= today; d = addMonths(d, 1)) spots.push({ from: d, to: monthEnd(d), unit: 'month' });
    }
    // Available money at the end of each step, worked back from today. Giving held money away does not change it.
    const ids = new Set(s.banks.filter((b) => b.place === place).map((b) => b.id)), current = have(s, place);
    const change = (t) => t.holdId ? 0 : [...new Set([bankOf(t), t.toId])].reduce((x, id) => ids.has(id) ? x + moveOf(t, id) : x, 0);
    spots.forEach((p) => { p.income = total(p.from, p.to, income); p.spent = total(p.from, p.to, spend); p.have = current - mine.reduce((x, t) => t.date > p.to ? x + change(t) : x, 0); });
    const tx = mine.filter((t) => t.date >= from), group = (list, key) => { const m = {}; list.forEach((t) => { const k = key(t); m[k] = (m[k] || 0) + t.amount; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const days = Math.round((toUTC(today) - toUTC(from)) / 864e5) + 1, spent = total(from, today, spend);
    return { today, from, before, spots, tx, days, income: total(from, today, income), spent, daily: Math.round(spent / days),
      categories: group(tx.filter((t) => t.type === 'expense'), (t) => t.category), sources: group(tx.filter(income), (t) => t.category),
      paid: group(tx.filter(spend), (t) => t.cardId || bankOf(t)) };
  }

  const push = (s, t) => { const x = { id: newId(), ...t }; s.tx.push(x); return x; };
  // `src` says where the money came from: { cardId } or { bankId }, or nothing for the main account.
  function payBill(s, id, amount, date, src) {
    const b = byId(s, 'bills', id);
    if (!b || b.paid) return null;
    const t = push(s, { place: b.place, type: 'expense', amount, category: b.category, note: b.name, date, billId: id, billDue: b.due, ...src });
    if (b.repeat === 'once') b.paid = true; else b.due = nextDue(b, b.due);
    return t;
  }
  // `done` = this payment settles the current due date, so the card moves on to next month.
  function payCard(s, id, amount, date, done, src) {
    const c = byId(s, 'cards', id);
    if (!c) return null;
    const t = push(s, { place: c.place, type: 'out', amount, category: 'Card payment', note: c.name, date, cardId: id, forDue: c.due, ...(done && { cardDue: c.due, ...(Number.isInteger(c.current) && { cardCurrent: c.current }) }), ...src });
    if (done) { c.due = nextCardDue(c, c.due); c.current = null; }
    return t;
  }
  function payDebt(s, id, amount, date, src) {
    const d = byId(s, 'debts', id);
    return d ? push(s, { place: d.place, type: d.dir === 'owe' ? 'out' : 'in', amount, category: d.dir === 'owe' ? 'Paid back' : 'Got back', note: d.person, date, debtId: id, role: 'pay', ...src }) : null;
  }
  // Held money leaves the account. It was never counted, so what is available stays the same.
  function giveHold(s, id, amount, date) {
    const h = byId(s, 'holds', id);
    return h ? push(s, { place: h.place, type: 'out', amount, category: 'Held money given', note: h.name, date, holdId: id, bankId: h.bankId }) : null;
  }
  function addDebt(s, d, moveBank, src) {
    const x = { id: newId(), ...d }; s.debts.push(x);
    if (moveBank) push(s, { place: d.place, type: d.dir === 'owe' ? 'in' : 'out', amount: d.amount, category: d.dir === 'owe' ? 'Borrowed' : 'Lent', note: d.person, date: d.date, debtId: x.id, role: 'start', ...src });
    return x;
  }

  // Removing the latest payment makes that bill or card due again.
  function deleteTx(s, id) {
    const t = byId(s, 'tx', id);
    if (!t) return false;
    s.tx = s.tx.filter((x) => x.id !== id);
    const b = t.billId && byId(s, 'bills', t.billId), c = t.cardDue && byId(s, 'cards', t.cardId);
    if (b && (b.repeat === 'once' ? b.paid && b.due === t.billDue : b.due === nextDue(b, t.billDue))) { b.due = t.billDue; b.paid = false; return true; }
    if (c && c.due === nextCardDue(c, t.cardDue)) { c.due = t.cardDue; c.current = Number.isInteger(t.cardCurrent) ? t.cardCurrent : null; return true; }
    return false;
  }

  /* Every reminder still to come, soonest first. Times follow the clock of the bill's own country. */
  function reminders(s, ms = Date.now(), limit = 300) {
    const out = [];
    const add = (x, name, amount, due) => {
      if (!x.remind.length) return;
      const p = s.prefs[x.place];
      [...x.remind, -1].forEach((n) => {
        const at = moment(addDays(due, -n), p.remindAt, p.tz);
        if (at > ms) out.push({ key: `${x.id}|${due}|${n}`, at, place: x.place, name, amount, due, days: n });
      });
    };
    ['US', 'IN'].forEach((place) => {
      const end = addDays(now(s, place, ms), 400);
      s.bills.filter((b) => b.place === place).forEach((b) => occurrences(b, end).forEach((d) => add(b, b.name, b.amount, d)));
      s.cards.filter((c) => c.place === place).forEach((c) => { for (let d = c.due, i = 0; i < 12; i++, d = nextCardDue(c, d)) if (i || cardNow(s, c) > 0 || cardOwed(s, c) <= 0) add(c, c.name, i ? 0 : cardNow(s, c), d); });
      s.debts.filter((d) => d.place === place && d.due && debtLeft(s, d) > 0).forEach((d) => add(d, d.person, debtLeft(s, d), d.due));
    });
    return out.sort((a, b) => a.at - b.at).slice(0, limit);
  }

  // Marks what changed between two states, so another device can tell which copy is newer.
  function stamp(before, after, ms = Date.now()) {
    const bare = (x) => JSON.stringify({ ...x, at: 0 });
    LISTS.forEach((l) => {
      const old = new Map(((before && before[l]) || []).map((x) => [x.id, x]));
      after[l].forEach((x) => { const o = old.get(x.id); if (!o || bare(o) !== bare(x)) x.at = Math.max(ms, (o ? o.at : 0) + 1, (after.gone[x.id] || 0) + 1); delete after.gone[x.id]; old.delete(x.id); });
      old.forEach((o) => { after.gone[o.id] = Math.max(ms, o.at + 1); });
    });
    ['US', 'IN'].forEach((p) => { if (!before || bare(before.prefs[p]) !== bare(after.prefs[p])) after.prefs[p].at = Math.max(ms, after.prefs[p].at + 1); });
    return after;
  }
  // Takes back only what one change did, so anything that arrived from another device since then stays.
  function revert(s, before, after) {
    LISTS.forEach((l) => {
      const b = new Map(before[l].map((x) => [x.id, x])), a = new Map(after[l].map((x) => [x.id, x]));
      new Set([...b.keys(), ...a.keys()]).forEach((id) => {
        if (JSON.stringify(b.get(id)) === JSON.stringify(a.get(id))) return;
        const i = s[l].findIndex((x) => x.id === id), was = b.get(id);
        if (i >= 0) { if (was) s[l][i] = { ...was }; else s[l].splice(i, 1); } else if (was) s[l].push({ ...was });
      });
    });
    ['US', 'IN'].forEach((p) => {
      ['horizon', 'tz', 'remindAt', 'budget'].forEach((k) => { if (before.prefs[p][k] !== after.prefs[p][k]) s.prefs[p][k] = before.prefs[p][k]; });
    });
  }
  // First sync of a device: balances already in Drive beat the ones typed in while setting this device up.
  function join(mine, remote) {
    const s = JSON.parse(JSON.stringify(mine));
    ['US', 'IN'].forEach((p) => {
      const used = remote.tx.some((t) => t.place === p);
      if (remote.prefs[p].at && used) s.prefs[p].at = 0;
      s.banks.forEach((b) => { const r = b.place === p && byId(remote, 'banks', b.id); if (r && r.at && (r.opening || used)) b.at = 0; });
    });
    return s;
  }
  // Combines two devices: for each record the newest change wins, including deletions.
  function merge(a, b) {
    const s = blank(), newer = (x, y) => !y ? x : !x ? y : x.at !== y.at ? (x.at > y.at ? x : y) : (JSON.stringify(x) >= JSON.stringify(y) ? x : y);
    [a, b].forEach((q) => Object.entries(q.gone).forEach(([k, v]) => { s.gone[k] = Math.max(v, s.gone[k] || 0); }));
    // Untouched built-in accounts have at 0, so only a real entry in gone counts as a deletion.
    LISTS.forEach((l) => {
      const m = new Map(); [...a[l], ...b[l]].forEach((x) => m.set(x.id, newer(x, m.get(x.id))));
      s[l] = [...m.values()].filter((x) => { if (x.id in s.gone && s.gone[x.id] >= x.at) return false; delete s.gone[x.id]; return true; }).map((x) => ({ ...x }));
    });
    ['US', 'IN'].forEach((p) => { s.prefs[p] = { ...newer(a.prefs[p], b.prefs[p]) }; });
    return s;
  }

  // Version 1 had one currency and no countries. Rupees go to India, everything else to United States.
  function upgrade(v1) {
    const s = blank(), place = v1.currency === 'INR' ? 'IN' : 'US';
    s.prefs[place].horizon = v1.horizon; s.prefs[place].at = 1;
    Object.assign(byId(s, 'banks', main(place)), { opening: v1.opening, at: 1 });
    s.tx = v1.tx.map((t) => ({ ...t, place, at: 1 }));
    s.bills = v1.bills.map((b) => ({ ...b, place, remind: [10, 3, 0], at: 1 }));
    return s;
  }

  /* Version 2 had one balance per country, which becomes the main account. The number goes up so that an older app
     refuses the file instead of quietly dropping accounts and holds it does not know. */
  function upgrade2(v2) {
    const banks = blank().banks; if (!v2.prefs || !v2.prefs.US || !v2.prefs.IN) return v2;
    ['US', 'IN'].forEach((p) => Object.assign(banks.find((b) => b.id === main(p)), { opening: v2.prefs[p].opening, at: v2.prefs[p].at }));
    return { ...v2, version: 3, banks, holds: [] };
  }

  // Checks a saved or imported file and keeps only known fields. Throws if it is not usable.
  function clean(raw) {
    const fail = () => { throw new Error('not a valid backup'); };
    if (raw && raw.version === 1 && Array.isArray(raw.tx) && Array.isArray(raw.bills)) raw = upgrade(raw);
    if (raw && raw.version === 2) raw = upgrade2(raw);
    if (!raw || raw.version !== 3 || !raw.prefs || !LISTS.every((l) => Array.isArray(raw[l]))) fail();
    const amt = (n, any) => Number.isSafeInteger(n) && Math.abs(n) <= MAX * 100 && (any || n > 0) ? n : fail();
    const count = (n) => Number.isSafeInteger(n) && n >= 0 && n <= MAX * 100;
    const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : fail();
    const day = (v) => isDate(v) ? v : fail();
    const at = (v) => Number.isSafeInteger(v) && v >= 0 ? v : 0;
    const one = (v, list) => list.includes(v) ? v : fail();
    const place = (v) => one(v, ['US', 'IN']);
    const anchor = (v, due) => Number.isInteger(v) && v >= 1 && v <= 31 ? v : +due.slice(8);
    const remind = (v) => Array.isArray(v) ? REMIND.filter((n) => v.includes(n)) : [];
    const base = (x) => x && typeof x === 'object' ? { id: str(x.id, 40), place: place(x.place), at: at(x.at) } : fail();
    const s = blank();
    ['US', 'IN'].forEach((p) => {
      const q = raw.prefs[p] || fail();
      let tz = PLACES[p].tz; try { new Intl.DateTimeFormat('en', { timeZone: q.tz }); if (q.tz) tz = String(q.tz); } catch (e) { /* unknown zone: keep default */ }
      s.prefs[p] = { horizon: q.horizon === 'month' ? 'month' : '30', tz, remindAt: /^([01]\d|2[0-3]):[0-5]\d$/.test(q.remindAt) ? q.remindAt : '09:00', budget: q.budget ? amt(q.budget) : 0, at: at(q.at) };
    });
    s.tx = raw.tx.map((t) => {
      const o = { ...base(t), type: one(t.type, ['income', 'expense', 'out', 'in', 'have', 'move']), amount: amt(t.amount), category: str(t.category, 40), note: str(t.note, 80), date: day(t.date) };
      if (t.billId) { o.billId = str(t.billId, 40); o.billDue = day(t.billDue); }
      if (t.cardId) o.cardId = str(t.cardId, 40);
      if (t.forDue) o.forDue = day(t.forDue);
      if (t.cardDue) { o.cardDue = day(t.cardDue); if (count(t.cardCurrent)) o.cardCurrent = t.cardCurrent; }
      if (t.bankId) o.bankId = str(t.bankId, 40);
      if (t.type === 'move') o.toId = str(t.toId, 40);
      if (t.holdId) o.holdId = str(t.holdId, 40);
      if (t.debtId) { o.debtId = str(t.debtId, 40); o.role = one(t.role, ['pay', 'start']); }
      return o;
    });
    s.bills = raw.bills.map((b) => ({ ...base(b), name: str(b.name, 60), category: str(b.category, 40), amount: amt(b.amount), due: day(b.due), anchor: anchor(b.anchor, b.due), repeat: one(b.repeat, Object.keys(REPEATS)), paid: b.repeat === 'once' && b.paid === true, remind: remind(b.remind) }));
    s.cards = raw.cards.map((c) => ({ ...base(c), name: str(c.name, 60), opening: amt(c.opening, true), current: count(c.current) ? c.current : null, limit: c.limit ? amt(c.limit) : 0, due: day(c.due), anchor: anchor(c.anchor, c.due), remind: remind(c.remind) }));
    s.debts = raw.debts.map((d) => ({ ...base(d), dir: one(d.dir, ['owe', 'lent']), person: str(d.person, 60), note: str(d.note, 80), amount: amt(d.amount), date: day(d.date), due: d.due ? day(d.due) : '', remind: remind(d.remind) }));
    s.banks = raw.banks.map((b) => ({ ...base(b), name: str(b.name, 60), kind: one(b.kind, ['bank', 'cash']), opening: amt(b.opening, true) }));
    [...builtIn('US'), ...builtIn('IN')].forEach((b) => { if (!byId(s, 'banks', b.id)) s.banks.push(b); });
    s.holds = raw.holds.map((h) => ({ ...base(h), name: str(h.name, 60), kind: one(h.kind, ['someone', 'minimum', 'other']), amount: amt(h.amount), bankId: str(h.bankId, 40), note: str(h.note, 80) }));
    Object.entries(raw.gone || {}).forEach(([k, v]) => { if (k !== '__proto__' && at(v)) s.gone[k.slice(0, 40)] = v; });
    return s;
  }

  root.Core = { PLACES, REMIND, newId, isDate, addDays, addMonths, LISTS, monthEnd, todayIn, moment, parseAmount, blank, now, byId, main, cash, bankOf, plus, balance, free, heldIn, held, holdLeft, have, setBalance, giveHold, cardNow, limits, analyse, cardOwed, debtLeft, settle, occurrences, summary, totals, month, payBill, payCard, payDebt, addDebt, deleteTx, reminders, stamp, revert, join, merge, clean };
})(typeof window === 'undefined' ? globalThis : window);
