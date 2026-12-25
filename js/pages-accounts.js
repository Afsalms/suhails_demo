/* GST in and out, cash and bank books, expenses, profit and loss, party statements */
const EXP_CATS = ['Rent', 'Salary', 'Electricity', 'Internet and phone', 'Transport', 'Tea and food', 'Packing and stickers', 'Repairs to shop', 'Advertising', 'Accountant', 'Bank charges', 'Other'];
const ACC = { Cash: 'Cash', Bank: 'Bank', Finance: 'Finance companies' };
const accOf = m => m === 'Cash' || m === 'Finance' ? m : 'Bank';

/* ---- Rules ---- */
function moneyRows() {
  const o = [], add = (ts, mode, t, amt, link, who) => amt && o.push({ ts, acc: accOf(mode), mode, t, in: amt > 0 ? amt : 0, out: amt < 0 ? -amt : 0, link, who: who || '' });
  const nm = id => id ? party(id).name : 'Walk-in';
  db.sales.forEach(s => s.pays.filter(p => p.mode !== 'Advance').forEach(p => add(s.ts, p.mode, `Bill ${s.no}`, p.amt, 'bill-' + s.id, nm(s.custId))));
  db.returns.filter(r => r.mode !== 'Account').forEach(r => add(r.ts, r.mode, `Refund ${r.no}`, -r.amt, 'cn-' + r.id, nm(r.custId)));
  db.payments.forEach(p => add(p.ts, p.mode, `${p.jobId ? (p.dir === 'in' ? 'Repair advance' : 'Advance returned') : p.dir === 'in' ? 'Received' : 'Paid'} ${p.no}`, p.dir === 'in' ? p.amt : -p.amt, p.jobId ? 'repair-' + p.jobId : 'person-' + p.partyId, nm(p.partyId)));
  db.purchases.forEach(x => add(x.ts, x.mode, `Purchase bill ${x.billNo}`, -x.paid, 'purchase-' + x.id, nm(x.suppId)));
  db.preturns.filter(r => r.mode !== 'Account').forEach(r => add(r.ts, r.mode, `Money back ${r.no}`, r.amt, 'dn-' + r.id, nm(r.suppId)));
  db.used.filter(b => b.mode !== 'Exchange').forEach(b => add(b.ts, b.mode, `Used phone ${b.no}`, -b.amt, 'unit-' + b.uid, b.seller));
  db.expenses.forEach(e => add(e.ts, e.mode, e.cat + (e.note ? `, ${e.note}` : ''), -e.amt, 'expenses', e.to));
  db.moves.forEach(v => { const t = `Moved from ${v.from} to ${v.to}` + (v.note ? `, ${v.note}` : ''); if (v.from !== 'Owner') add(v.ts, v.from, t, -v.amt, 'move'); if (v.to !== 'Owner') add(v.ts, v.to, t, v.amt, 'move'); });
  return o.sort((a, b) => a.ts - b.ts);
}
function book(acc, from, to) { // acc: Cash, Bank, Finance or all
  const all = moneyRows().filter(r => acc === 'all' || r.acc === acc);
  let bal = acc === 'all' ? sum(Object.values(db.openBal), x => x) : db.openBal[acc] || 0;
  all.filter(r => r.ts < from).forEach(r => bal += r.in - r.out);
  const open = r2(bal), rows = all.filter(r => r.ts >= from && r.ts < to).map(r => ({ ...r, bal: bal = r2(bal + r.in - r.out) }));
  return { open, rows, in: sum(rows, r => r.in), out: sum(rows, r => r.out), close: bal };
}
const accBal = acc => book(acc, Infinity, Infinity).open;

/* GST registers for a period. Input GST counts only when the seller has a GSTIN. */
const splitTax = (tax, inter) => inter ? { c: 0, s: 0, i: tax } : { c: tax / 2, s: tax / 2, i: 0 };
function gstOf(from, to) {
  const inR = x => x.ts >= from && x.ts < to, out = [], inn = [], hsn = {};
  const H = (l, q, taxable, tax) => { const h = hsn[l.hsn + '|' + l.gst] ||= { hsn: l.hsn, gst: l.gst, qty: 0, taxable: 0, tax: 0 }; h.qty += q; h.taxable += taxable; h.tax += tax; };
  db.sales.filter(inR).forEach(s => { const c = calcSale(s), p = s.custId && party(s.custId); c.lines.forEach(l => H(l, l.qty, l.taxable, l.tax)); out.push({ ts: s.ts, no: s.no, name: p ? p.name : 'Walk-in', gstin: p ? p.gstin : '', taxable: c.taxable, tax: c.tax, ...splitTax(c.tax, s.inter), total: c.total, used: sum(c.lines.filter(l => l.margin), l => l.tax), link: 'bill-' + s.id }); });
  db.returns.filter(inR).forEach(r => { const s = sale(r.saleId), p = r.custId && party(r.custId), tax = -sum(r.lines, l => l.tax), tb = -sum(r.lines, l => l.taxable); r.lines.forEach(l => H(s.lines[l.i], -l.qty, -l.taxable, -l.tax)); out.push({ ts: r.ts, no: r.no, name: p ? p.name : 'Walk-in', gstin: p ? p.gstin : '', taxable: tb, tax, ...splitTax(tax, s.inter), total: -r.amt, used: -sum(r.lines.filter(l => s.lines[l.i].margin), l => l.tax), link: 'cn-' + r.id, note: 'Credit note' }); });
  db.purchases.filter(inR).forEach(x => { const c = calcPurchase(x), p = party(x.suppId); inn.push({ ts: x.ts, no: x.billNo, name: p.name, gstin: p.gstin, ok: !!p.gstin, taxable: c.taxable, tax: c.tax, ...splitTax(c.tax, p.state !== db.shop.state), total: c.total, link: 'purchase-' + x.id }); });
  db.preturns.filter(inR).forEach(r => { const p = party(r.suppId); inn.push({ ts: r.ts, no: r.no, name: p.name, gstin: p.gstin, ok: !!p.gstin, taxable: -r.taxable, tax: -r.tax, ...splitTax(-r.tax, p.state !== db.shop.state), total: -r.amt, link: 'dn-' + r.id, note: 'Debit note' }); });
  db.expenses.filter(e => inR(e) && e.gst > 0).forEach(e => inn.push({ ts: e.ts, no: e.billNo || e.no, name: e.to || e.cat, gstin: e.gstin, ok: !!e.gstin, taxable: e.amt - e.gst, tax: e.gst, ...splitTax(e.gst, e.gstin && e.gstin.slice(0, 2) !== db.shop.gstin.slice(0, 2)), total: e.amt, link: 'expenses', note: 'Expense' }));
  const T = l => ({ c: sum(l, x => x.c), s: sum(l, x => x.s), i: sum(l, x => x.i), tax: sum(l, x => x.tax), taxable: sum(l, x => x.taxable), total: sum(l, x => x.total) });
  [out, inn].forEach(l => l.sort((a, b) => a.ts - b.ts));
  return { out, inn, O: T(out), I: T(inn.filter(x => x.ok)), lost: inn.filter(x => !x.ok), hsn: Object.values(hsn).sort((a, b) => b.taxable - a.taxable) };
}
/* Set-off order: IGST credit first (IGST, then CGST, then SGST); CGST and SGST credit never pay each other. */
function setOff(O, I, cf) {
  const due = { c: O.c, s: O.s, i: O.i }, cr = { c: I.c + cf.c, s: I.s + cf.s, i: I.i + cf.i };
  for (const k of ['c', 's', 'i']) if (due[k] < 0) { cr[k] -= due[k]; due[k] = 0; }
  for (const k of ['c', 's', 'i']) if (cr[k] < 0) { due[k] -= cr[k]; cr[k] = 0; } // more sent back than bought
  const use = (a, b) => { const x = Math.min(cr[a], due[b]); cr[a] -= x; due[b] -= x; };
  use('i', 'i'); use('i', 'c'); use('i', 's'); use('c', 'c'); use('s', 's'); use('c', 'i'); use('s', 'i');
  return { pay: due, left: cr };
}
const monStart = (t, k = 0) => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth() + k, 1); };
const firstTs = () => Math.min(Date.now(), ...[db.sales, db.purchases, db.expenses].flat().map(x => x.ts));
function gstMonth(from) {
  let cf = { c: 0, s: 0, i: 0 };
  for (let m = monStart(firstTs()); m < from; m = monStart(m, 1)) { const g = gstOf(m, monStart(m, 1)); cf = setOff(g.O, g.I, cf).left; }
  const g = gstOf(from, monStart(from, 1)); return { ...g, cf, ...setOff(g.O, g.I, cf) };
}
function profitLoss(from, to) {
  const s = stats(from, to), ex = {}; db.expenses.filter(e => e.ts >= from && e.ts < to).forEach(e => ex[e.cat] = (ex[e.cat] || 0) + e.amt - (e.gstin ? e.gst || 0 : 0));
  const tot = sum(Object.values(ex), x => x); return { s, ex, tot, net: s.profit - tot };
}

/* ---- Shared bits ---- */
const fyStart = () => { const d = new Date(); return +new Date(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1, 3, 1); };
let RG = { k: 'month', a: '', b: '' };
function range() {
  const t0 = dayStart(Date.now()), end = t0 + DAY;
  return { today: [t0, end], month: [monStart(t0), end], last: [monStart(t0, -1), monStart(t0)], fy: [fyStart(), end], own: [RG.a ? fromYmd(RG.a) : monStart(t0), RG.b ? dayStart(fromYmd(RG.b)) + DAY : end] }[RG.k];
}
const rangeBar = () => `<div class="row g-3 mb-3 noprint"><div class="col-sm-4"><label class="form-label" for="rk">Period</label><select id="rk" class="form-select">${opt([['today', 'Today'], ['month', 'This month'], ['last', 'Last month'], ['fy', 'This financial year'], ['own', 'Choose dates']], RG.k)}</select></div><div class="col-6 col-sm-4 rown"><label class="form-label" for="ra">From</label><input type="date" id="ra" class="form-control" value="${RG.a || ymd(range()[0])}"></div><div class="col-6 col-sm-4 rown"><label class="form-label" for="rb2">To</label><input type="date" id="rb2" class="form-control" value="${RG.b || ymd(Date.now())}"></div></div>`;
function bindRange(m, draw) { const f = () => { RG = { k: $('#rk').val(), a: $('#ra').val(), b: $('#rb2').val() }; $('.rown').prop('hidden', RG.k !== 'own'); if (RG.k === 'own' && RG.a && RG.b && RG.a > RG.b) return say('The From date is after the To date.', true); say(''); draw(...range()); }; m.on('change', '#rk,#ra,#rb2', f); f(); }
const span = (a, b) => ymd(a) === ymd(b - 1) ? dt(a) : `${dt(a)} to ${dt(b - 1)}`;
/* Excel copy: a CSV file where downloads work, the clipboard inside the preview. */
let SHEET = null;
const sheetBtn = () => `<button class="btn btn-line" id="xl"><i class="bi bi-file-earmark-spreadsheet"></i>${framed ? 'Copy for Excel' : 'Download for Excel'}</button>`;
const cell = v => typeof v === 'number' ? r2(v) : /^[=+\-@\t]/.test(v = String(v ?? '')) ? "'" + v : v;
$(document).on('click', '#xl', async () => {
  if (!SHEET) return; const rows = SHEET.rows.map(r => r.map(cell));
  if (framed) { try { await navigator.clipboard.writeText(rows.map(r => r.map(c => String(c).replace(/[\t\n]/g, ' ')).join('\t')).join('\n')); say('Copied. Open Excel and paste.'); } catch (e) { say('Copy is blocked here. Use the downloaded copy of the demo.', true); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = SHEET.name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); say('File downloaded. It opens in Excel.');
});
const kvr = (a, b, c = '') => `<div class="kv ${c}"><span>${a}</span><span>${b}</span></div>`;
const shopTop = (title, sub) => `<div class="top"><div><h2>${esc(db.shop.name)}</h2>${esc(db.shop.addr)}<br>GSTIN ${esc(db.shop.gstin)}</div><div class="text-sm-end"><h3>${title}</h3>${sub}</div></div>`;

/* ---- Accounts home ---- */
PAGES.accounts = () => {
  const due = db.parties.map(p => ({ p, b: balance(p) })), col = sum(due.filter(x => owesUs(x.p) && x.b > 0), x => x.b), pay = sum(due.filter(x => !owesUs(x.p) && x.b > 0), x => x.b) + sum(due.filter(x => isDealer(x.p) && x.b < 0), x => -x.b), g = gstMonth(monStart(Date.now())), pl = profitLoss(monStart(Date.now()), Date.now() + 1);
  const row = (h, t, d, v) => `<a class="row-a" href="#${h}" style="min-height:60px"><span><b>${t}</b><br><span class="mute">${d}</span></span><b class="text-end text-nowrap">${v}</b></a>`;
  return { html: `${head('Accounts', '', `<div class="d-flex flex-wrap gap-2">${btn('expense', 'plus-lg', 'Add expense', 'btn-primary')}${btn('move', 'arrow-left-right', 'Move money')}</div>`)}
<div class="figs"><div><div class="big">${rs(accBal('Cash'))}</div>cash in hand</div><div><div class="big">${rs(accBal('Bank'))}</div>in bank</div><div><div class="big">${rs(col)}</div>to collect</div><div><div class="big">${rs(pay)}</div>to pay suppliers</div></div>
<div class="half"><section><h2 class="mb-2">Statements</h2>${row('book-Cash', 'Cash book', 'Every cash entry with running balance', rs(accBal('Cash')))}${row('book-Bank', 'Bank book', 'UPI and card', rs(accBal('Bank')))}${row('book-Finance', 'Finance companies', 'EMI money still to come', rs(accBal('Finance')))}${row('book-all', 'Day book', 'All money in and out together', '')}${row('people', 'Customer and supplier statements', 'Open a name, then Statement', '')}${row('dealers', 'Dealer statements', 'Open a dealer, then Statement', '')}</section>
<section><h2 class="mb-2">This month</h2>${row('gst', 'GST', `Out ${rs(g.O.tax)}, in ${rs(g.I.tax)}`, (x => x > 0.5 ? 'To pay ' + rs(x) : 'Nothing to pay')(g.pay.c + g.pay.s + g.pay.i))}${row('pl', 'Profit and loss', 'Sales less cost and expenses', rs(pl.net))}${row('expenses', 'Expenses', 'Rent, salary, electricity and more', rs(sum(db.expenses.filter(e => e.ts >= monStart(Date.now())), e => e.amt)))}</section></div>` };
};

/* ---- Cash, bank and day book ---- */
PAGES.book = acc => {
  if (acc !== 'all' && !ACC[acc]) return null; const title = { Cash: 'Cash book', Bank: 'Bank book', Finance: 'Finance companies', all: 'Day book' }[acc];
  return { html: `${head(title, acc === 'Bank' ? 'UPI and card money' : acc === 'Finance' ? 'EMI money owed to you. When it reaches the bank, use Move money.' : '', `<div class="d-flex flex-wrap gap-2">${sheetBtn()}${printBtn('Print')}${btn('move', 'arrow-left-right', 'Move money')}</div>`, ['accounts', 'Accounts'])}${rangeBar()}<div id="bk"></div>${printNote}`,
    init(m) { bindRange(m, (a, b) => {
      const k = book(acc, a, b); SHEET = { name: title.replace(/ /g, '-') + '-' + ymd(a), rows: [['Date', 'Entry', 'Name', 'Account', 'In', 'Out', 'Balance'], ['', 'Opening balance', '', '', '', '', k.open], ...k.rows.map(r => [ymd(r.ts), r.t, r.who, r.mode, r.in || '', r.out || '', r.bal]), ['', 'Closing balance', '', '', k.in, k.out, k.close]] };
      $('#bk').html(`<article class="paper">${shopTop(title, span(a, b))}<div class="figs" style="border-top:0;padding-top:0;margin-bottom:8px"><div><div class="big">${rs(k.open)}</div>opening</div><div><div class="big">${rs(k.in)}</div>money in</div><div><div class="big">${rs(k.out)}</div>money out</div><div><div class="big">${rs(k.close)}</div>closing</div></div>${table([{ t: 'Entry' }, { t: 'In', n: 1 }, { t: 'Out', n: 1 }, { t: 'Balance', n: 1, l: 'Balance' }], k.rows.slice().reverse().map(r => ({ c: [`<a href="#${r.link}">${esc(r.t)}</a><br><span class="small">${dsm(r.ts)}${r.who ? ', ' + esc(r.who) : ''}, ${r.mode}</span>`, r.in ? `<span style="color:var(--ok)">+${inr(r.in)}</span>` : '', r.out ? '−' + inr(r.out) : '', inr(r.bal)] })), { empty: 'No entries in this period.' })}</article>`);
    }); } };
};

/* ---- Statement of one customer, dealer or supplier ---- */
PAGES.statement = id => {
  const p = party(id); if (!p || (!owesUs(p) && !isOwner())) return null; const c = owesUs(p);
  return { group: isDealer(p) ? 'dealers' : 'people', html: `${head('Statement', esc(p.name), `<div class="d-flex flex-wrap gap-2" id="sb"></div>`, ['person-' + id, esc(p.name)])}${rangeBar()}<div id="st"></div>${printNote}`,
    init(m) { bindRange(m, (a, b) => {
      const all = ledger(p), pre = all.filter(r => r.ts < a), rows = all.filter(r => r.ts >= a && r.ts < b), open = pre.length ? pre[pre.length - 1].bal : 0, close = rows.length ? rows[rows.length - 1].bal : open, D1 = sum(rows, r => r.d), C1 = sum(rows, r => r.c);
      const word = x => x > 0 ? (c ? `${inr(x)} to pay us` : `${inr(x)} we owe`) : x < 0 ? (isDealer(p) ? `${inr(-x)} we owe` : `${inr(-x)} in advance`) : 'Nothing due', dl = c ? 'Billed' : 'Bills', cl = c ? 'Received' : 'Paid';
      SHEET = { name: `Statement-${p.name.replace(/[^\w]+/g, '-')}`, rows: [['Date', 'Entry', dl, cl, 'Balance'], ['', 'Opening balance', '', '', open], ...rows.map(r => [ymd(r.ts), r.t, r.d || '', r.c || '', r.bal]), ['', 'Closing balance', D1, C1, close]] };
      $('#sb').html(`${waNum(p.phone) ? wa(p.phone, `${db.shop.name}\nStatement of ${p.name}, ${span(a, b)}\nOpening ${inr(open)}\n${rows.slice(-12).map(r => `${dsm(r.ts)}  ${r.t}: ${r.d ? inr(r.d) : '−' + inr(r.c)}`).join('\n')}\nBalance: ${word(close)}`, 'Send') : ''}${sheetBtn()}${printBtn('Print')}`);
      $('#st').html(`<article class="paper">${shopTop('Account statement', span(a, b))}<div class="mb-3"><b>${esc(p.name)}</b><br>${esc(p.phone)}${p.addr ? '<br>' + esc(p.addr) : ''}${p.gstin ? '<br>GSTIN ' + esc(p.gstin) : ''}</div>${table([{ t: 'Entry' }, { t: dl, n: 1 }, { t: cl, n: 1 }, { t: 'Balance', n: 1, l: 'Balance' }], [{ c: ['Opening balance', '', '', inr(open)] }, ...rows.map(r => ({ c: [`${r.link ? `<a href="#${r.link}">${esc(r.t)}</a>` : esc(r.t)}<br><span class="small">${dt(r.ts)}</span>`, r.d ? inr(r.d) : '', r.c ? '−' + inr(r.c) : '', inr(r.bal)] }))])}<div class="ft"><div></div><div>${kvr(dl, inr(D1)) + kvr(cl, inr(C1))}<div class="kv tot"><span>Balance</span><span>${inr(Math.abs(close))}</span></div><div class="text-end">${word(close)}</div></div></div></article>`);
    }); } };
};

/* ---- GST ---- */
PAGES.gst = () => {
  const now = monStart(Date.now()), ms = []; for (let m = now; ms.length < 12 && (m >= monStart(firstTs()) || !ms.length); m = monStart(m, -1)) ms.push([m, new Date(m).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })]);
  const T = [['sum', 'Summary'], ['out', 'GST out (sales)'], ['in', 'GST in (purchases)'], ['hsn', 'HSN summary']];
  return { html: `${head('GST', 'GST you collected, GST you paid, and what is left to pay.', `<div class="d-flex flex-wrap gap-2">${sheetBtn()}${printBtn('Print')}</div>`)}<div class="row g-3 mb-3 noprint"><div class="col-sm-5"><label class="form-label" for="gm">Month</label><select id="gm" class="form-select">${opt(ms)}</select></div></div><div class="seg noprint">${T.map(([k, x], i) => `<button data-t="${k}" class="${i ? '' : 'on'}">${x}</button>`).join('')}</div><div id="gs"></div><p class="mute small mt-3">Worked out from the bills in this app. Your accountant should match GST in with GSTR-2B before filing.</p>${printNote}`,
    init(m) {
      const f = () => {
        const from = +$('#gm').val(), t = m.find('.seg .on').data('t'), g = gstMonth(from), mon = $('#gm option:selected').text(), nm = `GST-${ymd(from).slice(0, 7)}`;
        const reg = (l, isOut) => { const tot = k => sum(l.filter(x => isOut || x.ok), x => x[k]); SHEET = { name: `${nm}-${isOut ? 'sales' : 'purchases'}`, rows: [['Date', 'Bill no.', 'Name', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Note'], ...l.map(x => [ymd(x.ts), x.no, x.name, x.gstin || '', x.taxable, x.c, x.s, x.i, x.total, x.note || (!isOut && !x.ok ? 'No GSTIN, not counted' : '')]), ['', 'Total', '', '', tot('taxable'), tot('c'), tot('s'), tot('i'), tot('total'), '']] };
          return `<div class="figs"><div><div class="big">${rs(tot('taxable'))}</div>before GST</div><div><div class="big">${rs(tot('c'))}</div>CGST</div><div><div class="big">${rs(tot('s'))}</div>SGST</div><div><div class="big">${rs(tot('i'))}</div>IGST</div></div>` + table([{ t: 'Bill' }, { t: 'Total', n: 1 }, { t: 'Taxable', n: 1, l: 'Taxable' }, { t: 'CGST', n: 1, l: 'CGST' }, { t: 'SGST', n: 1, l: 'SGST' }, { t: 'IGST', n: 1, l: 'IGST' }], l.slice().reverse().map(x => ({ go: x.link, c: [`<a href="#${x.link}"><b>${esc(x.name)}</b></a>${x.note ? ` <span class="tag">${x.note}</span>` : ''}${!isOut && !x.ok ? ' <span class="tag bad">No GSTIN</span>' : ''}<br><span class="mute small">${esc(x.no)}, ${dsm(x.ts)}${x.gstin ? ', ' + esc(x.gstin) : ''}</span>`, `<b>${rs2(x.total)}</b>`, rs2(x.taxable), rs2(x.c), rs2(x.s), rs2(x.i)] })), { empty: 'No bills in this month.' }); };
        if (t === 'out') { const b2b = g.out.filter(x => x.gstin), z = l => rs(sum(l, x => x.tax)); $('#gs').html(`<div class="note">To customers with GSTIN (B2B): ${z(b2b)} GST on ${plural(b2b.length, 'bill')}. Others (B2C): ${z(g.out.filter(x => !x.gstin))}.</div>` + reg(g.out, true)); }
        else if (t === 'in') $('#gs').html((g.lost.length ? `<div class="note warn">${plural(g.lost.length, 'bill')} without the seller’s GSTIN. ${rs(sum(g.lost, x => x.tax))} GST is not counted. Add the GSTIN to claim it.</div>` : '') + reg(g.inn, false));
        else if (t === 'hsn') { SHEET = { name: nm + '-HSN', rows: [['HSN/SAC', 'GST %', 'Quantity', 'Taxable', 'GST'], ...g.hsn.map(h => [h.hsn, h.gst, h.qty, h.taxable, h.tax])] }; $('#gs').html(table([{ t: 'HSN/SAC' }, { t: 'GST', n: 1 }, { t: 'Quantity', l: 'Quantity' }, { t: 'Taxable', n: 1, l: 'Taxable' }], g.hsn.map(h => ({ c: [`<b>${esc(h.hsn)}</b> <span class="mute">at ${h.gst}%</span>`, `<b>${rs2(h.tax)}</b>`, h.qty, rs2(h.taxable)] })), { empty: 'No sales in this month.' })); }
        else {
          const pay = g.pay.c + g.pay.s + g.pay.i, left = g.left.c + g.left.s + g.left.i, cf = g.cf.c + g.cf.s + g.cf.i, R = [['GST out, sales less returns', g.O], ['GST in, purchases less returns, and expenses', g.I], ['Credit left from last month', g.cf], ['To pay', g.pay], ['Credit for next month', g.left]];
          SHEET = { name: nm + '-summary', rows: [['', 'CGST', 'SGST', 'IGST', 'Total'], ...R.map(([a, x]) => [a, x.c, x.s, x.i, x.c + x.s + x.i])] };
          const used = sum(g.out, x => x.used), mx = Math.max(1, g.O.tax, g.I.tax + cf);
          $('#gs').html(`<article class="paper">${shopTop('GST summary', mon)}<div class="half mb-4"><div><div>${pay > .5 ? 'GST to pay' : 'Nothing to pay. Credit left'}</div><div class="big" style="font-size:3.4rem">${rs(pay > .5 ? pay : left)}</div></div><div>${hbars([['GST out', g.O.tax], ['GST in', g.I.tax], ...(cf > .5 ? [['Old credit', cf]] : [])])}</div></div>${table([{ t: '' }, { t: 'Total', n: 1 }, { t: 'CGST', n: 1, l: 'CGST' }, { t: 'SGST', n: 1, l: 'SGST' }, { t: 'IGST', n: 1, l: 'IGST' }], R.map(([a, x], i) => ({ c: [i === 3 ? `<b>${a}</b>` : a, `<b>${rs2(x.c + x.s + x.i)}</b>`, rs2(x.c), rs2(x.s), rs2(x.i)] })))}${used > .5 ? `<p class="small mt-3 mb-0">GST out includes ${rs2(used)} on used phones, charged on the margin only.</p>` : ''}</article>`);
        }
      };
      m.on('change', '#gm', f).on('click', '.seg button', e => { m.find('.seg button').removeClass('on'); $(e.target).addClass('on'); f(); }); f();
    } };
};

/* ---- Profit and loss ---- */
PAGES.pl = () => ({ html: `${head('Profit and loss', '', `<div class="d-flex flex-wrap gap-2">${sheetBtn()}${printBtn('Print')}</div>`, ['accounts', 'Accounts'])}${rangeBar()}<div id="pb"></div>${printNote}`,
  init(m) { bindRange(m, (a, b) => {
    const x = profitLoss(a, b), s = x.s, ex = Object.entries(x.ex).sort((p, q) => q[1] - p[1]);
    SHEET = { name: 'Profit-and-loss-' + ymd(a), rows: [['Sales before GST', s.taxable + 0], ['Cost of items sold', -s.cost], ['Gross profit', s.profit], ...ex.map(([k, v]) => [k, -v]), ['Total expenses', -x.tot], ['Net profit', x.net]] };
    $('#pb').html(`<article class="paper" style="max-width:720px">${shopTop('Profit and loss', span(a, b))}${kvr('Sales before GST', rs2(s.profit + s.cost)) + kvr('Cost of items sold', '−' + rs2(s.cost))}<div class="kv" style="border-top:1px solid #000"><b>Gross profit</b><b>${rs2(s.profit)}</b></div><h3 class="mt-3 mb-1">Expenses</h3>${ex.map(([k, v]) => kvr(k, '−' + rs2(v))).join('') || '<p>No expenses entered.</p>'}${kvr('Total expenses', '−' + rs2(x.tot))}<div class="kv tot"><span>${x.net < 0 ? 'Net loss' : 'Net profit'}</span><span>${rs(Math.abs(x.net))}</span></div></article>`);
    SHEET.rows[0][1] = s.profit + s.cost;
  }); } });

/* ---- Expenses ---- */
PAGES.expenses = () => ({ html: `${head('Expenses', '', `<div class="d-flex flex-wrap gap-2">${sheetBtn()}${btn('expense', 'plus-lg', 'Add expense', 'btn-primary')}</div>`, ['accounts', 'Accounts'])}${rangeBar()}<div id="xb"></div>`,
  init(m) {
    let last; const draw = (a, b) => { last = [a, b]; const l = db.expenses.filter(e => e.ts >= a && e.ts < b).sort((x, y) => y.ts - x.ts); SHEET = { name: 'Expenses-' + ymd(a), rows: [['Date', 'No.', 'Type', 'Paid to', 'Note', 'By', 'GST', 'Amount'], ...l.map(e => [ymd(e.ts), e.no, e.cat, e.to, e.note, e.mode, e.gst || 0, e.amt])] }; $('#xb').html(`<p class="mute">${inr(sum(l, e => e.amt))} in ${plural(l.length, 'entry').replace('entrys', 'entries')}</p>` + table([{ t: 'Expense' }, { t: 'Amount', n: 1 }, { t: 'Paid to' }, { t: '', n: 1 }], l.map(e => ({ c: [`<b>${esc(e.cat)}</b>${e.note ? ', ' + esc(e.note) : ''}<br><span class="mute small">${e.no}, ${dt(e.ts)}, ${e.mode}</span>`, `<b>${inr(e.amt)}</b>${e.gst ? `<br><span class="mute small">GST ${inr(e.gst)}</span>` : ''}`, esc(e.to), `<span id="d${e.id}"><button class="btn btn-link p-0" data-xd="${e.id}">Delete</button></span>`] })), { empty: 'No expenses in this period.' })); };
    m.on('click', '[data-xd]', e => { const i = $(e.target).data('xd'); $('#d' + i).html(`Delete it? <button class="btn btn-link text-danger p-0" data-xy="${i}">Yes</button> <button class="btn btn-link p-0" data-xn>No</button>`); }).on('click', '[data-xn]', () => draw(...last)).on('click', '[data-xy]', e => { db.expenses = db.expenses.filter(x => x.id !== $(e.target).data('xy')); commit(); draw(...last); say('Expense deleted.'); });
    bindRange(m, draw);
  } });
PAGES.expense = () => ({ html: `${head('Add expense', '', '', ['accounts', 'Accounts'])}<form id="ef" novalidate style="max-width:760px"><div class="row g-3">${fld('cat', 'Type', '', { options: [['', 'Choose'], ...EXP_CATS], attr: 'required' })}${fld('amt', 'Amount paid ₹', '', { num: 1, attr: 'required', help: 'Full amount, with GST if any.' })}${fld('mode', 'Paid by', 'Cash', { options: ['Cash', 'UPI', 'Card'] })}${fld('date', 'Date', ymd(Date.now()), { type: 'date', attr: `required max="${ymd(Date.now())}"` })}${fld('to', 'Paid to', '', { attr: 'maxlength="80"' })}${fld('note', 'Note', '', { attr: 'maxlength="120"' })}</div><details class="mt-3"><summary>This bill has GST</summary><div class="row g-3 pt-2">${fld('gst', 'GST in the bill ₹', '', { num: 1, col: 'col-sm-4' })}${fld('gstin', 'Seller’s GSTIN', '', { col: 'col-sm-4', attr: 'maxlength="15"', help: 'Needed to count it as GST in.' })}${fld('billNo', 'Bill number', '', { col: 'col-sm-4', attr: 'maxlength="30"' })}</div></details><button class="btn btn-primary mt-4">Save expense</button></form>`,
  init() { $('#ef').validate({ ignore: '', rules: { amt: { money: true, min: 1 }, gst: { money: true }, gstin: { gstin: true } }, submitHandler: f => {
    const d = formData(f); if (+d.gst > 0 && +d.gst > +d.amt * .29) return formErr(f, 'gst', 'This is too high for the amount paid.'); if (+d.gst > 0 && !d.gstin.trim()) return formErr(f, 'gstin', 'Enter the GSTIN, or leave the GST empty.');
    const ts = d.date === ymd(Date.now()) ? Date.now() : fromYmd(d.date) + 12 * 36e5; if (d.mode === 'Cash' && accBal('Cash') < +d.amt) return formErr(f, 'amt', `Cash in hand is only ${inr(accBal('Cash'))}.`);
    db.expenses.push({ id: nextId('e'), no: docNo('EX', ts), ts, cat: d.cat, amt: +d.amt, mode: d.mode, to: d.to.trim(), note: d.note.trim(), gst: +d.gst || 0, gstin: d.gstin.trim().toUpperCase(), billNo: d.billNo.trim(), by: user }); commit(); go('expenses'); later('Expense saved.');
  } }); } });

/* ---- Move money ---- */
PAGES.move = () => ({ html: `${head('Move money', 'Cash put in the bank, EMI money received, or money the owner puts in or takes.', '', ['accounts', 'Accounts'])}<form id="vf" novalidate style="max-width:760px"><div class="row g-3">${fld('from', 'From', 'Cash', { options: ['Cash', 'Bank', 'Finance', 'Owner'] })}${fld('to', 'To', 'Bank', { options: ['Bank', 'Cash', 'Owner'] })}${fld('amt', 'Amount ₹', '', { num: 1, attr: 'required' })}${fld('note', 'Note', '', { attr: 'maxlength="80"' })}</div><button class="btn btn-primary mt-4">Move money</button></form><h2 class="mt-5 mb-2">Earlier</h2>${table([{ t: 'Entry' }, { t: 'Amount', n: 1 }], db.moves.slice().sort((a, b) => b.ts - a.ts).slice(0, 15).map(v => ({ c: [`${v.from} to ${v.to}${v.note ? ', ' + esc(v.note) : ''}<br><span class="mute small">${when(v.ts)}</span>`, `<b>${inr(v.amt)}</b>`] })), { empty: 'Nothing moved yet.' })}
<section class="panel mt-4" style="max-width:760px"><h2>Opening balance</h2><p>Money you had when you started using the app.</p><form id="of" novalidate class="row g-3">${fld('oc', 'Cash ₹', db.openBal.Cash, { num: 1, attr: 'required', col: 'col-6 col-sm-4' })}${fld('ob', 'Bank ₹', db.openBal.Bank, { num: 1, attr: 'required', col: 'col-6 col-sm-4' })}<div class="col-sm-4 d-flex align-items-end"><button class="btn btn-line">Save opening</button></div></form></section>`,
  init() {
    $('#vf').validate({ rules: { amt: { money: true, min: 1 } }, submitHandler: f => { const d = formData(f); if (d.from === d.to) return formErr(f, 'to', 'Choose a different place.'); if (d.from !== 'Owner' && +d.amt > accBal(d.from) + .5) return formErr(f, 'amt', `Only ${inr(accBal(d.from))} there.`); db.moves.push({ id: nextId('v'), ts: Date.now(), from: d.from, to: d.to, amt: +d.amt, note: d.note.trim(), by: user }); commit(); go('accounts'); later('Money moved.'); } });
    $('#of').validate({ rules: { oc: { money: true }, ob: { money: true } }, submitHandler: f => { const d = formData(f); db.openBal.Cash = +d.oc; db.openBal.Bank = +d.ob; commit(); say('Opening balance saved.'); } });
  } });
