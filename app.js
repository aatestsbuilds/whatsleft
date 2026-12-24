'use strict';
const KEY = 'whats-left-v1', CHECKED = 'whats-left-checked';
const PLACE = Core.PLACES;
const EXPENSE = ['Food', 'Groceries', 'Transport', 'Shopping', 'Health', 'Fun', 'Family', 'Bills', 'Other'];
const INCOME = ['Salary', 'Business', 'Freelance', 'Gift', 'Refund', 'Other income'];
const BILLS = ['Electricity', 'Water', 'Gas', 'Internet', 'Phone', 'Rent', 'Loan / EMI', 'Insurance', 'Subscription', 'School fees', 'Other bill'];
const REPEAT = { monthly: 'Every month', quarterly: 'Every 3 months', yearly: 'Every year', weekly: 'Every week', once: 'One time' };
const ZONES = { 'America/New_York': 'Eastern', 'America/Chicago': 'Central', 'America/Denver': 'Mountain', 'America/Phoenix': 'Arizona', 'America/Los_Angeles': 'Pacific', 'America/Anchorage': 'Alaska', 'Pacific/Honolulu': 'Hawaii' };
const NAV = [['home', 'Home'], ['US', 'US'], ['IN', 'India'], ['more', 'Settings']];
const ICONS = {
  US: '<text x="12" y="16.5">$</text>', IN: '<text x="12" y="16.5">₹</text>',
  home: '<path d="M3 11l9-7 9 7v9H3zM10 20v-6h4v6"/>', more: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4"/>'
};
const $ = (q) => document.querySelector(q);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const phone = window.AndroidApp || null, pc = window.chrome && window.chrome.webview || null;

// iPads say they are Macs, but Macs have no touch screen.
const apple = !phone && !pc && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let state = null, view = 'home', step = 'welcome', sub = 'overview', filter = 'all', ym = null, toastTimer, formSave = null;
const country = () => view === 'IN' ? 'IN' : 'US';

/* ---------- storage and lock ---------- */
// Data saved before the password was added. It is encrypted and removed as soon as a password is chosen.
function oldData() { try { const t = localStorage.getItem(KEY); return t ? Core.clean(JSON.parse(t)) : null; } catch (e) { return null; } }
const save = () => Vault.save(state).catch(() => toast('Could not save the last change. This device may be out of storage.'));
function opened(s) { state = Core.settle(s); shown = today('US') + today('IN'); used = Date.now(); render(); schedule(); tick(); getRate(); Sync.soon(0); }
function lock() {
  if (!state || !Vault.exists) return;
  closeSheet(); $('#sheet').innerHTML = ''; formSave = null; incoming = null;
  clearTimeout(toastTimer); $('#toast').textContent = '';
  state = null; Vault.lock(); view = 'home'; sub = 'overview'; render();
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
  if (fresh) { view = 'home'; opened(state); } else { Core.settle(state); render(); schedule(); }
};
window.appSync = () => { if (!state) { const el = $('#sync-note'); if (el) el.textContent = Sync.status().error || (Sync.on ? 'Signed in. Looking for your data.' : ''); if (el && Sync.on && !Sync.needs && Sync.status().last) { step = 'password'; render(); } if (Sync.needs && !Vault.exists && !$('#sheet').open) joinForm(); } else if (view === 'more' && !$('#sheet').open && !$('#main').contains(document.activeElement)) render(); };

/* ---------- formatting ---------- */
const money = (minor, place = country()) => new Intl.NumberFormat(place === 'IN' ? 'en-IN' : 'en-US',
  { style: 'currency', currency: PLACE[place].currency, minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100);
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
const row = (act, id, name, small, amount, o = {}) => `<li><button class="open" data-act="${act}" data-id="${esc(id)}"><span class="name"><span>${esc(name)}</span><span class="small ${o.bad ? 'bad' : 'soft'}">${esc(small)}</span></span><span class="amt ${o.plus ? 'in' : ''}">${amount}</span></button>${o.pay ? `<button class="btn" data-act="${o.pay}" data-id="${esc(id)}" aria-label="${o.label || 'Pay'} ${esc(name)}">${o.label || 'Pay'}</button>` : ''}</li>`;
const txRow = (t) => {
  const card = t.cardId && t.type === 'expense' && Core.byId(state, 'cards', t.cardId), plus = t.type === 'income' || t.type === 'in';
  return row('edit-tx', t.id, t.note || t.category, [t.note && t.note !== t.category && t.category, card && `on ${card.name}`, nice(t.date)].filter(Boolean).join(', '), (plus ? '+' : '−') + money(t.amount), { plus });
};
const KIND = { bill: ['edit-bill', 'pay-bill'], card: ['edit-card', 'pay-card'], debt: ['edit-debt', 'pay-debt'] };
const dueRow = (i) => row(KIND[i.kind][0], i.ref.id, i.name, dueText(i.due), money(i.amount), { bad: i.overdue, pay: i.first && KIND[i.kind][1] });
const cardRow = (c) => {
  const o = Core.cardOwed(state, c), late = o > 0 && c.due < today();
  return row('edit-card', c.id, c.name, (o > 0 ? dueText(c.due) : `Nothing due, next date ${nice(c.due)}`) + (c.limit ? `, ${money(c.limit - o)} left of ${money(c.limit)}` : ''), money(o), { bad: late, pay: o > 0 && 'pay-card' });
};

/* ---------- screens ---------- */
const addButtons = '<div class="pair actions"><button class="btn main" data-act="add" data-v="expense">Add spend</button><button class="btn" data-act="add" data-v="income">Add income</button></div>';
const head = (title, act, label) => `<div class="head"><h2>${title}</h2>${act ? `<button class="link" data-act="${act}">${label}</button>` : ''}</div>`;
const parts = {
  overview() {
    const s = Core.summary(state, country()), short = s.left < 0;
    const line = (v, label, amount) => `<button class="line flat" data-act="sub" data-v="${v}"><span>${label}</span><b>− ${money(amount)}</b></button>`;
    return `<div class="sum">
      <button class="line" data-act="have"><span>Bank balance<br><span class="link small">${s.have || mine('tx').length ? 'Correct this' : 'Add your balance'}</span></span><b>${money(s.have)}</b></button>
      ${line('cards', 'Credit cards due', s.cards)}${line('bills', 'Bills due', s.bills)}
      ${s.debts ? `<button class="line flat" data-act="sub" data-v="owed"><span>Owed to people</span><b>− ${money(s.debts)}</b></button>` : ''}
      <div class="result">${seg('horizon', [['30', 'Next 30 days'], ['month', 'This month']], state.prefs[country()].horizon)}
        <div class="${short ? 'bad' : 'soft'}">${short ? 'Short by' : 'What\'s left'}, after everything due up to ${nice(s.until)}</div>
        <div class="big ${short ? 'bad' : ''}">${money(Math.abs(s.left))}</div>${s.later ? `<div class="soft small">Not counted: ${money(s.later)} in loans due later.</div>` : ''}</div></div>
    ${addButtons}${head('To pay')}
    ${s.items.length ? `<ul class="list">${s.items.map(dueRow).join('')}</ul>` : empty(`Nothing due up to ${nice(s.until)}.`)}
    ${head('Recent')}${mine('tx').length ? `<ul class="list">${newest(mine('tx')).slice(0, 5).map(txRow).join('')}</ul>` : empty('Your spends and income will show here.')}`;
  },
  cards() {
    const list = mine('cards').sort((a, b) => a.due < b.due ? -1 : 1), total = list.reduce((n, c) => n + Core.cardOwed(state, c), 0);
    return `${list.length ? `<div class="totals"><span class="soft small">Owed on all cards</span><b>${money(total)}</b></div><ul class="list">${list.map(cardRow).join('')}</ul>` : empty('Add each credit card with what you owe on it and its due date.')}
    <button class="btn main wide" data-act="add-card">Add credit card</button>`;
  },
  bills() {
    const all = mine('bills'), open = all.filter((b) => !b.paid).sort((a, b) => a.due < b.due ? -1 : 1), paid = all.filter((b) => b.paid);
    return `${open.length ? `<ul class="list">${open.map((b) => dueRow({ kind: 'bill', ref: b, name: b.name, due: b.due, amount: b.amount, overdue: b.due < today(), first: true })).join('')}</ul>` : empty('Add rent, electricity, phone and other bills with their due dates.')}
    <button class="btn main wide" data-act="add-bill">Add bill</button>
    ${paid.length ? head('Paid one-time bills') + `<ul class="list">${paid.map((b) => `<li><span class="plain"><span>${esc(b.name)}</span><span class="soft">${money(b.amount)}</span></span><button class="link" data-act="del-bill" data-id="${esc(b.id)}" aria-label="Remove ${esc(b.name)}">Remove</button></li>`).join('')}</ul>` : ''}`;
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
    const m = Core.month(state, country(), ym), list = newest(m.tx).filter((t) => filter === 'all' || t.type === filter);
    return `<div class="monthbar"><button data-act="month" data-v="-1" aria-label="Previous month">‹</button><h2>${monthName(ym)}</h2><button data-act="month" data-v="1" aria-label="Next month"${ym >= cur ? ' disabled' : ''}>›</button></div>
    <div class="totals pair"><div><span class="soft small">Income</span><b>${money(m.income)}</b></div><div><span class="soft small">Spent, cards included</span><b>${money(m.spent)}</b></div></div>
    ${seg('filter', [['all', 'All'], ['expense', 'Spends'], ['income', 'Income']], filter)}
    ${list.length ? `<ul class="list">${list.map(txRow).join('')}</ul>` : empty('Nothing recorded here.')}${addButtons}
    ${m.categories.length ? head('Where it went') + `<ul class="list">${m.categories.map(([c, a]) => `<li><span class="plain"><span>${esc(c)}</span><span><b>${money(a)}</b> <span class="soft small">${Math.round(a / m.spent * 100)}%</span></span></span></li>`).join('')}</ul>` : ''}`;
  }
};
function placeScreen() {
  const p = country(), day = local(today()).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  return `<h1>${PLACE[p].name}</h1><p class="when soft small">${day}${p === 'IN' ? ' in India' : ''}</p>
    ${seg('sub', [['overview', 'Overview'], ['cards', 'Cards'], ['bills', 'Bills'], ['owed', 'Owed'], ['activity', 'Activity']], sub)}${parts[sub]()}`;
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
  return `<section class="card"><h2>Security</h2><p class="soft">Everything is encrypted with your password. The app locks after 5 minutes without use, or 1 minute in the background.</p>
    <div class="pair"><button class="btn main" data-act="lock">Lock now</button><button class="btn" data-act="password">Change password</button></div>
    ${finger ? `<p></p><button class="btn wide" data-act="finger">${phone.bioHas() ? 'Turn off fingerprint unlock' : 'Unlock with fingerprint'}</button>` : ''}</section>`;
}
const stampText = (ms) => new Date(ms).toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const screens = {
  home() {
    const t = Core.totals(state, rate && rate.value), minus = (n, p) => (n < 0 ? '−' : '') + money(Math.abs(n), p);
    const card = (k, label, note) => {
      const v = t.all && t.all[k], bad = k === 'left' && (v ? v.usd < 0 : t.US.left < 0 || t.IN.left < 0);
      return `<section class="card total ${k === 'left' ? 'end' : ''}"><h2>${label}</h2>${note ? `<p class="soft small">${note}</p>` : ''}
        <div class="two ${bad ? 'bad' : ''}"><b>${minus(v ? v.usd : t.US[k], 'US')}</b><b>${minus(v ? v.inr : t.IN[k], 'IN')}</b></div>
        ${v ? '<p class="soft small">The same total, in dollars and in rupees</p>' : ''}</section>`;
    };
    const place = (p) => `<button class="card place" data-act="go" data-v="${p}"><span class="top"><strong>${PLACE[p].name}</strong><span class="link">Open</span></span>
      <span><span class="soft">Have</span><b>${minus(t[p].have, p)}</b></span><span><span class="soft">Owe</span><b>${minus(t[p].owed, p)}</b></span><span><span class="soft">Left</span><b class="${t[p].left < 0 ? 'bad' : ''}">${minus(t[p].left, p)}</b></span></button>`;
    const late = t.US.overdue + t.IN.overdue;
    return `<h1>Home</h1>
    <div class="totals ratebar"><div><b>${rate ? `1 USD = ${money(Math.round(rate.value * 100), 'IN')}` : 'Getting the live rate'}</b><span class="soft small">${rate ? `Updated ${stampText(rate.time)}, ${rate.source}` : 'Until it arrives, US and India amounts are side by side, not added together.'}</span></div><button class="link" data-act="rate">Refresh</button></div>
    ${card('have', 'What I have')}${card('owed', 'What I owe', `Cards, bills and loans due in the next 30 days${late ? `, <span class="bad">${late} overdue</span>` : ''}`)}${card('left', 'What\'s left')}
    ${t.US.later || t.IN.later ? `<p class="soft small">Not counted, loans due later: ${[['US', t.US.later], ['IN', t.IN.later]].filter((x) => x[1]).map(([p, n]) => money(n, p)).join(' and ')}.</p>` : ''}
    ${state.tx.length + state.cards.length + state.bills.length + state.debts.length || t.US.have || t.IN.have ? '' : '<p class="soft">Open a country to add your balance, cards and bills whenever you like.</p>'}
    <div class="places">${place('US')}${place('IN')}</div>`;
  },
  US: placeScreen, IN: placeScreen,
  more() {
    const next = Core.reminders(state, Date.now(), 5), ok = canNotify();
    const clock = (p) => `<label>${PLACE[p].name}: remind me at<input type="time" data-pref="remindAt" data-place="${p}" value="${state.prefs[p].remindAt}"></label>`;
    return `<h1>Settings</h1>
    <section class="card"><h2>Reminders</h2>
      ${ok || apple ? '' : '<p class="bad">Notifications are off on this device.</p><button class="btn main wide" data-act="notify">Turn on notifications</button><p></p>'}
      <p class="soft">${apple ? 'An iPhone web app cannot remind you while it is closed. Your Android phone can, and you can also put the dates in this iPhone\'s calendar below.' : phone ? 'They arrive even when the app is closed or locked, and show the name and date, not the amount. Android may deliver them a few minutes late.' : 'On this device they appear only while the app is open.'} Each country uses its own date and time.</p>
      ${clock('US')}<label>US time zone<select data-pref="tz" data-place="US">${pairs([...Object.entries(ZONES), ...(ZONES[state.prefs.US.tz] ? [] : [[state.prefs.US.tz, state.prefs.US.tz]])], state.prefs.US.tz)}</select></label>
      ${clock('IN')}<p class="soft small">That is ${new Date(Core.moment(today('IN'), state.prefs.IN.remindAt, state.prefs.IN.tz)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', weekday: 'short', timeZone: state.prefs.US.tz })} where you are in the US, for ${local(today('IN')).toLocaleDateString('en-US', { weekday: 'long' })} in India.</p>
      ${apple ? '<button class="btn wide" data-act="calendar">Add due dates to my calendar</button><p class="soft small">Adds the next 90 days, with names and dates but no amounts. Calendar entries are not encrypted, and do not change when you pay a bill here.</p>' : ''}</section>
    ${head('Coming up')}${next.length ? `<ul class="list">${next.map((r) => `<li><span class="plain"><span>${esc(say(r)[0])}<br><span class="soft small">${esc(say(r)[1])}</span></span><span class="soft small">${new Date(r.at).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></span></li>`).join('')}</ul>` : empty('Choose reminder days on a bill, card or loan and they will show here.')}
    ${securityCard()}${syncCard()}
    <section class="card"><h2>Backup</h2><p class="soft">An encrypted file with both countries, cards, bills and loans. Opening it on another device can combine the two.</p>
      <div class="pair"><button class="btn main" data-act="export">Save backup</button><button class="btn" data-act="import">Open backup</button></div></section>
    <section class="card"><h2>Start over</h2><p class="soft">Removes everything from this device.</p><button class="btn danger" data-act="reset">Erase everything</button></section>`;
  }
};
const secretField = (label, name, auto) => `<label>${label}<input type="password" name="${name}" autocomplete="${auto}" maxlength="200"></label>`;
const newFields = () => secretField('Create a password', 'password', 'new-password') + secretField('Type it again', 'again', 'new-password') + '<p class="soft small">Use at least 10 characters. If you forget it, nobody can recover your data, so write it down somewhere safe.</p>';
const form = (id, body, button) => `<form id="${id}" novalidate>${body}<div class="err" role="alert"></div><button class="btn main wide">${button}</button></form>`;
// What shows before the app is open: locked, choosing a password for older data, or first use.
function gate() {
  if (Vault.exists) return `<h1>What's Left is locked</h1>${form('unlock', secretField('Password', 'password', 'current-password'), 'Unlock')}<p></p>
    ${phone && phone.bioCan() && phone.bioHas() ? '<button class="btn wide" data-act="touch">Use fingerprint</button><p></p>' : ''}<button class="link" data-act="forgot">I forgot my password</button>`;
  if (oldData()) return `<h1>Protect your data with a password</h1><p class="soft">Everything you have entered will be encrypted with it.</p>${form('protect', newFields(), 'Protect my data')}`;
  if (step === 'password') return `<h1>Create your password</h1><p class="soft">${Sync.on ? 'You are signed in to Google. ' : ''}It locks the app and encrypts everything you enter.</p>${form('start', newFields(), 'Continue')}
    <p></p><button class="link" data-act="welcome">Back</button>`;
  if (apple && !installed) return `<div class="welcome"><img src="icon-192.png" alt="" width="88" height="88"><h1>What's Left</h1><p class="soft">Add it to your Home Screen first, so it opens like an app and keeps your data.</p>
    <ol class="steps"><li>In Safari, tap the Share button.</li><li>Choose Add to Home Screen, then Add.</li><li>Open What's Left from your Home Screen.</li></ol></div>`;
  return `<div class="welcome"><img src="icon-192.png" alt="" width="88" height="88"><h1>What's Left</h1><p class="soft">Your bank balance, cards, bills and loans in the US and India, and what's left after them.</p>
    <button class="btn main wide" data-act="begin">Get started</button>${Sync.ready ? '<button class="btn wide" data-act="signin">Sign in with Google</button>' : ''}
    <button class="link" data-act="import">I have a backup file</button><p class="soft" id="sync-note" role="status"></p></div>`;
}
function render() {
  document.body.classList.toggle('ready', !!state);
  if (!state) {
    $('#nav').innerHTML = '';
    $('#main').innerHTML = gate();
    return;
  }
  $('#nav').innerHTML = '<div class="brand">What\'s Left</div>' + NAV.map(([v, l]) =>
    `<button data-act="go" data-v="${v}"${v === view ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[v]}</svg>${l}</button>`).join('');
  $('#main').innerHTML = screens[view]();
}
function go(v) { view = v; sub = 'overview'; ym = null; render(); scrollTo(0, 0); $('#main').focus({ preventScroll: true }); }

function toast(text, undo) {
  clearTimeout(toastTimer);
  const el = $('#toast'); el.textContent = text;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = undo; el.append(b); }
  toastTimer = setTimeout(() => { el.textContent = ''; }, undo ? 8000 : 4000);
}

/* ---------- reminders ---------- */
function say(r) {
  const when = r.days < 0 ? 'was due yesterday' : r.days === 0 ? 'due today' : r.days === 1 ? 'due tomorrow' : `due in ${r.days} days`;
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

/* ---------- dollar to rupee market rate ---------- */
const RATE = 'whats-left-rate', fair = (x) => { x = Number(x); if (!(x > 20 && x < 500)) throw new Error('odd rate'); return x; };
let rate = null, asked = 0;
try { rate = JSON.parse(localStorage.getItem(RATE)); if (rate) fair(rate.value); } catch (e) { rate = null; }
async function getRate(now) {
  if (!state || document.hidden || (!now && Date.now() - asked < 3e5)) return;
  asked = Date.now();
  const get = async (url) => { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000); try { const r = await fetch(url, { signal: stop.signal, credentials: 'omit', cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
  let got = null;
  try { got = { value: fair((await get('https://api.coinbase.com/v2/exchange-rates?currency=USD')).data.rates.INR), time: Date.now(), source: 'Coinbase live rate' }; }
  catch (e) {
    try { const d = await get('https://open.er-api.com/v6/latest/USD'); got = { value: fair(d.rates.INR), time: d.time_last_update_unix * 1000, source: 'ExchangeRate-API daily rate' }; } catch (_) { /* offline: keep the last one */ }
  }
  if (got && (!rate || got.time > rate.time)) { rate = got; localStorage.setItem(RATE, JSON.stringify(rate)); }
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
const text = (label, name, v = '', ph = '', max = 60) => `<label>${label}<input type="text" name="${name}" maxlength="${max}" autocomplete="off" placeholder="${ph}" value="${esc(v)}"></label>`;
const amountField = (label, v = '', name = 'amount', big = true) => `<label>${label}<input type="text"${big ? ' class="money"' : ''} name="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(v)}"></label>`;
const dateField = (label, v, max, name = 'date') => `<label>${label}<input type="date" name="${name}" value="${v}"${max ? ` max="${max}"` : ''}></label>`;
const select = (label, name, opts) => `<label>${label}<select name="${name}">${opts}</select></label>`;
const check = (label, name, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}>${label}</label>`;
const remindField = (on) => `<fieldset class="chips"><legend>Remind me before the due date</legend><div>${Core.REMIND.map((n) => `<label><input type="checkbox" name="remind" value="${n}"${on.includes(n) ? ' checked' : ''}><span>${n ? n + (n > 1 ? ' days' : ' day') : 'Same day'}</span></label>`).join('')}</div></fieldset>`;
const del = (act, id, label = 'Delete') => `<p></p><button type="button" class="btn danger wide" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const paidFrom = (place, sel) => { const cards = state.cards.filter((c) => c.place === place); return cards.length ? select('Paid from', 'cardId', pairs([['', 'Bank balance'], ...cards.map((c) => [c.id, c.name])], sel || '')) : ''; };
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

function txForm(type, t) {
  const p = t ? t.place : country(), fixed = t && (t.type === 'out' || t.type === 'in'), income = type === 'income';
  sheet(fixed ? t.category : `${t ? 'Edit' : 'Add'} ${income ? 'income' : 'spend'}`,
    amountField(`Amount (${PLACE[p].currency})`, t ? plain(t.amount) : '') +
    (fixed ? '' : select('Category', 'category', options(income ? INCOME : EXPENSE, t && t.category)) + (income ? '' : paidFrom(p, t && t.cardId)) + text('Note (optional)', 'note', t ? t.note : '', '', 80)) + dateField('Date', t ? t.date : today(p), today(p)),
    (d) => {
      const v = { amount: readAmount(d.amount), date: readDate(d.date, p, true), ...(!fixed && { category: d.category, note: d.note.trim() }) };
      return () => commit(() => {
        const x = t ? update('tx', t.id, v) : { id: Core.newId(), place: p, type, ...v };
        if (!fixed && d.cardId !== undefined) { if (d.cardId) x.cardId = d.cardId; else delete x.cardId; }
        if (!t) state.tx.push(x);
      }, t ? 'Saved' : income ? 'Income added' : 'Spend added', true);
    }, 'Save', t ? del('del-tx', t.id) : '');
}
function billForm(b) {
  const p = b ? b.place : country();
  sheet(b ? 'Edit bill' : `Add ${PLACE[p].short} bill`,
    text('Bill name', 'name', b ? b.name : '', 'Electricity') + amountField(`Amount (${PLACE[p].currency})`, b ? plain(b.amount) : '') +
    select('Type', 'category', options(BILLS, b && b.category)) + dateField('Next due date', b ? b.due : today(p)) + select('Repeats', 'repeat', pairs(Object.entries(REPEAT), b && b.repeat)) + remindField(b ? b.remind : [10, 3, 0]),
    (d) => {
      const due = readDate(d.date), v = { name: d.name.trim() || d.category, category: d.category, amount: readAmount(d.amount), due, repeat: d.repeat, anchor: b && b.due === due ? b.anchor : +due.slice(8), remind: d.remind };
      return () => { commit(() => { if (b) update('bills', b.id, v); else state.bills.push({ id: Core.newId(), place: p, paid: false, ...v }); }, b ? 'Saved' : 'Bill added', true); saved(d.remind); };
    }, 'Save', b ? del('del-bill', b.id, 'Delete bill') : '');
}
function cardForm(c) {
  const p = c ? c.place : country(), owed = c ? Core.cardOwed(state, c) : 0;
  sheet(c ? 'Edit credit card' : `Add ${PLACE[p].short} credit card`,
    text('Card name', 'name', c ? c.name : '', p === 'IN' ? 'HDFC' : 'Chase') + amountField(`Amount due now (${PLACE[p].currency})`, c ? plain(owed) : '') +
    dateField('Next payment due date', c ? c.due : today(p)) + amountField('Credit limit (optional)', c && c.limit ? plain(c.limit) : '', 'limit', false) + remindField(c ? c.remind : [10, 3, 0]),
    (d) => {
      const name = d.name.trim(); if (!name) throw new Error('Enter a card name');
      const now = d.amount.trim() ? readAmount(d.amount, 'negative') : 0, due = readDate(d.date), limit = d.limit.trim() ? readAmount(d.limit, 'zero') : 0;
      const v = { name, limit, due, anchor: c && c.due === due ? c.anchor : +due.slice(8), remind: d.remind };
      return () => { commit(() => { if (c) { const x = update('cards', c.id, v); x.opening += now - Core.cardOwed(state, x); } else state.cards.push({ id: Core.newId(), place: p, opening: now, ...v }); }, c ? 'Saved' : 'Card added', true); saved(d.remind); };
    }, 'Save', c ? del('del-card', c.id, 'Delete card') : '');
}
function debtForm(dir, x) {
  const owe = dir === 'owe', p = x ? x.place : country();
  sheet(x ? 'Edit' : owe ? 'I borrowed' : 'I lent',
    text(owe ? 'Who do you owe?' : 'Who owes you?', 'person', x ? x.person : '') + 
    amountField(`Full amount (${PLACE[x ? x.place : country()].currency})`, x ? plain(x.amount) : '') + (x ? '' : check(owe ? 'Add this money to my bank balance' : 'Take this money out of my bank balance', 'bank', false)) +
    dateField('Due date (optional)', x ? x.due : '') + text('Note (optional)', 'note', x ? x.note : '', '', 80) + remindField(x ? x.remind : [10, 3, 0]),
    (d) => {
      const person = d.person.trim(); if (!person) throw new Error('Enter a name');
      const v = { dir, person, note: d.note.trim(), amount: readAmount(d.amount), due: d.date ? readDate(d.date) : '', remind: d.remind };
      return () => { commit(() => { if (x) update('debts', x.id, v); else Core.addDebt(state, { place: p, date: today(p), ...v }, !!d.bank); }, 'Saved', true); if (v.due) saved(d.remind); };
    }, 'Save', x ? del('del-debt', x.id) : '');
}
function joinForm() {
  sheet('Password from your other device', '<p class="soft">Google Drive already has your data. Enter the password you use on your other device. This device will use the same one from now on.</p>' + secretField('Password', 'password', 'current-password'),
    async (d) => { const had = !!state; await Sync.join(d.password); if (phone) phone.bioForget(); return () => toast(had ? 'Combined with your other device' : 'Your data is here'); }, 'Open my data');
}
function passwordForm() {
  sheet('Change password', secretField('Current password', 'old', 'current-password') + secretField('New password', 'password', 'new-password') + secretField('Type it again', 'again', 'new-password') + '<p class="soft small">Your other synced devices switch to the new password after they next sync.</p>',
    async (d) => { newPassword(d.password, d.again); await Vault.change(d.old, d.password); await save(); return () => { toast('Password changed'); Sync.soon(0); }; }, 'Change password');
}
const record = '<p class="soft">This only records it. No money is sent.</p>';
function payBillForm(b) {
  sheet(`Pay ${b.name}`, record + amountField('Amount paid', plain(b.amount)) + paidFrom(b.place) + dateField('Paid on', today(b.place), today(b.place)),
    (d) => { const a = readAmount(d.amount), on = readDate(d.date, b.place, true); return () => commit(() => Core.payBill(state, b.id, a, on, d.cardId), `${b.name} marked as paid`, true); }, 'Mark as paid');
}
function payCardForm(c) {
  const soon = c.due <= Core.addDays(today(c.place), 27);
  sheet(`Pay ${c.name}`, record + amountField('Amount paid', plain(Math.max(0, Core.cardOwed(state, c)))) + dateField('Paid on', today(c.place), today(c.place)) + check(`This covers the payment due ${nice(c.due, c.place)}`, 'done', soon),
    (d) => { const a = readAmount(d.amount), on = readDate(d.date, c.place, true); return () => commit(() => Core.payCard(state, c.id, a, on, !!d.done), `${c.name} payment recorded`, true); }, 'Record payment');
}
function payDebtForm(x) {
  const left = Core.debtLeft(state, x), owe = x.dir === 'owe';
  sheet(owe ? `Pay ${x.person}` : `Got back from ${x.person}`, record + amountField('Amount', plain(left)) + dateField('Date', today(x.place), today(x.place)),
    (d) => { const a = readAmount(d.amount), on = readDate(d.date, x.place, true); if (a > left) throw new Error(`Only ${money(left, x.place)} is left`); return () => commit(() => Core.payDebt(state, x.id, a, on), 'Recorded', true); }, 'Record');
}
function haveForm() {
  const p = country();
  sheet(`${PLACE[p].short} bank balance`, '<p class="soft">Enter your real balance. Your recorded spends and income stay as they are.</p>' + amountField(`Balance (${PLACE[p].currency})`, plain(Core.have(state, p))),
    (d) => { const v = readAmount(d.amount, 'negative'); return () => commit(() => Core.setHave(state, p, v), 'Updated', true); });
}

/* ---------- backup ---------- */
async function exportBackup() {
  const name = `whats-left-${today('US')}.json`, body = await Vault.seal(state);
  if (phone) { phone.saveFile(name, body); return; }
  await giveFile(name, body, 'application/json');
}
async function giveFile(name, body, type) {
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
      return () => { if (state) useBackup(r.state); else { r.adopt(); window.appApply(r.state); toast('Backup opened'); } };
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
const remove = (list, message) => (_, id) => { closeSheet(); commit(() => { state[list] = state[list].filter((x) => x.id !== id); }, message, true); };
async function erase() {
  if (Sync.on) Sync.signOut();
  state = null; queue = null; view = 'home'; await Vault.erase();
  [KEY, CHECKED, 'whats-left-tries'].forEach((k) => localStorage.removeItem(k));
  if (phone) { phone.setReminders('[]'); phone.bioForget(); }
  render(); toast('Everything was erased');
}
const actions = {
  go, close: closeSheet, have: haveForm, notify: askNotify, rate: () => getRate(true), join: joinForm, lock, password: passwordForm, touch: () => phone.bioUnlock(),
  finger: async () => { if (phone.bioHas()) { phone.bioForget(); render(); } else phone.bioSave(await Vault.secret()); },
  begin: () => { step = 'password'; render(); $('#main input').focus(); }, welcome: () => { step = 'welcome'; render(); },
  forgot: () => sheet('Forgot your password?', '<p>Nobody can open this data without the password. You can erase it from this device and start again. If you sync, your other devices keep their data, but they need the same password.</p>', () => erase, 'Erase this device'),
  signin: () => { Sync.signIn(); toast('Finish signing in in your browser, then come back here.'); }, signout: () => Sync.signOut(), reconnect: () => Sync.reconnect(), calendar: exportCalendar, sync: () => { document.activeElement.blur(); Sync.run(); toast('Syncing'); }, sub: (v) => { sub = v; render(); scrollTo(0, 0); },
  add: (v) => txForm(v), 'add-bill': () => billForm(), 'add-card': () => cardForm(), 'add-debt': (v) => debtForm(v),
  'edit-tx': (_, id) => { const t = get('tx', id); txForm(t.type, t); }, 'edit-bill': (_, id) => billForm(get('bills', id)),
  'edit-card': (_, id) => cardForm(get('cards', id)), 'edit-debt': (_, id) => { const x = get('debts', id); debtForm(x.dir, x); },
  'pay-bill': (_, id) => payBillForm(get('bills', id)), 'pay-card': (_, id) => payCardForm(get('cards', id)), 'pay-debt': (_, id) => payDebtForm(get('debts', id)),
  'del-tx': (_, id) => { closeSheet(); let again; commit(() => { again = Core.deleteTx(state, id); }, () => again ? 'Deleted. It is due again.' : 'Deleted', true); },
  'del-bill': remove('bills', 'Bill deleted. Past payments are kept.'), 'del-card': remove('cards', 'Card deleted. Past spends and payments are kept.'), 'del-debt': remove('debts', 'Deleted. Past payments are kept.'),
  replace: () => { closeSheet(); commit(() => { const gone = state.gone; state = incoming; state.gone = { ...gone, ...state.gone }; }, 'Replaced with the backup', true); go('home'); },
  horizon: (v) => commit(() => { state.prefs[country()].horizon = v; }), filter: (v) => { filter = v; render(); },
  month: (v) => { ym = Core.addMonths(ym + '-01', +v).slice(0, 7); render(); },
  export: exportBackup, import: () => $('#file').click(),
  reset: () => sheet('Erase everything?', '<p>Both countries, all cards, bills and loans will be removed from this device. Save a backup first if you may want them again.' + (Sync.on ? ' This device also signs out of Google. The copy in Google Drive and your other devices stays.' : '') + '</p>', () => erase, 'Erase everything')
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b.dataset.v, b.dataset.id);
  else if (e.target === $('#sheet') && e.clientY < $('#sheet').getBoundingClientRect().top) closeSheet();
});
document.addEventListener('change', (e) => {
  const { pref, place } = e.target.dataset; if (!pref || !e.target.value) return;
  commit(() => { state.prefs[place][pref] = e.target.value; }, 'Saved', true);
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, fd = new FormData(form), d = Object.fromEntries(fd), button = form.querySelector('.btn.main');
  if (button.disabled) return;
  d.remind = fd.getAll('remind').map(Number); button.disabled = true;
  try {
    if (form.id === 'unlock') { await unlock(d.password); return; }
    if (form.id === 'protect') {
      const s = oldData(); newPassword(d.password, d.again); await Vault.create(d.password); await Vault.save(s);
      localStorage.removeItem(KEY); opened(s); toast('Your data is now protected'); return;
    }
    if (form.id === 'start') {
      newPassword(d.password, d.again); await Vault.create(d.password);
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      state = Core.blank(); if (ZONES[tz]) state.prefs.US.tz = tz;
      await save(); step = 'welcome'; opened(state); scrollTo(0, 0); return;
    }
    const apply = await formSave(d); if (!form.isConnected) return; closeSheet(); await apply();
  } catch (err) { const box = form.querySelector('.err'); box.textContent = err.message; box.scrollIntoView({ block: 'nearest' }); }
  finally { button.disabled = false; }
});
// Android back button: close a form, then go to the first screen, then leave the app.
window.appBack = () => { if (!state && step === 'password' && !Vault.exists && !$('#sheet').open) { actions.welcome(); return true; } if ($('#sheet').open) { closeSheet(); return true; } if (state && view !== 'home') { if (sub !== 'overview') actions.sub('overview'); else go('home'); return true; } return false; };
window.appSaved = (ok) => toast(ok ? 'Backup saved' : 'Backup was not saved');
window.appNotify = () => { if (state && !$('#sheet').open) render(); };

window.appBio = async (m) => {
  if (m.action === 'save') { toast(m.ok ? 'Fingerprint unlock is on' : 'Fingerprint unlock was not turned on'); if (state && !$('#sheet').open) render(); return; }
  if (!m.ok || state) { if (!state && m.error) toast(m.error); if (!state) render(); return; }
  try { opened(await Vault.unlockRaw(m.secret)); } catch (e) { phone.bioForget(); render(); toast('Use your password this time.'); }
};

// A new day can start in either country while the app is open.
let shown = '', used = Date.now(), hiddenAt = 0;
function newDay() { if (!state || $('#sheet').open) return; const d = today('US') + today('IN'); if (d !== shown) { shown = d; Core.settle(state); render(); schedule(); } }
['pointerdown', 'keydown', 'wheel'].forEach((k) => document.addEventListener(k, () => { used = Date.now(); }, { passive: true }));
function guard() { const now = Date.now(); if (now - used > 3e5 || (hiddenAt && now - hiddenAt > 6e4)) lock(); }
const offerTouch = () => { if (!state && Vault.exists && phone && phone.bioCan() && phone.bioHas()) phone.bioUnlock(); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const was = !!state; guard(); hiddenAt = 0; if (was && !state) offerTouch(); if (!state && Vault.exists) Sync.wake();
  newDay(); tick(); getRate();
});
setInterval(() => { guard(); newDay(); tick(); getRate(); }, 15000);

render(); offerTouch();
const web = /^http/.test(location.protocol) && !pc;
if ('serviceWorker' in navigator && web) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist && web) navigator.storage.persist().catch(() => {});
