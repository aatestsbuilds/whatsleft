'use strict';
/* The Groups screens. Uses the helpers in app.js. A group never sees my accounts: adding my part to my own accounts is
   a separate choice, and it stays in my own data. */
let groupOn = '', groupTab = 'spends';
const INVITE_PAGE = 'https://aatestsbuilds.github.io/whatsleft/join.html#';
// A group's currency. If it is not one of mine, it is written as a code, so its dollars are never taken for mine.
const ownPlace = (v) => v.info && places().find((p) => PLACE[p].currency === PLACE[v.info.place].currency);
const gmoney = (n, v) => { const p = ownPlace(v), q = v.info.place; return p ? money(n, p) : `${PLACE[q].currency} ${new Intl.NumberFormat(style(q), { minimumFractionDigits: n % 100 ? cents(q) : 0, maximumFractionDigits: cents(q) }).format(n / 100)}`; };
// What I owe in my groups, by country. `other` holds groups in a currency I do not use, which cannot be added in.
function groupOwe() {
  const out = { of: {}, other: [] };
  state.groups.forEach((g) => {
    const v = Groups.view(g.id), n = v && v.info && !v.shut && v.me ? v.net[v.me] || 0 : 0; if (n >= 0) return;
    const p = places().includes(v.info.place) ? v.info.place : ownPlace(v);
    if (p) out.of[p] = (out.of[p] || 0) - n; else out.other.push(`${gmoney(-n, v)} in ${esc(v.info.name)}`);
  });
  return out;
}
const personOf = (v, id) => id && id === v.me ? 'You' : (v.people.find((p) => p.id === id) || { name: 'Someone' }).name;
const coin = (v) => cents(v.info.place) ? 1 : 100;
const gview = () => { const v = Groups.view(groupOn); if (!v || !v.info) throw new Error('This group is still loading'); return v; };
const say3 = (n, v) => !v.me ? '' : n > 0 ? 'You get back' : n < 0 ? 'You owe' : 'Settled up';

/* ---------- screens ---------- */
function groupsScreen() {
  if (groupOn && !state.groups.some((g) => g.id === groupOn)) groupOn = '';
  if (groupOn) return groupScreen();
  const list = state.groups.map((g) => Groups.view(g.id) || { id: g.id }).sort((a, b) => ((a.info || {}).name || '~').localeCompare((b.info || {}).name || '~'));
  return `<h1>Groups</h1><p class="soft">Split costs with other people who use What's Left. They see only what is added to the group, never your accounts, cards or balances.</p>
    ${list.length ? `<ul class="list">${list.map((v) => { const n = v.info ? v.net[v.me] || 0 : 0; return row('group', v.id, v.info ? v.info.name : v.shut ? 'Group you left' : 'Loading', v.shut ? 'You no longer have access' : !v.info ? v.error || 'Getting it now' : !v.me ? 'Tap to say who you are' : say3(n, v), n ? gmoney(Math.abs(n), v) : '', { bad: v.shut || n < 0, plus: n > 0 }); }).join('')}</ul>` : empty('Create a group for a trip, a home or a dinner, or join one with an invite.')}
    <div class="pair actions"><button class="btn main" data-act="group-new">Create a group</button><button class="btn" data-act="group-join">Join with an invite</button></div>`;
}
function groupScreen() {
  const v = Groups.view(groupOn), back = '<button class="link back" data-act="group" data-id="">‹ All groups</button>';
  if (!v || !v.info) return `${back}<h1>Group</h1>${empty(v && v.shut ? 'You no longer have access to this group.' : v && v.error ? esc(v.error) : 'Getting this group now.')}${v && v.shut ? '<button class="btn danger wide" data-act="group-leave">Remove it from my list</button>' : ''}`;
  const n = v.net[v.me] || 0;
  const note = v.shut ? '<p class="bad">You no longer have access to this group. This is the last copy this device had.</p>' : v.waiting && v.error ? '<p class="soft small">Some changes are not sent yet. They go out when you are online.</p>' : v.error ? `<p class="soft small">${esc(v.error)} Showing what this device has.</p>` : '';
  return `${back}<h1>${esc(v.info.name)}</h1>${note}
    ${v.me ? `<div class="totals"><span class="soft small">${say3(n, v)}</span><b class="${n < 0 ? 'bad' : ''}">${n ? gmoney(Math.abs(n), v) : 'Nothing to pay or get back'}</b></div>` : v.shut ? '' : '<section class="card"><h2>Who are you in this group?</h2><p class="soft">Choose your name so the app can show what you owe.</p><button class="btn main wide" data-act="group-me">Choose my name</button></section>'}
    ${seg('group-tab', [['spends', 'Expenses'], ['settle', 'Settle up'], ['people', 'People']], groupTab)}${groupParts[groupTab](v)}`;
}
const groupParts = {
  spends: (v) => `${v.shut ? '' : '<button class="btn main wide gap" data-act="group-spend">Add expense</button>'}${v.entries.length ? `<ul class="list">${v.entries.map((x) => entryRow(v, x)).join('')}</ul>` : empty(v.people.length < 2 ? 'Add or invite people first, then add what was spent.' : 'Add what someone paid, and choose who shares it.')}`,
  settle(v) {
    const plan = Split.settle(v.net), people = v.people.filter((p) => v.net[p.id]).sort((a, b) => v.net[b.id] - v.net[a.id]);
    if (!plan.length) return empty('Everyone is settled up.');
    return `${head('Who pays whom')}<p class="soft">The fewest payments that settle everyone.</p><ul class="list">${plan.map((s) => { const a = personOf(v, s.from), b = personOf(v, s.to); return `<li><span class="plain mid"><span>${esc(a)} ${a === 'You' ? 'pay' : 'pays'} ${b === 'You' ? 'you' : esc(b)}</span><b>${gmoney(s.amount, v)}</b></span>${v.shut ? '' : `<button class="btn" data-act="group-pay" data-v="${s.amount}" data-id="${s.from}|${s.to}" aria-label="Record that ${esc(a)} paid ${esc(b)}">Record</button>`}</li>`; }).join('')}</ul>
      ${v.shut ? '' : '<button class="btn wide" data-act="group-pay">Record another payment</button>'}
      ${head('Balances')}<ul class="list">${people.map((p) => { const n = v.net[p.id], me = p.id === v.me; return `<li><span class="plain"><span>${esc(personOf(v, p.id))}<br><span class="soft small">${n > 0 ? me ? 'get back' : 'gets back' : me ? 'owe' : 'owes'}</span></span><b class="${n < 0 ? 'bad' : ''}">${gmoney(Math.abs(n), v)}</b></span></li>`; }).join('')}</ul>`;
  },
  people: (v) => `<ul class="list">${v.people.map((p) => row('group-person', p.id, p.name + (p.id === v.me ? ' (you)' : ''), p.uid ? (p.uid === v.ownerUid ? 'Made this group' : 'Uses the app') : 'Not joined yet', '')).join('')}</ul>
    ${v.shut ? '' : `<div class="pair actions"><button class="btn main" data-act="group-invite">Invite people</button><button class="btn" data-act="group-add">Add without the app</button></div>
    ${head('This group')}<div class="pair actions"><button class="btn" data-act="group-name">Rename group</button>${v.owner ? '<button class="btn" data-act="group-code">New invite link</button>' : ''}</div>`}
    <button class="btn danger wide" data-act="${v.owner && !v.shut ? 'group-end' : 'group-leave'}">${v.shut ? 'Remove it from my list' : v.owner ? 'Delete group for everyone' : 'Leave group'}</button>`
};
function entryRow(v, x) {
  const wait = x.waiting ? 'Not sent yet' : '';
  if (x.t === 'pay') return row('group-entry', x.id, `${personOf(v, x.from)} paid ${personOf(v, x.to) === 'You' ? 'you' : personOf(v, x.to)}`, [nice(x.date), wait], gmoney(x.amount, v));
  const n = (x.paid[v.me] || 0) - (x.split[v.me] || 0), who = Object.keys(x.paid).map((k) => personOf(v, k)).join(' and ');
  return row('group-entry', x.id, x.what, [`${who} paid, ${nice(x.date)}`, !v.me ? '' : n > 0 ? `You get back ${gmoney(n, v)}` : n < 0 ? `Your part ${gmoney(-n, v)}` : x.split[v.me] ? 'Only yours' : 'Not shared with you', wait], gmoney(x.amount, v));
}

/* ---------- my own accounts ---------- */
const ownIds = (id) => [`g-${id}-s`, `g-${id}-m`], inOwn = (id) => state.tx.filter((t) => ownIds(id).includes(t.id));
// My share counts as my spending. What I paid for others, or they paid for me, only moves money.
function ownRecords(v, id, x, bankId, category) {
  const m = Split.mine(x, v.me), base = { place: ownPlace(v), date: x.date, bankId, note: (x.what ? `${x.what}, ${v.info.name}` : v.info.name).slice(0, 80) }, [a, b] = ownIds(id);
  return [m.spend && { ...base, id: a, type: 'expense', amount: m.spend, category }, m.move && { ...base, id: b, type: m.move > 0 ? 'in' : 'out', amount: Math.abs(m.move), category: 'Shared costs' }].filter(Boolean);
}
const setOwn = (id, list) => { const old = new Map(state.tx.map((t) => [t.id, t])); state.tx = state.tx.filter((t) => !ownIds(id).includes(t.id)); list.forEach((t) => state.tx.push({ at: (old.get(t.id) || {}).at || 0, ...t })); };
// Keeps my own accounts right after I change something that is already in them.
function followOwn(v, id, x) {
  const had = inOwn(id); if (!had.length) return;
  if (!x || !ownPlace(v)) { commit(() => setOwn(id, [])); return; }
  const s = had.find((t) => t.type === 'expense'); commit(() => setOwn(id, ownRecords(v, id, x, had[0].bankId, s ? s.category : 'Other')));
}
function ownState(v, id, x) {
  const m = Split.mine(x, v.me); if (!v.me || !ownPlace(v) || (!m.spend && !m.move)) return '';
  const had = inOwn(id); if (!had.length) return 'add';
  const s = had.find((t) => t.type === 'expense'), want = ownRecords(v, id, x, had[0].bankId, s ? s.category : 'Other'), key = (l) => JSON.stringify(l.map((t) => [t.id, t.type, t.amount, t.date]).sort());
  return key(want) === key(had) ? 'same' : 'changed';
}
function ownForm(id) {
  const v = gview(), x = v.entries.find((e) => e.id === id), m = Split.mine(x, v.me), p = ownPlace(v), had = inOwn(id)[0], s = inOwn(id).find((t) => t.type === 'expense');
  const lines = [m.spend && `${gmoney(m.spend, v)} counts as your spending.`, m.move < 0 && (x.t === 'pay' ? `${gmoney(-m.move, v)} goes out of your account.` : `${gmoney(-m.move, v)} more goes out for the others. It does not count as spending.`), m.move > 0 && (x.t === 'pay' ? `${gmoney(m.move, v)} comes into your account. It does not count as income.` : 'Someone else paid it, so your account balance stays the same until you pay them back.')].filter(Boolean);
  sheet('Add to my accounts', `<p>${lines.join(' ')}</p>` + srcField('Which account?', 'src', p, had ? 'b:' + had.bankId : 'b:' + Core.main(p)) + (m.spend ? categoryField('Category', EXPENSE, usedCategories(p, 'expense'), s ? s.category : 'Other') : ''), (d) => {
    const category = m.spend ? readCategory(d, EXPENSE) : '', run = () => commit(() => setOwn(id, ownRecords(v, id, x, d.src.slice(2), category)), 'Added to your accounts', true);
    return sure('Add to your accounts?', [['What', x.what || 'Group payment'], ['Your spending', m.spend ? gmoney(m.spend, v) : ''], ['Account', srcName(d.src)], ['Category', category]], 'Add', run);
  }, 'Add', had ? del('group-own-del', id, 'Remove from my accounts') : '');
}
const ownButton = (v, x) => { const s = x ? ownState(v, x.id, x) : ''; return s ? `<p></p><button type="button" class="btn wide" data-act="group-own" data-id="${esc(x.id)}">${s === 'add' ? 'Add my part to my accounts' : s === 'same' ? 'In your accounts. Change' : 'Changed since. Update my accounts'}</button>` : ''; };

/* ---------- forms ---------- */
const HOW = { equal: 'Equally', exact: 'By amount', percent: 'By percent', shares: 'By shares' };
const myName = () => { for (const g of state.groups) { const v = Groups.view(g.id), p = v && v.people.find((x) => x.id === v.me); if (p) return p.name; } return ''; };
const named = (v, what) => { const s = String(v || '').trim().replace(/\s+/g, ' '); if (!s) throw new Error(what); return s; };
const noDouble = (names) => { const l = names.map((n) => n.toLowerCase()); if (new Set(l).size !== l.length) throw new Error('Two people have the same name. Add a last name or initial.'); };
function newGroupForm() {
  const [A, B] = places(), two = B && PLACE[A].currency !== PLACE[B].currency;
  sheet('Create a group', text('Group name', 'title', '', 'Goa trip') + text('Your name in this group', 'me', myName(), '', 40) + text('Other people, with commas between (optional)', 'others', '', 'Ravi, Asha', 300) + (two ? select('Currency', 'place', pairs(places().map((p) => [p, `${PLACE[p].currency}, ${PLACE[p].name}`]), A)) : '') + '<p class="soft small">You can invite people with a link afterwards. Everything in the group is encrypted, and only people with the invite can open it.</p>', (d) => {
    const title = named(d.title, 'Enter a group name'), me = named(d.me, 'Enter your name'), others = d.others.split(',').map((x) => x.trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean), place = two ? d.place : A;
    if (others.length > 49) throw new Error('A group can have up to 50 people.'); noDouble([me, ...others]);
    return sure('Create this group?', [['Name', title], ['You', me], ['With', others.join(', ')], ['Currency', PLACE[place].currency]], 'Create', async () => {
      toast('Creating the group');
      try { const id = await Groups.create({ name: title, place }, me, others); if (!state) return; groupOn = id; groupTab = 'spends'; view = 'groups'; render(); toast('Group created'); } catch (e) { toast(e.message); }
    });
  }, 'Create');
}
function joinGroupForm() {
  sheet('Join a group', '<p class="soft">Paste the invite link someone sent you.</p>' + text('Invite', 'invite', '', '', 400), async (d) => {
    const i = Split.readInvite(d.invite); if (!i) throw new Error('That is not a complete invite. Copy the whole link and paste it here.');
    const had = state.groups.some((g) => g.id === i.gid), id = await Groups.join(i);
    return () => { groupOn = id; groupTab = 'spends'; view = 'groups'; render(); const v = Groups.view(id); if (v && v.info && !v.me) meForm(); else toast(had ? 'You are already in this group' : 'You joined the group'); };
  }, 'Join');
}
function meForm() {
  const v = gview(), free = v.people.filter((p) => !p.uid);
  sheet('Who are you?', `<p class="soft">You are now in ${esc(v.info.name)}.</p>` + (free.length ? `<label>Your name in this group<select name="who" data-who>${pairs([...free.map((p) => [p.id, p.name]), ['', 'Someone else, add me']], free[0].id)}</select></label><div class="whonew" hidden>` : '<div class="whonew">') + text('Your name', 'name', myName(), '', 40) + '</div>', (d) => {
    const old = d.who && v.people.find((p) => p.id === d.who), name = old ? old.name : named(d.name, 'Enter your name'), uid = state.groups.find((g) => g.id === v.id).uid;
    if (!old) noDouble([name, ...v.people.map((p) => p.name)]);
    return async () => { await Groups.put(v.id, { [old ? old.id : Groups.newId('p')]: { t: 'person', name, uid } }); toast(`You are ${name} in this group`); };
  }, 'Save');
}
// How each person's part is entered. All three kinds are in the form; only the chosen one shows.
function partRows(v, mode, x) {
  const gone = x ? Object.keys(x.split).filter((k) => !v.people.some((p) => p.id === k)).map((id) => ({ id, name: 'Someone' })) : [], how = (x && (x.how || x.split)) || {};
  const val = (id) => !x || mode === 'equal' || !how[id] ? '' : mode === 'shares' ? how[id] : plain(how[id]);
  return `<fieldset class="split" data-mode="${mode}"><legend>Who shares it</legend>${[...v.people, ...gone].map((p) => `<div><label class="check"><input type="checkbox" name="in_${esc(p.id)}"${!x || x.split[p.id] ? ' checked' : ''}><span>${esc(p.id === v.me ? 'You' : p.name)}</span></label><input type="text" name="v_${esc(p.id)}" inputmode="decimal" autocomplete="off" maxlength="16" aria-label="${esc(p.name)}" value="${esc(val(p.id))}"><span class="soft part" data-part="${esc(p.id)}"></span></div>`).join('')}<p class="soft small" data-sum></p></fieldset>`;
}
// Reads the split from the form. Throws with the reason when it does not add up.
function readSplit(v, d, amount) {
  const mode = d.mode, input = {};
  Object.keys(d).filter((k) => k.startsWith('v_')).forEach((k) => {
    const id = k.slice(2), raw = d[k].trim().replace(/%$/, ''); if (mode === 'equal') { if (d['in_' + id]) input[id] = 1; return; }
    if (!raw) return; const n = mode === 'shares' ? (/^\d{1,4}$/.test(raw) ? +raw : null) : Core.parseAmount(raw);
    if (n === null) throw new Error(mode === 'shares' ? 'Shares are whole numbers, like 1 or 2' : 'Check the numbers for each person'); if (n) input[id] = n;
  });
  try { const parts = Split.split(mode, amount, input, coin(v)); return { mode, split: parts, ...((mode === 'percent' || mode === 'shares') && { how: input }) }; }
  catch (e) { if (e.off) throw new Error(mode === 'percent' ? `${plain(Math.abs(e.off))}% ${e.off > 0 ? 'is left to share out' : 'too much'}` : `${gmoney(Math.abs(e.off), v)} ${e.off > 0 ? 'is left to share out' : 'too much'}`); throw e; }
}
function showParts(form) {
  const v = Groups.view(groupOn), box = form.querySelector('.split'); if (!v || !v.info || !box) return;
  const d = Object.fromEntries(new FormData(form)); box.dataset.mode = d.mode; let parts = {}, note = '';
  const amount = Core.parseAmount(d.amount || '');
  if (amount) try { parts = readSplit(v, d, amount).split; } catch (e) { note = e.message; }
  box.querySelectorAll('[data-part]').forEach((el) => { el.textContent = parts[el.dataset.part] ? gmoney(parts[el.dataset.part], v) : ''; }); box.querySelector('[data-sum]').textContent = note;
}
function spendForm(x) {
  const v = gview(); if (!v.people.length) throw new Error('Add people first');
  const payer = x ? Object.keys(x.paid)[0] : v.me || v.people[0].id, mode = x ? x.mode : 'equal', people = pairs([...v.people.map((p) => [p.id, p.id === v.me ? 'You' : p.name]), ...(v.people.some((p) => p.id === payer) ? [] : [[payer, 'Someone']])], payer);
  sheet(x ? 'Edit expense' : 'Add expense', text('What was it for?', 'what', x ? x.what : '', 'Dinner') + amountField(`Total (${PLACE[v.info.place].currency})`, x ? plain(x.amount) : '') + select('Paid by', 'payer', people) + dateField('Date', x ? x.date : today(), today()) +
    `<label>Split<select name="mode" data-split>${pairs(Object.entries(HOW), mode)}</select></label>` + partRows(v, mode, x), (d) => {
    const what = named(d.what, 'Say what it was for'), amount = readAmount(d.amount), date = readDate(d.date, undefined, true), s = readSplit(v, d, amount), rec = { t: 'spend', what, amount, date, paid: { [d.payer]: amount }, ...s }, id = x ? x.id : Groups.newId('x');
    const run = async () => { try { await Groups.put(v.id, { [id]: rec }); if (x) followOwn(v, id, rec); toast(x ? 'Saved for everyone' : 'Added for everyone'); } catch (e) { toast(e.message); } };
    return sure(x ? 'Save this change for everyone?' : 'Add this expense?', [['What', what], ['Total', gmoney(amount, v)], ['Paid by', personOf(v, d.payer)], ['Split', Object.entries(s.split).map(([k, n]) => `${personOf(v, k)} ${gmoney(n, v)}`).join(', ')], ['Date', nice(date)]], x ? 'Save' : 'Add', run);
  }, x ? 'Save' : 'Add expense', x ? ownButton(v, x) + del('group-del', x.id) : '');
  showParts($('#sheet form'));
}
function groupPayForm(x, from, to, amount) {
  const v = gview(); if (v.people.length < 2) throw new Error('Add another person first');
  const a = x ? x.from : from || v.me || v.people[0].id, b = x ? x.to : to || v.people.find((p) => p.id !== a).id, list = (sel) => pairs([...v.people.map((p) => [p.id, p.id === v.me ? 'You' : p.name]), ...(v.people.some((p) => p.id === sel) ? [] : [[sel, 'Someone']])], sel);
  sheet(x ? 'Edit payment' : 'Record a payment', record + select('Who paid?', 'from', list(a)) + select('Who got it?', 'to', list(b)) + amountField(`Amount (${PLACE[v.info.place].currency})`, x ? plain(x.amount) : amount ? plain(amount) : '') + dateField('Date', x ? x.date : today(), today()), (d) => {
    if (d.from === d.to) throw new Error('Choose two different people');
    const rec = { t: 'pay', from: d.from, to: d.to, amount: readAmount(d.amount), date: readDate(d.date, undefined, true) }, id = x ? x.id : Groups.newId('y');
    return sure(x ? 'Save this change for everyone?' : 'Record this payment?', [['From', personOf(v, d.from)], ['To', personOf(v, d.to)], ['Amount', gmoney(rec.amount, v)], ['Date', nice(rec.date)]], x ? 'Save' : 'Record', async () => { try { await Groups.put(v.id, { [id]: rec }); if (x) followOwn(v, id, rec); toast(x ? 'Saved for everyone' : 'Recorded for everyone'); } catch (e) { toast(e.message); } });
  }, x ? 'Save' : 'Record', x ? ownButton(v, x) + del('group-del', x.id) : '');
}
function personForm(id) {
  const v = gview(), p = id && v.people.find((x) => x.id === id), used = id && v.entries.some((x) => x.t === 'pay' ? x.from === id || x.to === id : x.paid[id] || x.split[id]);
  if (v.shut) return;
  const extra = !p || id === v.me ? '' : p.uid ? (v.owner ? del('group-expel', id, 'Remove from group') : '') : used ? '' : del('group-drop', id, 'Delete');
  sheet(p ? 'Edit name' : 'Add a person', (p ? '' : '<p class="soft">For someone who does not use the app. If they join later, they can choose this name.</p>') + text('Name', 'name', p ? p.name : '', '', 40), (d) => {
    const name = named(d.name, 'Enter a name'); noDouble([name, ...v.people.filter((x) => x.id !== id).map((x) => x.name)]); if (!p && v.people.length > 49) throw new Error('A group can have up to 50 people.');
    return async () => { try { await Groups.put(v.id, { [id || Groups.newId('p')]: { t: 'person', name, uid: p ? p.uid : '' } }); toast('Saved'); } catch (e) { toast(e.message); } };
  }, 'Save', extra);
}
function inviteForm() {
  const v = gview(), link = INVITE_PAGE + v.invite, share = (phone && phone.shareText) || (!phone && !pc && navigator.share);
  sheet('Invite people', `<p>Send this link only to people you want in ${esc(v.info.name)}. Anyone who has it can join and see everything in the group.</p>` + `<label>Invite link<input type="text" name="link" readonly value="${esc(link)}"></label>` + (share ? '<button type="button" class="btn wide" data-act="group-share">Send it with another app</button><p></p>' : ''), () => { copyText(link); return () => toast('Invite copied'); }, 'Copy invite');
}
function copyText(value) {
  const el = document.createElement('textarea'); el.value = value; el.className = 'hide'; ($('#sheet').open ? $('#sheet') : document.body).append(el); el.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* try the other way */ } el.remove();
  if (!ok) { if (navigator.clipboard) navigator.clipboard.writeText(value).catch(() => {}); else throw new Error('Press and hold the link to copy it.'); }
}
const groupTry = (f) => async (...a) => { try { await f(...a); } catch (e) { toast(e.message); } };
const dropGroup = (id) => { groupOn = ''; commit(() => { state.groups = state.groups.filter((g) => g.id !== id); }); Groups.ready(); };
const groupActions = {
  group: (_, id) => { groupOn = id; groupTab = 'spends'; render(); scrollTo(0, 0); if (id) Groups.sync(id); },
  'group-tab': (v) => { groupTab = v; render(); }, 'group-new': newGroupForm, 'group-join': joinGroupForm, 'group-me': groupTry(meForm),
  'group-spend': groupTry(() => spendForm()), 'group-pay': groupTry((n, ids) => { const [a, b] = (ids || '').split('|'); groupPayForm(null, a, b, +n || 0); }),
  'group-entry': groupTry((_, id) => { const v = gview(), x = v.entries.find((e) => e.id === id); if (v.shut || !x) return; if (x.t === 'pay') groupPayForm(x); else spendForm(x); }),
  'group-del': groupTry(async (_, id) => {
    const v = gview(), x = v.entries.find((e) => e.id === id), own = inOwn(id).length; if (!x || !await ask('Delete this for everyone?', [['What', x.what || 'Payment'], ['Amount', gmoney(x.amount, v)], ['Date', nice(x.date)]], 'Delete', true, own ? 'It is removed from your own accounts too.' : '') || !state) return;
    closeSheet(); await Groups.put(v.id, { [id]: { t: 'gone' } }); followOwn(v, id, null); toast('Deleted for everyone');
  }),
  'group-own': groupTry((_, id) => ownForm(id)), 'group-own-del': async (_, id) => { if (!await ask('Remove from your accounts?', [], 'Remove', true, 'The group does not change.') || !state) return; closeSheet(); commit(() => setOwn(id, []), 'Removed', true); },
  'group-person': groupTry((_, id) => personForm(id)), 'group-add': groupTry(() => personForm('')), 'group-invite': groupTry(inviteForm),
  'group-share': groupTry(async () => { const v = gview(), msg = `Join my group in What's Left: ${INVITE_PAGE}${v.invite}`; if (phone) phone.shareText(msg); else try { await navigator.share({ text: msg }); } catch (e) { if (e.name !== 'AbortError') throw new Error('Copy the invite instead.'); } }),
  'group-drop': groupTry(async (_, id) => { const v = gview(), p = v.people.find((x) => x.id === id); if (!await ask('Delete this person?', [['Name', p.name]], 'Delete', true) || !state) return; closeSheet(); await Groups.put(v.id, { [id]: { t: 'gone' } }); }),
  'group-expel': groupTry(async (_, id) => { const v = gview(), p = v.people.find((x) => x.id === id); if (!await ask('Remove this person?', [['Name', p.name]], 'Remove', true, 'They can no longer open the group, and earlier invites stop working. Their name and expenses stay. They may still have what they already saw.') || !state) return; closeSheet(); await Groups.expel(v.id, id); toast(`${p.name} was removed`); }),
  'group-code': groupTry(async () => { const v = gview(); if (!await ask('Make a new invite link?', [], 'Make new link', false, 'Invites you sent before stop working. People already in the group stay.') || !state) return; await Groups.renew(v.id); if (state) inviteForm(); }),
  'group-name': groupTry(() => { const v = gview(); sheet('Rename group', text('Group name', 'title', v.info.name), (d) => { const name = named(d.title, 'Enter a group name'); return async () => { try { await Groups.put(v.id, { info: { t: 'info', name, place: v.info.place, token: v.info.token } }); toast('Saved for everyone'); } catch (e) { toast(e.message); } }; }); }),
  'group-leave': groupTry(async () => { const id = groupOn, v = Groups.view(id), n = v && v.me ? v.net[v.me] || 0 : 0; if (!await ask(v && v.shut ? 'Remove this group?' : 'Leave this group?', [['Group', v && v.info ? v.info.name : ''], [n > 0 ? 'You get back' : 'You owe', n ? gmoney(Math.abs(n), v) : '']], v && v.shut ? 'Remove' : 'Leave', true, v && v.shut ? '' : 'You need a new invite to come back. Your name and expenses stay in it.') || !state) return; await Groups.leave(id); if (!state) return; dropGroup(id); toast('Done'); }),
  'group-end': groupTry(async () => { const v = gview(); if (!await ask('Delete this group for everyone?', [['Group', v.info.name], ['Expenses', String(v.entries.length)]], 'Delete', true, 'It is removed for every person in it. This cannot be undone.') || !state) return; await Groups.destroy(v.id); if (!state) return; dropGroup(v.id); toast('Group deleted'); })
};
// groups.js calls these: when something arrived, and to keep the key of a new group.
window.appGroups = () => { if (state && (view === 'groups' || view === 'home' || (PLACE[view] && sub === 'overview')) && !document.querySelector('dialog[open]')) { const y = scrollY; render(); scrollTo(0, y); } };
window.appKeep = (rec) => commit(() => state.groups.push(rec));
document.addEventListener('input', (e) => { const f = e.target.form; if (f && f.querySelector('.split')) showParts(f); });
document.addEventListener('change', (e) => { if (e.target.matches('[data-who]')) e.target.form.querySelector('.whonew').hidden = !!e.target.value; });
setInterval(() => { if (state && view === 'groups' && groupOn && !document.hidden) Groups.sync(groupOn); }, 8000);
