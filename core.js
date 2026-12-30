/* Money rules. No screen code here, so tests/tests.html can check it alone.
   Amounts are whole minor units (paise, cents). Dates are 'YYYY-MM-DD' strings. */
(function (root) {
  'use strict';
  const REPEATS = { monthly: 1, quarterly: 3, yearly: 12, weekly: 0, once: 0 };
  // Code, name, currency, usual time zone. A code already in use must never be removed: people's records carry it.
  const PLACES = Object.fromEntries(`US,United States,USD,America/Chicago
IN,India,INR,Asia/Kolkata
AF,Afghanistan,AFN,Asia/Kabul
AL,Albania,ALL,Europe/Tirane
DZ,Algeria,DZD,Africa/Algiers
AO,Angola,AOA,Africa/Luanda
AR,Argentina,ARS,America/Argentina/Buenos_Aires
AM,Armenia,AMD,Asia/Yerevan
AU,Australia,AUD,Australia/Sydney
AT,Austria,EUR,Europe/Vienna
AZ,Azerbaijan,AZN,Asia/Baku
BS,Bahamas,BSD,America/Nassau
BH,Bahrain,BHD,Asia/Bahrain
BD,Bangladesh,BDT,Asia/Dhaka
BB,Barbados,BBD,America/Barbados
BY,Belarus,BYN,Europe/Minsk
BE,Belgium,EUR,Europe/Brussels
BZ,Belize,BZD,America/Belize
BT,Bhutan,BTN,Asia/Thimphu
BO,Bolivia,BOB,America/La_Paz
BA,Bosnia and Herzegovina,BAM,Europe/Sarajevo
BW,Botswana,BWP,Africa/Gaborone
BR,Brazil,BRL,America/Sao_Paulo
BN,Brunei,BND,Asia/Brunei
KH,Cambodia,KHR,Asia/Phnom_Penh
CM,Cameroon,XAF,Africa/Douala
CA,Canada,CAD,America/Toronto
CL,Chile,CLP,America/Santiago
CN,China,CNY,Asia/Shanghai
CO,Colombia,COP,America/Bogota
CR,Costa Rica,CRC,America/Costa_Rica
CI,Côte d’Ivoire,XOF,Africa/Abidjan
HR,Croatia,EUR,Europe/Zagreb
CY,Cyprus,EUR,Asia/Nicosia
CZ,Czechia,CZK,Europe/Prague
DK,Denmark,DKK,Europe/Copenhagen
DO,Dominican Republic,DOP,America/Santo_Domingo
EC,Ecuador,USD,America/Guayaquil
EG,Egypt,EGP,Africa/Cairo
SV,El Salvador,USD,America/El_Salvador
EE,Estonia,EUR,Europe/Tallinn
ET,Ethiopia,ETB,Africa/Addis_Ababa
FJ,Fiji,FJD,Pacific/Fiji
FI,Finland,EUR,Europe/Helsinki
FR,France,EUR,Europe/Paris
GE,Georgia,GEL,Asia/Tbilisi
DE,Germany,EUR,Europe/Berlin
GH,Ghana,GHS,Africa/Accra
GR,Greece,EUR,Europe/Athens
GT,Guatemala,GTQ,America/Guatemala
GY,Guyana,GYD,America/Guyana
HN,Honduras,HNL,America/Tegucigalpa
HK,Hong Kong,HKD,Asia/Hong_Kong
HU,Hungary,HUF,Europe/Budapest
IS,Iceland,ISK,Atlantic/Reykjavik
ID,Indonesia,IDR,Asia/Jakarta
IQ,Iraq,IQD,Asia/Baghdad
IE,Ireland,EUR,Europe/Dublin
IL,Israel,ILS,Asia/Jerusalem
IT,Italy,EUR,Europe/Rome
JM,Jamaica,JMD,America/Jamaica
JP,Japan,JPY,Asia/Tokyo
JO,Jordan,JOD,Asia/Amman
KZ,Kazakhstan,KZT,Asia/Almaty
KE,Kenya,KES,Africa/Nairobi
KW,Kuwait,KWD,Asia/Kuwait
KG,Kyrgyzstan,KGS,Asia/Bishkek
LA,Laos,LAK,Asia/Vientiane
LV,Latvia,EUR,Europe/Riga
LB,Lebanon,LBP,Asia/Beirut
LT,Lithuania,EUR,Europe/Vilnius
LU,Luxembourg,EUR,Europe/Luxembourg
MO,Macau,MOP,Asia/Macau
MG,Madagascar,MGA,Indian/Antananarivo
MW,Malawi,MWK,Africa/Blantyre
MY,Malaysia,MYR,Asia/Kuala_Lumpur
MV,Maldives,MVR,Indian/Maldives
MT,Malta,EUR,Europe/Malta
MU,Mauritius,MUR,Indian/Mauritius
MX,Mexico,MXN,America/Mexico_City
MD,Moldova,MDL,Europe/Chisinau
MN,Mongolia,MNT,Asia/Ulaanbaatar
MA,Morocco,MAD,Africa/Casablanca
MZ,Mozambique,MZN,Africa/Maputo
MM,Myanmar,MMK,Asia/Yangon
NA,Namibia,NAD,Africa/Windhoek
NP,Nepal,NPR,Asia/Kathmandu
NL,Netherlands,EUR,Europe/Amsterdam
NZ,New Zealand,NZD,Pacific/Auckland
NI,Nicaragua,NIO,America/Managua
NG,Nigeria,NGN,Africa/Lagos
MK,North Macedonia,MKD,Europe/Skopje
NO,Norway,NOK,Europe/Oslo
OM,Oman,OMR,Asia/Muscat
PK,Pakistan,PKR,Asia/Karachi
PA,Panama,PAB,America/Panama
PG,Papua New Guinea,PGK,Pacific/Port_Moresby
PY,Paraguay,PYG,America/Asuncion
PE,Peru,PEN,America/Lima
PH,Philippines,PHP,Asia/Manila
PL,Poland,PLN,Europe/Warsaw
PT,Portugal,EUR,Europe/Lisbon
PR,Puerto Rico,USD,America/Puerto_Rico
QA,Qatar,QAR,Asia/Qatar
RO,Romania,RON,Europe/Bucharest
RU,Russia,RUB,Europe/Moscow
RW,Rwanda,RWF,Africa/Kigali
SA,Saudi Arabia,SAR,Asia/Riyadh
SN,Senegal,XOF,Africa/Dakar
RS,Serbia,RSD,Europe/Belgrade
SC,Seychelles,SCR,Indian/Mahe
SG,Singapore,SGD,Asia/Singapore
SK,Slovakia,EUR,Europe/Bratislava
SI,Slovenia,EUR,Europe/Ljubljana
ZA,South Africa,ZAR,Africa/Johannesburg
KR,South Korea,KRW,Asia/Seoul
ES,Spain,EUR,Europe/Madrid
LK,Sri Lanka,LKR,Asia/Colombo
SE,Sweden,SEK,Europe/Stockholm
CH,Switzerland,CHF,Europe/Zurich
TW,Taiwan,TWD,Asia/Taipei
TJ,Tajikistan,TJS,Asia/Dushanbe
TZ,Tanzania,TZS,Africa/Dar_es_Salaam
TH,Thailand,THB,Asia/Bangkok
TT,Trinidad and Tobago,TTD,America/Port_of_Spain
TN,Tunisia,TND,Africa/Tunis
TR,Türkiye,TRY,Europe/Istanbul
UG,Uganda,UGX,Africa/Kampala
UA,Ukraine,UAH,Europe/Kiev
AE,United Arab Emirates,AED,Asia/Dubai
GB,United Kingdom,GBP,Europe/London
UY,Uruguay,UYU,America/Montevideo
UZ,Uzbekistan,UZS,Asia/Tashkent
VN,Vietnam,VND,Asia/Ho_Chi_Minh
ZM,Zambia,ZMW,Africa/Lusaka`.split('\n').map((l) => { const [code, name, currency, tz] = l.split(','); return [code, { name, short: { US: 'US', GB: 'UK', AE: 'UAE' }[code] || name, currency, tz }]; }));
  const isPlace = (v) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PLACES, v);
  const LISTS = ['tx', 'bills', 'cards', 'debts', 'banks', 'holds'];
  // `groups` holds only the keys to each shared group, and no country. The group's own contents are never in here.
  const ALL = [...LISTS, 'groups'];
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

  /* State: flat lists whose records carry `place` (a code from PLACES) and `at` (when last changed, for combining devices).
     tx.type: income | expense | have (money already owned, not income) | move (between own accounts) |
     out (card or loan payment, or held money given back; not a spend) | in (loan money received, not income).
     An expense or income with cardId happened on that card, so no account moves. It changes what is owed on the card,
     never the card's bill: that comes from the statement and changes only when a new one is entered or it is paid.
     Otherwise it belongs to account `bankId`, or to the country's main account when that is missing.
     `bankId` OTHER is money that is in none of the accounts here: it pays, but no balance changes.
     Something paid with two methods is two records; the second has the first's id plus '-b'.
     `places.list` holds the one or two countries in use. Records of any other country stay in the data, unseen, until it is chosen again.
     Money in `holds` sits in an account but is not the user's to spend, so no total includes it. */
  const OTHER = 'other';
  const main = (place) => 'bank-' + place, cash = (place) => 'cash-' + place;
  const builtIn = (place) => [{ id: main(place), place, at: 0, name: 'Bank account', kind: 'bank', opening: 0 }, { id: cash(place), place, at: 0, name: 'Cash', kind: 'cash', opening: 0 }];
  const pref = (tz) => ({ horizon: '30', tz, remindAt: '09:00', budget: 0, at: 0 });
  // Gives each of these countries its settings and its two accounts, if it has none yet.
  const ensure = (s, list) => { list.forEach((p) => { if (!s.prefs[p]) s.prefs[p] = pref(PLACES[p].tz); builtIn(p).forEach((b) => { if (!s.banks.some((x) => x.id === b.id)) s.banks.push(b); }); }); return s; };
  const blank = (list = ['US', 'IN']) => ensure({ version: 4, places: { list: [...list], at: 0 }, tx: [], bills: [], cards: [], debts: [], banks: [], holds: [], groups: [], prefs: {}, gone: {} }, list);
  const choose = (s, list) => { s.places.list = [...new Set(list)].filter(isPlace).slice(0, 2); return ensure(s, s.places.list); };
  const now = (s, place, ms) => todayIn(s.prefs[place].tz, ms);
  const byId = (s, list, id) => s[list].find((x) => x.id === id);

  const onCard = (t) => !!t.cardId && (t.type === 'expense' || t.type === 'income');
  const bankOf = (t) => onCard(t) ? null : t.bankId || main(t.place);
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
  const paidOn = (s, c, due) => s.tx.reduce((n, t) => t.type === 'out' && t.cardId === c.id && (!due || t.forDue === due) ? n + t.amount : n, 0);
  // What is left to pay on the bill. Cards from before 4.5 may have no bill amount (null): then it is what was typed
  // in as owed, less payments. Spends and refunds on the card are left out either way.
  const cardNow = (s, c) => Math.max(0, Number.isInteger(c.current) ? c.current - paidOn(s, c, c.due) : c.opening - paidOn(s, c));
  // A new statement, or a correction. `left` is what is still to pay, so payments already made on this date are added back.
  function setCardBill(s, id, left, due) {
    const c = byId(s, 'cards', id);
    if (c.due !== due) { c.due = due; c.anchor = +due.slice(8); }
    c.current = left + paidOn(s, c, due);
    c.opening += Math.max(0, left - cardOwed(s, c)); // the statement had spends that were never added here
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
    s.cards.forEach((c) => { const t = now(s, c.place, ms); for (let i = 0; i < 600 && c.due < t && cardNow(s, c) <= 0; i++) { c.due = nextCardDue(c, c.due); c.current = 0; } });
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
    mine('cards').forEach((c) => { const all = Math.max(0, cardOwed(s, c)), o = cardNow(s, c), soon = o > 0 && c.due <= until; if (soon) add('card', c, c.name, o, c.due, true); cardsLater += Math.max(0, all - (soon ? o : 0)); });
    // A loan with no date could be asked for any day, so it counts now. One due after this period is reported as `later`.
    let later = 0;
    mine('debts').forEach((d) => { const l = debtLeft(s, d); if (d.dir !== 'owe' || l <= 0) return; if (d.due <= until) add('debt', d, d.person, l, d.due, true); else later += l; });
    const key = (i) => i.due || '9999';
    items.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
    const total = (k) => items.reduce((n, i) => i.kind === k ? n + i.amount : n, 0);
    const h = have(s, place), bills = total('bill'), cards = total('card'), debts = total('debt'), owed = bills + cards + debts;
    return { today, until, have: h, bank: have(s, place, 'bank'), cash: have(s, place, 'cash'), held: held(s, place), bills, cards, debts, owed, left: h - owed, later, cardsLater, items, overdue: items.filter((i) => i.overdue).length };
  }

  /* Everything still to pay in one country, whatever its date: all that is owed on cards, every unpaid bill, every loan,
     and what I owe in groups (worked out by groupview.js). A repeating bill never ends, so it counts what is due within
     30 days, or its next payment when that is later. */
  function owing(s, place, ms, groups = 0) {
    const w = summary(s, place, ms, '30'), sum = (l, f) => s[l].reduce((n, x) => x.place === place ? n + f(x) : n, 0);
    const bills = sum('bills', (b) => occurrences(b, b.due > w.until ? b.due : w.until).length * b.amount);
    const cards = sum('cards', (c) => Math.max(0, cardOwed(s, c))), debts = sum('debts', (d) => d.dir === 'owe' ? Math.max(0, debtLeft(s, d)) : 0);
    const owed = bills + cards + debts + groups;
    return { have: w.have, bank: w.bank, cash: w.cash, held: w.held, bills, cards, debts, groups, owed, left: w.have - owed, overdue: w.overdue };
  }

  /* The only place two countries meet: a read-only total for the Home screen, of everything owed.
     r is how much of the second currency one unit of the first buys; without it there is no combined total.
     `all` holds each total twice: in the first country's currency and in the second's. */
  function totals(s, r, ms, groups = {}) {
    const [A, B] = s.places.list, of = Object.fromEntries(s.places.list.map((p) => [p, owing(s, p, ms, groups[p])]));
    if (!B || !r) return { of, all: null };
    const both = (k) => ({ [A]: of[A][k] + Math.round(of[B][k] / r), [B]: of[B][k] + Math.round(of[A][k] * r) });
    const have = both('have'), owed = both('owed');
    return { of, all: { have, owed, left: { [A]: have[A] - owed[A], [B]: have[B] - owed[B] } } };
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
  /* Paying all that is left on the bill moves the card on to next month, with no bill until the next statement is entered.
     Paying less leaves the rest due on the same date. A charge is a spend of its own from the same account. */
  function payCard(s, id, amount, date, src, charge) {
    const c = byId(s, 'cards', id);
    if (!c) return null;
    const left = cardNow(s, c), done = left > 0 && amount >= left;
    const t = push(s, { place: c.place, type: 'out', amount, category: 'Card payment', note: c.name, date, cardId: id, forDue: c.due, ...(done && { cardDue: c.due, ...(Number.isInteger(c.current) && { cardCurrent: c.current }) }), ...src });
    if (done) { c.due = nextCardDue(c, c.due); c.current = 0; }
    if (charge) push(s, { id: t.id + '-f', place: c.place, type: 'expense', amount: charge, category: 'Bank charges', note: `${c.name} payment charge`.slice(0, 80), date, ...src });
    return t;
  }
  function payDebt(s, id, amount, date, src) {
    const d = byId(s, 'debts', id);
    return d ? push(s, { place: d.place, type: d.dir === 'owe' ? 'out' : 'in', amount, category: d.dir === 'owe' ? 'Paid back' : 'Got back', note: d.person, date, debtId: id, role: 'pay', ...src }) : null;
  }
  // Moves `amount` of the payment just recorded over to a second method. Paid bills and dates stay as they are.
  function payRest(s, t, amount, src) {
    const x = { ...t, id: t.id + '-b', amount }; t.amount -= amount;
    delete x.bankId; delete x.cardDue; delete x.cardCurrent; if (x.type === 'expense') delete x.cardId;
    s.tx.push(Object.assign(x, src)); return x;
  }
  // Both records of something paid with two methods, or just the one.
  const partsOf = (s, id) => { const first = id.replace(/-b$/, ''), l = s.tx.filter((t) => t.id === first || t.id === first + '-b'); return l.length > 1 ? l.sort((a, b) => a.id.length - b.id.length) : s.tx.filter((t) => t.id === id); };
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
    const parts = partsOf(s, id), t = parts[0];
    if (!t) return false;
    s.tx = s.tx.filter((x) => !parts.includes(x) && x.id !== t.id + '-f'); // with the charge paid on it
    const b = t.billId && byId(s, 'bills', t.billId), c = t.cardDue && byId(s, 'cards', t.cardId);
    if (b && (b.repeat === 'once' ? b.paid && b.due === t.billDue : b.due === nextDue(b, t.billDue))) { b.due = t.billDue; b.paid = false; return true; }
    if (c && !c.current && c.due === nextCardDue(c, t.cardDue)) { c.due = t.cardDue; c.current = Number.isInteger(t.cardCurrent) ? t.cardCurrent : null; return true; }
    return false;
  }

  /* Every reminder still to come, soonest first. Times follow the clock of the bill's own country. */
  function reminders(s, ms = Date.now(), limit = 300) {
    const out = [];
    const add = (x, name, amount, due) => {
      if (!x.remind.length) return;
      const p = s.prefs[x.place];
      [...x.remind, ...(amount ? [-1] : [])].forEach((n) => {
        const at = moment(addDays(due, -n), p.remindAt, p.tz);
        if (at > ms) out.push({ key: `${x.id}|${due}|${n}`, at, place: x.place, name, amount, due, days: n });
      });
    };
    s.places.list.forEach((place) => {
      const end = addDays(now(s, place, ms), 400);
      s.bills.filter((b) => b.place === place).forEach((b) => occurrences(b, end).forEach((d) => add(b, b.name, b.amount, d)));
      s.cards.filter((c) => c.place === place).forEach((c) => { for (let d = c.due, i = 0; i < 12; i++, d = nextCardDue(c, d)) add(c, c.name, i ? 0 : cardNow(s, c), d); });
      s.debts.filter((d) => d.place === place && d.due && debtLeft(s, d) > 0).forEach((d) => add(d, d.person, debtLeft(s, d), d.due));
    });
    return out.sort((a, b) => a.at - b.at).slice(0, limit);
  }

  // Marks what changed between two states, so another device can tell which copy is newer.
  function stamp(before, after, ms = Date.now()) {
    const bare = (x) => JSON.stringify({ ...x, at: 0 });
    ALL.forEach((l) => {
      const old = new Map(((before && before[l]) || []).map((x) => [x.id, x]));
      after[l].forEach((x) => { const o = old.get(x.id); if (!o || bare(o) !== bare(x)) x.at = Math.max(ms, (o ? o.at : 0) + 1, (after.gone[x.id] || 0) + 1); delete after.gone[x.id]; old.delete(x.id); });
      old.forEach((o) => { after.gone[o.id] = Math.max(ms, o.at + 1); });
    });
    Object.keys(after.prefs).forEach((p) => { if (!before || !before.prefs[p] || bare(before.prefs[p]) !== bare(after.prefs[p])) after.prefs[p].at = Math.max(ms, after.prefs[p].at + 1); });
    if (!before || String(before.places.list) !== String(after.places.list)) after.places.at = Math.max(ms, after.places.at + 1);
    return after;
  }
  // Takes back only what one change did, so anything that arrived from another device since then stays.
  function revert(s, before, after) {
    ALL.forEach((l) => {
      const b = new Map(before[l].map((x) => [x.id, x])), a = new Map(after[l].map((x) => [x.id, x]));
      new Set([...b.keys(), ...a.keys()]).forEach((id) => {
        if (JSON.stringify(b.get(id)) === JSON.stringify(a.get(id))) return;
        const i = s[l].findIndex((x) => x.id === id), was = b.get(id);
        if (i >= 0) { if (was) s[l][i] = { ...was }; else s[l].splice(i, 1); } else if (was) s[l].push({ ...was });
      });
    });
    if (String(before.places.list) !== String(after.places.list)) s.places.list = [...before.places.list];
    Object.keys(after.prefs).filter((p) => before.prefs[p] && s.prefs[p]).forEach((p) => {
      ['horizon', 'tz', 'remindAt', 'budget'].forEach((k) => { if (before.prefs[p][k] !== after.prefs[p][k]) s.prefs[p][k] = before.prefs[p][k]; });
    });
    ensure(s, s.places.list);
  }
  // First sync of a device: balances already in Drive beat the ones typed in while setting this device up.
  function join(mine, remote) {
    const s = JSON.parse(JSON.stringify(mine)), uses = (q, p) => LISTS.some((l) => q[l].some((x) => x.place === p && (l !== 'banks' || x.opening)));
    // The countries chosen before win too, plus one already used here if there is room for it.
    if (remote.places.at || remote.places.list.some((p) => uses(remote, p))) {
      const more = mine.places.list.filter((p) => uses(mine, p) && !remote.places.list.includes(p));
      choose(s, [...remote.places.list, ...more]); s.places.at = s.places.list.length > remote.places.list.length ? remote.places.at + 1 : remote.places.at;
    }
    Object.keys(s.prefs).filter((p) => remote.prefs[p]).forEach((p) => {
      const used = remote.tx.some((t) => t.place === p);
      if (remote.prefs[p].at && used) s.prefs[p].at = 0;
      s.banks.forEach((b) => { const r = b.place === p && byId(remote, 'banks', b.id); if (r && r.at && (r.opening || used)) b.at = 0; });
    });
    return s;
  }
  // Combines two devices: for each record the newest change wins, including deletions.
  function merge(a, b) {
    const s = blank([]), newer = (x, y) => !y ? x : !x ? y : x.at !== y.at ? (x.at > y.at ? x : y) : (JSON.stringify(x) >= JSON.stringify(y) ? x : y);
    [a, b].forEach((q) => Object.entries(q.gone).forEach(([k, v]) => { s.gone[k] = Math.max(v, s.gone[k] || 0); }));
    // Untouched built-in accounts have at 0, so only a real entry in gone counts as a deletion.
    ALL.forEach((l) => {
      const m = new Map(); [...a[l], ...b[l]].forEach((x) => m.set(x.id, newer(x, m.get(x.id))));
      s[l] = [...m.values()].filter((x) => { if (x.id in s.gone && s.gone[x.id] >= x.at) return false; delete s.gone[x.id]; return true; }).map((x) => ({ ...x }));
    });
    new Set([...Object.keys(a.prefs), ...Object.keys(b.prefs)]).forEach((p) => { s.prefs[p] = { ...newer(a.prefs[p], b.prefs[p]) }; });
    const chosen = newer(a.places, b.places); s.places = { list: [...chosen.list], at: chosen.at };
    return ensure(s, Object.keys(s.prefs));
  }

  // Version 1 had one currency and no countries. Rupees go to India, everything else to United States.
  function upgrade(v1) {
    const s = { ...blank(), version: 3 }, place = v1.currency === 'INR' ? 'IN' : 'US';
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
    // Version 3 was always the US and India. The number goes up so that older apps refuse other countries instead of failing on them.
    if (raw && raw.version === 3) raw = { ...raw, version: 4, places: { list: ['US', 'IN'], at: 0 } };
    if (!raw || raw.version !== 4 || !raw.prefs || !LISTS.every((l) => Array.isArray(raw[l]))) fail();
    const amt = (n, any) => Number.isSafeInteger(n) && Math.abs(n) <= MAX * 100 && (any || n > 0) ? n : fail();
    const count = (n) => Number.isSafeInteger(n) && n >= 0 && n <= MAX * 100;
    const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : fail();
    const day = (v) => isDate(v) ? v : fail();
    const at = (v) => Number.isSafeInteger(v) && v >= 0 ? v : 0;
    const one = (v, list) => list.includes(v) ? v : fail();
    const place = (v) => isPlace(v) ? v : fail();
    const anchor = (v, due) => Number.isInteger(v) && v >= 1 && v <= 31 ? v : +due.slice(8);
    const remind = (v) => Array.isArray(v) ? REMIND.filter((n) => v.includes(n)) : [];
    const base = (x) => x && typeof x === 'object' ? { id: str(x.id, 40), place: place(x.place), at: at(x.at) } : fail();
    const chosen = raw.places && Array.isArray(raw.places.list) ? [...new Set(raw.places.list.map(place))] : fail();
    if (chosen.length < 1 || chosen.length > 2) fail();
    const s = blank(chosen); s.places.at = at(raw.places.at); s.prefs = {}; s.banks = [];
    // Always in the same order, so two devices with the same data have the same file.
    Object.keys(PLACES).filter((p) => raw.prefs[p] || chosen.includes(p) || LISTS.some((l) => raw[l].some((x) => x && x.place === p))).forEach((p) => {
      const q = raw.prefs[p] || {};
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
    ensure(s, Object.keys(s.prefs));
    s.holds = raw.holds.map((h) => ({ ...base(h), name: str(h.name, 60), kind: one(h.kind, ['someone', 'minimum', 'other']), amount: amt(h.amount), bankId: str(h.bankId, 40), note: str(h.note, 80) }));
    // Older versions have no groups and leave them out. The version number stays, so those devices keep syncing meanwhile.
    s.groups = (Array.isArray(raw.groups) ? raw.groups : []).map((g) => g && /^[\w-]{20}$/.test(g.id) && /^[\w-]{43}$/.test(g.key) ? { id: g.id, at: at(g.at), key: g.key, uid: str(g.uid, 40), pass: str(g.pass, 3000) } : fail());
    Object.entries(raw.gone || {}).forEach(([k, v]) => { if (k !== '__proto__' && at(v)) s.gone[k.slice(0, 40)] = v; });
    return s;
  }

  root.Core = { PLACES, OTHER, payRest, partsOf, choose, owing, REMIND, newId, isDate, addDays, addMonths, LISTS, ALL, monthEnd, todayIn, moment, parseAmount, blank, now, byId, main, cash, bankOf, plus, balance, free, heldIn, held, holdLeft, have, setBalance, giveHold, cardNow, onCard, paidOn, setCardBill, limits, analyse, cardOwed, debtLeft, settle, occurrences, summary, totals, month, payBill, payCard, payDebt, addDebt, deleteTx, reminders, stamp, revert, join, merge, clean };
})(typeof window === 'undefined' ? globalThis : window);
