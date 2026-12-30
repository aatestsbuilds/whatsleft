'use strict';
/* The Analysis screen: one country at a time, its charts, and its Excel, CSV and PDF files.
   Files are made here on the device. Nothing is sent anywhere. */
const SPANS = [['month', 'This month'], ['3', '3 months'], ['6', '6 months'], ['12', '12 months'], ['all', 'All']];
const TYPES = { expense: 'Spend', income: 'Income', have: 'Money I had', move: 'Moved', out: 'Paid out', in: 'Money in' };
let look = { place: '', span: '6', cat: '' }, refreshed = 0;
const looked = () => Core.analyse(state, look.place, look.span, Date.now(), look.cat);
const signed = (n, p) => (n < 0 ? '−' : '') + money(Math.abs(n), p);
const short = (n, p) => (n < 0 ? '−' : '') + new Intl.NumberFormat(style(p), { style: 'currency', currency: PLACE[p].currency, currencyDisplay: signStyle(), notation: Math.abs(n) >= 1e6 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(n) >= 1e6 ? 1 : 0 }).format(Math.abs(n) / 100);
const spotName = (s, long) => s.unit === 'year' ? s.from.slice(0, 4) : s.unit === 'week' ? (long ? `${nice(s.from, look.place)} to ${nice(s.to, look.place)}` : `${+s.from.slice(8)}–${+s.to.slice(8)}`) : local(s.from).toLocaleDateString('en-US', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
const sourceName = (id) => { if (id === Core.OTHER) return 'Other'; const x = Core.byId(state, 'cards', id) || Core.byId(state, 'banks', id); return x ? x.name : 'Deleted account or card'; };
const table = (cols, rows) => `<details class="numbers"><summary>Show the numbers</summary><div class="scroll"><table><thead><tr>${cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

// Long tails fold into one last row, so every bar stays readable.
function fold(list, n = 8) { return list.length <= n ? list : [...list.slice(0, n - 1), [`${list.length - n + 1} others`, list.slice(n - 1).reduce((x, r) => x + r[1], 0), true]]; }
function bars(list, total, act, kind = 'two') {
  const p = look.place, max = Math.max(...list.map((r) => r[1]), 1);
  return `<ul class="bars">${list.map(([name, n, folded]) => {
    const inner = `<span class="what"><span>${esc(name)}</span><b>${money(n, p)}</b></span><span class="track"><span class="fill ${kind}" data-w="${(n / max * 100).toFixed(2)}"></span></span>`, tip = esc(`${name}\n${money(n, p)}, ${Math.round(n / total * 100)}% of the total`);
    return `<li>${act && !folded ? `<button data-act="${act}" data-v="${esc(name)}" aria-pressed="${look.cat === name}" data-tip="${tip}"${look.cat && look.cat !== name ? ' class="dim"' : ''}>${inner}</button>` : `<span class="still" data-tip="${tip}">${inner}</span>`}</li>`;
  }).join('')}</ul>`;
}
function analysisScreen() {
  if (!places().includes(look.place)) look = { ...look, place: places()[0], cat: '' };
  const p = look.place, a = looked(), b = a.before, saved = a.income - a.spent;
  const versus = (now, was, upGood) => {
    if (!b || !was) return '';
    const d = Math.round((now - was) / was * 100); if (!d) return '<span class="small soft">Same as before</span>';
    return `<span class="small ${(d > 0) === upGood ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}% ${d > 0 ? 'more' : 'less'}</span>`;
  };
  const tile = (label, value, more = '') => `<div class="tile"><span class="soft small">${label}</span><b>${value}</b>${more}</div>`;
  const cards = state.cards.filter((c) => c.place === p && c.limit), any = a.tx.some((t) => t.type === 'expense' || t.type === 'income');
  const what = look.cat ? ` on ${esc(look.cat)}` : '', max = [...a.tx].filter((t) => t.type === 'expense' && (!look.cat || t.category === look.cat)).sort((x, y) => y.amount - x.amount).slice(0, 5);
  return `<div class="head first"><h1>Analysis</h1><button class="link" data-act="refresh">Refresh</button></div>
    <p class="when soft small">Updated ${stampText(refreshed)}. It also updates by itself after every change and sync.</p>
    ${solo() ? '' : seg('look-place', places().map((x) => [x, PLACE[x].name]), p)}${seg('look-span', SPANS, look.span).replace('class="seg"', 'class="seg roll"')}
    ${look.cat ? `<p><button class="btn" data-act="look-cat" data-v="${esc(look.cat)}">Only ${esc(look.cat)} ✕</button></p>` : ''}
    <div class="tiles">${look.cat ? '' : tile('Income', money(a.income, p), versus(a.income, b && b.income, true))}${tile('Spent' + what, money(a.spent, p), versus(a.spent, b && b.spent, false))}
      ${look.cat ? '' : tile(saved < 0 ? 'Spent more than earned' : 'Saved', money(Math.abs(saved), p), a.income > 0 && saved >= 0 ? `<span class="small soft">${Math.round(saved / a.income * 100)}% of income</span>` : '')}${tile('Spent a day' + what, money(a.daily, p), `<span class="small soft">over ${a.days} ${a.days === 1 ? 'day' : 'days'}</span>`)}</div>
    ${b ? `<p class="soft small">Compared with ${nice(b.from, p)} to ${nice(b.to, p)}.</p>` : ''}
    ${any ? `<div class="board">
    <section class="card wide"><h2>${look.cat ? `Spending on ${esc(look.cat)}` : 'Income and spending'}</h2>${look.cat ? '' : '<p class="legend small"><span class="key one"></span>Income<span class="key two"></span>Spent</p>'}<div data-chart="flow"></div>
      ${table(['Period', ...(look.cat ? [] : ['Income']), 'Spent'], a.spots.map((s) => [spotName(s, true), ...(look.cat ? [] : [money(s.income, p)]), money(s.spent, p)]))}</section>
    <section class="card"><h2>Where it went</h2>${a.categories.length ? `<p class="soft small">Tap one to look at it alone.</p>${bars(fold(a.categories), a.categories.reduce((x, r) => x + r[1], 0), 'look-cat')}` : '<p class="soft">No spending in this period.</p>'}</section>
    <section class="card"><h2>How I paid${what}</h2>${a.paid.length ? bars(fold(a.paid.map(([id, n]) => [sourceName(id), n])), a.spent) : '<p class="soft">No spending in this period.</p>'}</section>
    ${a.sources.length ? `<section class="card"><h2>Where income came from</h2>${bars(fold(a.sources), a.income, '', 'one')}</section>` : ''}
    <section class="card"><h2>Biggest spends${what}</h2>${max.length ? `<ul class="rows">${max.map((t) => `<li><span>${esc(t.note || t.category)}<br><span class="soft small">${esc(t.category)}, ${nice(t.date, p)}</span></span><b>${money(t.amount, p)}</b></li>`).join('')}</ul>` : '<p class="soft">No spending in this period.</p>'}</section>` : `<div class="board">`}
    <section class="card wide"><h2>Available money</h2><p class="soft small">Banks and cash at the end of each period, worked back from today's balance. Held money is not counted.</p><div data-chart="have"></div>
      ${table(['Period', 'Available'], a.spots.map((s) => [spotName(s, true), signed(s.have, p)]))}</section>
    ${cards.length ? `<section class="card wide"><h2>Card limits used</h2><ul class="bars">${cards.map((c) => { const o = Core.cardOwed(state, c), part = Math.round(o / c.limit * 100); return `<li><span class="still" data-tip="${esc(`${c.name}\n${money(o, p)} used of ${money(c.limit, p)}\n${signed(c.limit - o, p)} available`)}"><span class="what"><span>${esc(c.name)}</span><b>${part}%${part > 100 ? ' over limit' : part >= 80 ? ' high' : ''}</b></span><span class="track"><span class="fill${part >= 80 ? ' hot' : ''}" data-w="${Math.max(0, Math.min(100, part))}"></span></span><span class="soft small">${signed(c.limit - o, p)} available of ${money(c.limit, p)}</span></span></li>`; }).join('')}</ul></section>` : ''}
    </div>${any ? '' : empty('Add spends and income and your charts will show here.')}
    <section class="card"><h2>Save a report</h2><p class="soft">${PLACE[p].name}, ${SPANS.find((s) => s[0] === look.span)[1].toLowerCase()}. Excel and PDF have everything, CSV has the activity.</p>
      <div class="trio"><button class="btn main" data-act="report" data-v="xlsx">Excel</button><button class="btn" data-act="report" data-v="csv">CSV</button><button class="btn" data-act="report" data-v="pdf">PDF</button></div></section>`;
}

/* ---------- charts ---------- */
function steps(low, high, count = 4) {
  const rough = (high - low || 100) / count, mag = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 5, 10].map((k) => k * mag).find((k) => k >= rough), out = [];
  for (let v = Math.floor(low / step) * step; v < high + step; v += step) out.push(v);
  return out;
}
function chart(kind, a, W) {
  const p = look.place, H = 220, s = a.spots, line = kind === 'have', two = !line && !look.cat;
  const values = s.flatMap((x) => line ? [x.have] : two ? [x.income, x.spent] : [x.spent]), marks = steps(Math.min(0, ...values), Math.max(0, ...values));
  const L = 8 + 7.2 * Math.max(...marks.map((m) => short(m, p).length)), B = 24, T = 10, R = line ? 14 : 4, lo = marks[0], hi = marks[marks.length - 1];
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1)), slot = (W - L - R) / s.length, mid = (i) => L + slot * (i + .5), every = Math.ceil(46 / slot), f = (n) => n.toFixed(1);
  const col = (x, w, v, c) => { if (!v) return ''; const t = y(v), h = y(0) - t, r = Math.min(4, w / 2, h); return `<path class="${c}" d="M${f(x)} ${f(y(0))}v${f(r - h)}q0 ${f(-r)} ${f(r)} ${f(-r)}h${f(w - 2 * r)}q${f(r)} 0 ${f(r)} ${f(r)}v${f(h - r)}z"/>`; };
  const w = Math.min(24, Math.max(2, (slot * .7 - (two ? 2 : 0)) / (two ? 2 : 1)));
  const tip = (x) => esc(spotName(x, true) + '\n' + (line ? `Available ${signed(x.have, p)}` : (two ? `Income ${money(x.income, p)}\n` : '') + `Spent ${money(x.spent, p)}`));
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${line ? 'Available money over time' : two ? 'Income and spending over time' : 'Spending over time'}. The numbers are in the table below.">
    ${marks.map((m) => `<path class="${m ? 'grid' : 'base'}" d="M${f(L)} ${f(y(m))}H${W}"/><text class="tick" x="${f(L - 6)}" y="${f(y(m) + 4)}" text-anchor="end">${short(m, p)}</text>`).join('')}
    ${s.map((x, i) => (s.length - 1 - i) % every ? '' : `<text class="tick" x="${f(mid(i))}" y="${H - 6}" text-anchor="middle">${spotName(x)}</text>`).join('')}
    ${line ? `<path class="line three" d="${s.map((x, i) => `${i ? 'L' : 'M'}${f(mid(i))} ${f(y(x.have))}`).join('')}"/>${s.map((x, i) => i === s.length - 1 || s.length < 13 ? `<circle class="dot three" cx="${f(mid(i))}" cy="${f(y(x.have))}" r="4"/>` : '').join('')}`
      : s.map((x, i) => two ? col(mid(i) - w - 1, w, x.income, 'one') + col(mid(i) + 1, w, x.spent, 'two') : col(mid(i) - w / 2, w, x.spent, 'two')).join('')}
    ${s.map((x, i) => `<rect class="hit" x="${f(L + slot * i)}" y="0" width="${f(slot)}" height="${H - B}" data-tip="${tip(x)}"/>`).join('')}</svg>`;
}
// Sizes are set from here because the page forbids styles written into the HTML.
function drawCharts() {
  document.querySelectorAll('[data-w]').forEach((e) => { e.style.width = e.dataset.w + '%'; });
  const spots = document.querySelectorAll('[data-chart]'); if (!spots.length) return;
  const a = looked(); spots.forEach((e) => { e.innerHTML = chart(e.dataset.chart, a, Math.max(240, Math.floor(e.clientWidth))); });
}
const tipBox = document.querySelector('#tip');
function showTip(e) {
  const at = e.target.closest && e.target.closest('[data-tip]'); tipBox.hidden = !at; if (!at) return;
  tipBox.textContent = at.dataset.tip;
  const r = at.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top;
  tipBox.style.left = Math.max(8, Math.min(innerWidth - tipBox.offsetWidth - 8, x - tipBox.offsetWidth / 2)) + 'px';
  tipBox.style.top = (y - tipBox.offsetHeight - 14 < 8 ? y + 20 : y - tipBox.offsetHeight - 14) + 'px';
}
['pointermove', 'pointerdown', 'focusin'].forEach((k) => document.addEventListener(k, showTip));
['scroll', 'pointerleave', 'focusout'].forEach((k) => document.addEventListener(k, () => { tipBox.hidden = true; }, true));
let sizing; window.addEventListener('resize', () => { clearTimeout(sizing); sizing = setTimeout(() => { if (state && view === 'analysis') drawCharts(); }, 150); });

/* ---------- report files ---------- */
// Column kinds: t text, d date, m money, p percent. The same sheets feed Excel and PDF.
function reportSheets() {
  const p = look.place, a = Core.analyse(state, p, look.span), s = Core.summary(state, p, undefined, '30'), o = Core.owing(state, p, undefined, groupOwe().of[p]), mine = (l) => state[l].filter((x) => x.place === p), cards = mine('cards'), l = Core.limits(state, p);
  const spent = a.categories.reduce((x, r) => x + r[1], 0), left = (d) => Core.debtLeft(state, d), lines = newest(a.tx);
  return { a, s, p, sheets: [
    { name: 'Summary', cols: [['What', 't', 44], ['Amount', 'm', 20]], rows: [['Income in this period', a.income], ['Spent in this period', a.spent], ['Saved', a.income - a.spent], ['Spent a day', a.daily], ['Bank available now', s.bank], ['Cash available now', s.cash], ['Due in the next 30 days', s.owed], ['Total owed: cards, bills, loans, groups', o.owed], ['Left after paying everything', o.left], ['Cards: total owed', cards.reduce((n, c) => n + Core.cardOwed(state, c), 0)], ['Cards: bills to pay', cards.reduce((n, c) => n + Core.cardNow(state, c), 0)], ['Cards: total limit', l.limit], ['Cards: available limit', l.left]] },
    { name: 'By period', cols: [['From', 'd', 14], ['To', 'd', 14], ['Income', 'm', 16], ['Spent', 'm', 16], ['Saved', 'm', 16], ['Available at the end', 'm', 22]], rows: a.spots.map((x) => [x.from, x.to, x.income, x.spent, x.income - x.spent, x.have]) },
    { name: 'By category', cols: [['Category', 't', 34], ['Spent', 'm', 18], ['Share', 'p', 10]], rows: a.categories.map(([c, n]) => [c, n, n / spent]) },
    { name: 'Income sources', cols: [['Source', 't', 34], ['Income', 'm', 18], ['Share', 'p', 10]], rows: a.sources.map(([c, n]) => [c, n, n / a.income]) },
    { name: 'Activity', cols: activityCols, rows: lines.map(activityRow) },
    { name: 'Accounts', cols: [['Account', 't', 30], ['Kind', 't', 10], ['Available', 'm', 18]], rows: mine('banks').map((b) => [b.name, b.kind === 'cash' ? 'Cash' : 'Bank', Core.free(state, b)]) },
    { name: 'Cards', cols: [['Card', 't', 24], ['Due date', 'd', 13], ['Bill to pay', 'm', 16], ['Total owed', 'm', 16], ['Limit', 'm', 16], ['Available limit', 'm', 18]], rows: cards.map((c) => [c.name, c.due, Core.cardNow(state, c), Core.cardOwed(state, c), c.limit || null, c.limit ? c.limit - Core.cardOwed(state, c) : null]) },
    { name: 'Bills', cols: [['Bill', 't', 30], ['Next due', 'd', 13], ['Amount', 'm', 16], ['Repeats', 't', 18]], rows: mine('bills').filter((b) => !b.paid).map((b) => [b.name, b.due, b.amount, REPEAT[b.repeat]]) },
    { name: 'Loans', cols: [['Person', 't', 26], ['Direction', 't', 14], ['Left', 'm', 16], ['Full amount', 'm', 16], ['Due', 'd', 13]], rows: mine('debts').filter((d) => left(d) > 0).map((d) => [d.person, d.dir === 'owe' ? 'I owe' : 'Owed to me', left(d), d.amount, d.due || null]) },
    { name: 'On hold, not counted', cols: [['Held for', 't', 30], ['Account', 't', 24], ['Amount', 'm', 16]], rows: mine('holds').filter((h) => Core.holdLeft(state, h) > 0).map((h) => [h.name, sourceName(h.bankId), Core.holdLeft(state, h)]) }
  ].filter((x, i) => !i || x.rows.length) };
}
const activityCols = [['Date', 'd', 13], ['Type', 't', 20], ['Description', 't', 30], ['Category', 't', 20], ['Account or card', 't', 24], ['Amount', 'm', 16]];
const activityRow = (t) => [t.date, TYPES[t.type], t.note || t.category, t.category, t.type === 'move' ? `${sourceName(Core.bankOf(t))} to ${sourceName(t.toId)}` : sourceName(Core.onCard(t) ? t.cardId : Core.bankOf(t)), t.type === 'move' || Core.plus(t) ? t.amount : -t.amount];

function makeCsv(place, list) {
  // A leading = + - or @ in text would run as a formula in Excel, so it gets a quote mark in front.
  const cell = (v) => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  return '\ufeff' + [[...activityCols.map((c) => c[0]), 'Currency'], ...list.map((t) => { const r = activityRow(t); return [...r.slice(0, 5).map(cell), (r[5] / 100).toFixed(2), PLACE[place].currency]; })].map((r) => r.join(',')).join('\r\n') + '\r\n';
}
const crcs = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
// An .xlsx file is a zip of small XML files. This writes the zip without compression.
function zip(files) {
  const enc = new TextEncoder(), out = [], list = []; let at = 0;
  const put = (...parts) => parts.forEach((b) => { out.push(b); at += b.length; }), nums = (...n) => Uint8Array.from(n.flatMap(([v, size]) => Array.from({ length: size }, (_, i) => Math.floor(v / 256 ** i) % 256)));
  files.forEach(([name, text]) => {
    const data = enc.encode(text), n = enc.encode(name); let c = 0xffffffff; for (const b of data) c = crcs[(c ^ b) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0;
    const info = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [data.length, 4], [data.length, 4], [n.length, 2], [0, 2]];
    list.push([nums([0x02014b50, 4], [20, 2], ...info, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n]); put(nums([0x04034b50, 4], ...info), n, data);
  });
  const start = at; list.forEach((x) => put(...x)); const size = at - start;
  put(nums([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [start, 4], [0, 2]));
  return joinBytes(out);
}
function joinBytes(list) { const all = new Uint8Array(list.reduce((n, b) => n + b.length, 0)); let at = 0; list.forEach((b) => { all.set(b, at); at += b.length; }); return all; }
function makeXlsx({ sheets, p }) {
  const x = (v) => String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pack = 'http://schemas.openxmlformats.org/package/2006';
  const day = (iso) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8)) - Date.UTC(1899, 11, 30)) / 864e5), col = (i) => String.fromCharCode(65 + i), style = { t: 0, d: 2, m: 3, p: 4 };
  const cell = (v, kind, at) => v === null ? '' : kind === 't' ? `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>` : `<c r="${at}" s="${style[kind]}"><v>${kind === 'd' ? day(v) : kind === 'm' ? v / 100 : v}</v></c>`;
  const sheet = (s, n) => `${head}<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"${n ? '' : ' tabSelected="1"'}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[2]}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${s.cols.map((c, i) => `<c r="${col(i)}1" s="1" t="inlineStr"><is><t>${x(c[0])}</t></is></c>`).join('')}</row>${s.rows.map((r, j) => `<row r="${j + 2}">${r.map((v, i) => cell(v, s.cols[i][1], col(i) + (j + 2))).join('')}</row>`).join('')}</sheetData>${n && s.rows.length ? `<autoFilter ref="A1:${col(s.cols.length - 1)}${s.rows.length + 1}"/>` : ''}</worksheet>`;
  const sign = { IN: '[$₹-4009]', US: '[$$-409]' }[p] || `[$${symbol(p)}${symbol(p).length > 1 ? ' ' : ''}]`, number = (p === 'IN' ? '#,##,##0' : '#,##0') + (cents(p) ? '.00' : '');
  const cash = x(`${sign}${number};[Red]-${sign}${number}`);
  return zip([
    ['[Content_Types].xml', `${head}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${head}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${head}<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="${pack}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${head}<styleSheet xmlns="${ns}"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="${cash}"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A6650"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="165" applyNumberFormat="1"/><xf xfId="0" numFmtId="9" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s, i)])
  ]);
}
// Pages are drawn as pictures, so names in any language and every currency sign always print correctly.
function makePdf({ a, p, sheets }) {
  const W = 1240, H = 1754, M = 84, font = 'system-ui, "Segoe UI", Roboto, sans-serif', pages = []; let c, y;
  const ink = '#14241f', soft = '#52655e', rule = '#d5dfdb', green = '#0a6650', one = '#257de0', two = '#f47230';
  const say = (t, x, yy, size, o = {}) => { c.font = `${o.bold ? 600 : 400} ${size}px ${font}`; c.fillStyle = o.color || ink; c.textAlign = o.right ? 'right' : 'left'; t = String(t); if (o.max && c.measureText(t).width > o.max) { while (t && c.measureText(t + '…').width > o.max) t = t.slice(0, -1); t += '…'; } c.fillText(t, x, yy); };
  const page = () => { const e = document.createElement('canvas'); e.width = W; e.height = H; c = e.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); pages.push(e); y = M; };
  page();
  say(`What's Left: ${PLACE[p].name}`, M, y + 34, 42, { bold: true }); say(`${nice(a.from, p)} to ${nice(a.today, p)}, in ${PLACE[p].currency}. Money on hold is not counted in any total.`, M, y + 78, 22, { color: soft }); y += 130;
  [['Income', a.income], ['Spent', a.spent], ['Saved', a.income - a.spent], ['Spent a day', a.daily]].forEach(([t, n], i) => { const x = M + i * 272; c.fillStyle = '#eef3f1'; c.beginPath(); c.roundRect(x, y, 256, 110, 14); c.fill(); say(t, x + 18, y + 38, 20, { color: soft }); say(signed(n, p), x + 18, y + 82, 32, { bold: true, max: 222 }); }); y += 160;
  const top0 = y + 60, h = 300, max = Math.max(1, ...a.spots.flatMap((s) => [s.income, s.spent])), marks = steps(0, max), hi = marks[marks.length - 1], L = M + 120, slot = (W - M - L) / a.spots.length, bw = Math.min(34, slot * .32), at = (v) => top0 + h * (1 - v / hi);
  say('Income and spending', M, y + 24, 26, { bold: true }); [['Income', one, 780], ['Spent', two, 930]].forEach(([t, k, x]) => { c.fillStyle = k; c.fillRect(x, y + 8, 18, 18); say(t, x + 28, y + 24, 20, { color: soft }); });
  marks.forEach((m) => { c.fillStyle = m ? rule : soft; c.fillRect(L, at(m), W - M - L, m ? 1 : 2); say(short(m, p), L - 14, at(m) + 6, 18, { color: soft, right: true }); });
  a.spots.forEach((s, i) => { const x = L + slot * (i + .5); c.fillStyle = one; c.fillRect(x - bw - 1, at(s.income), bw, at(0) - at(s.income)); c.fillStyle = two; c.fillRect(x + 1, at(s.spent), bw, at(0) - at(s.spent)); if (!((a.spots.length - 1 - i) % Math.ceil(90 / slot))) { c.font = `18px ${font}`; const t = spotName(s); say(t, x - c.measureText(t).width / 2, at(0) + 30, 18, { color: soft }); } });
  y = top0 + h + 80;
  const show = (v, k) => v === null ? '' : k === 'm' ? signed(v, p) : k === 'p' ? Math.round(v * 100) + '%' : v;
  sheets.forEach((s) => {
    const total = s.cols.reduce((n, k) => n + k[2], 0), wide = W - 2 * M, x = []; s.cols.reduce((n, k) => { x.push(n); return n + k[2] / total * wide; }, M);
    const width = (i) => s.cols[i][2] / total * wide, right = (i) => 'mp'.includes(s.cols[i][1]);
    const row = (r, o) => { r.forEach((v, i) => say(v, right(i) ? x[i] + width(i) - 8 : x[i] + 8, y + 24, 18, { ...o, right: right(i), max: width(i) - 16 })); y += 34; };
    const top = (more) => { say(s.name + (more ? ', continued' : ''), M, y + 26, 26, { bold: true }); y += 44; c.fillStyle = green; c.fillRect(M, y, wide, 34); row(s.cols.map((k) => k[0]), { bold: true, color: '#fff' }); };
    if (y > H - M - 180) page(); top();
    s.rows.forEach((r) => { if (y > H - M - 60) { page(); top(true); } row(r.map((v, i) => show(v, s.cols[i][1])), {}); c.fillStyle = rule; c.fillRect(M, y, wide, 1); }); y += 40;
  });
  const enc = new TextEncoder(), out = [], spots = []; let size = 0;
  const put = (b) => { b = typeof b === 'string' ? enc.encode(b) : b; out.push(b); size += b.length; }, obj = (n, body) => { spots[n] = size; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  put('%PDF-1.4\n'); obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  pages.forEach((e, i) => {
    c = e.getContext('2d'); say(`Page ${i + 1} of ${pages.length}`, W - M, H - 36, 18, { color: soft, right: true });
    const n = 3 + i * 3, jpg = Uint8Array.from(atob(e.toDataURL('image/jpeg', .86).split(',')[1]), (k) => k.charCodeAt(0)), draw = 'q 595 0 0 842 0 0 cm /I Do Q';
    obj(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents ${n + 1} 0 R/Resources<</XObject<</I ${n + 2} 0 R>>>>>>`)); obj(n + 1, () => put(`<</Length ${draw.length}>>stream\n${draw}\nendstream`));
    obj(n + 2, () => { put(`<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`); put(jpg); put('\nendstream'); });
    e.width = 0; // gives the memory back
  });
  const start = size, count = 3 + pages.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${spots.slice(1).map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return joinBytes(out);
}
async function saveReport(kind) {
  if (!await ask('Save this report?', [['Country', PLACE[look.place].name], ['Period', SPANS.find((s) => s[0] === look.span)[1]], ['File', { xlsx: 'Excel', csv: 'CSV', pdf: 'PDF' }[kind]]], 'Save', false, 'Unlike a backup, a report is not locked with your password. Anyone who gets the file can read it.')) return;
  const r = reportSheets(), name = `whats-left-${PLACE[look.place].short.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-')}-${r.a.today}.${kind}`;
  if (kind === 'csv') await giveFile(name, makeCsv(r.p, newest(r.a.tx)), 'text/csv');
  else if (kind === 'xlsx') await giveFile(name, makeXlsx(r), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  else await giveFile(name, makePdf(r), 'application/pdf');
}
