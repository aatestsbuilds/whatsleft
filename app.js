'use strict';
const KEY = 'whats-left-v1', CHECKED = 'whats-left-checked', RESET = 'whats-left-google-reset', NOPIN = 'whats-left-no-pin';
const PLACE = Core.PLACES;
const EXPENSE = ['Food', 'Groceries', 'Transport', 'Shopping', 'Health', 'Fun', 'Family', 'Bills', 'Other'];
const INCOME = ['Salary', 'Business', 'Freelance', 'Gift', 'Refund', 'Other income'];
const BILLS = ['Electricity', 'Water', 'Gas', 'Internet', 'Phone', 'Rent', 'Loan / EMI', 'Insurance', 'Subscription', 'School fees', 'Other bill'];
const REPEAT = { monthly: 'Every month', quarterly: 'Every 3 months', yearly: 'Every year', weekly: 'Every week', once: 'One time' };
// Only countries with more than one time zone need a choice.
const ZONES = {
  US: { 'America/New_York': 'Eastern', 'America/Chicago': 'Central', 'America/Denver': 'Mountain', 'America/Phoenix': 'Arizona', 'America/Los_Angeles': 'Pacific', 'America/Anchorage': 'Alaska', 'Pacific/Honolulu': 'Hawaii' },
  CA: { 'America/Toronto': 'Eastern', 'America/Winnipeg': 'Central', 'America/Regina': 'Saskatchewan', 'America/Edmonton': 'Mountain', 'America/Vancouver': 'Pacific', 'America/Halifax': 'Atlantic', 'America/St_Johns': 'Newfoundland' },
  AU: { 'Australia/Sydney': 'Sydney, Melbourne, Canberra', 'Australia/Brisbane': 'Brisbane', 'Australia/Adelaide': 'Adelaide', 'Australia/Darwin': 'Darwin', 'Australia/Perth': 'Perth', 'Australia/Hobart': 'Hobart' },
  BR: { 'America/Sao_Paulo': 'Brasília, São Paulo', 'America/Manaus': 'Manaus', 'America/Cuiaba': 'Cuiabá', 'America/Rio_Branco': 'Rio Branco', 'America/Noronha': 'Fernando de Noronha' },
  MX: { 'America/Mexico_City': 'Mexico City', 'America/Cancun': 'Cancún', 'America/Hermosillo': 'Hermosillo', 'America/Mazatlan': 'Mazatlán', 'America/Tijuana': 'Tijuana' },
  ID: { 'Asia/Jakarta': 'Jakarta', 'Asia/Makassar': 'Bali, Makassar', 'Asia/Jayapura': 'Jayapura' },
  RU: { 'Europe/Kaliningrad': 'Kaliningrad', 'Europe/Moscow': 'Moscow', 'Europe/Samara': 'Samara', 'Asia/Yekaterinburg': 'Yekaterinburg', 'Asia/Omsk': 'Omsk', 'Asia/Krasnoyarsk': 'Krasnoyarsk', 'Asia/Irkutsk': 'Irkutsk', 'Asia/Yakutsk': 'Yakutsk', 'Asia/Vladivostok': 'Vladivostok', 'Asia/Kamchatka': 'Kamchatka' },
  ES: { 'Europe/Madrid': 'Mainland', 'Atlantic/Canary': 'Canary Islands' }, PT: { 'Europe/Lisbon': 'Mainland', 'Atlantic/Azores': 'Azores' }
};
const ICONS = {
  groups: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c0-4 2.8-6 6.5-6s6.5 2 6.5 6M16 5.2a3.2 3.2 0 0 1 0 5.8M18 14.4c2.3.7 3.6 2.6 3.6 5.6"/>',
  analysis: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>',
  home: '<path d="M3 11l9-7 9 7v9H3zM10 20v-6h4v6"/>', more: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4"/>'
};
const $ = (q) => document.querySelector(q);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const phone = window.AndroidApp || null, pc = window.chrome && window.chrome.webview || null;

// iPads say they are Macs, but Macs have no touch screen.
const apple = !phone && !pc && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// Copies opened from anywhere else, such as while testing, are not counted.
const kind = phone ? 'android' : pc ? 'windows' : location.hostname !== 'aatestsbuilds.github.io' ? '' : apple ? 'iphone' : 'web';

let state = null, view = 'home', step = 'welcome', sub = 'overview', filter = 'all', find = '', cardOn = '', soonOnly = true, usePassword = false, resetting = false, spare = null, askedGoogle = false, updateTo = '', ym = null, toastTimer, formSave = null;
// The countries in use: one or two. With one, its own screen is the first screen and nothing is converted.
const places = () => state.places.list, solo = () => places().length === 1, root = () => solo() ? places()[0] : 'home';
const country = () => places().includes(view) ? view : places()[0];
const inPlace = (p) => `in ${['US', 'GB', 'AE', 'NL', 'PH', 'BS', 'MV', 'DO', 'SC'].includes(p) ? 'the ' : ''}${PLACE[p].name}`;
const nav = () => [...(solo() ? [[root(), 'Home', ICONS.home]] : [['home', 'Home', ICONS.home], ...places().map((p) => { const s = symbol(p); return [p, PLACE[p].short, `<text x="12" y="${s.length > 1 ? 15.5 : 16.5}"${s.length > 1 ? ' class="long"' : ''}>${esc(s.slice(0, 3))}</text>`]; })]), ['groups', 'Groups', ICONS.groups], ['analysis', 'Analysis', ICONS.analysis], ['more', 'Settings', ICONS.more]];
const countryList = Object.entries(PLACE).map(([k, v]) => [k, v.name]).sort((a, b) => a[1].localeCompare(b[1]));
// A first guess for a new person, from the device's time zone, then its language.
function guessPlace() {
  const alias = { 'Asia/Calcutta': 'IN', 'Asia/Katmandu': 'NP', 'Asia/Rangoon': 'MM', 'Asia/Saigon': 'VN', 'Europe/Kyiv': 'UA' }, tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hit = alias[tz] || Object.keys(PLACE).find((p) => PLACE[p].tz === tz || (ZONES[p] && ZONES[p][tz])), said = (navigator.language || '').split('-').pop().toUpperCase();
  return hit || (PLACE[said] ? said : 'US');
}
const countryFields = (a, b) => select('Country', 'one', pairs(countryList, a)) + select('Second country (optional)', 'two', pairs([['', 'None, just one country'], ...countryList], b || ''));
const readCountries = (d) => { if (!PLACE[d.one] || (d.two && !PLACE[d.two])) throw new Error('Choose a country'); if (d.one === d.two) throw new Error('Choose two different countries, or None for the second.'); return d.two ? [d.one, d.two] : [d.one]; };
// If this device is in one of the country's other time zones, start with that one.
function setZone(list) { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; list.forEach((p) => { if (!state.prefs[p].at && ZONES[p] && ZONES[p][tz]) state.prefs[p].tz = tz; }); }
function countriesForm() {
  const was = places();
  sheet('Countries', '<p class="soft">Each country keeps its own accounts, cards, bills and currency. With one, the whole app is in that currency. With two, Home also adds them up at the live rate.</p>' + countryFields(was[0], was[1]), (d) => {
    const list = readCountries(d), off = was.filter((p) => !list.includes(p)), names = (l) => l.map((p) => PLACE[p].name).join(' and ');
    if (String(list) === String(was)) return () => {};
    const run = () => { commit(() => { Core.choose(state, list); setZone(list); }, 'Countries changed', true); go(root()); getRate(); };
    return Object.assign(run, { ask: ['Change countries?', [['Use', names(list)], ['Hide', names(off)]], 'Change', false, off.length ? `Nothing from ${names(off)} is deleted. It is hidden and not counted, and comes back if you choose it again.` : ''] });
  }, 'Save');
}

/* ---------- storage and lock ---------- */
// Data saved before the password was added. It is encrypted and removed as soon as a password is chosen.
function oldData() { try { const t = localStorage.getItem(KEY); return t ? Core.clean(JSON.parse(t)) : null; } catch (e) { return null; } }
const save = () => Vault.save(state).catch(() => toast('Could not save the last change. This device may be out of storage.'));
function opened(s) { Sync.opened(); askedGoogle = false; sessionStorage.removeItem(RESET); state = Core.settle(s); shown = days(); used = Date.now(); render(); schedule(); tick(); getRate(); Sync.soon(0); Groups.all().then(window.appGroups); Count.send(kind); }
function lock() {
  if (!state || !Vault.exists) return;
  answer(false); $('#ask').innerHTML = ''; tipBox.hidden = true; tipBox.textContent = ''; find = ''; usePassword = false; resetting = false;
  closeSheet(); $('#sheet').innerHTML = ''; formSave = null; incoming = null;
  clearTimeout(toastTimer); $('#toast').textContent = '';
  state = null; Vault.lock(); Groups.lock(); groupOn = ''; cardOn = ''; view = 'home'; sub = 'overview'; render();
}
// After 5 wrong passwords each further try has to wait, doubling up to 15 minutes.
const tries = () => { try { return JSON.parse(localStorage.getItem('whats-left-tries')) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
async function unlock(password) {
  const t = tries(), wait = Math.ceil((Math.min(t.until, Date.now() + 9e5) - Date.now()) / 1000);
  if (wait > 0) throw new Error(`Too many tries. Wait ${wait > 90 ? Math.ceil(wait / 60) + ' minutes' : wait + ' seconds'}.`);
  try { const s = await Vault.unlock(password); localStorage.removeItem('whats-left-tries'); opened(s); }
  catch (e) {
    if (e.code === 'wrong') { const n = t.n + 1; localStorage.setItem('whats-left-tries', JSON.stringify({ n, until: n < 5 ? 0 : Date.now() + Math.min(900, 15 * 2 ** (n - 5)) * 1000 })); }
    throw e;
  }
}
// A PIN or fingerprint gives back the data key itself, so no password is needed.
async function unlockWith(secret) { try { opened(await Vault.unlockRaw(secret)); } catch (e) { Pin.forget(); render(); throw new Error('Use your password this time.'); } }
function newPassword(a, b) {
  if (a.length < 10) throw new Error('Use at least 10 characters. A few words together work well.');
  if (/^(.)\1*$/.test(a) || /^\d{1,12}$/.test(a) || /password|qwerty|12345/i.test(a)) throw new Error('That password is easy to guess. Try a few unrelated words.');
  if (a !== b) throw new Error('The two passwords are not the same.');
  return a;
}
// Applies a change, saves it, and offers Undo.
function commit(change, message, undo) {
  const before = JSON.stringify(state);
  change();
  Core.settle(state);
  Core.stamp(JSON.parse(before), state);
  save(); render(); schedule();
  Sync.soon();
  const after = JSON.stringify(state);
  if (message) toast(typeof message === 'function' ? message() : message, undo && (() => {
    commit(() => Core.revert(state, JSON.parse(before), JSON.parse(after))); toast('Undone');
  }));
  return true;
}
// Another tab saved: lock this one so it cannot overwrite the newer data.
window.addEventListener('storage', (e) => { if (e.key === 'whats-left-sealed') lock(); });

// Used by sync.js.
window.appState = () => state;
window.appApply = (next) => {
  const fresh = !state;
  state = next; save();
  if (fresh) { view = 'home'; opened(state); } else { Core.settle(state); render(); schedule(); getRate(); Groups.all().then(window.appGroups); }
};
window.appSync = () => { if (!state) { const el = $('#sync-note'); if (el) el.textContent = Sync.status().error || (Sync.on ? 'Signed in. Looking for your data.' : ''); if (el && Sync.on && !Sync.needs && Sync.status().last) { step = 'password'; render(); } if (Sync.needs && !Vault.exists && !$('#sheet').open && !askedGoogle && !spare) joinForm(); } else if (view === 'more' && !document.querySelector('dialog[open]') && !$('#main').contains(document.activeElement)) render(); };

/* ---------- formatting ---------- */
// South Asia groups digits as 12,34,567. Some currencies have no small coins, so they show whole amounts.
const LAKH = ['IN', 'PK', 'BD', 'NP'], style = (place) => LAKH.includes(place) ? 'en-IN' : 'en-US', WHOLE = ['JPY', 'KRW', 'VND', 'IDR', 'CLP', 'ISK', 'PYG', 'UGX', 'RWF', 'XAF', 'XOF', 'LAK', 'KHR', 'MMK', 'MGA', 'UZS', 'IQD', 'LBP', 'COP', 'HUF'];
// Two kinds of dollar at once are told apart: $ and CA$. Alone, each is just $.
const signOf = (place, currencyDisplay) => new Intl.NumberFormat('en-US', { style: 'currency', currency: PLACE[place].currency, currencyDisplay }).formatToParts(0).find((x) => x.type === 'currency').value;
let signFor = '', signNow = '';
function signStyle() {
  const now = state ? places().join() : ''; if (now === signFor) return signNow || 'narrowSymbol';
  const [A, B] = now ? places() : []; signFor = now;
  return signNow = B && PLACE[A].currency !== PLACE[B].currency && signOf(A, 'narrowSymbol') === signOf(B, 'narrowSymbol') ? 'symbol' : 'narrowSymbol';
}
const cents = (place) => WHOLE.includes(PLACE[place].currency) ? 0 : 2;
const money = (minor, place = country()) => new Intl.NumberFormat(style(place),
  { style: 'currency', currency: PLACE[place].currency, currencyDisplay: signStyle(), minimumFractionDigits: minor % 100 ? cents(place) : 0, maximumFractionDigits: cents(place) }).format(minor / 100);
const symbol = (place) => new Intl.NumberFormat(style(place), { style: 'currency', currency: PLACE[place].currency, currencyDisplay: signStyle() }).formatToParts(0).find((x) => x.type === 'currency').value;
const plain = (minor) => minor % 100 ? (minor / 100).toFixed(2) : String(minor / 100);
const today = (place = country()) => Core.now(state, place);
const local = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const nice = (iso, place) => local(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', ...(iso.slice(0, 4) !== today(place).slice(0, 4) && { year: 'numeric' }) });
const monthName = (m) => local(m + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const dueText = (iso, place) => {
  if (!iso) return 'No due date';
  const n = Math.round((local(iso) - local(today(place))) / 864e5);
  return n < -1 ? `${-n} days overdue` : n === -1 ? '1 day overdue' : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due ${nice(iso, place)}`;
};
const mine = (list) => state[list].filter((x) => x.place === country());
const options = (list, sel) => [...new Set(sel ? [...list, sel] : list)].map((o) => `<option${o === sel ? ' selected' : ''}>${esc(o)}</option>`).join('');
const pairs = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
const seg = (act, list, sel) => `<div class="seg" role="group">${list.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === sel}">${l}</button>`).join('')}</div>`;
const empty = (text) => `<div class="empty"><p>${text}</p></div>`;
const newest = (list) => list.map((t, i) => [t, i]).sort((a, b) => a[0].date < b[0].date ? 1 : a[0].date > b[0].date ? -1 : b[1] - a[1]).map((x) => x[0]);

/* ---------- rows ---------- */
const lines = (t) => [].concat(t).filter(Boolean).map((x) => `<span class="line">${esc(x)}</span>`).join('');
const row = (act, id, name, small, amount, o = {}) => `<li><button class="open" data-act="${act}" data-id="${esc(id)}"><span class="name"><span>${esc(name)}</span><span class="small ${o.bad ? 'bad' : 'soft'}">${lines(small)}</span></span><span class="amt ${o.plus ? 'in' : ''}">${amount}</span></button>${o.pay ? `<button class="btn" data-act="${o.pay}" data-id="${esc(id)}" aria-label="${o.label || 'Pay'} ${esc(name)}">${o.label || 'Pay'}</button>` : ''}</li>`;
const accountName = (id) => id === Core.OTHER ? 'Other' : (Core.byId(state, 'banks', id) || { name: 'Deleted account' }).name;
const txRow = (t) => {
  const card = Core.onCard(t) && Core.byId(state, 'cards', t.cardId), plus = Core.plus(t);
  const from = t.type === 'move' ? `${accountName(Core.bankOf(t))} to ${accountName(t.toId)}` : card ? `on ${card.name}` : Core.bankOf(t) ? accountName(Core.bankOf(t)) : '';
  return row('edit-tx', t.id, t.note || t.category, [t.note && t.note !== t.category && t.category, from, nice(t.date)].filter(Boolean).join(', '), (t.type === 'move' ? '' : plus ? '+' : '−') + money(t.amount), { plus });
};
const KIND = { bill: ['edit-bill', 'pay-bill'], card: ['open-card', 'pay-card'], debt: ['edit-debt', 'pay-debt'] };
const dueRow = (i) => row(KIND[i.kind][0], i.ref.id, i.name, dueText(i.due), money(i.amount), { bad: i.overdue, pay: i.first && KIND[i.kind][1] });
const cardRow = (c) => {
  const all = Core.cardOwed(state, c), o = Core.cardNow(state, c), more = all - o, paid = Core.paidOn(state, c, c.due);
  return row('open-card', c.id, c.name, [o > 0 ? `${dueText(c.due)}${paid ? `, ${money(paid)} paid so far` : ''}` : `No bill now, next date ${nice(c.due)}`, more && `${more > 0 ? 'Not billed yet' : 'Credit on the card'} ${money(Math.abs(more))}`, c.limit && `${c.limit < all ? 'Over limit by' : 'Available'} ${money(Math.abs(c.limit - all))} of ${money(c.limit)}`], o > 0 ? money(o) : 'No bill', { bad: o > 0 && c.due < today(), pay: o > 0 && 'pay-card' });
};
const soonDate = () => Core.addDays(today(), 30);
const soonPick = (all) => seg('soon', [['1', 'Coming up'], ['', `All${all ? ` (${all})` : ''}`]], soonOnly ? '1' : '');

/* ---------- screens ---------- */
const addButtons = '<div class="pair actions"><button class="btn main" data-act="add" data-v="expense">Add spend</button><button class="btn" data-act="add" data-v="income">Add income</button><button class="btn" data-act="add" data-v="have">Money I already have</button><button class="btn" data-act="move">Move money</button></div>';
const head = (title, act, label) => `<div class="head"><h2>${title}</h2>${act ? `<button class="link" data-act="${act}">${label}</button>` : ''}</div>`;
const parts = {
  overview() {
    const s = Core.summary(state, country()), g = groupOwe(), o = Core.owing(state, country(), undefined, g.of[country()]), short = o.left < 0;
    const line = (v, label, amount, sign = '− ') => `<button class="line flat" data-act="sub" data-v="${v}"><span>${label}</span><b>${sign}${money(amount)}</b></button>`;
    const budget = state.prefs[country()].budget, spent = Core.month(state, country(), s.today.slice(0, 7)).spent, over = budget && spent > budget;
    const aside = [o.held && `${money(o.held)} on hold`, ...(solo() ? g.other : [])].filter(Boolean);
    return `<div class="sum">
      ${line('banks', 'Bank balance available', s.bank, '')}${line('banks', 'Cash available', s.cash, '')}
      ${line('cards', 'All owed on cards', o.cards)}${line('bills', 'Unpaid bills', o.bills)}${o.debts ? line('owed', 'Owed to people', o.debts) : ''}
      ${o.groups ? `<button class="line flat" data-act="go" data-v="groups"><span>Owed in groups</span><b>− ${money(o.groups)}</b></button>` : ''}
      <div class="result"><div class="line flat"><span>Total I owe</span><b>${money(o.owed)}</b></div>
        <div class="${short ? 'bad' : 'soft'}">${short ? 'Short by' : 'What\'s left'}, after paying everything</div>
        <div class="big ${short ? 'bad' : ''}">${money(Math.abs(o.left))}</div>${aside.length ? `<div class="soft small">Not counted: ${aside.join(', ')}.</div>` : ''}</div></div>
    ${addButtons}
    <button class="totals budget" data-act="budget"><span class="what"><span>Spent this month</span><b>${money(spent)}${budget ? ` of ${money(budget)}` : ''}</b></span>${budget ? `<span class="track"><span class="fill${over ? ' hot' : ''}" data-w="${Math.min(100, spent / budget * 100).toFixed(1)}"></span></span><span class="small ${over ? 'bad' : 'soft'}">${over ? `${money(spent - budget)} over your budget` : `${money(budget - spent)} left in your budget`}</span>` : '<span class="link small">Set a monthly budget</span>'}</button>
    ${head('Coming up to pay')}${seg('horizon', [['30', 'Next 30 days'], ['month', 'This month']], state.prefs[country()].horizon)}
    ${s.items.length ? `<p class="soft small">${money(s.owed)} is due up to ${nice(s.until)}.</p>` : ''}
    ${s.items.length ? `<ul class="list">${s.items.map(dueRow).join('')}</ul>` : empty(`Nothing due up to ${nice(s.until)}.`)}
    ${head('Recent')}${mine('tx').length ? `<ul class="list">${newest(mine('tx')).slice(0, 5).map(txRow).join('')}</ul>` : empty('Your spends and income will show here.')}`;
  },
  banks() {
    const s = Core.summary(state, country()), list = mine('banks'), holds = mine('holds'), left = (h) => Core.holdLeft(state, h), open = holds.filter((h) => left(h) > 0), done = holds.filter((h) => left(h) <= 0);
    const rows = (kind) => `<ul class="list">${list.filter((b) => b.kind === kind).map((b) => { const h = Core.heldIn(state, b.id), f = Core.free(state, b); return row('edit-bank', b.id, b.name, [h ? `${money(h)} more is on hold, not counted` : 'Tap to set or correct the balance'], money(f), { bad: f < 0 }); }).join('')}</ul>`;
    return `<div class="totals pair"><div><span class="soft small">Bank available</span><b>${money(s.bank)}</b></div><div><span class="soft small">Cash available</span><b>${money(s.cash)}</b></div></div>
      ${head('Bank accounts')}${rows('bank')}${head('Cash')}${rows('cash')}
      <div class="pair actions"><button class="btn main" data-act="add-bank">Add account</button><button class="btn" data-act="move">Move money</button></div>
      ${head('On hold')}<p class="soft">Money you cannot touch: kept for someone, or a minimum balance. It is left out of every total.</p>
      ${open.length ? `<ul class="list">${open.map((h) => row('edit-hold', h.id, h.name, [`${HOLDS[h.kind]}, in ${accountName(h.bankId)}`, h.note], money(left(h)), h.kind === 'minimum' ? {} : { pay: 'give-hold', label: 'Give' })).join('')}</ul>` : ''}
      <button class="btn wide" data-act="add-hold">Put money on hold</button>
      ${done.length ? head('Given back') + `<ul class="list">${done.map((h) => row('edit-hold', h.id, h.name, 'All given', money(h.amount))).join('')}</ul>` : ''}`;
  },
  cards() {
    const one = cardOn && get('cards', cardOn); if (one && one.place === country()) return cardPage(one);
    const all = mine('cards').sort((a, b) => a.due < b.due ? -1 : 1), due = all.filter((c) => Core.cardNow(state, c) > 0), rest = all.filter((c) => !due.includes(c));
    const sum = (f) => all.reduce((n, c) => n + f(state, c), 0), l = Core.limits(state, country());
    return `${all.length ? `<div class="totals pair"><div><span class="soft small">Bills to pay</span><b>${money(sum(Core.cardNow))}</b></div><div><span class="soft small">Not billed yet</span><b>${signed(sum(Core.cardOwed) - sum(Core.cardNow), country())}</b></div>
      <div><span class="soft small">Total limit</span><b>${l.limit ? money(l.limit) : 'Not set'}</b></div><div><span class="soft small">Available limit</span><b class="${l.left < 0 ? 'bad' : ''}">${l.limit ? money(l.left) : 'Not set'}</b></div></div>
      ${due.length ? `${head('Bills to pay')}<ul class="list">${due.map(cardRow).join('')}</ul>` : ''}${rest.length ? `${head('No bill now')}<ul class="list">${rest.map(cardRow).join('')}</ul>` : ''}` : empty('Add each credit card with its bill, due date and limit.')}
    <button class="btn main wide" data-act="add-card">Add credit card</button>`;
  },
  bills() {
    const all = mine('bills'), open = all.filter((b) => !b.paid).sort((a, b) => a.due < b.due ? -1 : 1), paid = all.filter((b) => b.paid), list = soonOnly ? open.filter((b) => b.due <= soonDate()) : open;
    return `${all.length ? soonPick(open.length) : ''}${list.length ? `<ul class="list">${list.map((b) => dueRow({ kind: 'bill', ref: b, name: b.name, due: b.due, amount: b.amount, overdue: b.due < today(), first: true })).join('')}</ul>` : empty(open.length ? `No bills due up to ${nice(soonDate())}.` : 'Add rent, electricity, phone and other bills with their due dates.')}
    <button class="btn main wide" data-act="add-bill">Add bill</button>
    ${paid.length && !soonOnly ? head('Paid one-time bills') + `<ul class="list">${paid.map((b) => `<li><span class="plain"><span>${esc(b.name)}</span><span class="soft">${money(b.amount)}</span></span><button class="link" data-act="del-bill" data-id="${esc(b.id)}" aria-label="Remove ${esc(b.name)}">Remove</button></li>`).join('')}</ul>` : ''}`;
  },
  owed() {
    const left = (d) => Core.debtLeft(state, d), all = mine('debts'), open = all.filter((d) => left(d) > 0), done = all.filter((d) => left(d) <= 0);
    const total = (dir) => money(open.reduce((n, d) => d.dir === dir ? n + left(d) : n, 0));
    const list = (dir, label) => open.filter((d) => d.dir === dir).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1)
      .map((d) => row('edit-debt', d.id, d.person, [dueText(d.due), d.note].filter(Boolean).join(', '), money(left(d)), { bad: d.due && d.due < today(), pay: 'pay-debt', label })).join('');
    const a = list('owe', 'Pay'), b = list('lent', 'Got back');
    return `<div class="totals pair"><div><span class="soft small">I owe</span><b>${total('owe')}</b></div><div><span class="soft small">Owed to me</span><b>${total('lent')}</b></div></div>
      <div class="pair actions"><button class="btn main" data-act="add-debt" data-v="owe">I borrowed</button><button class="btn" data-act="add-debt" data-v="lent">I lent</button></div>
      ${head('I owe')}${a ? `<ul class="list">${a}</ul>` : empty('Loans and dues you need to pay back here.')}
      ${head('Owed to me')}${b ? `<ul class="list">${b}</ul>` : empty('Money people here need to give you back.')}
      ${done.length ? head('Settled') + `<ul class="list">${done.map((d) => row('edit-debt', d.id, d.person, d.dir === 'owe' ? 'Paid back' : 'Got back', money(d.amount))).join('')}</ul>` : ''}`;
  },
  activity() {
    const cur = today().slice(0, 7); if (!ym || ym > cur) ym = cur;
    const m = Core.month(state, country(), ym);
    return `<div class="monthbar"><button data-act="month" data-v="-1" aria-label="Previous month">‹</button><h2>${monthName(ym)}</h2><button data-act="month" data-v="1" aria-label="Next month"${ym >= cur ? ' disabled' : ''}>›</button></div>
    <div class="totals pair"><div><span class="soft small">Income</span><b>${money(m.income)}</b></div><div><span class="soft small">Spent, cards included</span><b>${money(m.spent)}</b></div></div>
    ${seg('filter', [['all', 'All'], ['expense', 'Spends'], ['income', 'Income'], ['other', 'Other']], filter)}${filter === 'other' ? '<p class="soft small">Money you already had, moves between accounts, and card, loan and held-money payments. None of it counts as income or spending.</p>' : ''}
    ${addButtons}<label class="find"><span class="hide">Search all activity</span><input type="search" data-find placeholder="Search all months" maxlength="60" autocomplete="off" value="${esc(find)}"></label>
    <div id="found">${found()}</div>
    ${m.categories.length ? head('Where it went') + `<ul class="list">${m.categories.map(([c, a]) => `<li><span class="plain"><span>${esc(c)}</span><span><b>${money(a)}</b> <span class="soft small">${Math.round(a / m.spent * 100)}%</span></span></span></li>`).join('')}</ul>` : ''}`;
  }
};
// One card: its bill, and separately everything spent, refunded and paid on it.
function cardPage(c) {
  const all = Core.cardOwed(state, c), o = Core.cardNow(state, c), more = all - o, paid = Core.paidOn(state, c, c.due), list = newest(state.tx.filter((t) => t.cardId === c.id)), room = c.limit - all;
  const line = (t) => { const pay = t.type === 'out'; return row('edit-tx', t.id, pay ? 'Card payment' : t.note || t.category, [pay ? `from ${accountName(Core.bankOf(t))}` : t.note && t.note !== t.category && t.category, nice(t.date)].filter(Boolean).join(', '), (t.type === 'expense' ? '−' : '+') + money(t.amount), { plus: t.type !== 'expense' }); };
  return `<button class="link back" data-act="open-card" data-id="">‹ All cards</button><div class="head"><h2>${esc(c.name)}</h2><button class="link" data-act="edit-card" data-id="${esc(c.id)}">Edit card</button></div>
    <div class="totals pair"><div><span class="soft small">Bill to pay</span><b>${o > 0 ? money(o) : 'No bill now'}</b><span class="small ${o > 0 && c.due < today() ? 'bad' : 'soft'}">${o > 0 ? dueText(c.due) : `Next date ${nice(c.due)}`}${o > 0 && paid ? `<br>${money(paid)} paid so far` : ''}</span></div>
      <div><span class="soft small">${more < 0 ? 'Credit on the card' : 'Not billed yet'}</span><b>${money(Math.abs(more))}</b></div><div><span class="soft small">Total owed</span><b>${signed(all, c.place)}</b></div><div><span class="soft small">Available limit</span><b class="${c.limit && room < 0 ? 'bad' : ''}">${c.limit ? signed(room, c.place) : 'Not set'}</b></div></div>
    <div class="pair actions"><button class="btn main" data-act="pay-card" data-id="${esc(c.id)}">${o > 0 ? 'Pay bill' : 'Make a payment'}</button><button class="btn" data-act="card-bill" data-id="${esc(c.id)}">Enter new bill</button><button class="btn" data-act="card-add" data-v="expense" data-id="${esc(c.id)}">Add spend</button><button class="btn" data-act="card-add" data-v="income" data-id="${esc(c.id)}">Add refund</button></div>
    <p class="soft small">Spends and refunds stay here and do not change the bill. Enter the new bill when your statement arrives.</p>
    ${head('On this card')}${list.length ? `<ul class="list">${list.slice(0, 300).map(line).join('')}</ul>` : empty('Spends, refunds and payments on this card will show here.')}`;
}
// Searching looks through every month; otherwise only the chosen one shows.
function found() {
  const q = find.trim().toLowerCase(), all = q ? mine('tx') : Core.month(state, country(), ym).tx;
  const hit = (t) => [t.note, t.category, accountName(Core.bankOf(t)), t.cardId && (get('cards', t.cardId) || {}).name, plain(t.amount)].some((x) => x && x.toLowerCase().includes(q));
  const list = newest(all).filter((t) => (filter === 'all' || (filter === 'other' ? t.type !== 'expense' && t.type !== 'income' : t.type === filter)) && (!q || hit(t)));
  return list.length ? `<ul class="list">${list.slice(0, 300).map(txRow).join('')}</ul>${list.length > 300 ? '<p class="soft small">Showing the newest 300.</p>' : ''}` : empty(q ? 'Nothing matches that search.' : 'Nothing recorded here.');
}
function placeScreen() {
  const p = country(), day = local(today()).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  return `<h1>${PLACE[p].name}</h1>${solo() && sub === 'overview' ? updateCard() : ''}<p class="when soft small">${day}${solo() ? '' : ` ${inPlace(p)}`}</p>
    ${seg('sub', [['overview', 'Overview'], ['banks', 'Banks'], ['cards', 'Cards'], ['bills', 'Bills'], ['owed', 'Owed'], ['activity', 'Activity']], sub).replace('class="seg"', 'class="seg roll"')}${parts[sub]()}${solo() && sub === 'overview' ? pinCard() : ''}`;
}
function syncCard() {
  const s = Sync.status(), err = s.error ? `<p class="bad">${esc(s.error)}</p>` : '';
  if (!Sync.ready) return `<section class="card"><h2>Sync my devices</h2><p class="soft">${Sync.why()}</p></section>`;
  if (Sync.needs) return `<section class="card"><h2>Sync my devices</h2><p class="bad">Google Drive already has your data, locked with your other device's password.</p><button class="btn main wide" data-act="join">Enter that password</button><p></p><button class="btn wide" data-act="signout">Sign out</button></section>`;
  if (!Sync.on) return `<section class="card"><h2>Sync my devices</h2><p class="soft">Sign in with the same Google account on each device. Your data is locked with your password before it goes to a private file in your own Google Drive.</p>${err}<button class="btn main wide" data-act="signin">Sign in with Google</button></section>`;
  return `<section class="card"><h2>Sync my devices</h2><p class="soft">${s.email ? `Signed in as ${esc(s.email)}. ` : ''}${s.last ? `Last synced ${new Date(s.last).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'Syncing now.'}</p>${err}
    <div class="pair"><button class="btn main" data-act="${Sync.stale ? 'reconnect' : 'sync'}">${Sync.stale ? 'Reconnect' : 'Sync now'}</button><button class="btn" data-act="signout">Sign out</button></div></section>`;
}
function securityCard() {
  const finger = phone && phone.bioCan();
  return `<section class="card"><h2>Security</h2><p class="soft">Everything is encrypted with your password. The app locks after 5 minutes without use, or 1 minute in the background.${Pin.on ? ' Your PIN opens it on this device.' : ''}</p>
    <button class="btn ${Pin.on ? '' : 'main '}wide" data-act="pin">${Pin.on ? 'Change or remove PIN' : 'Set a 4-digit PIN'}</button><p></p>
    <div class="pair"><button class="btn main" data-act="lock">Lock now</button><button class="btn" data-act="password">Change password</button></div>
    ${Pin.on || (finger && phone.bioHas()) ? '<p></p><button class="btn wide" data-act="reset-password">Reset password without the old one</button>' : ''}
    ${!Sync.ready ? '' : Sync.on ? `<p></p><button class="btn wide" data-act="google-switch">${Sync.spare ? 'Turn off Google reset' : 'Turn on Google reset'}</button><p class="soft small">${Sync.spare ? 'On. If you forget your password, you can sign in to Google and set a new one.' : 'Off. Turn it on to be able to reset a forgotten password by signing in to Google.'}</p>` : '<p class="soft small">Sign in to Google below to be able to reset a forgotten password with your Google account.</p>'}
    ${finger ? `<p></p><button class="btn wide" data-act="finger">${phone.bioHas() ? 'Turn off fingerprint unlock' : 'Unlock with fingerprint'}</button>` : ''}</section>`;
}
const stampText = (ms) => new Date(ms).toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const pinCard = () => Pin.on || localStorage.getItem(NOPIN) ? '' : '<section class="card"><h2>Open faster with a PIN</h2><p class="soft">Use 4 digits on this device instead of your long password.</p><div class="pair"><button class="btn main" data-act="pin">Set a PIN</button><button class="btn" data-act="no-pin">Not now</button></div></section>';
const screens = {
  home() {
    const [A, B] = places(), live = rateNow(), { of: t, all } = Core.totals(state, live && live.value, undefined, groupOwe().of), other = groupOwe().other, same = PLACE[A].currency === PLACE[B].currency, list = (k) => places().filter((p) => t[p][k]).map((p) => money(t[p][k], p)).join(' and ');
    const minus = (n, p) => (n < 0 ? '−' : '') + money(Math.abs(n), p);
    const card = (k, label, note) => {
      const v = all && all[k], bad = k === 'left' && (v ? v[A] < 0 : t[A].left < 0 || t[B].left < 0);
      return `<section class="card total ${k === 'left' ? 'end' : ''}"><h2>${label}</h2>${note ? `<p class="soft small">${note}</p>` : ''}
        <div class="two ${bad ? 'bad' : ''}"><b>${minus(v ? v[A] : t[A][k], A)}</b>${same ? '' : `<b>${minus(v ? v[B] : t[B][k], B)}</b>`}</div>
        ${v ? `<p class="soft small">${same ? 'Both countries together' : `The same total, in ${PLACE[A].currency} and in ${PLACE[B].currency}`}</p>` : ''}</section>`;
    };
    const place = (p) => `<button class="card place" data-act="go" data-v="${p}"><span class="top"><strong>${PLACE[p].name}</strong><span class="link">Open</span></span>
      <span><span class="soft">Have</span><b>${minus(t[p].have, p)}</b></span><span><span class="soft">Owe</span><b>${minus(t[p].owed, p)}</b></span>${t[p].owed ? `<span class="soft small">${[['cards', 'Cards'], ['bills', 'Bills'], ['debts', 'Loans'], ['groups', 'Groups']].filter(([k]) => t[p][k]).map(([k, n]) => `${n} ${money(t[p][k], p)}`).join(', ')}</span>` : ''}<span><span class="soft">Left</span><b class="${t[p].left < 0 ? 'bad' : ''}">${minus(t[p].left, p)}</b></span></button>`;
    const late = t[A].overdue + t[B].overdue;
    return `<h1>Home</h1>${updateCard()}
    ${same ? '' : `<div class="totals ratebar"><div><b>${live ? rateText(A, B, live.value) : 'Getting the live rate'}</b><span class="soft small">${live ? `Updated ${stampText(live.time)}, ${live.source}` : `Until it arrives, ${PLACE[A].currency} and ${PLACE[B].currency} amounts are side by side, not added together.`}</span></div><button class="link" data-act="rate">Refresh</button></div>`}
    ${card('have', 'What I have', `Banks and cash${list('held') ? `. On hold, not counted: ${list('held')}` : ''}`)}${card('owed', 'What I owe', `Everything still to pay, whatever the due date${late ? `, <span class="bad">${late} overdue</span>` : ''}`)}${card('left', 'What\'s left', 'What I have, less everything I owe')}
    ${other.length ? `<p class="soft small">Not counted, you also owe ${other.join(' and ')}.</p>` : ''}
    ${state.tx.length + state.cards.length + state.bills.length + state.debts.length || t[A].have || t[B].have ? '' : '<p class="soft">Open a country to add your balance, cards and bills whenever you like.</p>'}
    <div class="places">${place(A)}${place(B)}</div>${pinCard()}`;
  },
  analysis: analysisScreen, groups: groupsScreen,
  more() {
    const next = Core.reminders(state).filter((r) => r.amount > 0).slice(0, 5), ok = canNotify();
    const clock = (p) => `<label>${PLACE[p].name}: remind me at<input type="time" data-pref="remindAt" data-place="${p}" value="${state.prefs[p].remindAt}"></label>`;
    const zone = (p) => { const z = ZONES[p], tz = state.prefs[p].tz; return z ? `<label>${PLACE[p].name} time zone<select data-pref="tz" data-place="${p}">${pairs([...Object.entries(z), ...(z[tz] ? [] : [[tz, tz]])], tz)}</select></label>` : ''; };
    const [A, B] = places();
    return `<h1>Settings</h1>
    <section class="card"><h2>${B ? 'Countries' : 'Country'}</h2><p class="soft">${places().map((p) => `${PLACE[p].name}, in ${PLACE[p].currency}`).join('<br>')}</p><button class="btn wide" data-act="countries">${B ? 'Change countries' : 'Change or add a country'}</button></section>
    <section class="card"><h2>Reminders</h2>
      ${ok || apple ? '' : '<p class="bad">Notifications are off on this device.</p><button class="btn main wide" data-act="notify">Turn on notifications</button><p></p>'}
      <p class="soft">${apple ? 'An iPhone web app cannot remind you while it is closed. Your Android phone can, and you can also put the dates in this iPhone\'s calendar below.' : phone ? 'They arrive even when the app is closed or locked, and show the name and date, not the amount. Android may deliver them a few minutes late.' : 'On this device they appear only while the app is open.'}${solo() ? '' : ' Each country uses its own date and time.'}</p>
      ${places().map((p) => clock(p) + zone(p)).join('')}${B && state.prefs[A].tz !== state.prefs[B].tz ? `<p class="soft small">${state.prefs[B].remindAt} ${inPlace(B)} is ${new Date(Core.moment(today(B), state.prefs[B].remindAt, state.prefs[B].tz)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', weekday: 'short', timeZone: state.prefs[A].tz })} ${inPlace(A)}, for ${local(today(B)).toLocaleDateString('en-US', { weekday: 'long' })} there.</p>` : ''}
      ${apple ? '<button class="btn wide" data-act="calendar">Add due dates to my calendar</button><p class="soft small">Adds the next 90 days, with names and dates but no amounts. Calendar entries are not encrypted, and do not change when you pay a bill here.</p>' : ''}</section>
    ${head('Coming up')}${next.length ? `<ul class="list">${next.map((r) => `<li><span class="plain"><span>${esc(say(r)[0])}<br><span class="soft small">${esc(say(r)[1])}</span></span><span class="soft small">${new Date(r.at).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></span></li>`).join('')}</ul>` : empty('Nothing due has a reminder coming up. Choose reminder days on a bill, card or loan and it will show here.')}
    ${securityCard()}${syncCard()}
    <section class="card"><h2>Backup</h2><p class="soft">An encrypted file with all your accounts, cards, bills and loans. Opening it on another device can combine the two.</p>
      <div class="pair"><button class="btn main" data-act="export">Save backup</button><button class="btn" data-act="import">Open backup</button></div></section>
    <section class="card"><h2>Anonymous count</h2><p class="soft">${Count.on ? 'Once a month this device adds 1 to the total of devices using the app. No name, email, amount or ID is sent.' : 'Off. This device is not counted.'}</p><button class="btn wide" data-act="count">${Count.on ? 'Turn off' : 'Turn on'}</button></section>
    <section class="card"><h2>Start over</h2><p class="soft">Removes everything from this device.</p><button class="btn danger" data-act="reset">Erase everything</button></section><p class="soft small">Version 4.7${canUpdate() ? '. New versions arrive by themselves. <button class="link" data-act="update-look">Check now</button>' : ''}${phone ? '. <a href="privacy.html">Privacy policy</a>' : ''}</p>`;
  }
};
const secretField = (label, name, auto) => `<label>${label}<input type="password" name="${name}" autocomplete="${auto}" maxlength="200"></label>`;
const pinField = (label, name) => `<label>${label}<input type="password" class="pin" name="${name}" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="4"></label>`;
const newFields = () => secretField('Create a password', 'password', 'new-password') + secretField('Type it again', 'again', 'new-password') + '<p class="soft small">Use at least 10 characters. Write it down somewhere safe: we cannot look it up or send it to you.</p>';
const form = (id, body, button) => `<form id="${id}" novalidate>${body}<div class="err" role="alert"></div><button class="btn main wide">${button}</button></form>`;
// What shows before the app is open: locked, choosing a password for older data, or first use.
function gate() {
  if (Vault.exists && Pin.on && !usePassword) return `<h1>What's Left is locked</h1>${form('pin-unlock', pinField('Your 4-digit PIN', 'pin'), 'Open')}<p></p>
    ${phone && phone.bioCan() && phone.bioHas() ? '<button class="btn wide" data-act="touch">Use fingerprint</button><p></p>' : ''}<div class="pair"><button class="link" data-act="use-password">Use my password</button><button class="link" data-act="forgot">Reset password</button></div>`;
  if (Vault.exists) return `<h1>What's Left is locked</h1>${form('unlock', secretField('Password', 'password', 'current-password'), 'Unlock')}<p></p>
    ${phone && phone.bioCan() && phone.bioHas() ? '<button class="btn wide" data-act="touch">Use fingerprint</button><p></p>' : ''}<div class="pair">${Pin.on ? '<button class="link" data-act="use-pin">Use my PIN</button>' : ''}<button class="link" data-act="forgot">Forgot password?</button></div>`;
  if (oldData()) return `<h1>Protect your data with a password</h1><p class="soft">Everything you have entered will be encrypted with it.</p>${form('protect', newFields(), 'Protect my data')}`;
  if (step === 'password') return `<h1>Set up your app</h1><p class="soft">${Sync.on ? 'You are signed in to Google. ' : ''}Your password locks the app and encrypts everything you enter. You can change countries later in Settings.</p>${form('start', countryFields(guessPlace()) + newFields(), 'Continue')}
    <p></p><button class="link" data-act="welcome">Back</button>`;
  if (apple && !installed) return `<div class="welcome"><img src="icon-192.png" alt="" width="88" height="88"><h1>What's Left</h1><p class="soft">Add it to your Home Screen first, so it opens like an app and keeps your data.</p>
    <ol class="steps"><li>In Safari, tap the Share button.</li><li>Choose Add to Home Screen, then Add.</li><li>Open What's Left from your Home Screen.</li></ol></div>`;
  return `<div class="welcome"><img src="icon-192.png" alt="" width="88" height="88"><h1>What's Left</h1><p class="soft">Your bank balance, cards, bills and loans in one country or two, and what's left after them.</p>
    <button class="btn main wide" data-act="begin">Get started</button>${Sync.ready ? '<button class="btn wide" data-act="signin">Sign in with Google</button>' : ''}
    <button class="link" data-act="import">I have a backup file</button><p class="soft" id="sync-note" role="status"></p></div>`;
}
const canUpdate = () => !!pc || !!(phone && phone.updateCan && phone.updateCan());
const updateCard = () => updateTo ? `<section class="card"><h2>Version ${esc(updateTo)} is ready</h2><p class="soft">${pc ? 'The app closes and opens again. If you skip this, it updates the next time you open it.' : 'The app closes while it updates. Open it again afterwards. Android may ask you to confirm.'} Your data stays.</p><button class="btn main wide" data-act="update">Update now</button></section>` : '';
// Called by the Android and Windows apps. The iPhone version updates itself through sw.js.
window.appUpdate = (version, error) => {
  if (error) { toast(error); return; }
  if (!version) { toast('You have the latest version'); return; }
  updateTo = version; if (!document.querySelector('dialog[open]') && !document.activeElement.matches('#main input, #main select')) render();
};
function render() {
  document.body.classList.toggle('ready', !!state);
  if (!state) {
    $('#nav').innerHTML = '';
    $('#main').innerHTML = gate() + updateCard();
    return;
  }
  if ((view === 'home' && solo()) || (PLACE[view] && !places().includes(view))) view = root(); // also when another device changed the countries
  $('#nav').innerHTML = '<div class="brand">What\'s Left</div>' + nav().map(([v, l, icon]) =>
    `<button data-act="go" data-v="${v}"${v === view ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${esc(l)}</button>`).join('');
  refreshed = Date.now(); $('#main').innerHTML = (screens[view] || placeScreen)(); drawCharts();
  const on = $('.seg.roll [aria-pressed=true]'); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.clientWidth / 2 + on.offsetWidth / 2;
}
function go(v) { if (v === 'analysis' && PLACE[view]) look = { ...look, place: view, cat: '' }; view = v; sub = 'overview'; groupOn = ''; cardOn = ''; if (v === 'groups') Groups.all(); find = ''; ym = null; render(); scrollTo(0, 0); $('#main').focus({ preventScroll: true }); }

function toast(text, undo) {
  clearTimeout(toastTimer);
  const el = $('#toast'); el.textContent = text;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = undo; el.append(b); }
  toastTimer = setTimeout(() => { el.textContent = ''; }, undo ? 8000 : 4000);
}

/* ---------- reminders ---------- */
function say(r) {
  const when = r.days < 0 ? 'was due yesterday' : r.days === 0 ? 'due today' : r.days === 1 ? 'due tomorrow' : `due in ${r.days} days`;
  // A card whose next statement is not entered yet has no amount.
  if (!r.amount) return [`${r.name}: payment date ${r.days === 0 ? 'today' : r.days === 1 ? 'tomorrow' : `in ${r.days} days`}`, `${PLACE[r.place].name}, ${nice(r.due, r.place)}. Enter the new bill if it has arrived.`];
  return [`${r.name}: ${when}`, `${PLACE[r.place].name}, ${nice(r.due, r.place)}`];
}
const canNotify = () => phone ? phone.canNotify() : pc ? true : 'Notification' in window && Notification.permission === 'granted';
function askNotify() {
  if (phone) phone.askNotify();
  else if ('Notification' in window) Notification.requestPermission().then(() => render());
  else toast('This browser cannot show notifications.');
}
// Android keeps its own list and alarms. Elsewhere the list stays in memory, so it still works while locked.
let queue = null;
function schedule() {
  const last = Math.max(+localStorage.getItem(CHECKED) || Date.now(), Date.now() - 2 * 864e5); // catch up on 2 missed days
  const list = Core.reminders(state, phone ? Date.now() : last).map((r) => { const [title, text] = say(r); return { at: r.at, title, text }; });
  if (phone) phone.setReminders(JSON.stringify(list)); else queue = list;
}
function tick() {
  if (phone || !queue) return;
  const now = Date.now(), due = queue.filter((r) => r.at <= now); queue = queue.filter((r) => r.at > now);
  if (canNotify()) due.slice(0, 8).forEach(({ title, text }) => {
    if (pc) pc.postMessage(JSON.stringify({ title, text })); else try { new Notification(title, { body: text }); } catch (e) { /* phone browsers do not allow this */ }
  });
  localStorage.setItem(CHECKED, now);
}

/* ---------- market rate between the two countries ---------- */
const RATE = 'whats-left-rate', fair = (x) => { x = Number(x); if (!(x > 1e-7 && x < 1e7)) throw new Error('odd rate'); return x; };
// Two currencies side by side, like USDINR. Empty when there is nothing to convert.
const pairOf = () => { const [A, B] = places().map((p) => PLACE[p].currency); return B && A !== B ? A + B : ''; };
let rate = null, asked = 0, askedPair = '';
try { rate = JSON.parse(localStorage.getItem(RATE)); if (rate) { fair(rate.value); rate.pair = rate.pair || 'USDINR'; } } catch (e) { rate = null; }
// The rate for the countries in use now: how much of the second currency one unit of the first buys.
const rateNow = () => { const [A, B] = places(); return !B ? null : PLACE[A].currency === PLACE[B].currency ? { value: 1 } : rate && rate.pair === pairOf() ? rate : null; };
// Said the way round that reads best: 1 USD = 95 rupees, not 1 INR = 0.0105 dollars.
function rateText(A, B, value) {
  const [one, other, v] = value < 1 ? [B, A, 1 / value] : [A, B, value];
  return `1 ${PLACE[one].currency} = ${new Intl.NumberFormat(style(other), { style: 'currency', currency: PLACE[other].currency, currencyDisplay: signStyle(), minimumFractionDigits: 2, maximumFractionDigits: v < 10 ? 4 : 2 }).format(v)}`;
}
async function getRate(now) {
  if (!state || document.hidden) return;
  const pair = pairOf(), from = pair.slice(0, 3), to = pair.slice(3); if (!pair || (!now && pair === askedPair && Date.now() - asked < 3e5)) return;
  asked = Date.now(); askedPair = pair;
  const get = async (url) => { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000); try { const r = await fetch(url, { signal: stop.signal, credentials: 'omit', cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
  let got = null;
  try { got = { pair, value: fair((await get('https://api.coinbase.com/v2/exchange-rates?currency=' + from)).data.rates[to]), time: Date.now(), source: 'Coinbase live rate' }; }
  catch (e) {
    try { const d = await get('https://open.er-api.com/v6/latest/' + from); got = { pair, value: fair(d.rates[to]), time: d.time_last_update_unix * 1000, source: 'ExchangeRate-API daily rate' }; } catch (_) { /* offline: keep the last one */ }
  }
  if (!state || pair !== pairOf()) return; // the countries were changed meanwhile
  if (got && (!rate || rate.pair !== pair || got.time > rate.time)) { rate = got; localStorage.setItem(RATE, JSON.stringify(rate)); }
  if (now) toast(got ? 'Rate updated' : 'No connection. Showing the last rate.');
  if (state && view === 'home' && !$('#sheet').open) render();
}

/* ---------- forms ---------- */
function sheet(title, body, save, button = 'Save', extra = '') {
  formSave = save;
  $('#sheet').innerHTML = `<form novalidate><div class="head"><h2 id="sheet-title">${esc(title)}</h2><button type="button" class="link" data-act="close">Cancel</button></div>${body}<div class="err" role="alert"></div><button class="btn main wide">${button}</button>${extra}</form>`;
  if (!$('#sheet').open) $('#sheet').showModal();
  $('#sheet').scrollTop = 0;
  const first = $('#sheet input:not([type=checkbox])'); if (first) { first.focus(); if (first.value && first.type === 'text') first.select(); }
}
const closeSheet = () => { if ($('#sheet').open) $('#sheet').close(); };
/* Asks before anything is added or deleted. Resolves to true only when the person says yes. */
function ask(title, rows, yes, danger, note = '') {
  const el = $('#ask');
  el.innerHTML = `<h2 id="ask-title">${esc(title)}</h2>${rows.length ? `<ul class="rows">${rows.filter((x) => x[1]).map(([k, v]) => `<li><span class="soft">${esc(k)}</span><b>${esc(v)}</b></li>`).join('')}</ul>` : ''}${note ? `<p class="soft">${esc(note)}</p>` : ''}<div class="pair"><button type="button" class="btn" data-act="ask" data-v="">Go back</button><button type="button" class="btn ${danger ? 'danger' : 'main'}" data-act="ask" data-v="yes">${esc(yes)}</button></div>`;
  answered(false); el.showModal();
  return new Promise((done) => { answered = done; });
}
// The buttons answer at once; the close event covers Escape, the back button and locking.
let answered = () => {};
function answer(yes) { const done = answered; answered = () => {}; if ($('#ask').open) $('#ask').close(); done(yes); }
$('#ask').addEventListener('close', () => { if (!$('#ask').open) answer(false); });
const sure = (title, rows, yes, run) => Object.assign(run, { ask: [title, rows, yes] });
const text = (label, name, v = '', ph = '', max = 60) => `<label>${label}<input type="text" name="${name}" maxlength="${max}" autocomplete="off" placeholder="${ph}" value="${esc(v)}"></label>`;
const amountField = (label, v = '', name = 'amount', big = true) => `<label>${label}<input type="text"${big ? ' class="money"' : ''} name="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(v)}"></label>`;
const dateField = (label, v, max, name = 'date') => `<label>${label}<input type="date" name="${name}" value="${v}"${max ? ` max="${max}"` : ''}></label>`;
const select = (label, name, opts) => `<label>${label}<select name="${name}">${opts}</select></label>`;
const check = (label, name, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}>${label}</label>`;
const remindField = (on) => `<fieldset class="chips"><legend>Remind me before the due date</legend><div>${Core.REMIND.map((n) => `<label><input type="checkbox" name="remind" value="${n}"${on.includes(n) ? ' checked' : ''}><span>${n ? n + (n > 1 ? ' days' : ' day') : 'Same day'}</span></label>`).join('')}</div></fieldset>`;
const del = (act, id, label = 'Delete') => `<p></p><button type="button" class="btn danger wide" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
// Picks an account, or a card where that makes sense. The one used last for the same thing comes first.
const OTHER = 'b:' + Core.OTHER;
const srcField = (label, name, place, sel, cards, other) => {
  const banks = state.banks.filter((b) => b.place === place).map((b) => ['b:' + b.id, `${b.name} (${money(Core.free(state, b), place)} available)`]), known = [...banks, ...(cards ? state.cards.filter((c) => c.place === place).map((c) => ['c:' + c.id, c.name]) : []), ...(other ? [[OTHER, 'Other']] : [])];
  if (sel && !known.some((k) => k[0] === sel)) known.push([sel, 'Deleted account or card']);
  return select(label, name, pairs(known, sel));
};
const srcOf = (t) => Core.onCard(t) ? 'c:' + t.cardId : 'b:' + Core.bankOf(t);
const lastSrc = (place, type) => { const t = newest(state.tx.filter((x) => x.place === place && x.type === type && (type === 'expense' || !x.cardId) && srcOf(x) !== OTHER))[0], src = t && srcOf(t); return src && get(src[0] === 'c' ? 'cards' : 'banks', src.slice(2)) ? src : 'b:' + Core.main(place); };
const readSrc = (v) => v[0] === 'c' ? { cardId: v.slice(2) } : { bankId: v.slice(2) };
const srcName = (v) => v === OTHER ? 'Other' : (get(v[0] === 'c' ? 'cards' : 'banks', v.slice(2)) || { name: 'Deleted account or card' }).name;
/* Where a payment comes from, with a tick to use two methods. Each then shows its own amount, and typing one fills in the other.
   `payTotal` reads the open form: [the whole amount or null, the charge on top, which the first method pays]. */
let payTotal = () => [null, 0];
const typedTotal = (form) => [Core.parseAmount(form.amount.value || ''), 0];
const payFrom = (label, place, sel, cards) => {
  const part = (n, name) => `<label class="part"${n === 1 ? ' hidden' : ''}>Amount<input type="text" name="${name}" inputmode="decimal" autocomplete="off" placeholder="0"></label>`;
  return `<div class="from"><div>${srcField(label, 'src', place, sel, cards, true)}${part(1, 'part1')}</div><div class="second" hidden>${srcField('And', 'src2', place, sel === OTHER ? 'b:' + Core.main(place) : OTHER, cards, true)}${part(2, 'part2')}</div>${check('Use two methods', 'two', false)}</div>`;
};
function fillParts(form, by) {
  const f = form.elements, [total, fee] = payTotal(form), rest = (v) => { const n = Core.parseAmount(v); return n === null || total === null || n > total ? '' : plain(total - n); };
  if (by === f.two) { form.querySelector('.from .part').hidden = form.querySelector('.second').hidden = !f.two.checked; form.dataset.typed = ''; }
  if (!f.two.checked) return;
  if (by === f.part1 || by === f.part2) form.dataset.typed = by.name;
  if (form.dataset.typed === 'part2') { f.part1.value = rest(f.part2.value); return; }
  // Until an amount is typed, the first method gives all it has and the second the rest.
  if (!form.dataset.typed) { const b = f.src.value[0] === 'b' && get('banks', f.src.value.slice(2)), n = b ? Core.free(state, b) - fee : 0; f.part1.value = total && n > 0 && n < total ? plain(n) : ''; }
  f.part2.value = rest(f.part1.value);
  if (by === f.two && !f.part1.value) f.part1.focus();
}
// One or two of [method, amount], adding up to the whole amount.
function readFrom(d, amount, place) {
  if (!d.two) return [[d.src, amount]];
  if (d.src === d.src2) throw new Error('Choose two different methods');
  const list = [[d.src, Core.parseAmount(d.part1)], [d.src2, Core.parseAmount(d.part2)]];
  if (!list[0][1] || !list[1][1] || list[0][1] + list[1][1] !== amount) throw new Error(`Enter both amounts. Together they must be ${money(amount, place)}.`);
  return list;
}
const fromRows = (from, label, place) => from.length > 1 ? from.map(([v, n], i) => [i ? 'And' : label, `${srcName(v)}, ${money(n, place)}`]) : [[label, srcName(from[0][0])]];
const splitPay = (t, from) => { if (t && from[1]) Core.payRest(state, t, from[1][1], readSrc(from[1][0])); return t; };
// Said after a spend or income, so it is clear where the money moved.
const movedNote = (t) => { if (Core.onCard(t)) return `Saved under ${srcName(srcOf(t))}. Its bill stays the same.`; const b = get('banks', Core.bankOf(t)); return b ? `Saved. ${b.name}: ${money(Core.free(state, b), b.place)} available` : 'Saved'; };
// A category list with a last choice for typing your own. Own ones used before are offered again.
const OWN = '+own';
function categoryField(label, list, used, sel) {
  return `<label>${label}<select name="category" data-own>${options([...list, ...[...new Set(used)].filter((c) => !list.includes(c)).sort()], sel)}<option value="${OWN}">Type my own…</option></select></label><label class="own" hidden>Your own name for it<input type="text" name="own" maxlength="40" autocomplete="off"></label>`;
}
function readCategory(d, list) {
  if (d.category !== OWN) return d.category;
  const own = (d.own || '').trim().replace(/\s+/g, ' '); if (!own) throw new Error('Type a name for the category');
  return list.find((c) => c.toLowerCase() === own.toLowerCase()) || own;
}
const usedCategories = (place, type) => type === 'bill' ? state.bills.filter((b) => b.place === place).map((b) => b.category) : state.tx.filter((t) => t.place === place && t.type === type && !t.billId).map((t) => t.category);
function readAmount(v, any) {
  const n = Core.parseAmount(v || '', any === 'negative');
  if (n === null || (!any && n === 0)) throw new Error('Enter an amount, like 1250 or 1250.50');
  return n;
}
function readDate(v, place, past) {
  if (!Core.isDate(v)) throw new Error('Choose a date');
  if (past && v > today(place)) throw new Error('This date is in the future. Add it once it happens, or add it as a bill.');
  return v;
}
const update = (list, id, v) => Object.assign(Core.byId(state, list, id), v);
function saved(remind) { if (remind.length && phone && !canNotify()) askNotify(); }

const TITLES = { expense: 'spend', income: 'income', have: 'money I already have' };
function txForm(type, t, from) {
  if (type === 'move') { moveForm(t); return; }
  const p = t ? t.place : country(), fixed = type === 'out' || type === 'in', plain2 = fixed || type === 'have', list = type === 'income' ? INCOME : EXPENSE, used = usedCategories(p, type);
  const label = type === 'expense' ? 'Paid from' : type === 'out' ? 'Paid from' : 'Goes into';
  const parts = t ? Core.partsOf(state, t.id) : [], other = parts.find((x) => x.id !== t.id), whole = parts.reduce((n, x) => n + x.amount, 0), pay = type === 'expense' && !t;
  payTotal = typedTotal;
  sheet(fixed ? t.category : `${t ? 'Edit' : 'Add'} ${TITLES[type]}`,
    (other ? `<p class="soft">Part of ${money(whole, p)} paid with two methods. The other ${money(other.amount, p)}: ${esc(srcName(srcOf(other)))}.</p>` : '') +
    (type === 'have' ? '<p class="soft">Adds to what is available. It is not counted as income.</p>' : '') + amountField(`Amount (${PLACE[p].currency})`, t ? plain(t.amount) : '') +
    (plain2 ? '' : categoryField('Category', list, used, t ? t.category : from && type === 'income' ? 'Refund' : '')) + (t && t.holdId ? '' : pay ? payFrom(label, p, from || lastSrc(p, type), true) : srcField(label, 'src', p, t ? srcOf(t) : from || lastSrc(p, type), type === 'expense' || type === 'income', type === 'expense' || fixed)) +
    (fixed ? '' : text('Note (optional)', 'note', t ? t.note : '', '', 80)) + dateField('Date', t ? t.date : today(p), today(p)),
    (d) => {
      const v = { amount: readAmount(d.amount), date: readDate(d.date, p, true), ...(!fixed && { category: type === 'have' ? 'Already had' : readCategory(d, [...list, ...used]), note: d.note.trim() }) };
      const hold = t && t.holdId && get('holds', t.holdId); if (hold && v.amount > Core.holdLeft(state, hold) + t.amount) throw new Error('That is more than was on hold');
      const paid = pay ? readFrom(d, v.amount, p) : [[d.src, v.amount]];
      let x; const run = () => commit(() => {
        x = t ? update('tx', t.id, v) : { id: Core.newId(), place: p, type, ...v };
        if (d.src) { delete x.bankId; if (!fixed) delete x.cardId; Object.assign(x, readSrc(d.src)); }
        if (!t) splitPay(state.tx[state.tx.push(x) - 1], paid);
      }, () => movedNote(x), true);
      return t ? run : sure(`Add this ${TITLES[type]}?`, [['Amount', money(v.amount, p)], ['Category', type !== 'have' && v.category], ...fromRows(paid, label, p), ['Note', v.note], ['Date', nice(v.date, p)]], 'Add', run);
    }, 'Save', t ? del('del-tx', t.id) : '');
}
function moveForm(t) {
  const p = t ? t.place : country(), from = t ? 'b:' + Core.bankOf(t) : 'b:' + Core.main(p), to = t ? 'b:' + t.toId : 'b:' + Core.cash(p);
  sheet(t ? 'Edit move' : 'Move money', '<p class="soft">Between your own accounts, like taking out cash. Not a spend or income.</p>' + amountField(`Amount (${PLACE[p].currency})`, t ? plain(t.amount) : '') + srcField('From', 'src', p, from) + srcField('To', 'dst', p, to) + text('Note (optional)', 'note', t ? t.note : '', '', 80) + dateField('Date', t ? t.date : today(p), today(p)),
    (d) => {
      if (d.src === d.dst) throw new Error('Choose two different accounts');
      const v = { amount: readAmount(d.amount), date: readDate(d.date, p, true), category: 'Moved', note: d.note.trim(), bankId: d.src.slice(2), toId: d.dst.slice(2) };
      const run = () => commit(() => { if (t) update('tx', t.id, v); else state.tx.push({ id: Core.newId(), place: p, type: 'move', ...v }); }, t ? 'Saved' : 'Moved', true);
      return t ? run : sure('Move this money?', [['Amount', money(v.amount, p)], ['From', srcName(d.src)], ['To', srcName(d.dst)], ['Date', nice(v.date, p)]], 'Move', run);
    }, 'Save', t ? del('del-tx', t.id) : '');
}
function bankForm(b) {
  const p = b ? b.place : country(), h = b ? Core.heldIn(state, b.id) : 0, own = b && ![Core.main(p), Core.cash(p)].includes(b.id);
  sheet(b ? 'Edit account' : `Add ${PLACE[p].short} account`, text('Account name', 'name', b ? b.name : '', { IN: 'SBI savings', US: 'Chase checking' }[p] || 'Savings account') + (b ? '' : select('Kind', 'kind', pairs([['bank', 'Bank account'], ['cash', 'Cash']]))) +
    amountField(`${b ? 'Real balance' : 'Balance now'} (${PLACE[p].currency})`, b ? plain(Core.balance(state, b)) : '') + `<p class="soft small">${h ? `Includes the ${money(h, p)} on hold here. ` : ''}Setting a balance does not count as income or spending.</p>`,
    (d) => {
      const name = d.name.trim(); if (!name) throw new Error('Enter an account name');
      const n = d.amount.trim() ? readAmount(d.amount, 'negative') : 0;
      const run = () => commit(() => { if (b) { update('banks', b.id, { name }); Core.setBalance(state, b.id, n); } else state.banks.push({ id: Core.newId(), place: p, name, kind: d.kind, opening: n }); }, b ? 'Saved' : 'Account added', true);
      return b ? run : sure('Add this account?', [['Name', name], ['Kind', d.kind === 'cash' ? 'Cash' : 'Bank account'], ['Balance', money(n, p)]], 'Add', run);
    }, 'Save', own ? del('del-bank', b.id, 'Delete account') : '');
}
const HOLDS = { someone: 'Keeping for someone', minimum: 'Minimum balance', other: 'Other hold' };
function holdForm(h) {
  const p = h ? h.place : country(), left = h ? Core.holdLeft(state, h) : 0, given = h ? h.amount - left : 0;
  sheet(h ? 'Edit hold' : 'Put money on hold', '<p class="soft">The money stays in the account, but no total counts it.</p>' + select('Why', 'kind', pairs(Object.entries(HOLDS), h && h.kind)) + text('Name', 'name', h ? h.name : '', 'Ravi, or Minimum balance') + amountField(`Amount on hold (${PLACE[p].currency})`, h ? plain(left) : '') + srcField('Which account?', 'src', p, h ? 'b:' + h.bankId : 'b:' + Core.main(p)) + text('Note (optional)', 'note', h ? h.note : '', '', 80),
    (d) => {
      const a = readAmount(d.amount), bank = get('banks', d.src.slice(2)); if (!bank) throw new Error('Choose an account');
      const room = Core.free(state, bank) + (h && h.bankId === bank.id ? Math.max(0, left) : 0);
      if (a > room) throw new Error(`${bank.name} has ${money(Math.max(0, room), p)} available. Correct its balance first if that is not right.`);
      const v = { kind: d.kind, name: d.name.trim() || HOLDS[d.kind], amount: a + given, bankId: bank.id, note: d.note.trim() };
      const run = () => commit(() => { if (h) update('holds', h.id, v); else state.holds.push({ id: Core.newId(), place: p, ...v }); }, h ? 'Saved' : 'On hold', true);
      return h ? run : sure('Put this on hold?', [['Amount', money(a, p)], ['For', v.name], ['Account', bank.name], ['Available after', money(room - a, p)]], 'Hold', run);
    }, 'Save', h ? del('del-hold', h.id, left > 0 ? 'Release: the money is mine to use' : 'Delete') : '');
}
function giveForm(h) {
  const left = Core.holdLeft(state, h);
  sheet(`Give to ${h.name}`, record + amountField('Amount', plain(left)) + dateField('Date', today(h.place), today(h.place)), (d) => {
    const a = readAmount(d.amount), on = readDate(d.date, h.place, true); if (a > left) throw new Error(`Only ${money(left, h.place)} is on hold`);
    return sure('Record this?', [['Given to', h.name], ['Amount', money(a, h.place)], ['From', accountName(h.bankId)], ['Date', nice(on, h.place)]], 'Record', () => commit(() => Core.giveHold(state, h.id, a, on), 'Recorded', true));
  }, 'Record');
}
function budgetForm() {
  const p = country(), b = state.prefs[p].budget;
  sheet(`${PLACE[p].short} monthly budget`, '<p class="soft">The most you want to spend in a month. Leave it empty for no budget.</p>' + amountField(`Budget (${PLACE[p].currency})`, b ? plain(b) : ''),
    (d) => { const n = d.amount.trim() ? readAmount(d.amount, 'zero') : 0; return () => commit(() => { state.prefs[p].budget = n; }, 'Saved', true); });
}
function billForm(b) {
  const p = b ? b.place : country();
  sheet(b ? 'Edit bill' : `Add ${PLACE[p].short} bill`,
    text('Bill name', 'name', b ? b.name : '', 'Electricity') + amountField(`Amount (${PLACE[p].currency})`, b ? plain(b.amount) : '') +
    categoryField('Type', BILLS, usedCategories(p, 'bill'), b && b.category) + dateField('Next due date', b ? b.due : today(p)) + select('Repeats', 'repeat', pairs(Object.entries(REPEAT), b && b.repeat)) + remindField(b ? b.remind : [10, 3, 0]),
    (d) => {
      const due = readDate(d.date), category = readCategory(d, [...BILLS, ...usedCategories(p, 'bill')]), v = { name: d.name.trim() || category, category, amount: readAmount(d.amount), due, repeat: d.repeat, anchor: b && b.due === due ? b.anchor : +due.slice(8), remind: d.remind };
      const run = () => { commit(() => { if (b) update('bills', b.id, v); else state.bills.push({ id: Core.newId(), place: p, paid: false, ...v }); }, b ? 'Saved' : 'Bill added', true); saved(d.remind); };
      return b ? run : sure('Add this bill?', [['Name', v.name], ['Amount', money(v.amount, p)], ['Due', nice(due, p)], ['Repeats', REPEAT[v.repeat]]], 'Add', run);
    }, 'Save', b ? del('del-bill', b.id, 'Delete bill') : '');
}
function cardForm(c) {
  const p = c ? c.place : country(), owed = c ? Core.cardOwed(state, c) : 0, left = c ? Core.cardNow(state, c) : 0;
  sheet(c ? 'Edit credit card' : `Add ${PLACE[p].short} credit card`,
    text('Card name', 'name', c ? c.name : '', { IN: 'HDFC', US: 'Chase' }[p] || 'Visa') + amountField(`Bill to pay now (${PLACE[p].currency})`, c ? plain(left) : '') +
    dateField('Payment due date', c ? c.due : today(p)) + amountField('Spent since that bill, not billed yet (optional)', c ? plain(owed - left) : '', 'since', false) + amountField('Total credit limit (optional)', c && c.limit ? plain(c.limit) : '', 'limit', false) + remindField(c ? c.remind : [10, 3, 0]),
    (d) => {
      const name = d.name.trim(); if (!name) throw new Error('Enter a card name');
      const bill = d.amount.trim() ? readAmount(d.amount, 'zero') : 0, since = d.since.trim() ? readAmount(d.since, 'negative') : 0, due = readDate(d.date), limit = d.limit.trim() ? readAmount(d.limit, 'zero') : 0;
      const v = { name, limit, remind: d.remind };
      const run = () => { commit(() => {
        const x = c ? update('cards', c.id, v) : { id: Core.newId(), place: p, opening: 0, current: 0, due, anchor: +due.slice(8), ...v };
        if (!c) state.cards.push(x);
        Core.setCardBill(state, x.id, bill, due); x.opening += bill + since - Core.cardOwed(state, x);
      }, c ? 'Saved' : 'Card added', true); saved(d.remind); };
      return c ? run : sure('Add this card?', [['Card', name], ['Bill to pay', money(bill, p)], ['Due date', nice(due, p)], ['Not billed yet', since && money(since, p)], ['Total limit', limit ? money(limit, p) : 'Not set'], ['Available limit', limit ? money(limit - bill - since, p) : '']], 'Add', run);
    }, 'Save', c ? del('del-card', c.id, 'Delete card') : '');
}
function cardBillForm(c) {
  const left = Core.cardNow(state, c), paid = left > 0 ? Core.paidOn(state, c, c.due) : 0;
  sheet(`New bill for ${c.name}`, `<p class="soft">Use the amount and due date on your new statement. It replaces ${left > 0 ? `the ${money(left, c.place)} still to pay` : 'the last bill'}.${paid ? ' If you already paid part of this bill, enter only what is left.' : ''}</p>` + amountField(`Bill to pay (${PLACE[c.place].currency})`) + dateField('Payment due date', c.due),
    (d) => { const a = readAmount(d.amount), due = readDate(d.date); return sure('Save this bill?', [['Card', c.name], ['Bill to pay', money(a, c.place)], ['Due date', nice(due, c.place)]], 'Save', () => commit(() => Core.setCardBill(state, c.id, a, due), `${c.name} bill saved`, true)); });
}
function debtForm(dir, x) {
  const owe = dir === 'owe', p = x ? x.place : country();
  sheet(x ? 'Edit' : owe ? 'I borrowed' : 'I lent',
    text(owe ? 'Who do you owe?' : 'Who owes you?', 'person', x ? x.person : '') + 
    amountField(`Full amount (${PLACE[x ? x.place : country()].currency})`, x ? plain(x.amount) : '') + (x ? '' : check(owe ? 'Add this money to my account' : 'Take this money out of my account', 'bank', false) + srcField('Which account?', 'src', p, 'b:' + Core.main(p))) +
    dateField('Due date (optional)', x ? x.due : '') + text('Note (optional)', 'note', x ? x.note : '', '', 80) + remindField(x ? x.remind : [10, 3, 0]),
    (d) => {
      const person = d.person.trim(); if (!person) throw new Error('Enter a name');
      const v = { dir, person, note: d.note.trim(), amount: readAmount(d.amount), due: d.date ? readDate(d.date) : '', remind: d.remind };
      const run = () => { commit(() => { if (x) update('debts', x.id, v); else Core.addDebt(state, { place: p, date: today(p), ...v }, !!d.bank, readSrc(d.src)); }, 'Saved', true); if (v.due) saved(d.remind); };
      return x ? run : sure(owe ? 'Add what you borrowed?' : 'Add what you lent?', [[owe ? 'You owe' : 'Owes you', person], ['Amount', money(v.amount, p)], ['Due', v.due ? nice(v.due, p) : 'No due date'], [owe ? 'Added to' : 'Taken from', d.bank && srcName(d.src)]], 'Add', run);
    }, 'Save', x ? del('del-debt', x.id) : '');
}
function joinForm() {
  sheet('Password from your other device', '<p class="soft">Google Drive already has your data. Enter the password you use on your other device. This device will use the same one from now on.</p>' + secretField('Password', 'password', 'current-password'),
    async (d) => { const had = !!state; await Sync.join(d.password); Pin.forget(); if (phone) phone.bioForget(); return () => toast(had ? 'Combined with your other device' : 'Your data is here'); }, 'Open my data', '<p></p><button type="button" class="link" data-act="google-reset">I forgot it. Reset with Google</button>');
}
function passwordForm() {
  sheet('Change password', secretField('Current password', 'old', 'current-password') + secretField('New password', 'password', 'new-password') + secretField('Type it again', 'again', 'new-password') + '<p class="soft small">Your other synced devices switch to the new password after they next sync.</p>',
    async (d) => { newPassword(d.password, d.again); await Vault.change(d.old, d.password); await save(); return () => { toast('Password changed'); Sync.soon(0); }; }, 'Change password');
}
// Sets a new password for someone who already proved it is them with their PIN or fingerprint.
async function applyReset(d) {
  newPassword(d.password, d.again);
  if (!state) { let key; try { key = await Pin.open(d.pin); } catch (e) { if (e.code === 'gone') setTimeout(() => { closeSheet(); render(); toast(e.message); }); throw e; } await unlockWith(key); }
  else if (!resetting && !await Vault.isSecret(await Pin.open(d.pin))) throw new Error('That PIN does not open this data. Use your password.');
  await Vault.reset(d.password); await save(); resetting = false;
  return () => { toast('Your password was changed'); Sync.soon(0); };
}
function resetForm() {
  sheet('Reset password', (resetting ? '<p class="soft">Your fingerprint was accepted.</p>' : pinField('Your 4-digit PIN', 'pin')) + newFields() + '<p class="soft small">Your other synced devices switch to the new password after they next sync.</p>', applyReset, 'Set new password');
}
const touchOn = () => !!phone && phone.bioCan() && phone.bioHas();
function resetBy(way) {
  if (way === 'google') googleReset(); else if (way === 'none') eraseForm();
  else if (way === 'pin') { resetting = false; resetForm(); } else { resetting = true; phone.bioUnlock(); }
}
const startReset = () => resetBy(Pin.on ? 'pin' : 'touch');
// Always asks for a new Google sign-in, so the one already saved on a lost phone is not enough.
function googleReset() {
  closeSheet(); if (state) return;
  if (Sync.fresh) { askedGoogle = true; findSpare(); return; }
  askedGoogle = true; sessionStorage.setItem(RESET, '1'); Sync.signIn(); toast('Sign in to Google, then come back here.');
}
async function findSpare() {
  toast('Checking your Google account');
  try {
    const s = await Sync.findSpare(); if (state) return;
    if (Vault.exists && !await Vault.fits(s.key)) { Sync.signOut(); throw new Error('That Google account belongs to different data than this device. Try again with the account you sync with.'); }
    spare = s; used = Date.now(); $('#toast').textContent = '';
    sheet('Set a new password', '<p class="soft">Google confirmed it is you.</p>' + newFields() + '<p class="soft small">Your other synced devices switch to the new password after they next sync.</p>', async (d) => {
      newPassword(d.password, d.again); if (!spare) throw new Error('This took too long. Start again.');
      const s = spare;
      if (Vault.exists) opened(await Vault.unlockRaw(s.key)); else { s.adopt(); Pin.forget(); window.appApply(s.state); }
      await Vault.reset(d.password); await save(); spare = null; Sync.done();
      return () => { toast('Your password was changed'); Sync.soon(0); };
    }, 'Set new password');
  } catch (e) { if (!state) sheet('Reset with Google', `<p>${esc(e.message)}</p>`, () => () => {}, 'OK'); }
  finally { askedGoogle = false; }
}
// Called by sync.js after every sign-in. True means a password reset is taking over.
window.appSignedIn = (ok) => {
  if (!askedGoogle) return false;
  sessionStorage.removeItem(RESET); if (ok && !state) { findSpare(); return true; }
  askedGoogle = false; if (!ok) toast(Sync.status().error); return false;
};
async function googleSwitch() {
  const on = !Sync.spare;
  if (Sync.stale) { toast('Tap Reconnect under Sync my devices first.'); return; }
  if (on && !await ask('Turn on Google reset?', [], 'Turn on', false, 'If you forget your password, signing in to your Google account will let you set a new one. For this, a spare key is kept in the hidden app folder of your Google Drive. Anyone who can get into your Google account, or use your unlocked phone where it is signed in, could then open your data here. Turn on 2-step verification for your Google account first.')) return;
  if (!on && !await ask('Turn off Google reset?', [], 'Turn off', true, 'The spare key is deleted from your Google Drive. If you forget your password, only your PIN or fingerprint can reset it.')) return;
  if (!state) return;
  try { await Sync.setSpare(on); toast(on ? 'Google reset is on' : 'Google reset is off'); } catch (e) { toast(e.message); }
  if (state && view === 'more') render();
}
function forgotForm() {
  const ways = [Pin.on && ['pin', 'My 4-digit PIN'], touchOn() && ['touch', 'My fingerprint'], Sync.ready && ['google', 'My Google account, if I turned that on']].filter(Boolean);
  if (ways.length) sheet('Reset password', select('How do you want to show it is you?', 'way', pairs([...ways, ['none', 'None of these']])), (d) => () => resetBy(d.way), 'Continue'); else eraseForm();
}
const eraseForm = () => sheet('Forgot your password?', '<p>Without the password, a PIN, a fingerprint or Google reset, nobody can open this data. If another device still opens and syncs with Google, set a PIN there in Settings and choose Reset password. Then erase this device, sign in to Google again and use the new password: your data comes back.</p><p>Erasing removes the data from this device only. If you never synced or saved a backup, it is gone.</p>', () => sure('Erase this device?', [], 'Erase', erase), 'Erase this device');
function pinForm() {
  sheet(Pin.on ? 'Change PIN' : 'Set a 4-digit PIN', '<p class="soft">It opens the app on this device only. After 5 wrong tries it is removed and your password is needed, so keep the password safe.</p>' + (Pin.on ? pinField('Current PIN', 'old') : secretField('Your password', 'old', 'current-password')) + pinField('New PIN', 'pin') + pinField('Type it again', 'again'),
    async (d) => {
      Pin.check(d.pin, d.again);
      if (!Pin.on) await Vault.openWith(d.old); else if (!await Vault.isSecret(await Pin.open(d.old))) throw new Error('That PIN is not right.');
      await Pin.set(d.pin); return () => { render(); toast('Your PIN is set'); };
    }, 'Save PIN', Pin.on ? del('del-pin', '', 'Remove PIN') : '');
}
const record = '<p class="soft">This only records it. No money is sent.</p>';
function payBillForm(b) {
  payTotal = typedTotal;
  sheet(`Pay ${b.name}`, record + amountField('Amount paid', plain(b.amount)) + payFrom('Paid from', b.place, lastSrc(b.place, 'expense'), true) + dateField('Paid on', today(b.place), today(b.place)),
    (d) => { const a = readAmount(d.amount), on = readDate(d.date, b.place, true), from = readFrom(d, a, b.place); return sure('Mark as paid?', [['Bill', b.name], ['Amount', money(a, b.place)], ...fromRows(from, 'Paid from', b.place), ['Paid on', nice(on, b.place)]], 'Mark as paid', () => commit(() => splitPay(Core.payBill(state, b.id, a, on, readSrc(d.src)), from), `${b.name} marked as paid`, true)); }, 'Mark as paid');
}
// A choice that shows one more field when its last option is picked.
const more = (label, name, list, field) => `<label>${label}<select name="${name}" data-more="${list[list.length - 1][0]}">${pairs(list)}</select></label><div data-extra="${name}"${list.length > 1 ? ' hidden' : ''}>${field}</div>`;
function payCardForm(c) {
  const p = c.place, left = Core.cardNow(state, c), all = Core.cardOwed(state, c);
  const how = [...(left > 0 ? [['full', `Full bill, ${money(left, p)}`]] : []), ...(all > left ? [['all', `Everything on the card, ${money(all, p)}`]] : []), ['part', left > 0 ? 'Part of it' : 'Another amount']];
  const fees = [['0', 'No charge'], ...[150, 500].filter((n) => n % 100 === 0 || cents(p)).map((n) => [String(n), money(n, p)]), ['own', 'Another amount']];
  payTotal = (f) => [f.how.value === 'full' ? left : f.how.value === 'all' ? all : typedTotal(f)[0], f.fee.value === 'own' ? Core.parseAmount(f.charge.value) || 0 : +f.fee.value];
  sheet(`Pay ${c.name}`, record + `<p>${left > 0 ? `Bill to pay: ${money(left, p)}. ${dueText(c.due, p)}. If you pay part, the rest stays due.` : 'There is no bill now. A payment lowers what you owe on the card.'}</p>` + more('How much are you paying?', 'how', how, amountField(`Amount paid (${PLACE[p].currency})`)) +
    payFrom('Paid from', p, 'b:' + Core.main(p)) + more('Charge for this payment', 'fee', fees, amountField(`Charge (${PLACE[p].currency})`, '', 'charge', false)) + dateField('Paid on', today(p), today(p)),
    (d) => {
      const a = d.how === 'full' ? left : d.how === 'all' ? all : readAmount(d.amount), fee = d.fee === 'own' ? readAmount(d.charge) : +d.fee, on = readDate(d.date, p, true), rest = Math.max(0, left - a), from = readFrom(d, a, p);
      return sure('Record this payment?', [['Card', c.name], ['Paid to the card', money(a, p)], ['Charge', fee && money(fee, p)], ...from.map(([v, n], i) => [`From ${srcName(v)}`, money(n + (i ? 0 : fee), p)]), ['Paid on', nice(on, p)], ['Left on this bill', left > 0 && (rest ? money(rest, p) : 'Nothing')]], 'Record',
        () => commit(() => splitPay(Core.payCard(state, c.id, a, on, readSrc(d.src), fee), from), left > 0 ? (rest ? `Recorded. ${money(rest, p)} left on this bill` : `${c.name} bill paid`) : `${c.name} payment recorded`, true));
    }, 'Record payment');
}
function payDebtForm(x) {
  const left = Core.debtLeft(state, x), owe = x.dir === 'owe';
  payTotal = typedTotal;
  sheet(owe ? `Pay ${x.person}` : `Got back from ${x.person}`, record + amountField('Amount', plain(left)) + payFrom(owe ? 'Paid from' : 'Goes into', x.place, 'b:' + Core.main(x.place)) + dateField('Date', today(x.place), today(x.place)),
    (d) => { const a = readAmount(d.amount), on = readDate(d.date, x.place, true); if (a > left) throw new Error(`Only ${money(left, x.place)} is left`); const from = readFrom(d, a, x.place); return sure('Record this?', [[owe ? 'Paid to' : 'Got back from', x.person], ['Amount', money(a, x.place)], ...fromRows(from, owe ? 'Paid from' : 'Goes into', x.place), ['Date', nice(on, x.place)]], 'Record', () => commit(() => splitPay(Core.payDebt(state, x.id, a, on, readSrc(d.src)), from), 'Recorded', true)); }, 'Record');
}

/* ---------- backup ---------- */
async function exportBackup() {
  const name = `whats-left-${today()}.json`, body = await Vault.seal(state);
  await giveFile(name, body, 'application/json');
}
async function giveFile(name, body, type) {
  if (phone || pc) { const b = typeof body === 'string' ? new TextEncoder().encode(body) : body; let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); if (phone) phone.saveFile(name, type, btoa(s)); else pc.postMessage(JSON.stringify({ kind: 'save', name, data: btoa(s) })); return; }
  const file = new File([body], name, { type });
  if (apple && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('Saved to your downloads');
}
// One calendar entry per reminder. "Was due" ones are left out, because the bill may be paid by then.
async function exportCalendar() {
  const list = Core.reminders(state).filter((r) => r.days >= 0 && r.at < Date.now() + 90 * 864e5);
  if (!list.length) { toast('No reminders in the next 90 days.'); return; }
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), safe = (t) => t.replace(/[\\;,]/g, '\\$&').replace(/[\r\n]+/g, ' ');
  // Calendar files allow 75 bytes a line; longer ones continue on the next line after a space.
  const fold = (line) => { const out = ['']; let n = 0; for (const c of line) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(' '); n = 1; } out[out.length - 1] += c; n += b; } return out.join('\r\n'); };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Whats Left//EN', ...list.flatMap((r) => {
    const [title, more] = say(r);
    return ['BEGIN:VEVENT', `UID:${r.key.replace(/\|/g, '-')}@whatsleft`, `DTSTAMP:${utc(Date.now())}`, `DTSTART:${utc(r.at)}`, `DTEND:${utc(r.at + 9e5)}`, `SUMMARY:${safe(title)}`, `DESCRIPTION:${safe(more)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe(title)}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT'];
  }), 'END:VCALENDAR'];
  await giveFile('whats-left-due-dates.ics', lines.map(fold).join('\r\n') + '\r\n', 'text/calendar');
}
let incoming = null;
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const body = await f.text();
  if (!Vault.isSealed(body)) { // made before backups were encrypted
    let old; try { old = Core.clean(JSON.parse(body)); } catch (_) { toast('That file is not a What\'s Left backup. Nothing was changed.'); return; }
    if (state) useBackup(old); else { localStorage.setItem(KEY, JSON.stringify(old)); render(); }
    return;
  }
  try { const r = await Vault.read(body); useBackup(r.state); }
  catch (err) {
    if (err.code !== 'password') { toast('That backup could not be read. Nothing was changed.'); return; }
    sheet('Open backup', secretField('Password used when it was saved', 'password', 'current-password'), async (d) => {
      const r = await Vault.read(body, d.password);
      return () => { if (state) useBackup(r.state); else { r.adopt(); Pin.forget(); window.appApply(r.state); toast('Backup opened'); } };
    }, 'Open');
  }
});
function useBackup(s) {
  incoming = s;
  sheet('Open backup', '<p>Combine keeps everything from both. Where the same item was changed on both, the newest change wins.</p>', () => () => {
    // Applied as is: combining is not a new edit, so the original change times must stay.
    window.appApply(Core.merge(state, incoming)); incoming = null; Sync.soon(); toast('Combined with this device');
  }, 'Combine with this device', del('replace', '', 'Replace what is on this device'));
}

/* ---------- events ---------- */
const get = (list, id) => Core.byId(state, list, id);
const NAMES = { bills: 'bill', cards: 'card', debts: 'loan', banks: 'account', holds: 'hold' };
const remove = (list, message, note = '') => async (_, id) => { const x = get(list, id); if (!x || !await ask(`Delete this ${NAMES[list]}?`, [['Name', x.name || x.person], ['Amount', x.amount ? money(x.amount, x.place) : '']], 'Delete', true, note) || !state) return; closeSheet(); commit(() => { state[list] = state[list].filter((x) => x.id !== id); }, message, true); };
async function erase() {
  if (Sync.on) Sync.signOut();
  state = null; queue = null; view = 'home'; groupOn = ''; Groups.wipe(); await Vault.erase();
  [KEY, CHECKED, 'whats-left-tries'].forEach((k) => localStorage.removeItem(k)); localStorage.removeItem(NOPIN); Pin.forget();
  if (phone) { phone.setReminders('[]'); phone.bioForget(); }
  render(); toast('Everything was erased');
}
const actions = {
  ...groupActions,
  go, close: closeSheet, ask: (v) => answer(v === 'yes'), notify: askNotify, rate: () => getRate(true), join: joinForm, lock, password: passwordForm, touch: () => phone.bioUnlock(),
  finger: async () => { if (phone.bioHas()) { phone.bioForget(); render(); } else phone.bioSave(await Vault.secret()); },
  count: () => { const y = scrollY; Count.set(!Count.on); Count.send(kind); render(); scrollTo(0, y); toast(Count.on ? 'Anonymous count is on' : 'Anonymous count is off'); },
  countries: countriesForm, begin: () => { step = 'password'; render(); $('#main select').focus(); }, welcome: () => { step = 'welcome'; render(); },
  forgot: forgotForm, update: async () => { if (state) await Vault.saved().catch(() => {}); if (pc) pc.postMessage(JSON.stringify({ kind: 'update' })); else if (phone) phone.updateNow(); }, 'update-look': () => { toast('Checking'); if (pc) pc.postMessage(JSON.stringify({ kind: 'look' })); else phone.updateLook(); },
  'google-reset': googleReset, 'google-switch': googleSwitch, 'reset-password': startReset, pin: pinForm, 'no-pin': () => { localStorage.setItem(NOPIN, '1'); render(); toast('You can set one later in Settings'); },
  'use-password': () => { usePassword = true; render(); $('#main input').focus(); }, 'use-pin': () => { usePassword = false; render(); $('#main input').focus(); },
  'del-pin': async () => { if (!await ask('Remove your PIN?', [], 'Remove', true, 'You will need your full password to open the app here.')) return; Pin.forget(); closeSheet(); render(); toast('PIN removed'); },
  'add-bank': () => bankForm(), 'edit-bank': (_, id) => bankForm(get('banks', id)), 'add-hold': () => holdForm(), 'edit-hold': (_, id) => holdForm(get('holds', id)), 'give-hold': (_, id) => giveForm(get('holds', id)), move: () => moveForm(), budget: budgetForm,
  soon: (v) => { soonOnly = !!v; render(); }, 'look-place': (v) => { look = { ...look, place: v, cat: '' }; render(); }, 'look-span': (v) => { look.span = v; render(); }, 'look-cat': (v) => { const y = scrollY; look.cat = look.cat === v ? '' : v; render(); scrollTo(0, y); },
  refresh: () => { render(); if (Sync.on) Sync.run(); getRate(true); }, report: (v) => saveReport(v),
  'del-bank': async (_, id) => { const b = get('banks', id); if (!await ask('Delete this account?', [['Name', b.name], ['Balance', money(Core.balance(state, b), b.place)]], 'Delete', true, 'Its balance and any money on hold in it leave your totals. Past activity is kept.') || !state) return; closeSheet(); commit(() => { state.banks = state.banks.filter((x) => x.id !== id); state.holds = state.holds.filter((h) => h.bankId !== id); }, 'Account deleted', true); },
  'del-hold': async (_, id) => { const h = get('holds', id), left = Core.holdLeft(state, h); if (!await ask(left > 0 ? 'Release this hold?' : 'Delete this?', [['Name', h.name], ['Amount', money(left > 0 ? left : h.amount, h.place)]], left > 0 ? 'Release' : 'Delete', left <= 0, left > 0 ? 'The money counts as available again.' : '') || !state) return; closeSheet(); commit(() => { state.holds = state.holds.filter((x) => x.id !== id); }, left > 0 ? 'Released' : 'Deleted', true); },
  signin: () => { Sync.signIn(); toast('Finish signing in in your browser, then come back here.'); }, signout: () => Sync.signOut(), reconnect: () => Sync.reconnect(), calendar: exportCalendar, sync: () => { document.activeElement.blur(); Sync.run(); toast('Syncing'); }, sub: (v) => { sub = v; cardOn = ''; render(); scrollTo(0, 0); },
  add: (v) => txForm(v), 'add-bill': () => billForm(), 'add-card': () => cardForm(), 'add-debt': (v) => debtForm(v),
  'edit-tx': (_, id) => { const t = get('tx', id); txForm(t.type, t); }, 'edit-bill': (_, id) => billForm(get('bills', id)),
  'open-card': (_, id) => { sub = 'cards'; cardOn = id; render(); scrollTo(0, 0); }, 'card-bill': (_, id) => cardBillForm(get('cards', id)), 'card-add': (v, id) => txForm(v, null, 'c:' + id),
  'edit-card': (_, id) => cardForm(get('cards', id)), 'edit-debt': (_, id) => { const x = get('debts', id); debtForm(x.dir, x); },
  'pay-bill': (_, id) => payBillForm(get('bills', id)), 'pay-card': (_, id) => payCardForm(get('cards', id)), 'pay-debt': (_, id) => payDebtForm(get('debts', id)),
  'del-tx': async (_, id) => { const t = get('tx', id); if (!t || !await ask('Delete this?', [['What', t.note || t.category], ['Amount', money(Core.partsOf(state, id).reduce((n, x) => n + x.amount, 0), t.place)], ['Date', nice(t.date, t.place)]], 'Delete', true, Core.partsOf(state, id).length > 1 ? 'This was paid with two methods. Both parts are deleted.' : '') || !state) return; closeSheet(); let again; commit(() => { again = Core.deleteTx(state, id); }, () => again ? 'Deleted. It is due again.' : 'Deleted', true); },
  'del-bill': remove('bills', 'Bill deleted. Past payments are kept.'), 'del-card': remove('cards', 'Card deleted. Past spends and payments are kept.'), 'del-debt': remove('debts', 'Deleted. Past payments are kept.'),
  replace: async () => { if (!await ask('Replace everything here?', [], 'Replace', true, 'What is on this device now is swapped for the backup.') || !state) return; closeSheet(); commit(() => { const { gone, groups } = state; state = incoming; state.gone = { ...gone, ...state.gone }; state.groups = [...groups, ...state.groups.filter((g) => !groups.some((x) => x.id === g.id) && !(g.id in gone))]; }, 'Replaced with the backup', true); go(root()); getRate(); Groups.all(); },
  horizon: (v) => commit(() => { state.prefs[country()].horizon = v; }), filter: (v) => { filter = v; render(); },
  month: (v) => { ym = Core.addMonths(ym + '-01', +v).slice(0, 7); render(); },
  export: exportBackup, import: () => $('#file').click(),
  reset: () => sheet('Erase everything?', '<p>All accounts, cards, bills and loans will be removed from this device. Save a backup first if you may want them again.' + (Sync.on ? ' This device also signs out of Google. The copy in Google Drive and your other devices stays.' : '') + (state.groups.length ? ` Your ${state.groups.length > 1 ? 'groups' : 'group'} will stay for the other people. To open ${state.groups.length > 1 ? 'them' : 'it'} again you need your synced data, a backup or a new invite.` : '') + '</p>', () => sure('Erase everything?', [], 'Erase', erase), 'Erase everything')
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b.dataset.v, b.dataset.id);
  else if (e.target === $('#sheet') && e.clientY < $('#sheet').getBoundingClientRect().top) closeSheet();
});
document.addEventListener('change', (e) => {
  if (e.target.form && e.target.form.querySelector('.from') && e.target.type !== 'text') fillParts(e.target.form, e.target);
  if (e.target.matches('[data-own]')) { const own = e.target.form.querySelector('.own'); own.hidden = e.target.value !== OWN; if (!own.hidden) own.querySelector('input').focus(); return; }
  if (e.target.matches('[data-more]')) { const x = e.target.form.querySelector(`[data-extra="${e.target.name}"]`); x.hidden = e.target.value !== e.target.dataset.more; if (!x.hidden) x.querySelector('input').focus(); return; }
  const { pref, place } = e.target.dataset; if (!pref || !e.target.value) return;
  commit(() => { state.prefs[place][pref] = e.target.value; }, 'Saved', true);
});
document.addEventListener('input', (e) => {
  if (e.target.type === 'text' && e.target.form && e.target.form.querySelector('.from')) fillParts(e.target.form, e.target);
  if (e.target.matches('[data-find]')) { find = e.target.value; $('#found').innerHTML = found(); }
  if (e.target.matches('#pin-unlock .pin') && e.target.value.length === 4) e.target.form.requestSubmit();
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, fd = new FormData(form), d = Object.fromEntries(fd), button = form.querySelector('.btn.main');
  if (button.disabled) return;
  d.remind = fd.getAll('remind').map(Number); button.disabled = true;
  try {
    if (form.id === 'unlock') { await unlock(d.password); return; }
    if (form.id === 'pin-unlock') {
      try { await unlockWith(await Pin.open(d.pin)); } catch (err) { if (!Pin.on) { render(); $('#main .err').textContent = err.message; return; } form.reset(); form.querySelector('input').focus(); throw err; }
      return;
    }
    if (form.id === 'protect') {
      const s = oldData(); newPassword(d.password, d.again); await Vault.create(d.password); await Vault.save(s);
      localStorage.removeItem(KEY); opened(s); toast('Your data is now protected'); return;
    }
    if (form.id === 'start') {
      const list = readCountries(d); newPassword(d.password, d.again); await Vault.create(d.password); Pin.forget();
      state = Core.blank(list); state.places.at = Date.now(); setZone(list);
      await save(); step = 'welcome'; opened(state); scrollTo(0, 0); return;
    }
    const apply = await formSave(d); if (!form.isConnected) return;
    if (apply.ask && (!await ask(...apply.ask) || !form.isConnected)) return;
    closeSheet(); await apply();
  } catch (err) { const box = form.querySelector('.err'); box.textContent = err.message; box.scrollIntoView({ block: 'nearest' }); }
  finally { button.disabled = false; }
});
// Android back button: close a form, then go to the first screen, then leave the app.
window.appBack = () => { if (!state && step === 'password' && !Vault.exists && !$('#sheet').open) { actions.welcome(); return true; } if ($('#ask').open) { answer(false); return true; } if ($('#sheet').open) { closeSheet(); return true; } if (state && view === 'groups' && groupOn) { actions.group('', ''); return true; } if (state && PLACE[view] && sub === 'cards' && cardOn) { actions['open-card']('', ''); return true; } if (state && (view !== root() || sub !== 'overview')) { if (sub !== 'overview' && PLACE[view]) actions.sub('overview'); else go(root()); return true; } return false; };
window.appSaved = (ok) => toast(ok ? 'File saved' : 'The file was not saved');
window.appNotify = () => { if (state && !$('#sheet').open) render(); };

window.appBio = async (m) => {
  if (m.action === 'save') { toast(m.ok ? 'Fingerprint unlock is on' : 'Fingerprint unlock was not turned on'); if (state && !$('#sheet').open) render(); return; }
  if (resetting) {
    const ok = m.ok && (state ? await Vault.isSecret(m.secret) : await unlockWith(m.secret).then(() => true, () => false));
    if (ok) { resetting = true; resetForm(); } else { resetting = false; if (m.error) toast(m.error); }
    return;
  }
  if (!m.ok || state) { if (!state && m.error) toast(m.error); if (!state) render(); return; }
  try { opened(await Vault.unlockRaw(m.secret)); } catch (e) { phone.bioForget(); render(); toast('Use your password this time.'); }
};

// A new day can start in each country while the app is open.
const days = () => places().map((p) => today(p)).join();
let shown = '', used = Date.now(), hiddenAt = 0;
function newDay() { if (!state || $('#sheet').open) return; const d = days(); if (d !== shown) { shown = d; Core.settle(state); render(); schedule(); } }
['pointerdown', 'keydown', 'wheel'].forEach((k) => document.addEventListener(k, () => { used = Date.now(); }, { passive: true }));
function guard() { const now = Date.now(); if (spare && now - used > 3e5) { spare = null; if (!state) closeSheet(); } if (now - used > 3e5 || (hiddenAt && now - hiddenAt > 6e4)) lock(); }
const offerTouch = () => { if (!state && Vault.exists && phone && phone.bioCan() && phone.bioHas()) phone.bioUnlock(); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const was = !!state; guard(); hiddenAt = 0; if (was && !state) offerTouch(); if (!state && Vault.exists) Sync.wake();
  newDay(); tick(); getRate();
});
setInterval(() => { guard(); newDay(); tick(); getRate(); }, 15000);

render();
// Back from Google on the iPhone version, in the middle of a password reset.
if (sessionStorage.getItem(RESET)) { sessionStorage.removeItem(RESET); if (Sync.fresh) { askedGoogle = true; findSpare(); } else if (Sync.status().error) toast(Sync.status().error); } else offerTouch();
const web = /^http/.test(location.protocol) && !pc;
if ('serviceWorker' in navigator && web) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist && web) navigator.storage.persist().catch(() => {});
