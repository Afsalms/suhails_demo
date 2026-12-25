/* Home, billing, returns, purchases */
const DKEY = 'phonedesk.draft';
const blankSale = () => ({ to: 'customer', dealer: '', lines: [], cust: { phone: '', name: '', state: '', gstin: '' }, disc: '', ex: null, pay: { Cash: '', UPI: '', Card: '', Finance: '' }, ref: '' });
const blankBuy = () => ({ suppId: '', billNo: '', date: '', lines: [], active: -1, half: '', paid: '', mode: 'UPI' });
let D = blankSale(), B = blankBuy();
try { const d = JSON.parse(localStorage.getItem(DKEY)); if (d) { D = { ...blankSale(), ...d.D }; B = { ...blankBuy(), ...d.B }; } } catch (e) { }
const saveDraft = () => { try { localStorage.setItem(DKEY, JSON.stringify({ D, B })); } catch (e) { } };
const selDealer = () => D.to === 'dealer' && D.dealer ? party(D.dealer) : null;
const reprice = () => D.lines.filter(l => !l.svc).forEach(l => { const n = l.uid ? lineUnit(unit(l.uid), D.to === 'dealer') : lineItem(product(l.pid), 1, D.to === 'dealer'); if (l.rate === l.list) l.rate = n.list; l.list = n.list; });
const cleanDrafts = () => { if (D.dealer && !isDealer(party(D.dealer))) D.dealer = ''; D.lines = D.lines.filter(l => l.svc || l.uid ? unit(l.uid)?.status === 'stock' : product(l.pid)); B.lines = B.lines.filter(l => product(l.pid)); if (B.active >= B.lines.length) B.active = B.lines.length - 1; };

function sampleCodes(list) {
  return `<div class="try">${list.map(([c, a, b]) => `<button type="button" data-scan="${esc(c)}"><b>${esc(a)}</b><br><span class="mute imei">${esc(b || c)}</span></button>`).join('')}</div>`;
}
const hbars = (rows, fmt = rs) => { const m = Math.max(1, ...rows.map(r => r[1])); return rows.map(r => `<div class="hb"><span>${esc(r[0])}</span><i style="width:${Math.max(0, r[1]) / m * 100}%"></i><b class="num">${fmt(r[1])}</b></div>`).join(''); };

PAGES.home = () => {
  const t0 = dayStart(Date.now()), s = stats(t0, t0 + DAY), week = [6, 5, 4, 3, 2, 1, 0].map(k => ({ d: t0 - k * DAY, v: stats(dayStart(t0 - k * DAY + 36e5), dayStart(t0 - k * DAY + 36e5) + DAY).total }));
  const mx = Math.max(1, ...week.map(w => w.v)), col = { Cash: '#1b3fcb', UPI: '#5f7ee8', Card: '#122a86', Finance: '#9db0f3' };
  const mon = Object.entries(s.money).filter(([, v]) => v.in > 0), mt = sum(mon, m => m[1].in);
  const low = db.products.filter(isLow), owe = db.parties.filter(owesUs).map(p => ({ p, b: balance(p), o: openBills(p)[0] })).filter(x => x.b > 0).sort((a, b) => b.b - a.b);
  const jobs = db.jobs.filter(jobOpen).sort((a, b) => (b.status === 'Ready') - (a.status === 'Ready') || a.due - b.due);
  const u = stockUnits(db.products[1].id)[0] || db.units.find(x => x.status === 'stock'), sold = db.units.filter(x => x.status === 'sold').slice(-1)[0], acc = db.products.find(p => p.type === 'acc' && p.qty > 0), jb = jobs[0];
  const codes = [u && [u.imei, unitName(u), 'IMEI, adds it to a bill'], acc && [acc.ean, acc.name, 'Barcode, adds it to a bill'], sold && [sold.imei, unitName(sold), 'Sold phone, shows its history'], jb && [jb.no, jb.device, 'Repair slip, opens the job']].filter(Boolean);
  return {
    hint: 'Scan a phone, accessory, bill or repair slip',
    html: `<section class="today"><div><h1 style="font-size:1.45rem">Sold today</h1><div class="big">${rs(s.total)}</div><div class="split">${mon.map(([m, v]) => `<i style="width:${v.in / mt * 100}%;background:${col[m]}"></i>`).join('')}</div><div class="small">${mon.length ? mon.map(([m, v]) => `<span class="me-3"><i class="bi bi-square-fill" style="color:${col[m]}"></i> ${m} ${rs(v.in)}</span>`).join('') : 'No money received yet today.'}${s.exch ? `<span>Old phones taken ${rs(s.exch)}</span>` : ''}</div><p class="mb-0 mt-2">${plural(s.count, 'bill')}${isOwner() ? `, profit ${rs(s.profit)} after GST` : ''}</p></div>
<div class="week" role="img" aria-label="Sales in the last 7 days">${week.map((w, i) => `<div class="${i === 6 ? 'now' : ''}"><span>${w.v >= 1000 ? (w.v / 1000).toFixed(1) + 'k' : Math.round(w.v)}</span><i style="height:calc((100% - 58px) * ${Math.max(.01, w.v / mx).toFixed(3)})"></i>${i === 6 ? 'Today' : new Date(w.d).toLocaleDateString('en-IN', { weekday: 'short' })}</div>`).join('')}</div></section>
<div class="acts"><a href="#sell"><i class="bi bi-upc-scan"></i>New bill</a><a href="#receive"><i class="bi bi-box-arrow-in-down"></i>Add stock</a><a href="#usedbuy"><i class="bi bi-arrow-left-right"></i>Buy used phone</a><a href="#repair-new"><i class="bi bi-tools"></i>New repair</a></div>
<div class="note"><b>No scanner with you?</b> Tap a code to see what a scan does. Sample stock.<div class="mt-2">${sampleCodes(codes)}</div></div>
<div class="half"><section><h2 class="mb-2">Repairs in the shop</h2>${jobs.slice(0, 5).map(j => `<a class="row-a" href="#repair-${j.id}"><span><b>${esc(j.device)}</b><br><span class="mute">${esc(party(j.custId).name)}, due ${dueWord(j.due)}</span></span>${jobTag(j)}</a>`).join('') || '<div class="empty">No open repairs.</div>'}</section>
<section><h2 class="mb-2">Money to collect</h2>${owe.slice(0, 5).map(x => `<a class="row-a" href="#person-${x.p.id}"><span><b>${esc(x.p.name)}</b>${isDealer(x.p) ? ' <span class="tag">Dealer</span>' : ''}<br><span class="mute">Oldest due since ${x.o ? dsm(x.o.ts) : ''}</span></span><b>${inr(x.b)}</b></a>`).join('') || '<div class="empty">Nobody owes you money.</div>'}</section>
<section><h2 class="mb-2">Running low</h2>${low.slice(0, 6).map(p => `<a class="row-a" href="#item-${p.id}"><span>${esc(p.name)}</span><span class="tag ${qtyOf(p) ? 'warn' : 'bad'}">${qtyOf(p) ? qtyOf(p) + ' left' : 'Out of stock'}</span></a>`).join('') || '<div class="empty">Everything is above its low-stock level.</div>'}</section>
<section><h2 class="mb-2">Latest bills</h2>${db.sales.slice().sort((a, b) => b.ts - a.ts).slice(0, 5).map(b => `<a class="row-a" href="#bill-${b.id}"><span><b>${esc(b.lines[0].name)}</b>${b.lines.length > 1 ? ` and ${b.lines.length - 1} more` : ''}<br><span class="mute">${esc(b.custId ? party(b.custId).name : 'Walk-in')}, ${when(b.ts)}</span></span><b>${inr(calcSale(b).total)}</b></a>`).join('')}</section></div>`
  };
};

/* ---- New bill ---- */
function addToBill(r) {
  let l, isNew = true;
  if (r.kind === 'unit') {
    const u = r.unit;
    if (u.status !== 'stock') { say(u.status === 'faulty' ? `${unitName(u)} is marked faulty. Put it back in stock first, under Returns.` : u.status === 'returned' ? `${unitName(u)} was sent back to the supplier.` : `${unitName(u)} is already sold.`, true); return false; }
    if (D.lines.some(x => x.uid === u.id)) { say(`${unitName(u)} is already on this bill.`, true); return false; }
    l = lineUnit(u, D.to === 'dealer');
  } else if (r.kind === 'product') {
    const p = r.product;
    if (tracked(p)) { say(qtyOf(p) ? `Scan the ${p.type === 'phone' ? 'IMEI' : 'serial number'} on the ${p.name} box. The barcode alone doesn’t tell which piece is sold.` : `${p.name} is out of stock.`, true); return false; }
    const have = D.lines.find(x => x.pid === p.id && !x.uid), n = have ? have.qty : 0;
    if (p.qty < n + 1) { say(p.qty ? `Only ${p.qty} of ${p.name} in stock.` : `${p.name} is out of stock.`, true); return false; }
    if (have) { have.qty++; l = have; isNew = false; } else l = lineItem(p, 1, D.to === 'dealer');
  } else { say(r.kind === 'newimei' ? `IMEI ${r.s.imeis[0]} is not in stock. Enter the purchase first.` : r.kind === 'none' ? `${r.s.raw} is not in your stock list.` : 'That is a slip, not an item to sell.', true); return false; }
  if (isNew) D.lines.push(l);
  saveDraft(); say(isNew ? `Added ${l.name}, ${inr(l.rate)}` : `${l.name}, now ${l.qty}`); return l;
}
function startBill(r) { const l = addToBill(r); if (l) { const m = $('#said').text(); go('sell'); setTimeout(() => say(m), 30); } }
const saleCalc = () => calcSale({ lines: D.lines, disc: D.disc, ex: D.ex, pays: MODES.map(m => ({ mode: m, amt: +D.pay[m] || 0 })) });

PAGES.sell = () => {
  cleanDrafts();
  const acu = db.units.find(x => x.status === 'stock' && x.pid && product(x.pid).type === 'ac');
  const u = db.units.filter(x => x.status === 'stock' && !x.used)[0], us = db.units.find(x => x.status === 'stock' && x.used), a = db.products.filter(p => p.type === 'acc' && p.qty > 0).slice(0, 2);
  const f = D.cust, dl = D.to === 'dealer', dealers = db.parties.filter(isDealer);
  return {
    hint: 'Scan each item for this bill',
    onScan: r => { const l = addToBill(r); if (l) draw(D.lines.indexOf(l)); },
    html: `${head('New bill', 'Scan the IMEI of a phone, the serial number of an AC, or the barcode of any other item.', '<button class="btn btn-link" id="clear">Clear bill</button>')}
<div class="two"><div><div id="lines"></div>
<div id="tryit" class="mb-3"><p class="mute mb-2">Sample codes to try:</p>${sampleCodes([u && [u.imei, unitName(u)], a[0] && [a[0].ean, a[0].name], a[1] && [a[1].code, a[1].name, 'QR label ' + a[1].code], us && [us.imei, unitName(us) + ' (used)'], acu && [acu.imei, unitName(acu)]].filter(Boolean))}</div>
<section class="panel"><h2>Installation or service charge</h2><form id="svc" novalidate class="row g-2 align-items-start">${fld('sname', 'Charge for', 'AC installation', { col: 'col-sm-6', attr: 'required maxlength="60"' })}${fld('samt', 'Amount with GST ₹', '', { num: 1, col: 'col-7 col-sm-3', attr: 'required' })}<div class="col-5 col-sm-3"><button class="btn btn-line w-100" style="margin-top:28px">Add</button></div></form></section>
<section class="panel"${dl ? ' hidden' : ''}><h2>Old phone in exchange</h2><div id="ex"></div></section></div>
<form id="pay" novalidate><section class="panel"><h2>Sell to</h2><div class="seg" style="margin-top:-8px">${[['customer', 'Customer'], ['dealer', 'Dealer']].map(([k, x]) => `<button type="button" data-to="${k}" class="${D.to === k ? 'on' : ''}" aria-pressed="${D.to === k}">${x}</button>`).join('')}</div><div class="row g-3">
${dl ? `${fld('dealer', 'Dealer', D.dealer, { col: 'col-12', options: [['', 'Choose'], ...dealers.map(p => [p.id, `${p.name}, ${p.addr}`])], attr: 'required', help: 'Items change to the dealer price.' })}<div class="col-12" id="known"></div><div class="col-12"><a href="#personadd-dealer">Add a new dealer</a></div>` : `
${fld('phone', 'Mobile number', f.phone, { col: 'col-12', attr: 'inputmode="numeric" maxlength="10" autocomplete="off"', help: 'Needed for phones, ACs, exchange and credit.' })}
${fld('name', 'Name', f.name, { col: 'col-12', attr: 'autocomplete="off" maxlength="80"' })}<div class="col-12" id="known"></div>
<details class="col-12"${f.gstin || f.state ? ' open' : ''}><summary>GSTIN and state (business customer)</summary><div class="row g-3 pt-2">${fld('gstin', 'GSTIN', f.gstin, { attr: 'maxlength="15" autocapitalize="characters"' })}${fld('state', 'State', f.state || db.shop.state, { options: STATES })}</div></details>`}</div></section>
<section class="panel"><h2>Payment</h2><div class="row g-3">${fld('disc', 'Discount ₹', D.disc, { num: 1, col: 'col-12' })}</div><div id="tot" class="my-3"></div>
<div class="d-flex flex-wrap gap-2 mb-3">${['Cash', 'UPI', 'Card'].map(m => `<button type="button" class="btn btn-line" data-full="${m}">All in ${m}</button>`).join('')}</div>
<div class="row g-3">${MODES.map(m => fld('p' + m, m === 'Finance' ? 'Finance (EMI)' : m, D.pay[m], { num: 1, col: 'col-6' })).join('')}${fld('ref', 'UPI, card or loan reference', D.ref, { col: 'col-12', attr: 'maxlength="40"', help: 'Needed when finance is used.' })}</div>
<div id="duebox" class="mt-3"></div><div id="err" class="mt-3"></div><button class="btn btn-primary w-100" style="min-height:54px;font-size:1.1rem">Save bill</button></section></form></div>`,
    init() {
      const $f = $('#pay');
      $('#clear').on('click', () => { D = blankSale(); saveDraft(); render(); });
      const rd = () => { const d = formData($f[0]); if (dl) D.dealer = d.dealer; else D.cust = { phone: d.phone.trim(), name: d.name.trim(), gstin: d.gstin.trim().toUpperCase(), state: d.state === db.shop.state ? '' : d.state }; D.disc = d.disc; D.ref = d.ref.trim(); MODES.forEach(m => D.pay[m] = d['p' + m]); saveDraft(); };
      $f.on('input change', 'input,select', e => {
        if (e.target.name === 'phone' && e.type === 'input' && /^\d{10}$/.test(e.target.value)) { const p = db.parties.find(p => p.type === 'customer' && p.phone === e.target.value); if (p) { $('#f-name').val(p.name); $('#f-gstin').val(p.gstin); $('#f-state').val(p.state); } }
        rd(); totals();
      });
      $('[data-full]').on('click', e => { MODES.forEach(m => $('#f-p' + m).val('')); const c = calcSale({ ...D, pays: [] }); $('#f-p' + $(e.target).data('full')).val(Math.max(0, c.total - c.ex) || ''); rd(); totals(); });
      const rules = { phone: { mobile: true }, gstin: { gstin: true }, disc: { money: true } }; MODES.forEach(m => rules['p' + m] = { money: true });
      $f.validate({ rules, submitHandler() { rd(); saveBill(); } });
      const L = $('#lines');
      L.on('click', '[data-d]', e => { const l = D.lines[$(e.currentTarget).closest('.stk').data('i')], q = l.qty + +$(e.currentTarget).data('d'); if (q < 1) return; if (q > product(l.pid).qty) return say(`Only ${product(l.pid).qty} of ${l.name} in stock.`, true); l.qty = q; saveDraft(); draw(); })
        .on('click', '[data-rm]', e => { const i = $(e.currentTarget).closest('.stk').data('i'); say(`Removed ${D.lines[i].name}`); D.lines.splice(i, 1); saveDraft(); draw(); })
        .on('input', '.rate', e => { const l = D.lines[$(e.target).closest('.stk').data('i')], v = e.target.value; const ok = /^\d+(\.\d{1,2})?$/.test(v) && +v > 0; $(e.target).toggleClass('is-invalid', !ok); if (ok) { l.rate = +v; $(e.target).closest('.stk').find('.amt').text(inr(l.rate * l.qty)); saveDraft(); totals(); } });
      $('[data-to]').on('click', e => { const to = $(e.target).data('to'); if (to === D.to) return; D.to = to; if (to === 'dealer') D.ex = null; reprice(); MODES.forEach(m => D.pay[m] = ''); saveDraft(); render(); say(to === 'dealer' ? 'Dealer prices are used on this bill.' : 'Normal prices are used on this bill.'); });
      $('#svc').validate({ rules: { samt: { money: true, min: 1 } }, submitHandler: f => { const x = formData(f); D.lines.push(lineService(x.sname.trim(), +x.samt)); $('#f-samt').val(''); saveDraft(); draw(D.lines.length - 1); say(`Added ${x.sname.trim()}, ${inr(+x.samt)}`); } });
      drawEx(); draw();
    }
  };
};
function draw(flash = -1) {
  $('#tryit').toggle(D.lines.length < 3);
  $('#lines').html(D.lines.map((l, i) => `<article class="stk${i === flash ? ' new' : ''}" data-i="${i}"><div class="qr">${l.svc ? '<i class="bi bi-wrench-adjustable" style="font-size:1.9rem"></i>' : qr(l.imei || product(l.pid).code)}</div><div><div class="nm">${esc(l.name)}</div>${l.imei ? `<div class="imei small">${idl(l.imei)}${l.imei}</div>` : l.svc ? '<div class="mute small">Service, 18% GST</div>' : `<div class="mute small">${product(l.pid).code}, ${product(l.pid).qty} in stock</div>`}${l.margin ? '<span class="tag">Used</span>' : D.to === 'dealer' && !l.svc ? `<span class="tag">${product(l.pid).dprice ? 'Dealer price' : 'No dealer price set'}</span>` : ''}</div><div class="amt">${inr(l.rate * l.qty)}</div>
<div class="ctl">${l.uid || l.svc ? '' : `<div class="qty"><button type="button" data-d="-1" aria-label="One less">−</button><b>${l.qty}</b><button type="button" data-d="1" aria-label="One more">+</button></div>`}<label class="d-flex align-items-center gap-2"><span class="mute small">Price ₹</span><input class="form-control rate" inputmode="decimal" value="${l.rate}" aria-label="Price of ${esc(l.name)}"></label><button type="button" class="btn btn-link ms-auto" data-rm>Remove</button></div></article>`).join('') || '<div class="empty mb-3"><i class="bi bi-upc-scan" style="font-size:2rem"></i><p class="mb-0 mt-2">Scan the first item. You can also type a name in the bar above.</p></div>');
  totals();
}
function totals() {
  const c = saleCalc(), dl = selDealer(), st = D.to === 'dealer' ? dl && dl.state : D.cust.state, igst = st && st !== db.shop.state, kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
  $('#tot').html(kv('Items', inr(c.gross)) + (c.disc ? kv('Discount', '−' + inr(c.disc)) : '') + kv(igst ? 'IGST included' : 'CGST + SGST included', rs2(c.tax)) + `<div class="kv tot"><span>Total</span><span>${inr(c.total)}</span></div>` + (c.ex ? kv('Old phone', '−' + inr(c.ex)) + kv('<b>To collect</b>', `<b>${inr(c.total - c.ex)}</b>`) : ''));
  $('#duebox').html(!D.lines.length ? '' : c.due < 0 ? `<div class="note bad mb-0">${inr(-c.due)} more than the bill. Reduce the payment${c.ex ? ' or the exchange value' : ''}.</div>` : c.due > 0 ? `<div class="note warn mb-0">${inr(c.due)} will stay as credit for this ${D.to}.</div>` : '<div class="note ok mb-0">Fully paid.</div>');
  if (D.to === 'dealer') {
    const b = dl ? balance(dl) : 0, left = dl ? dl.limit - Math.max(0, b) : 0, od = dl ? overdueDays(dl) : 0;
    $('#known').html(dl ? `<div class="note mb-0 py-2 ${od || left < c.due ? 'warn' : ''}">${b > 0 ? `Owes ${inr(b)}` : b < 0 ? `You owe ${inr(-b)}` : 'Nothing due'}${od ? `, ${plural(od, 'day')} overdue` : ''}. Can still take ${inr(Math.max(0, left))} on credit.</div>` : ''); return;
  }
  const p = db.parties.find(p => p.type === 'customer' && p.phone === D.cust.phone), b = p ? balance(p) : 0;
  $('#known').html(p ? `<div class="note mb-0 py-2">Saved customer. ${b > 0 ? `Already owes ${inr(b)}.` : 'No old balance.'}</div>` : '');
}
const exForm = (x, sale) => `<div class="row g-3">${fld('xname', 'Phone model', x.name, { attr: 'required maxlength="80" placeholder="Samsung Galaxy A12 4/64"' })}${fld('ximei', 'IMEI', x.imei, { attr: 'required data-imei inputmode="numeric" maxlength="15"', help: 'Click here and scan, or dial *#06#.' })}
${fld('xgrade', 'Condition', x.grade || 'Good', { options: GRADES })}${fld('xvalue', sale ? 'Exchange value ₹' : 'Price paid ₹', x.value, { num: 1, attr: 'required' })}${fld('xprice', 'You will sell it at ₹', x.price, { num: 1, attr: 'required' })}${fld('xidType', 'Seller’s ID proof', x.idType || 'Aadhaar', { options: ID_TYPES })}${fld('xidNo', 'ID number', x.idNo, { attr: 'required minlength="6" maxlength="20"', help: 'Protects you if the phone is later reported stolen.' })}</div>`;
const exRules = { ximei: { imei: true }, xvalue: { money: true, min: 1 }, xprice: { money: true, min: 1 } };
const exData = f => { const d = formData(f); return { name: d.xname.trim(), imei: d.ximei.trim(), grade: d.xgrade, value: +d.xvalue, price: +d.xprice, idType: d.xidType, idNo: d.xidNo.trim() }; };
function drawEx(edit) {
  const x = D.ex;
  if (edit) {
    $('#ex').html(`<form novalidate>${exForm(x || {}, true)}<div class="d-flex gap-2 mt-3"><button class="btn btn-primary">Add old phone</button><button type="button" class="btn btn-link" id="exno">Cancel</button></div></form>`);
    $('#exno').on('click', () => drawEx());
    $('#ex form').validate({ rules: exRules, submitHandler: f => { const d = exData(f), o = findUnit(d.imei); if (o && inHand(o)) return formErr(f, 'ximei', 'This IMEI is already in stock.'); D.ex = d; saveDraft(); drawEx(); totals(); } });
  } else {
    $('#ex').html(x ? `<div class="d-flex justify-content-between gap-3 flex-wrap"><div><b>${esc(x.name)}</b>, ${esc(x.grade)}<br><span class="imei small mute">IMEI ${esc(x.imei)}</span></div><b>−${inr(x.value)}</b></div><div class="mt-2"><button class="btn btn-link ps-0" id="exed">Change</button><button class="btn btn-link" id="exrm">Remove</button></div>` : '<p class="mute">Take the customer’s old phone and cut its value from this bill. It goes into used stock.</p><button class="btn btn-line" id="exed"><i class="bi bi-arrow-left-right"></i>Add old phone</button>');
    $('#exed').on('click', () => drawEx(true)); $('#exrm').on('click', () => { D.ex = null; saveDraft(); drawEx(); totals(); });
  }
}
function saveBill() {
  const c = saleCalc(), f = $('#pay')[0], phone = D.lines.some(l => l.uid), dl = selDealer();
  if (!need(D.lines.length, '#err', 'Scan at least one item first.')) return;
  if (!need(!$('#ex form').length, '#err', 'Finish or cancel the old phone first.')) return;
  if (!need(!$('.rate.is-invalid').length, '#err', 'Check the price marked in red.')) return;
  const why = D.to === 'dealer' ? '' : phone ? 'This bill needs the customer, for warranty.' : D.ex ? 'Exchange needs the seller’s details.' : c.due > 0 ? 'Credit needs the customer’s details.' : D.cust.name || D.cust.phone || D.cust.gstin ? 'Enter both name and mobile number.' : '';
  if (why && !D.cust.phone) return formErr(f, 'phone', why);
  if (why && !D.cust.name) return formErr(f, 'name', why);
  if (c.gross && +D.disc > c.gross) return formErr(f, 'disc', 'Discount is more than the bill.');
  const list = sum(D.lines, l => l.list * l.qty), off = list - (c.gross - c.disc);
  if (!isOwner() && off > list * STAFF_DISC / 100 + 0.5) return formErr(f, 'disc', `Staff can give up to ${STAFF_DISC}% (${rs(list * STAFF_DISC / 100)}). This bill is ${rs(off)} below list price.`);
  if (+D.pay.Finance > 0 && !D.ref) return formErr(f, 'ref', 'Enter the loan or approval number.');
  if (!need(c.due >= 0, '#err', 'Payment and exchange add up to more than the bill.')) return;
  if (dl && c.due > 0 && Math.max(0, balance(dl)) + c.due > dl.limit && !need(false, '#err', `${dl.name} can take only ${inr(Math.max(0, dl.limit - Math.max(0, balance(dl))))} more on credit. Take more payment${isOwner() ? ', or raise the limit in the dealer’s details' : ', or ask the owner to raise the limit'}.`)) return;
  let p = dl; const k = D.cust;
  if (!dl && k.phone) {
    p = db.parties.find(p => p.type === 'customer' && p.phone === k.phone);
    if (!p) { p = { id: nextId('c'), type: 'customer', phone: k.phone, addr: '', opening: 0 }; db.parties.push(p); }
    p.name = k.name; p.gstin = k.gstin; p.state = k.state || db.shop.state;
  }
  try {
    const s = makeSale({ lines: D.lines, custId: p && p.id, disc: D.disc, ex: D.ex, pays: MODES.map(m => ({ mode: m, amt: D.pay[m], ref: m === 'Cash' ? '' : D.ref })) }, { by: user });
    D = blankSale(); saveDraft(); commit(); go('bill-' + s.id); setTimeout(() => say(`Bill ${s.no} saved. Stock is updated.`), 30);
  } catch (e) { need(false, '#err', e.message); }
}

/* ---- Bills ---- */
const billTag = s => { const d = billDue(s), r = s.lines.some(l => l.ret); return (d > 0 ? `<span class="tag warn">Due ${inr(d)}</span>` : '<span class="tag ok">Paid</span>') + (r ? ' <span class="tag bad">Return</span>' : ''); };
PAGES.bills = () => ({
  html: `${head('Bills', '', btn('sell', 'upc-scan', 'New bill', 'btn-primary'))}<div class="row g-3 mb-3"><div class="col-sm-6"><label class="form-label" for="bq">Search</label><input id="bq" class="form-control" placeholder="Bill number, customer, IMEI or serial no."></div><div class="col-sm-3 col-6"><label class="form-label" for="bp">Period</label><select id="bp" class="form-select">${opt([['30', 'Last 30 days'], ['0', 'Today'], ['6', 'Last 7 days'], ['999', 'All']], '30')}</select></div><div class="col-sm-3 col-6"><label class="form-label" for="bs">Show</label><select id="bs" class="form-select">${opt(['All', 'Paid', 'Due', ['Dealer', 'Dealer bills']])}</select></div></div><div id="list"></div>`,
  init() {
    const f = () => {
      const q = $('#bq').val().toLowerCase().trim(), from = dayStart(Date.now()) - $('#bp').val() * DAY, st = $('#bs').val();
      const r = db.sales.filter(s => { const p = s.custId ? party(s.custId) : null; return s.ts >= from && (!q || [s.no, p?.name, p?.phone, ...s.lines.flatMap(l => [l.name, l.imei])].join(' ').toLowerCase().includes(q)) && (st === 'All' || (st === 'Dealer' && isDealer(p)) || st !== 'Dealer' && (st === 'Due') === (billDue(s) > 0)); }).sort((a, b) => b.ts - a.ts);
      $('#list').html(`<p class="mute">${plural(r.length, 'bill')}, ${inr(sum(r, s => calcSale(s).total))}</p>` + table([{ t: 'Bill' }, { t: 'Total', n: 1 }, { t: 'Customer' }, { t: 'Status', n: 1 }], r.map(s => ({ go: 'bill-' + s.id, c: [`<a href="#bill-${s.id}"><b>${esc(s.lines[0].name)}</b></a>${s.lines.length > 1 ? ` and ${s.lines.length - 1} more` : ''}<br><span class="mute small">${esc(s.no)}, ${when(s.ts)}</span>`, `<b>${inr(calcSale(s).total)}</b>`, esc(s.custId ? party(s.custId).name : 'Walk-in') + (s.custId && isDealer(party(s.custId)) ? ' <span class="tag">Dealer</span>' : ''), billTag(s)] })), { empty: 'No bills match. Change the search or period.' }));
    };
    $('#main').on('input change', '#bq,#bp,#bs', f); f();
  }
});
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const words = n => { const w = n => n < 20 ? ONES[n] : n < 100 ? TENS[n / 10 | 0] + (n % 10 ? ' ' + ONES[n % 10] : '') : n < 1000 ? ONES[n / 100 | 0] + ' Hundred' + (n % 100 ? ' ' + w(n % 100) : '') : n < 1e5 ? w(n / 1e3 | 0) + ' Thousand' + (n % 1e3 ? ' ' + w(n % 1e3) : '') : n < 1e7 ? w(n / 1e5 | 0) + ' Lakh' + (n % 1e5 ? ' ' + w(n % 1e5) : '') : w(n / 1e7 | 0) + ' Crore' + (n % 1e7 ? ' ' + w(n % 1e7) : ''); return n ? w(n) : 'Zero'; };
PAGES.bill = id => {
  const s = sale(id); if (!s) return null;
  const c = calcSale(s), p = s.custId ? party(s.custId) : null, due = billDue(s), sh = db.shop, rets = db.returns.filter(r => r.saleId === id), canRet = s.lines.some(l => !l.svc && !l.fromJob && l.qty > l.ret);
  const reg = c.lines.filter(l => !l.margin), by = {}; reg.forEach(l => { const g = by[l.gst] ||= { t: 0, x: 0 }; g.t += l.taxable; g.x += l.tax; });
  const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
  const msg = `${sh.name}\nBill ${s.no}, ${dt(s.ts)}\n${s.lines.map(l => `${l.name}${l.imei ? ' (' + idl(l.imei) + l.imei + ')' : ''} x${l.qty}`).join('\n')}\nTotal ${inr(c.total)}${due ? `\nBalance due ${inr(due)}` : ''}\nThank you.`;
  return {
    html: `${head(`Bill ${esc(s.no)}`, `${when(s.ts)}, by ${s.by}`, `<div class="d-flex flex-wrap gap-2">${p && waNum(p.phone) ? wa(p.phone, msg, 'Send bill') : ''}${canRet ? btn('return-' + id, 'arrow-return-left', 'Return items') : ''}${printBtn('Print')}</div>`, ['bills', 'Bills'])}
${due ? `<div class="note warn noprint d-flex flex-wrap justify-content-between align-items-center gap-2"><span>${inr(due)} is still due on this bill.</span>${btn('pay-' + p.id, 'cash-coin', 'Receive money', 'btn-primary')}</div>` : ''}
<article class="paper"><div class="top"><div><h2>${esc(sh.name)}</h2>${esc(sh.addr)}<br>Phone ${esc(sh.phone)}<br>GSTIN ${esc(sh.gstin)}</div><div class="text-sm-end"><h3>Tax invoice</h3>No. ${esc(s.no)}<br>${dt(s.ts)}<br>Place of supply: ${esc(p ? p.state : sh.state)}</div></div>
<div class="mb-3"><b>Bill to</b><br>${p ? `${esc(p.name)}<br>${esc(p.phone)}${p.addr ? '<br>' + esc(p.addr) : ''}${p.gstin ? '<br>GSTIN ' + esc(p.gstin) : ''}` : 'Cash customer'}</div>
<table><thead><tr><th>Item</th><th class="hide-s">HSN/SAC</th><th class="num">Qty</th><th class="num hide-s">Taxable</th><th class="num hide-s">GST</th><th class="num">Amount</th></tr></thead><tbody>${c.lines.map(l => `<tr><td><b>${esc(l.name)}</b>${l.imei ? `<br><span class="imei small">${idl(l.imei)}${l.imei}${l.imei2 ? ' / ' + l.imei2 : ''}</span>` : ''}${l.margin ? '<br><span class="small">Used phone, margin scheme</span>' : ''}${l.wty && !l.margin ? `<br><span class="small">Warranty till ${dt(wtyEnd(s.ts, l.wty))}</span>` : ''}${l.ret ? `<br><span class="small">${l.ret} returned</span>` : ''}</td><td class="hide-s">${l.hsn}</td><td class="num">${l.qty}</td><td class="num hide-s">${l.margin ? '' : rs2(l.taxable)}</td><td class="num hide-s">${l.margin ? '' : l.gst + '%'}</td><td class="num">${rs2(l.net)}</td></tr>`).join('')}</tbody></table>
<div class="ft"><div class="small">${Object.entries(by).map(([g, v]) => s.inter ? `IGST ${g}% on ${rs2(v.t)}: ${rs2(v.x)}` : `CGST ${g / 2}% and SGST ${g / 2}% on ${rs2(v.t)}: ${rs2(v.x / 2)} each`).join('<br>')}<p class="mt-2 mb-2"><b>Rupees ${words(c.total)} only</b></p><p class="mb-0">${esc(sh.terms)}</p></div><div>${c.disc ? kv('Discount included', rs2(c.disc)) : ''}${c.round ? kv('Round off', rs2(c.round)) : ''}<div class="kv tot"><span>Total</span><span>${inr(c.total)}</span></div>${c.ex ? kv(`Exchange, ${esc(s.ex.name)}`, '−' + inr(c.ex)) : ''}${s.pays.map(x => kv(x.mode + (x.ref ? ` <span class="small">${esc(x.ref)}</span>` : ''), inr(x.amt))).join('')}${c.due > 0 ? kv('On credit', inr(c.due)) : ''}</div></div>
<div class="d-flex justify-content-between align-items-end mt-4"><div style="width:70px">${qr(s.no)}</div><div class="text-end small">For ${esc(sh.name)}<br><br>Authorised signature</div></div></article>${printNote}
${rets.length ? `<h2 class="mt-4 mb-2">Returns</h2>` + rets.map(r => `<a class="row-a" href="#cn-${r.id}"><span><b>${r.no}</b>, ${when(r.ts)}<br><span class="mute">${esc(r.lines.map(x => s.lines[x.i].name).join(', '))}. ${esc(r.reason)}</span></span><span class="text-end"><b>${inr(r.amt)}</b><br><span class="mute">${r.mode === 'Account' ? 'Cut from balance' : 'Refunded by ' + r.mode}</span></span></a>`).join('') : ''}
${isOwner() ? `<p class="mute noprint mt-3">Only you see this: profit on this bill was ${rs(c.profit)} after GST.</p>` : ''}`
  };
};
PAGES.return = id => {
  const s = sale(id); if (!s) return null; const pre = PRE; PRE = null; const c = calcSale(s);
  const rows = c.lines.map((l, i) => ({ l, i, left: l.qty - l.ret })).filter(x => !x.l.svc && !x.l.fromJob && x.left > 0);
  return {
    hint: 'Scan the item that came back',
    onScan: r => { const x = rows.find(x => r.kind === 'unit' ? x.l.uid === r.unit.id : r.kind === 'product' && x.l.pid === r.product.id && !x.l.uid); if (!x) return say('That item is not on this bill.', true); const $q = $(`#q${x.i}`); $q.val(Math.min(x.left, (+$q.val() || 0) + 1)).trigger('input'); say(`${x.l.name} marked as returned`); },
    html: `${head('Return items', `Bill ${esc(s.no)}, ${esc(s.custId ? party(s.custId).name : 'walk-in customer')}`, '', ['bill-' + id, 'Bill ' + esc(s.no)])}<form id="rf" novalidate style="max-width:720px">${rows.map(x => `<div class="row-a"><span><b>${esc(x.l.name)}</b>${x.l.imei ? `<br><span class="imei small mute">${idl(x.l.imei)}${x.l.imei}</span>` : ''}<br><span class="mute">${inr(x.l.net / x.l.qty)} each, ${x.left} can come back</span></span><label class="d-flex gap-2 align-items-center">Returned <select class="form-select rq" style="width:84px" id="q${x.i}" data-i="${x.i}">${opt([...Array(x.left + 1).keys()], pre && (pre.uid ? pre.uid === x.l.uid : pre.pid === x.l.pid && !x.l.uid) ? 1 : 0)}</select></label></div>`).join('') || '<div class="empty">Everything on this bill is already returned.</div>'}
<div class="row g-3 mt-2">${fld('reason', 'Reason', '', { options: [['', 'Choose'], 'Faulty', 'Wrong item', 'Customer changed mind', 'Other'], attr: 'required' })}${fld('cond', 'Condition of the item', '', { options: [['', 'Choose'], ['ok', 'Good, sell again'], ['bad', 'Faulty, keep aside']], attr: 'required' })}${fld('mode', 'Give the money back by', s.custId && balance(party(s.custId)) > 0 ? 'Account' : 'Cash', { help: s.custId && balance(party(s.custId)) > 0 ? `This customer still owes ${inr(balance(party(s.custId)))}.` : '', options: [...(s.custId ? [['Account', 'Cut from their balance']] : []), 'Cash', 'UPI'] })}</div><div class="kv tot mt-3"><span>Refund</span><span id="ramt">₹0</span></div><div id="err" class="mt-3"></div><button class="btn btn-primary mt-2">Save return</button></form>`,
    init() {
      const amt = () => sum(rows, x => x.l.net * (+$('#q' + x.i).val()) / x.l.qty);
      $('#rf').on('input change', '.rq', () => $('#ramt').text(rs(amt()))); $('#ramt').text(rs(amt()));
      $('#rf').validate({ ignore: '.rq', submitHandler: f => { const d = formData(f); try { const r = makeReturn(s, $('.rq').get().map(e => ({ i: +e.dataset.i, qty: +e.value })), d.mode, d.reason, user, Date.now(), d.cond === 'bad'); commit(); go('cn-' + r.id); setTimeout(() => say(d.cond === 'bad' ? 'Return saved. The item is kept aside as faulty.' : 'Return saved. The item is back in stock.'), 30); } catch (e) { need(false, '#err', e.message); } } });
    }
  };
};

/* ---- Add stock: scan, check, save, sticker ---- */
let S = null, LAST = null; // S: the item on screen, LAST: what was just saved
const RKEY = 'phonedesk.bill'; let RB = { suppId: '', billNo: '' };
try { RB = { ...RB, ...JSON.parse(localStorage.getItem(RKEY)) }; } catch (e) { }
const saveRB = () => { try { localStorage.setItem(RKEY, JSON.stringify(RB)); } catch (e) { } };
const eanLike = s => /^\d{12,14}$/.test(s);
function newS(p, x = {}) { LAST = null; S = { pid: p ? p.id : null, how: x.how || '', v: p ? { type: p.type, cat: p.cat, brand: p.brand, name: p.name, ean: p.ean, price: p.price, dprice: p.dprice || '', rate: isOwner() ? p.cost || '' : '', hsn: p.hsn, gst: p.gst, wty: p.wty || 0, qty: 1, imei: '', imei2: '' } : { type: 'phone', cat: 'Smartphone', brand: '', name: '', ean: '', price: '', dprice: '', rate: '', hsn: '8517', gst: 18, wty: 12, qty: 1, imei: '', imei2: '' } }; Object.assign(S.v, x.v || {}); }
function recvScan(r) {
  const im = r.s.imeis, key = r.s.key, free = im.filter(i => { const u = findUnit(i); return !u || !inHand(u); });
  if (r.kind === 'unit' && inHand(r.unit)) return say(`${unitName(r.unit)} with this number is already in stock.`, true);
  if (r.kind === 'job' || r.kind === 'sale') return say('That is a slip, not a new item.', true);
  if (S) S.v = { ...S.v, ...formData($('#rcv')[0]) };
  if (!S) {
    if (r.kind === 'product') { newS(r.product, { how: 'known', v: { imei: free[0] || '', imei2: free[1] || '' } }); drawRecv(); return say(`${r.product.name}. Details filled in.`); }
    if (free.length) { const p = byTac(free[0]); newS(p, { how: p ? 'known' : 'imei', v: { imei: free[0], imei2: free[1] || '' } }); drawRecv(); return say(p ? `${p.name}, recognised from its IMEI.` : 'IMEI read. This model is new here.'); }
    newS(null, { how: 'new', v: { ean: key.slice(0, 20) } }); drawRecv(); return say('New barcode. Fill the details once.');
  }
  const v = S.v, ph = v.type === 'phone', ser = v.type === 'ac';
  if (r.kind === 'product') {
    if (S.pid === r.product.id) { if (tracked(r.product)) { if (!free.length) return say(`Now scan the ${ph ? 'IMEI' : 'serial number'}.`); } else { v.qty = (+v.qty || 0) + 1; drawRecv(); return say(`${v.name}, now ${v.qty}`); } }
    else if (!S.pid && !v.name) { const keep = { imei: v.imei, imei2: v.imei2 }; newS(r.product, { how: 'known', v: keep }); drawRecv(); return say(`${r.product.name}. Details filled in.`); }
    else return say(`Save ${v.name || 'this item'} first, then scan the next one.`, true);
  }
  const nums = ph ? free : ser && !eanLike(key) && isSerial(key) ? [key] : [];
  if (!nums.length) { if (!v.ean && eanLike(key)) { v.ean = key; drawRecv(); return say('Barcode saved with this item.'); } return say(ph ? 'That is not an IMEI.' : ser ? 'That is not a serial number.' : `Save ${v.name || 'this item'} first, then scan the next one.`, true); }
  for (const n of nums) { if (n === v.imei || n === v.imei2) { if (nums.length === 1) return say('This number is already filled.', true); continue; } if (!v.imei) v.imei = n; else if (!v.imei2) v.imei2 = n; else return say('Both numbers are filled. Save this item first.', true); }
  drawRecv(); say(v.imei2 ? 'Both numbers read. Check and save.' : 'Number read. Check and save.');
}
PAGES.receive = () => {
  LAST = null; const sup = [...db.parties.filter(p => p.type === 'supplier'), ...db.parties.filter(isDealer)];
  if (RB.suppId && !party(RB.suppId)) RB.suppId = '';
  return {
    hint: 'Scan the barcode on the new item', allItems: true, onScan: recvScan,
    html: `<div class="noprint">${head('Add stock', 'Scan the item, check the details, save. The QR sticker prints.', btn('buy', 'list-ul', 'Enter a full bill'), ['purchases', 'Purchases'])}
<form id="rb" novalidate class="row g-3 mb-3">${fld('suppId', 'Supplier or dealer', RB.suppId, { col: 'col-7 col-sm-5', options: [['', 'Choose'], ...sup.map(s => [s.id, s.name + (isDealer(s) ? ' (dealer)' : '')])], attr: 'required' })}${fld('billNo', 'Bill number', RB.billNo, { col: 'col-5 col-sm-4', attr: 'required maxlength="30"' })}<div class="col-sm-3 d-flex align-items-end" id="fin"></div></form></div><div id="rv"></div>`,
    init(m) {
      $('#rb').validate(); $('#rb').on('input change', () => { const d = formData($('#rb')[0]); RB = { suppId: d.suppId, billNo: d.billNo.trim() }; saveRB(); drawFin(); }).on('submit', e => e.preventDefault());
      m.on('click', '#rx', () => { S = null; drawRecv(); say('Cleared. Scan the next item.'); })
        .on('click', '#own', () => { S.v = { ...S.v, ...formData($('#rcv')[0]), imei: ownSerial() }; commit(); drawRecv(); say('Our own number is used for this piece.'); })
        .on('click', '#hand', () => { newS(null, { how: 'hand' }); drawRecv(); })
        .on('change', '#f-type', e => { S.v = { ...S.v, ...formData($('#rcv')[0]) }; const c = CATS[e.target.value][0]; Object.assign(S.v, { cat: c, hsn: HSN[c] || '8517' }); drawRecv(); })
        .on('change', '#f-cat', e => { if (!S.pid) $('#f-hsn').val(HSN[e.target.value] || '8517'); })
        .on('click', '#finish', () => { const x = db.purchases.find(x => x.suppId === RB.suppId && x.billNo.toUpperCase() === RB.billNo.toUpperCase()); RB = { suppId: '', billNo: '' }; saveRB(); S = null; go('purchase-' + x.id); later('Bill finished.'); });
      drawRecv();
    }
  };
};
function drawFin() { const x = db.purchases.find(x => x.suppId === RB.suppId && RB.billNo && x.billNo.toUpperCase() === RB.billNo.toUpperCase()); $('#fin').html(x ? `<button type="button" class="btn btn-line w-100" id="finish">Finish bill (${plural(sum(x.lines, l => l.qty), 'piece')})</button>` : ''); }
function drawRecv() {
  drawFin(); $('#page-style').remove();
  if (LAST) {
    const fr = LAST.labels.length > 1 ? `${LAST.labels.length} stickers` : 'Sticker';
    $('#rv').html(`<div class="noprint"><div class="note ok"><b>${esc(LAST.name)} is in stock.</b> ${framed ? `${fr} ready.` : stickerSet().auto ? `${fr} sent to the printer.` : `${fr} ready to print.`} Stick it on the device, then scan the next item.</div></div><div class="labels" id="ls"></div><div class="noprint mt-3 d-flex flex-wrap gap-2">${framed ? '' : '<button class="btn btn-primary" data-print><i class="bi bi-printer"></i>Print again</button>'}<button class="btn btn-line" data-scan="${esc(LAST.labels[0].code)}"><i class="bi bi-upc-scan"></i>Try it: sell by scanning this sticker</button></div>${printNote}`);
    stickers('#ls', LAST.labels); page.onScan = r => { if (LAST && lookup(LAST.labels[0].code).kind === r.kind && r.s.key === LAST.labels[0].code.toUpperCase()) return startBill(r); recvScan(r); }; return;
  }
  page.onScan = recvScan;
  if (!S) {
    const p1 = db.products.find(p => p.type === 'phone'), a1 = db.products.find(p => p.type === 'ac'), e1 = db.products.find(p => p.type === 'elec'), lastU = db.units.filter(u => u.pid === p1.id).pop();
    let k = lastU ? lastU.imei.slice(0, 8) + String(Math.floor(Math.random() * 1e6)).padStart(6, '0') : ''; if (k) for (let i = 0; i < 10; i++) if (luhn(k + i)) { k += i; break; }
    $('#rv').html(`<div class="empty mb-3 noprint"><i class="bi bi-upc-scan" style="font-size:2.6rem;color:var(--blue)"></i><p class="mt-2 mb-1" style="color:var(--ink);font-weight:600">Scan the barcode on the item</p><p class="mb-3">The box barcode or the IMEI both work.</p><button class="btn btn-line" id="hand">No barcode, enter by hand</button></div><div class="noprint"><p class="mute mb-2">Sample codes to try:</p>${sampleCodes([k && [k, p1.name, 'IMEI, new piece'], [p1.ean, p1.name, 'Box barcode'], a1 && [a1.ean, a1.name, 'Box barcode'], e1 && [e1.ean, e1.name, 'Barcode'], ['8906' + String(Date.now()).slice(-9), 'An item never scanned before', 'Asks for details once']].filter(Boolean))}</div>`); return;
  }
  const v = S.v, tr = tracked(v), ph = v.type === 'phone', known = !!S.pid;
  const msg = { known: ['ok', 'Details filled in. Change anything that is different.'], new: ['warn', 'This barcode is new. Fill the details once. Next time they come by themselves.'], imei: ['warn', 'This model is new. Scan the box barcode too, or fill the details once.'], hand: ['', 'Fill the details once. The sticker gets its own QR.'] }[S.how];
  const main = `${fld('name', 'Item name', v.name, { col: 'col-12', attr: 'required maxlength="80"' })}${tr ? `${fld('imei', ph ? 'IMEI' : 'Serial number', v.imei, { attr: 'required maxlength="25"', help: ph ? 'Scan the IMEI on the box.' : '<button type="button" class="btn btn-link p-0" id="own" style="font-size:.9rem">No serial number? Use our own number</button>' })}${fld('imei2', ph ? 'IMEI 2 (dual SIM)' : 'Outdoor unit serial number', v.imei2, { attr: 'maxlength="25"', help: 'Leave empty if there is only one.' })}` : fld('qty', 'Quantity', v.qty, { num: 1, attr: 'required', help: 'One sticker prints for each piece.' })}${fld('rate', 'Buying rate before GST ₹', v.rate, { num: 1, attr: 'required', help: 'From the supplier’s bill.' })}${fld('price', 'Selling price with GST ₹', v.price, { num: 1, attr: 'required' })}`;
  const kind = `${known ? '' : fld('type', 'Type', v.type, { options: Object.entries(TYPE_NAME) })}${fld('cat', 'Category', v.cat, { options: CATS[v.type] })}${fld('brand', 'Brand', v.brand, { attr: 'required maxlength="40"' })}`;
  const rest = `${fld('dprice', 'Dealer price with GST ₹', v.dprice, { num: 1 })}${fld('ean', 'Barcode on the box', v.ean, { attr: 'maxlength="20"' })}${fld('wty', 'Warranty in months', v.wty, { num: 1, attr: 'required' })}${fld('hsn', 'HSN', v.hsn, { attr: 'required maxlength="8"' })}${fld('gst', 'GST', v.gst, { options: [[0, '0%'], [5, '5%'], [18, '18%'], [40, '40%']] })}`;
  $('#rv').html(`<form id="rcv" novalidate class="noprint" style="max-width:860px"><div class="note ${msg[0]}">${msg[1]}</div><div class="row g-3">${known ? main : kind + main}</div><details class="mt-3"${S.open ? ' open' : ''}><summary>More details</summary><div class="row g-3 pt-2">${known ? kind + rest : rest}</div></details><div id="err" class="mt-3"></div><div class="d-flex flex-wrap gap-2 mt-2"><button class="btn btn-primary" style="min-height:54px;font-size:1.1rem"><i class="bi bi-printer"></i>Save and print sticker</button><button type="button" class="btn btn-link" id="rx">Cancel</button></div></form>`);
  $('#rcv details').on('toggle', e => { if (S) S.open = e.target.open; });
  const n = { money: true }, num = { [ph ? 'imei' : 'anyno']: true };
  $('#rcv').validate({ ignore: '', invalidHandler: (e, vd) => { if (vd.errorList.some(x => $(x.element).closest('details').length)) $('#rcv details').prop('open', true); }, rules: { imei: num, imei2: num, qty: { whole: true, min: 1, max: 500 }, rate: { money: true, min: 1 }, price: { money: true, min: 1 }, dprice: n, wty: { whole: true }, hsn: { digits: true, minlength: 4 } }, submitHandler: recvSave });
}
function recvSave(f) {
  const d = formData(f), v = k => (d[k] || '').trim(), type = S.pid ? product(S.pid).type : d.type, tr = tracked({ type }), ean = v('ean').toUpperCase();
  if (!$('#rb').valid()) { $('#rb')[0].scrollIntoView({ block: 'center' }); return say('Choose the supplier and enter the bill number.', true); }
  const nums = tr ? [v('imei').toUpperCase(), v('imei2').toUpperCase()] : [];
  if (tr && nums[0] === nums[1]) return formErr(f, 'imei2', 'Same as the first number.');
  for (const [k, i] of [['imei', nums[0]], ['imei2', nums[1]]]) { const x = i && findUnit(i); if (x && inHand(x)) return formErr(f, k, 'This number is already in stock.'); }
  const open = () => $('#rcv details').prop('open', true);
  const dup = ean && db.products.find(p => p.id !== S.pid && (p.ean === ean || p.code === ean)); if (dup) { open(); return formErr(f, 'ean', `Already used by ${dup.name}.`); }
  const same = db.products.find(p => p.id !== S.pid && p.name.toLowerCase() === v('name').toLowerCase()); if (same) return formErr(f, 'name', `This name is already used (${same.code}).`);
  if (+d.dprice > +d.price) { open(); return formErr(f, 'dprice', 'This is above the selling price.'); }
  const x = { cat: d.cat, brand: v('brand'), name: v('name'), ean, price: +d.price, dprice: +d.dprice || 0, hsn: d.hsn, gst: +d.gst, wty: +d.wty };
  let p = S.pid && product(S.pid);
  if (p) Object.assign(p, x); else { const n = db.seq.item = (db.seq.item || 0) + 1; p = { id: nextId('i'), code: db.shop.prefix + (1000 + n), type, cost: 0, qty: 0, min: tr ? 1 : 3, active: true, ...x }; db.products.push(p); }
  try {
    const rec = makePurchase({ ...RB, lines: [{ pid: p.id, rate: +d.rate, qty: +d.qty || 0, imeis: tr ? [nums] : [], price: x.price, dprice: x.dprice }] }, { append: true, by: user });
    commit(); const uu = tr ? findUnit(nums[0]) : null;
    LAST = { name: p.name, bill: rec.id, labels: uu ? [labUnit(uu)] : Array(+d.qty).fill(labItem(p)) }; S = null; drawRecv(); say(`${p.name} saved.`); scrollTo(0, 0); $('#scan').trigger('focus'); autoPrint();
  } catch (e) { need(false, '#err', e.message); }
}

/* ---- Purchases ---- */
PAGES.purchases = () => ({
  html: `${head('Purchases', '', btn('receive', 'upc-scan', 'Add stock', 'btn-primary'))}` + table([{ t: 'Supplier' }, { t: 'Total', n: 1 }, { t: 'Items' }, { t: 'Status', n: 1 }], db.purchases.slice().sort((a, b) => b.ts - a.ts).map(x => { const c = calcPurchase(x), due = purchaseDue(x); return { go: 'purchase-' + x.id, c: [`<a href="#purchase-${x.id}"><b>${esc(party(x.suppId).name)}</b></a>${isDealer(party(x.suppId)) ? ' <span class="tag">Dealer</span>' : ''}<br><span class="mute small">Bill ${esc(x.billNo)}, ${dt(x.ts)}</span>`, isOwner() ? `<b>${inr(c.total)}</b>` : '', plural(sum(x.lines, l => l.qty), 'piece'), isOwner() ? (due > 0 ? `<span class="tag warn">To pay ${inr(due)}</span>` : '<span class="tag ok">Paid</span>') : ''] }; }))
});
PAGES.purchase = id => {
  const x = get('purchases', id); if (!x) return null; const c = calcPurchase(x), s = party(x.suppId), o = isOwner(), rets = db.preturns.filter(r => r.purId === id);
  return { html: `${head(esc(s.name), `Bill ${esc(x.billNo)}, ${dt(x.ts)}. Entered as ${x.no}`, `<div class="d-flex gap-2 flex-wrap">${btn('labels-' + id, 'qr-code', 'Print stickers', 'btn-primary')}${btn('person-' + s.id, 'person', isDealer(s) ? 'Dealer account' : 'Supplier account')}${o && x.lines.some(l => canSendBack(x, l) > 0) ? btn('preturn-' + id, 'arrow-return-right', 'Return to supplier') : ''}</div>`, ['purchases', 'Purchases'])}
${x.lines.map(l => `<div class="stk"><div class="qr">${qr(product(l.pid).code)}</div><div><div class="nm">${esc(l.name)}</div><span class="mute">${plural(l.qty, 'piece')}${o ? ` at ${rs2(l.rate)} + ${l.gst}% GST` : ''}</span></div><div class="amt">${o ? inr(l.qty * l.rate) : ''}</div>${l.uids.length ? `<div class="ctl">${l.uids.map(u => `<a class="tag imei" href="#unit-${u}">${unit(u).imei}</a>`).join('')}</div>` : ''}</div>`).join('')}
${o ? `<div class="panel mt-3" style="max-width:420px;margin-left:auto"><div class="kv"><span>Before GST</span><span>${rs2(c.taxable)}</span></div><div class="kv"><span>${s.state === db.shop.state ? 'CGST + SGST' : 'IGST'}</span><span>${rs2(c.tax)}</span></div><div class="kv tot"><span>Total</span><span>${inr(c.total)}</span></div><div class="kv"><span>Paid with the bill</span><span>${inr(x.paid)}</span></div></div>` : ''}${o && rets.length ? '<h2 class="mt-4 mb-2">Returned to supplier</h2>' + rets.map(r => `<a class="row-a" href="#dn-${r.id}"><span><b>${r.no}</b>, ${when(r.ts)}<br><span class="mute">${esc(r.lines.map(k => `${x.lines[k.i].name} x${k.qty}`).join(', '))}. ${esc(r.reason)}</span></span><b>${inr(r.amt)}</b></a>`).join('') : ''}` };
};
function buyAdd(p, imeis = []) {
  let i = B.lines.findIndex(l => l.pid === p.id);
  if (i < 0) { B.lines.push({ pid: p.id, rate: isOwner() ? p.cost || '' : '', price: p.price || '', dprice: p.dprice || '', two: TWO_CATS.includes(p.cat), qty: tracked(p) ? 0 : 1, imeis: [] }); i = B.lines.length - 1; }
  else if (!tracked(p)) B.lines[i].qty = (+B.lines[i].qty || 0) + 1;
  if (B.active !== i) B.half = ''; B.active = i; return B.lines[i];
}
function buyScan(r) {
  const act = B.lines[B.active];
  if (r.kind === 'product') {
    const p = r.product, l = buyAdd(p); saveDraft(); drawBuy();
    if (!tracked(p)) return say(`${p.name}, now ${l.qty}`);
    if (!r.s.imeis.length) return say(`${p.name}. Now scan the ${p.type === 'phone' ? 'IMEIs' : 'serial numbers'}.`);
  }
  const l = B.lines[B.active], ap = l && product(l.pid), ser = ap && ap.type === 'ac', im = ser && r.kind !== 'product' && !r.s.imeis.length && !/^\d{12,13}$/.test(r.s.key) && isSerial(r.s.key) ? [r.s.key] : ser ? [] : r.s.imeis;
  const w = ser ? 'Serial' : 'IMEI';
  if (!im.length) { say(`${r.s.raw} is not in your stock list. Add it as a new item.`, true); $('#newitem').html(`<div class="note warn d-flex justify-content-between align-items-center flex-wrap gap-2"><span>Code <b>${esc(r.s.raw)}</b> is new.</span>${/^[\w-]{4,20}$/.test(r.s.raw) ? btn('itemadd-' + r.s.raw, 'plus-lg', 'Add new item', 'btn-primary') : ''}</div>`); return; }
  if (!l || !tracked(product(l.pid))) return say('Choose the phone or AC model first, then scan its numbers.', true);
  const all = B.lines.flatMap(l => l.imeis.flat());
  for (const i of im) { const u = findUnit(i); if (u && inHand(u)) return say(`${idl(i)}${i} is already in stock.`, true); if (all.includes(i) || B.half === i) return say(`${idl(i)}${i} is already scanned.`, true); }
  const nm = product(l.pid).name;
  if (im.length > 1) { l.imeis.push([im[0], im[1]]); B.half = ''; }
  else if (l.two) { if (B.half) { l.imeis.push([B.half, im[0]]); B.half = ''; } else { B.half = im[0]; saveDraft(); drawBuy(); return say(ser ? 'Indoor unit read. Now scan the outdoor unit’s serial number.' : 'IMEI 1 read. Now scan IMEI 2 of the same phone.'); } }
  else l.imeis.push([im[0], '']);
  saveDraft(); drawBuy(); say(`${nm}: ${plural(l.imeis.length, 'piece')} scanned`);
}
const fakeImei = () => { let s = '86' + String(Math.floor(Math.random() * 1e12)).padStart(12, '0'); for (let k = 0; k < 10; k++) if (luhn(s + k)) return s + k; };
PAGES.buy = () => {
  cleanDrafts(); const o = isOwner();
  const sup = [...db.parties.filter(p => p.type === 'supplier'), ...db.parties.filter(isDealer)], pp = db.products[0], pc = db.products.find(p => p.type === 'ac'), pa = db.products.find(p => p.type === 'acc');
  return {
    hint: 'Scan the item barcode, then each IMEI', allItems: true, onScan: buyScan,
    html: `${head('Enter a full bill', 'For many pieces at once. Scan the box barcode once, then the IMEI of every phone or the serial number of every AC. Other items count up with each scan.', '<button class="btn btn-link" id="clear">Clear</button>', ['purchases', 'Purchases'])}
<form id="bf" novalidate><div class="row g-3 mb-3">${fld('suppId', 'Supplier or dealer', B.suppId, { col: 'col-sm-4', options: [['', 'Choose'], ...sup.map(s => [s.id, s.name + (isDealer(s) ? ' (dealer)' : '')])], attr: 'required' })}${fld('billNo', 'Supplier’s bill number', B.billNo, { col: 'col-6 col-sm-4', attr: 'required maxlength="30"' })}${fld('date', 'Bill date', B.date || ymd(Date.now()), { col: 'col-6 col-sm-4', type: 'date', attr: `required max="${ymd(Date.now())}"` })}</div><p><a href="#personadd-supplier">Add a new supplier</a></p>
<div class="two"><div><div id="newitem"></div><div id="bl"></div>
<div class="mb-3"><p class="mute mb-2">Sample codes to try:</p><div class="try"><button type="button" data-scan="${pp.ean}"><b>${esc(pp.name)}</b><br><span class="mute">Box barcode</span></button><button type="button" id="fake1"><b>IMEI barcode</b><br><span class="mute">One new number each tap</span></button><button type="button" id="fake2"><b>Box QR</b><br><span class="mute">Both IMEIs in one scan</span></button>${pc ? `<button type="button" data-scan="${pc.ean}"><b>${esc(pc.name)}</b><br><span class="mute">Box barcode</span></button><button type="button" id="fake3"><b>AC serial number</b><br><span class="mute">One new number each tap</span></button>` : ''}<button type="button" data-scan="${pa.ean}"><b>${esc(pa.name)}</b><br><span class="mute">Accessory barcode</span></button></div></div></div>
<section class="panel"><h2>Supplier’s bill</h2><div id="bt" class="mb-3"></div><div class="row g-3">${fld('paid', 'Paid now ₹', B.paid, { num: 1, col: 'col-6' })}${fld('mode', 'Paid by', B.mode, { col: 'col-6', options: ['UPI', 'Cash', 'Card'] })}</div><p class="form-text">The rest is added to what you owe them.</p><div id="err"></div><button class="btn btn-primary w-100" style="min-height:54px">Save purchase</button></section></div></form>`,
    init() {
      const $f = $('#bf');
      $('#clear').on('click', () => { B = blankBuy(); saveDraft(); render(); });
      $('#fake3').on('click', () => scanned('SN' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')));
      $('#fake1').on('click', () => scanned(fakeImei())); $('#fake2').on('click', () => scanned(`IMEI1:${fakeImei()};IMEI2:${fakeImei()}`));
      $f.on('input change', '[name]', () => { const d = formData($f[0]); Object.assign(B, { suppId: d.suppId, billNo: d.billNo.trim(), date: d.date, paid: d.paid, mode: d.mode }); saveDraft(); buyTot(); });
      $('#bl').on('change', '[data-two]', e => { const l = B.lines[$(e.target).closest('.stk').data('i')]; l.two = e.target.checked; B.half = ''; saveDraft(); drawBuy(); });
      $('#bl').on('input', '[data-k]', e => { const l = B.lines[$(e.target).closest('.stk').data('i')]; l[e.target.dataset.k] = e.target.value.trim(); saveDraft(); buyTot(); })
        .on('click', '[data-rm]', e => { B.lines.splice($(e.currentTarget).closest('.stk').data('i'), 1); B.active = B.lines.length - 1; B.half = ''; saveDraft(); drawBuy(); })
        .on('click', '[data-act]', e => { B.active = $(e.currentTarget).closest('.stk').data('i'); B.half = ''; saveDraft(); drawBuy(); say(`Now scan ${product(B.lines[B.active].pid).name}`); })
        .on('click', '[data-im]', e => { const i = $(e.currentTarget).closest('.stk').data('i'); B.lines[i].imeis.splice(e.currentTarget.dataset.im, 1); saveDraft(); drawBuy(); });
      $f.validate({ rules: { paid: { money: true } }, ignore: '[data-k]', submitHandler: f => {
        const bad = B.lines.find(l => !/^\d+(\.\d+)?$/.test(l.rate) || !/^\d+(\.\d+)?$/.test(l.price) || !(+l.price > 0) || (l.dprice && (!/^\d+(\.\d+)?$/.test(l.dprice) || +l.dprice > +l.price)) || (!tracked(product(l.pid)) && !/^[1-9]\d*$/.test(l.qty)));
        if (!need(!bad, '#err', bad ? `Check the quantity, rate and prices of ${product(bad.pid).name}. The dealer price can’t be above the selling price.` : '')) return;
        if (!need(!B.half, '#err', 'One piece has only its first number. Scan the second, or untick “2 numbers per piece”.')) return;
        const d = formData(f), today = d.date === ymd(Date.now());
        try { const p = makePurchase({ ...B, ...d, billNo: d.billNo.trim() }, { ts: today ? Date.now() : fromYmd(d.date) + 12 * 36e5, by: user }); B = blankBuy(); saveDraft(); commit(); go('purchase-' + p.id); setTimeout(() => say('Purchase saved. Stock is updated.'), 30); }
        catch (e) { ['billNo', 'paid'].includes(e.field) ? formErr(f, e.field, e.message) : need(false, '#err', e.message); }
      } });
      drawBuy();
    }
  };
};
function drawBuy() {
  $('#newitem').empty();
  $('#bl').html(B.lines.map((l, i) => { const p = product(l.pid), ph = tracked(p), on = i === B.active && ph; return `<article class="stk" data-i="${i}" style="${on ? 'border-color:var(--laser);box-shadow:0 0 0 1px var(--laser)' : ''}"><div class="qr">${qr(p.code)}</div><div><div class="nm">${esc(p.name)}</div><span class="mute small">${ph ? plural(l.imeis.length, 'piece') + ' scanned' : p.code}</span></div><button type="button" class="btn btn-link p-0" data-rm>Remove</button>
<div class="ctl">${ph ? '' : `<label><span class="small mute d-block">Quantity</span><input class="form-control" data-k="qty" inputmode="numeric" value="${esc(l.qty)}"></label>`}<label><span class="small mute d-block">Buying rate before GST</span><input class="form-control" data-k="rate" inputmode="decimal" value="${esc(l.rate)}"></label><label><span class="small mute d-block">Selling price with GST</span><input class="form-control" data-k="price" inputmode="decimal" value="${esc(l.price)}"></label><label><span class="small mute d-block">Dealer price with GST</span><input class="form-control" data-k="dprice" inputmode="decimal" value="${esc(l.dprice ?? '')}"></label></div>
${ph ? `<div class="ctl w-100"><label class="form-check mb-0"><input type="checkbox" class="form-check-input" data-two${l.two ? ' checked' : ''}> ${p.type === 'phone' ? '2 numbers per piece (dual SIM)' : '2 numbers per piece (indoor and outdoor unit)'}</label></div><div class="ctl">${l.imeis.map(([a, b], k) => `<span class="tag imei">${a}${b ? ' / ' + b : ''} <button type="button" class="border-0 bg-transparent" data-im="${k}" aria-label="Remove ${a}">×</button></span>`).join('')}${on ? (B.half ? `<span class="tag warn imei">${B.half}, waiting for the second number</span>` : `<span class="tag bad">Scanning ${p.type === 'phone' ? 'IMEIs' : 'serial numbers'} here</span>`) : '<button type="button" class="btn btn-line" data-act>Scan here</button>'}</div>` : ''}</article>`; }).join('') || '<div class="empty mb-3"><i class="bi bi-box-seam" style="font-size:2rem"></i><p class="mb-0 mt-2">Scan the barcode on the first box, or type a model name in the bar above.</p></div>');
  buyTot();
}
function buyTot() {
  const c = calcPurchase(B), s = B.suppId && party(B.suppId), kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
  $('#bt').html(kv('Pieces', sum(c.lines, l => l.q)) + kv('Before GST', rs2(c.taxable)) + kv(s && s.state !== db.shop.state ? 'IGST' : 'CGST + SGST', rs2(c.tax)) + `<div class="kv tot"><span>Total</span><span>${inr(c.total)}</span></div>`);
}
