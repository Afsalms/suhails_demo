/* Stock, used phones, repairs, accounts, labels, reports, scanner check, shop details */
const JOBCOL = { Received: '', Checking: '', 'Waiting for part': 'warn', Ready: 'ok', Delivered: 'ok', 'Returned unrepaired': 'bad' };
const jobTag = j => jobLate(j) ? `<span class="tag bad">${j.status}, late</span>` : `<span class="tag ${JOBCOL[j.status]}">${j.status}</span>`;
const later = m => setTimeout(() => say(m), 30);
const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem('pd.' + k); sessionStorage.setItem('pd.' + k, v); } catch (e) { } };

/* ---- Stock ---- */
PAGES.stock = () => {
  const cur = store('stab') || 'phone';
  return {
    html: `${head('Stock', isOwner() ? `Worth ${rs(sum(Object.values(stockValue()), x => x))} at cost` : '', isOwner() ? btn('itemadd', 'plus-lg', 'Add item', 'btn-primary') : '')}<div class="seg" role="tablist">${Object.entries(TYPE_GROUP).map(([k, t]) => `<button role="tab" data-t="${k}" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}">${t}</button>`).join('')}</div><div class="row g-3 mb-2 align-items-center"><div class="col-sm-6"><input id="iq" class="form-control" aria-label="Search items" placeholder="Search name, brand or code"></div><div class="col-sm-6"><div class="form-check"><input class="form-check-input" type="checkbox" id="lowonly"><label class="form-check-label" for="lowonly">Only items running low</label></div></div></div><div id="list"></div>`,
    init(m) {
      const f = () => {
        const t = m.find('.seg .on').data('t'), q = $('#iq').val().toLowerCase(), lo = $('#lowonly')[0].checked;
        const r = db.products.filter(p => p.type === t && (!lo || isLow(p)) && `${p.name} ${p.brand} ${p.code} ${p.ean} ${p.cat}`.toLowerCase().includes(q));
        $('#list').html(table([{ t: 'Item' }, { t: 'In stock', n: 1 }, { t: 'Code' }, { t: 'Price', n: 1 }], r.map(p => { const n = qtyOf(p); return { go: 'item-' + p.id, c: [`<a href="#item-${p.id}"><b>${esc(p.name)}</b></a><br><span class="mute small">${esc(p.brand)}, ${esc(p.cat)}${p.active ? '' : ', not in use'}</span>`, `<span class="tag ${n === 0 ? 'bad' : isLow(p) ? 'warn' : 'ok'}">${n}</span>`, `<span class="mute">${p.code}</span>`, inr(p.price)] }; }), { empty: 'No items match.' }));
      };
      m.on('click', '.seg button', e => { m.find('.seg button').removeClass('on').attr('aria-selected', false); $(e.target).addClass('on').attr('aria-selected', true); store('stab', $(e.target).data('t')); f(); }).on('input change', '#iq,#lowonly', f); f();
    }
  };
};
PAGES.item = id => {
  const p = product(id); if (!p) return null; const n = qtyOf(p), us = stockUnits(id).sort((a, b) => a.ts - b.ts), o = isOwner(), sold30 = sum(db.sales.filter(s => s.ts > Date.now() - 30 * DAY), s => sum(s.lines.filter(l => l.pid === id), l => l.qty - l.ret));
  return {
    html: `${head(esc(p.name), `${esc(p.brand)}, ${esc(p.cat)}`, `<div class="d-flex flex-wrap gap-2">${btn('labels-' + id, 'qr-code', 'QR stickers')}${o ? btn('itemedit-' + id, 'pencil', 'Edit') : ''}</div>`, ['stock', 'Stock'])}
<div class="figs"><div><div class="big">${n}</div>in stock</div><div><div class="big">${inr(p.price)}</div>selling price with GST</div><div><div class="big">${sold30}</div>sold in 30 days</div>${o ? `<div><div class="big">${inr(Math.round(costOf(p)))}</div>average cost before GST</div>` : ''}</div>
<div class="half"><section><h2 class="mb-2">Details</h2>${[['Our code', p.code], ['Barcode', p.ean || 'None'], ['Dealer price', p.dprice ? inr(p.dprice) : 'Not set'], ['HSN', p.hsn], ['GST', p.gst + '%'], ['Warranty', p.wty ? plural(p.wty, 'month') : 'None'], ['Low-stock level', p.min], ...(p.bad ? [['Faulty, kept aside', p.bad]] : [])].map(([a, b]) => `<div class="kv"><span class="mute">${a}</span><span>${esc(b)}</span></div>`).join('')}</section>
<section>${tracked(p) ? `<h2 class="mb-2">Pieces in stock</h2>${us.map(u => `<a class="row-a" href="#unit-${u.id}"><span class="imei">${u.imei}<br><span class="mute small">${plural(Math.max(0, Math.round((Date.now() - u.ts) / DAY)), 'day')} in shop</span></span><i class="bi bi-chevron-right"></i></a>`).join('') || '<div class="empty">None in stock.</div>'}`
      : o ? `<h2 class="mb-2">Correct the count</h2><form id="cf" novalidate class="row g-3">${fld('qty', 'Counted now', p.qty, { num: 1, attr: 'required' })}${fld('why', 'Reason', '', { options: [['', 'Choose'], 'Stock count', 'Damaged', 'Lost', 'Used in shop'], attr: 'required' })}<div class="col-12"><button class="btn btn-line">Save count</button></div></form><div class="mt-3">${(p.adj || []).slice(-4).reverse().map(a => `<div class="small mute">${when(a.ts)}: ${a.from} to ${a.to}, ${esc(a.why)}</div>`).join('')}</div>` : ''}</section></div>`,
    init() { $('#cf').validate({ rules: { qty: { whole: true } }, submitHandler: f => { const d = formData(f); if (+d.qty === p.qty) return formErr(f, 'qty', 'This is the same as the stock now.'); (p.adj ||= []).push({ ts: Date.now(), from: p.qty, to: +d.qty, why: d.why }); p.qty = +d.qty; commit(); render(); later('Count saved.'); } }); }
  };
};
function itemForm(p, pre) {
  const e = p || { type: 'acc', cat: 'Charger', gst: 18, min: 3, hsn: '8504', ean: pre || '' }, edit = !!p;
  return {
    hint: 'Scan the box to fill the barcode',
    onScan: r => { if (r.kind === 'product' && r.product !== p) return say(`This code belongs to ${r.product.name}.`, true); $('#f-ean').val(r.s.eans[0] || r.s.raw); say('Barcode filled.'); },
    html: `${head(edit ? 'Edit item' : 'Add item', '', '', edit ? ['item-' + p.id, esc(p.name)] : ['stock', 'Stock'])}<form id="if" novalidate style="max-width:760px"><div class="row g-3">${fld('type', 'Type', e.type, { options: Object.entries(TYPE_NAME), attr: edit ? 'disabled' : '', help: 'Phones are followed by IMEI, ACs and appliances by serial number.' })}${fld('cat', 'Category', e.cat, { options: CATS[e.type] })}${fld('brand', 'Brand', e.brand, { attr: 'required maxlength="40"' })}${fld('name', 'Name on the bill', e.name, { attr: 'required maxlength="80"' })}${fld('ean', 'Barcode on the box', e.ean, { attr: 'maxlength="20"', help: 'Leave empty to use only our own QR label.' })}${fld('price', 'Selling price with GST ₹', e.price, { num: 1, attr: 'required' })}${fld('dprice', 'Dealer price with GST ₹', e.dprice, { num: 1, help: 'Leave empty to use the selling price.' })}${fld('hsn', 'HSN', e.hsn, { attr: 'required maxlength="8" inputmode="numeric"' })}${fld('gst', 'GST', e.gst, { options: [[0, '0%'], [5, '5%'], [18, '18%'], [40, '40%']] })}${fld('wty', 'Warranty in months', e.wty ?? 0, { num: 1, attr: 'required', help: 'Printed on the bill. Enter 0 for none.' })}${fld('min', 'Warn when stock falls to', e.min, { num: 1, attr: 'required' })}${edit ? fld('active', 'Status', p.active ? 1 : 0, { options: [[1, 'In use'], [0, 'Not in use']] }) : ''}</div><button class="btn btn-primary mt-4">${edit ? 'Save changes' : 'Add item'}</button></form>`,
    init() {
      $('#f-type').on('change', e => { const t = e.target.value; $('#f-cat').html(opt(CATS[t])); $('#f-hsn').val(HSN[CATS[t][0]] || '8517'); });
      $('#f-cat').on('change', e => { if (!edit) $('#f-hsn').val(HSN[e.target.value] || '8517'); });
      $('#if').validate({ rules: { price: { money: true, min: 1 }, dprice: { money: true }, min: { whole: true }, wty: { whole: true }, hsn: { digits: true, minlength: 4 } }, submitHandler: f => {
        const d = formData(f), ean = d.ean.trim().toUpperCase(), dup = ean && db.products.find(x => x !== p && (x.ean === ean || x.code === ean)); if (dup) return formErr(f, 'ean', `Already used by ${dup.name}.`);
        const same = db.products.find(x => x !== p && x.name.toLowerCase() === d.name.trim().toLowerCase()); if (same) return formErr(f, 'name', 'An item with this name already exists.');
        if (+d.dprice > +d.price) return formErr(f, 'dprice', 'This is above the selling price.');
        const v = { dprice: +d.dprice || 0, cat: d.cat, brand: d.brand.trim(), name: d.name.trim(), ean, price: +d.price, hsn: d.hsn, gst: +d.gst, min: +d.min, wty: +d.wty, active: edit ? d.active === '1' : true };
        if (edit) { Object.assign(p, v); commit(); go('item-' + p.id); return later('Changes saved.'); }
        const n = db.seq.item = (db.seq.item || 0) + 1, q = { id: nextId('i'), code: db.shop.prefix + (1000 + n), type: d.type, cost: 0, qty: 0, ...v }; db.products.push(q); commit();
        if (pre) { buyAdd(q); saveDraft(); go('buy'); later(`${q.name} added. ${tracked(q) ? 'Now scan each piece.' : 'Enter the quantity and rate.'}`); } else { go('item-' + q.id); later('Item added. Enter a purchase to bring in stock.'); }
      } });
    }
  };
}
PAGES.itemadd = pre => itemForm(null, pre);
PAGES.itemedit = id => product(id) ? itemForm(product(id)) : null;
PAGES.unit = id => {
  const u = unit(id); if (!u) return null; const s = u.saleId && sale(u.saleId), w = s && s.lines.find(l => l.uid === id), wt = w && w.wty && !w.margin ? wtyEnd(s.ts, w.wty) : 0, b = db.used.find(x => x.uid === id), jobs = db.jobs.filter(j => j.imei === u.imei), o = isOwner();
  return { html: `${head(esc(unitName(u)), `<span class="imei">${idl(u.imei)}${u.imei}${u.imei2 ? ' and ' + u.imei2 : ''}</span>`, `<div class="d-flex gap-2 flex-wrap">${u.status === 'stock' ? `<button class="btn btn-primary" data-scan="${u.imei}"><i class="bi bi-upc-scan"></i>Sell this</button>` : ''}${u.status === 'sold' ? `<button class="btn btn-line" id="ur">Customer returned it</button>` : inHand(u) && u.purId && o ? `<button class="btn btn-line" id="ur">Return to supplier</button>` : ''}${btn('labels-' + id, 'qr-code', 'Sticker')}</div>`, u.used ? ['used', 'Used phones'] : ['item-' + u.pid, esc(product(u.pid).name)])}
<div class="half"><section><div class="stk"><div class="qr">${qr(u.imei)}</div><div><div class="nm">${esc(unitName(u))}</div>${stTag(u)} ${u.used ? `<span class="tag">Used, ${esc(u.grade)}</span>` : ''}</div><div class="amt">${inr(unitPrice(u))}</div></div>
${s ? `<div class="kv"><span class="mute">Sold on</span><span>${dt(s.ts)}</span></div><div class="kv"><span class="mute">Customer</span><span>${s.custId ? `<a href="#person-${s.custId}">${esc(party(s.custId).name)}</a>` : 'Walk-in'}</span></div><div class="kv"><span class="mute">Bill</span><a href="#bill-${s.id}">${esc(s.no)}</a></div>${wt ? `<div class="kv"><span class="mute">Warranty</span><span class="tag ${wt > Date.now() ? 'ok' : 'bad'}">${wt > Date.now() ? 'Till' : 'Ended'} ${dt(wt)}</span></div>` : ''}` : ''}
${o ? `<div class="kv"><span class="mute">Cost${u.used ? '' : ' before GST'}</span><span>${inr(u.cost)}</span></div>` : ''}${b ? `<h3 class="mt-3 mb-1">Bought from</h3><div class="kv"><span class="mute">Seller</span><span>${esc(b.seller)}, ${esc(b.phone)}</span></div><div class="kv"><span class="mute">${esc(b.idType)}</span><span>${o ? esc(b.idNo) : 'Ends ' + esc(b.idNo.slice(-4))}</span></div><div class="kv"><span class="mute">Voucher</span><span>${b.no}, ${b.mode}</span></div>` : ''}</section>
<section><h2 class="mb-2">History</h2><ul class="log">${u.hist.slice().sort((a, b) => b.ts - a.ts).map(h => `<li>${h.ref ? `<a href="#${h.ref}">${esc(h.t)}</a>` : esc(h.t)}<br><span class="mute small">${when(h.ts)}</span></li>`).join('')}${jobs.map(j => `<li><a href="#repair-${j.id}">Repair ${j.no}: ${esc(j.problem)}</a><br><span class="mute small">${when(j.ts)}</span></li>`).join('')}</ul></section></div>`,
    init() { $('#ur').on('click', () => { PRE = { uid: id }; go(u.status === 'sold' ? 'return-' + u.saleId : 'preturn-' + u.purId); }); } };
};

/* ---- Used phones ---- */
PAGES.used = () => {
  const l = db.units.filter(u => u.used).sort((a, b) => (b.status === 'stock') - (a.status === 'stock') || b.ts - a.ts);
  return { html: `${head('Used phones', 'Bought from customers or taken in exchange', btn('usedbuy', 'arrow-left-right', 'Buy used phone', 'btn-primary'))}` + table([{ t: 'Phone' }, { t: 'Price', n: 1 }, { t: 'IMEI' }, { t: 'Status', n: 1 }], l.map(u => ({ go: 'unit-' + u.id, c: [`<a href="#unit-${u.id}"><b>${esc(u.name)}</b></a><br><span class="mute small">${esc(u.grade)}, ${esc(u.hist[0].t.toLowerCase().replace(/ from .*/, ''))} ${dsm(u.ts)}</span>`, `<b>${inr(u.price)}</b>${isOwner() ? `<br><span class="mute small">cost ${inr(u.cost)}</span>` : ''}`, `<span class="imei mute">${u.imei}</span>`, `${stTag(u)}`] }))) };
};
PAGES.usedbuy = () => ({
  hint: 'Scan the IMEI of the old phone',
  onScan: r => { if (r.kind === 'unit' && inHand(r.unit)) return say('This phone is already in stock.', true); if (!r.s.imeis.length) return say('That is not an IMEI.', true); $('#f-ximei').val(r.s.imeis[0]); if (r.kind === 'unit') { $('#f-xname').val(unitName(r.unit)); say('We sold this phone before. Name filled in.'); } else say('IMEI filled.'); },
  html: `${head('Buy used phone', 'It goes into used stock and gets its own QR label.', '', ['used', 'Used phones'])}<form id="uf" novalidate style="max-width:760px"><h2 class="mb-2">Phone and price</h2>${exForm({}, false)}<h2 class="mt-4 mb-2">Seller</h2><div class="row g-3">${fld('seller', 'Name', '', { col: 'col-sm-4', attr: 'required maxlength="80"' })}${fld('phone', 'Mobile number', '', { col: 'col-sm-4', attr: 'required inputmode="numeric" maxlength="10"' })}${fld('mode', 'Paid by', 'Cash', { col: 'col-sm-4', options: ['Cash', 'UPI'] })}</div><button class="btn btn-primary mt-4">Buy this phone</button></form>`,
  init() { $('#uf').validate({ rules: { ...exRules, phone: { mobile: true } }, submitHandler: f => { const d = formData(f); try { const u = addUsed({ ...exData(f), seller: d.seller.trim(), phone: d.phone, mode: d.mode }, Date.now(), null, user); commit(); go('labels-' + u.id); later('Phone added to used stock. Put this sticker on it.'); setTimeout(autoPrint, 60); } catch (e) { formErr(f, 'ximei', e.message); } } }); }
});

/* ---- Repairs ---- */
PAGES.repairs = () => ({
  hint: 'Scan a repair slip or type a name',
  html: `${head('Repairs', '', btn('repair-new', 'tools', 'New repair', 'btn-primary'))}<div class="seg">${['Open', 'Ready', 'Late', 'Closed'].map((t, i) => { const n = db.jobs.filter(j => JF[t](j)).length; return `<button data-t="${t}" class="${i ? '' : 'on'}">${t} (${n})</button>`; }).join('')}</div><div id="list"></div>`,
  init(m) {
    const f = () => $('#list').html(table([{ t: 'Device' }, { t: 'Status', n: 1 }, { t: 'Problem' }, { t: 'Due', n: 1 }], db.jobs.filter(JF[m.find('.seg .on').data('t')]).sort((a, b) => a.due - b.due).map(j => ({ go: 'repair-' + j.id, c: [`<a href="#repair-${j.id}"><b>${esc(j.device)}</b></a><br><span class="mute small">${j.no}, ${esc(party(j.custId).name)}</span>`, jobTag(j), esc(j.problem), jobOpen(j) ? 'Due ' + dueWord(j.due) : dsm(j.log[j.log.length - 1].ts)] })), { empty: 'No repairs here.' }));
    m.on('click', '.seg button', e => { m.find('.seg button').removeClass('on'); $(e.target).addClass('on'); f(); }); f();
  }
});
const JF = { Open: jobOpen, Ready: j => j.status === 'Ready', Late: jobLate, Closed: j => !jobOpen(j) };
PAGES.repair = id => id === 'new' ? repairNew() : repairView(job(id));
function repairNew() {
  return {
    hint: 'Scan the IMEI or serial number',
    onScan: r => { const no = r.kind === 'unit' ? r.unit.imei : r.s.imeis[0] || (r.kind === 'none' && isSerial(r.s.key) ? r.s.key : ''); if (!no) return say('That is not an IMEI or serial number.', true); $('#f-imei').val(no); if (r.kind === 'unit') { $('#f-device').val(unitName(r.unit)); const s = r.unit.saleId && sale(r.unit.saleId), p = s && s.custId && party(s.custId); if (p) { $('#f-phone').val(p.phone); $('#f-name').val(p.name); } say(s ? `Sold by us on ${dt(s.ts)}. Details filled in.` : 'Phone found.'); } else say('Number filled.'); },
    html: `${head('New repair', 'Phone, AC or electrical item. If you sold it, a scan fills in the customer.', '', ['repairs', 'Repairs'])}<form id="jf" novalidate style="max-width:760px"><h2 class="mb-2">Customer</h2><div class="row g-3">${fld('phone', 'Mobile number', '', { attr: 'required inputmode="numeric" maxlength="10"' })}${fld('name', 'Name', '', { attr: 'required maxlength="80"' })}</div>
<h2 class="mt-4 mb-2">Item</h2><div class="row g-3">${fld('device', 'Model', '', { attr: 'required maxlength="80"' })}${fld('imei', 'IMEI or serial number', '', { attr: 'data-imei maxlength="25"', help: 'Optional if you can’t read it.' })}${fld('problem', 'Problem', '', { area: 1, col: 'col-12', attr: 'required maxlength="300"' })}${fld('cond', 'Condition when received', '', { attr: 'required maxlength="120" placeholder="Scratches on the back"' })}${fld('given', 'Items left with us', 'Item only', { attr: 'required maxlength="120"' })}</div>
<h2 class="mt-4 mb-2">Estimate</h2><div class="row g-3">${fld('est', 'Estimate ₹', '', { num: 1, col: 'col-6 col-sm-3', attr: 'required' })}${fld('due', 'Ready by', ymd(Date.now() + DAY), { type: 'date', col: 'col-6 col-sm-3', attr: `required min="${ymd(Date.now())}"` })}${fld('adv', 'Advance ₹', '', { num: 1, col: 'col-6 col-sm-3' })}${fld('mode', 'Advance by', 'Cash', { col: 'col-6 col-sm-3', options: ['Cash', 'UPI', 'Card'] })}</div><button class="btn btn-primary mt-4">Take in for repair</button></form>`,
    init() {
      $('#f-phone').on('input', e => { const p = db.parties.find(p => p.type === 'customer' && p.phone === e.target.value); if (p) $('#f-name').val(p.name); });
      $('#jf').validate({ rules: { phone: { mobile: true }, imei: { anyno: true }, est: { money: true }, adv: { money: true } }, submitHandler: f => {
        const d = formData(f), v = k => d[k].trim(); if (+d.adv > +d.est) return formErr(f, 'adv', 'Advance is more than the estimate.');
        let p = db.parties.find(p => p.type === 'customer' && p.phone === d.phone); if (!p) { p = { id: nextId('c'), type: 'customer', name: v('name'), phone: d.phone, addr: '', state: db.shop.state, gstin: '', opening: 0 }; db.parties.push(p); }
        const ts = Date.now(), j = { id: nextId('j'), no: docNo('JOB', ts), ts, custId: p.id, device: v('device'), imei: v('imei').toUpperCase(), problem: v('problem'), cond: v('cond'), given: v('given'), est: +d.est, labour: 0, due: fromYmd(d.due), parts: [], status: '', log: [], by: user };
        jobStep(j, 'Received', user); db.jobs.push(j); if (+d.adv > 0) addPayment(p.id, 'in', d.adv, d.mode, '', { jobId: j.id, by: user }); commit(); go('repair-' + j.id); later(`${j.no} created. Put its QR slip on the item.`);
      } });
    }
  };
}
function repairView(j) {
  if (!j) return null; const p = party(j.custId), open = jobOpen(j), tot = jobTotal(j), adv = jobAdvance(j), at = JOB_STEPS.indexOf(j.status), next = ['Checking', 'Waiting for part', 'Ready'].filter(s => s !== j.status), parts = db.products.filter(x => !tracked(x) && x.qty > 0 && x.active);
  const msg = j.status === 'Ready' ? `${db.shop.name}: your ${j.device} (${j.no}) is ready. To pay ${inr(Math.max(0, tot - adv))}. Please bring the slip.` : `${db.shop.name}: your ${j.device} (${j.no}) is now: ${j.status}. Estimate ${inr(j.est)}. Expected ${dt(j.due)}.`;
  return {
    hint: open ? 'Scan a spare part to add it to this repair' : '',
    onScan: open ? r => { if (r.kind !== 'product') return false; if (tracked(r.product)) return say('Only parts and accessories can be used here.', true); addPart(j, r.product); } : null,
    html: `${head(esc(j.device), `${j.no}, ${esc(p.name)}, taken in ${when(j.ts)}`, `<div class="d-flex flex-wrap gap-2">${waNum(p.phone) ? wa(p.phone, msg, 'Tell customer') : ''}${btn('labels-' + j.id, 'qr-code', 'QR slip')}${j.status === 'Ready' ? btn('deliver-' + j.id, 'bag-check', 'Bill and deliver', 'btn-primary') : ''}</div>`, ['repairs', 'Repairs'])}
${j.status === 'Returned unrepaired' ? '<div class="note bad">Returned without repair.</div>' : `<ol class="steps">${JOB_STEPS.slice(0, 5).map((s, i) => `<li class="${i <= at ? 'done' : ''} ${i === at ? 'at' : ''}">${s}</li>`).join('')}</ol>`}
<div class="two"><div><section class="panel"><h2>Work and parts</h2>${j.parts.map((x, i) => `<div class="row-a"><span>${esc(x.name)}<br><span class="mute">${x.qty} × ${inr(x.rate)}</span></span><span><b>${inr(x.qty * x.rate)}</b>${open ? ` <button class="btn btn-link" data-prm="${i}">Remove</button>` : ''}</span></div>`).join('') || '<p class="mute">No parts used yet.</p>'}
${open ? `<div class="row g-2 mt-2 align-items-end"><div class="col"><label class="form-label" for="psel">Add a part</label><select id="psel" class="form-select">${opt([['', 'Choose, or scan its label'], ...parts.map(x => [x.id, `${x.name} (${x.qty})`])])}</select></div></div><form id="lf" novalidate class="row g-2 mt-2 align-items-start">${fld('labour', 'Service charge ₹', j.labour || '', { num: 1, col: 'col', attr: 'required' })}<div class="col-auto pt-1"><button class="btn btn-line" style="margin-top:24px">Save charge</button></div></form>` : j.labour ? `<div class="row-a"><span>Service charge</span><b>${inr(j.labour)}</b></div>` : ''}
<div class="kv mt-3"><span class="mute">Estimate given</span><span>${inr(j.est)}</span></div>${tot > j.est ? '<div class="note warn mb-0 py-2">The work costs more than the estimate. Ask the customer first.</div>' : ''}<div class="kv tot"><span>Total</span><span>${inr(tot)}</span></div><div class="kv"><span>Advance held</span><span>−${inr(j.saleId ? sum(sale(j.saleId).pays.filter(x => x.mode === 'Advance'), x => x.amt) : adv)}</span></div>${j.saleId ? `<div class="kv"><span>Bill</span><a href="#bill-${j.saleId}">${esc(sale(j.saleId).no)}</a></div>` : `<div class="kv"><b>To collect</b><b>${inr(Math.max(0, tot - adv))}</b></div>`}</section>
<section class="panel"><h2>Item</h2>${[['Problem', j.problem], ['Condition', j.cond], ['Left with us', j.given], ['IMEI or serial no.', j.imei || 'Not read'], ['Ready by', dt(j.due)], ['Customer', `${p.name}, ${p.phone}`]].map(([a, b]) => `<div class="kv"><span class="mute">${a}</span><span class="text-end">${esc(b)}</span></div>`).join('')}</section></div>
<div>${open ? `<section class="panel"><h2>Update status</h2><div class="d-grid gap-2">${next.map(s => `<button class="btn btn-line" data-st="${s}">${s}</button>`).join('')}</div><div id="err" class="mt-2"></div><div id="cx" class="mt-2"><button class="btn btn-link px-0 text-danger" id="cxb">Return without repair</button></div></section>` : ''}<section class="panel"><h2>History</h2><ul class="log">${j.log.slice().reverse().map(l => `<li>${l.t}${l.note ? ': ' + esc(l.note) : ''}<br><span class="mute small">${when(l.ts)}, ${l.by}</span></li>`).join('')}</ul></section></div></div>`,
    init(m) {
      m.on('click', '[data-st]', e => { const s = $(e.target).data('st'); if (s === 'Ready' && !need(tot > 0, '#err', 'Save the service charge or add a part first.')) return; jobStep(j, s, user); commit(); render(); say(`Status changed to ${s}.`); })
        .on('change', '#psel', e => e.target.value && addPart(j, product(e.target.value)))
        .on('click', '[data-prm]', e => { const x = j.parts.splice($(e.target).data('prm'), 1)[0]; product(x.pid).qty += x.qty; commit(); render(); say(`${x.name} put back in stock.`); })
        .on('click', '#cxb', () => { $('#cx').html(`<div class="note bad"><p>Return it without repair?${adv > 0 ? ` The advance of ${inr(adv)} is given back in cash.` : ''}${j.parts.length ? ' Parts go back to stock.' : ''}</p><button class="btn btn-del" id="cxy">Return without repair</button> <button class="btn btn-link" id="cxn">Keep repairing</button></div>`); })
        .on('click', '#cxn', render)
        .on('click', '#cxy', () => { j.parts.forEach(x => product(x.pid).qty += x.qty); j.parts = []; j.labour = 0; if (adv > 0) addPayment(j.custId, 'out', adv, 'Cash', '', { jobId: j.id, by: user }); jobStep(j, 'Returned unrepaired', user); commit(); render(); say('Marked as returned.'); });
      $('#lf').validate({ rules: { labour: { money: true } }, submitHandler: f => { j.labour = +formData(f).labour; commit(); render(); say('Service charge saved.'); } });
    }
  };
}
function addPart(j, p) { if (p.qty < 1) return say(`${p.name} is out of stock.`, true); p.qty--; const x = j.parts.find(x => x.pid === p.id); if (x) x.qty++; else j.parts.push({ pid: p.id, name: p.name, qty: 1, rate: p.price, cost: p.cost }); commit(); render(); say(`${p.name} added and taken from stock.`); }
PAGES.deliver = id => {
  const j = job(id); if (!j || j.status !== 'Ready') return null; const tot = Math.round(jobTotal(j)), adv = jobAdvance(j), due = Math.max(0, tot - adv), back = Math.max(0, adv - tot);
  return {
    html: `${head('Bill and deliver', `${esc(j.device)}, ${esc(party(j.custId).name)}`, '', ['repair-' + id, j.no])}<form id="df" novalidate style="max-width:520px"><div class="panel"><div class="kv"><span>Parts and service, with GST</span><span>${inr(tot)}</span></div><div class="kv"><span>Advance</span><span>−${inr(adv)}</span></div><div class="kv tot"><span>${back ? 'Give back' : 'To collect'}</span><span>${inr(back || due)}</span></div></div>${due ? `<div class="row g-3">${['Cash', 'UPI', 'Card'].map((m, i) => fld(m, m, i === 1 ? due : '', { num: 1, col: 'col-4' })).join('')}</div><p class="form-text">Anything not paid stays as credit for this customer.</p>` : ''}<div id="err"></div><button class="btn btn-primary mt-3">Save bill and deliver</button></form>`,
    init() { $('#df').validate({ rules: { Cash: { money: true }, UPI: { money: true }, Card: { money: true } }, submitHandler: f => { const d = formData(f), pays = ['Cash', 'UPI', 'Card'].map(m => ({ mode: m, amt: +d[m] || 0 })); if (!need(sum(pays, p => p.amt) <= due, '#err', 'That is more than the amount to collect.')) return; if (back) addPayment(j.custId, 'out', back, 'Cash', '', { jobId: j.id, by: user }); try { const s = deliverJob(j, pays, user); commit(); go('bill-' + s.id); later('Delivered and bill saved.'); } catch (e) { need(false, '#err', e.message); } } }); }
  };
};

/* ---- Customers and suppliers ---- */
PAGES.people = () => {
  const cur = store('ptab') || 'customer';
  return {
    html: `${head('Customers and suppliers', '', `<div class="d-flex gap-2 flex-wrap">${btn('personadd-customer', 'person-plus', 'Add customer')}${btn('personadd-supplier', 'truck', 'Add supplier')}</div>`)}<div class="seg">${[['customer', 'Customers'], ['supplier', 'Suppliers']].map(([k, t]) => `<button data-t="${k}" class="${k === cur ? 'on' : ''}">${t}</button>`).join('')}</div><input id="pq" class="form-control mb-2" style="max-width:420px" aria-label="Search" placeholder="Search name or mobile"><div id="list"></div>`,
    init(m) {
      const f = () => { const t = m.find('.seg .on').data('t'), q = $('#pq').val().toLowerCase(), r = db.parties.filter(p => p.type === t && `${p.name} ${p.phone}`.toLowerCase().includes(q)).map(p => ({ p, b: balance(p) })).sort((a, b) => b.b - a.b), tt = sum(r.filter(x => x.b > 0), x => x.b); $('#list').html(`<p class="mute">${t === 'customer' ? 'To collect' : 'To pay'}: ${inr(tt)}</p>` + table([{ t: 'Name' }, { t: t === 'customer' ? 'Owes you' : 'You owe', n: 1 }], r.map(({ p, b }) => ({ go: 'person-' + p.id, c: [`<a href="#person-${p.id}"><b>${esc(p.name)}</b></a><br><span class="mute small">${esc(p.phone)}${p.addr ? ', ' + esc(p.addr) : ''}</span>`, b > 0 ? `<b>${inr(b)}</b>` : b < 0 ? `<span class="tag">Advance ${inr(-b)}</span>` : '<span class="mute">Nothing due</span>'] })), { empty: 'No match.' })); };
      m.on('click', '.seg button', e => { m.find('.seg button').removeClass('on'); $(e.target).addClass('on'); store('ptab', $(e.target).data('t')); f(); }).on('input', '#pq', f); f();
    }
  };
};
PAGES.dealers = () => {
  const r = db.parties.filter(isDealer).map(p => ({ p, b: balance(p), od: overdueDays(p) })).sort((a, b) => b.b - a.b);
  return { html: `${head('Dealers', 'Shops you sell to at dealer price, and buy from.', btn('personadd-dealer', 'plus-lg', 'Add dealer', 'btn-primary'))}<div class="figs"><div><div class="big">${inr(sum(r.filter(x => x.b > 0), x => x.b))}</div>to collect</div><div><div class="big">${inr(sum(r.filter(x => x.b > 0 && x.od), x => x.b))}</div>with overdue dealers</div><div><div class="big">${inr(sum(r.filter(x => x.b < 0), x => -x.b))}</div>you owe</div><div><div class="big">${r.length}</div>dealers</div></div>` + table([{ t: 'Dealer' }, { t: 'Balance', n: 1 }, { t: 'Credit limit', l: 'Limit' }, { t: 'Status', n: 1 }], r.map(({ p, b, od }) => ({ go: 'person-' + p.id, c: [`<a href="#person-${p.id}"><b>${esc(p.name)}</b></a><br><span class="mute small">${esc(p.contact)}, ${esc(p.phone)}, ${esc(p.addr)}</span>`, b < 0 ? `You owe<br><b>${inr(-b)}</b>` : `<b>${inr(b)}</b>`, inr(p.limit), b <= 0 ? '<span class="tag ok">Clear</span>' : od ? `<span class="tag bad">${plural(od, 'day')} overdue</span>` : '<span class="tag">In time</span>'] })), { empty: 'No dealers yet. Add the first one.' }) };
};
const priceList = p => `${db.shop.name}, dealer price list, ${dt(Date.now())}\n${db.products.filter(x => tracked(x) && x.active && qtyOf(x)).map(x => `${x.name}: ${inr(priceFor(x, true))} (${qtyOf(x)} pcs)`).join('\n')}\nPrices with GST.`;
PAGES.person = id => {
  const p = party(id); if (!p) return null; const l = ledger(p), b = balance(p), c = owesUs(p), dl = isDealer(p), o = openBills(p, dl && b < 0);
  return { group: dl ? 'dealers' : 'people', html: `${head(esc(p.name), `${dl && p.contact ? esc(p.contact) + ', ' : ''}${esc(p.phone)}${p.addr ? ', ' + esc(p.addr) : ''}${p.gstin ? '. GSTIN ' + esc(p.gstin) : ''}`, `<div class="d-flex flex-wrap gap-2">${dl ? (waNum(p.phone) ? wa(p.phone, priceList(p), 'Send price list') : '') + '<button class="btn btn-line" id="selld"><i class="bi bi-upc-scan"></i>Sell to dealer</button>' : ''}${c && b > 0 && waNum(p.phone) ? wa(p.phone, `${db.shop.name}: ${p.name}, your balance is ${inr(b)}. Please pay at the shop or by UPI. Thank you.`, 'Remind') : ''}${c || isOwner() ? btn('statement-' + id, 'file-text', 'Statement') : ''}${btn('personedit-' + id, 'pencil', 'Edit')}${b > 0 && (c || isOwner()) ? btn('pay-' + id, 'cash-coin', c ? 'Receive money' : 'Pay supplier', 'btn-primary') : dl && b < 0 && isOwner() ? btn('pay-' + id, 'cash-coin', 'Pay dealer', 'btn-primary') : ''}</div>`, backTo(p))}
<div class="figs"><div><div class="big">${inr(Math.abs(b))}</div>${b < 0 ? (dl ? 'you owe' : c ? 'advance held' : 'paid in advance') : c ? 'to collect' : 'to pay'}</div><div><div class="big">${o.length}</div>open ${o.length === 1 ? 'bill' : 'bills'}</div><div><div class="big">${o[0] ? Math.max(0, Math.round((Date.now() - o[0].ts) / DAY)) : 0}</div>days since the oldest</div>${dl ? `<div><div class="big">${inr(p.limit)}</div>credit limit, ${plural(p.days, 'day')} to pay</div>` : `<div><div class="big">${inr(sum(l, r => r.d))}</div>billed so far</div>`}</div>
<h2 class="mb-2">All entries</h2>${table([{ t: 'Entry' }, { t: 'Amount', n: 1 }, { t: 'Date' }, { t: 'Balance', n: 1, l: 'Balance' }], l.slice().reverse().map(r => ({ c: [r.link ? `<a href="#${r.link}">${esc(r.t)}</a>` : esc(r.t), r.d ? inr(r.d) : `<span style="color:var(--ok)">−${inr(r.c)}</span>`, r.ts ? dt(r.ts) : '', dl && r.bal < 0 ? 'You owe ' + inr(-r.bal) : inr(r.bal)] })), { empty: 'No entries yet.' })}`,
    init() { $('#selld').on('click', () => { D.to = 'dealer'; D.dealer = id; D.ex = null; reprice(); saveDraft(); go('sell'); }); } };
};
PAGES.pay = id => {
  const p = party(id); if (!p) return null; const raw = balance(p), dl = isDealer(p), c = owesUs(p) && !(dl && raw < 0), b = dl ? Math.abs(raw) : raw, o = openBills(p, dl && raw < 0); if (!c && !isOwner()) return null;
  return {
    group: dl ? 'dealers' : 'people',
    html: `${head(c ? 'Receive money' : dl ? 'Pay dealer' : 'Pay supplier', `${esc(p.name)}, balance ${inr(b)}`, '', ['person-' + id, esc(p.name)])}<form id="mf" novalidate style="max-width:560px"><div class="row g-3">${fld('amt', 'Amount ₹', b > 0 ? b : '', { num: 1, attr: 'required' })}${fld('mode', 'By', 'Cash', { options: ['Cash', 'UPI', 'Card'] })}${fld('ref', 'Reference', '', { col: 'col-12', attr: 'maxlength="40"', help: 'Needed for UPI and card.' })}</div><p class="mute mt-3 mb-1">Clears the oldest first:</p>${o.map(x => `<div class="kv"><span>${esc(x.t)}, ${dsm(x.ts)}</span><span>${inr(x.due)}</span></div>`).join('')}<button class="btn btn-primary mt-3">${c ? 'Receive money' : 'Save payment'}</button></form>`,
    init() { $('#mf').validate({ rules: { amt: { money: true, min: 1 } }, submitHandler: f => { const d = formData(f); if (+d.amt > b) return formErr(f, 'amt', `The balance is only ${inr(b)}.`); if (d.mode !== 'Cash' && !d.ref.trim()) return formErr(f, 'ref', 'Enter the reference number.'); const r = addPayment(id, c ? 'in' : 'out', d.amt, d.mode, d.ref.trim(), { by: user }); commit(); go('person-' + id); later(`${r.no} saved.`); } }); }
  };
};
function personForm(p, type) {
  const e = p || { state: db.shop.state, limit: isOwner() ? '' : 0 }, c = type !== 'supplier', dl = type === 'dealer', edit = !!p;
  return {
    group: dl ? 'dealers' : 'people',
    html: `${head(`${edit ? 'Edit' : 'Add'} ${type}`, '', '', edit ? ['person-' + p.id, esc(p.name)] : backTo({ type }))}<form id="nf" novalidate style="max-width:760px"><div class="row g-3">${fld('name', dl ? 'Shop name' : 'Name', e.name, { attr: 'required maxlength="80"' })}${dl ? fld('contact', 'Contact person', e.contact, { attr: 'required maxlength="60"' }) : ''}${fld('phone', 'Mobile number', e.phone, { attr: 'required inputmode="numeric" maxlength="10"' })}${fld('addr', 'Address', e.addr, { attr: 'maxlength="160"' })}${fld('state', 'State', e.state, { options: STATES, help: 'Another state means IGST.' })}${fld('gstin', 'GSTIN', e.gstin, { attr: 'maxlength="15"' })}${dl ? fld('limit', 'Credit limit ₹', e.limit ?? '', { num: 1, attr: 'required' + (isOwner() ? '' : ' readonly'), help: isOwner() ? 'Enter 0 for cash only.' : 'Only the owner can change this.' }) + fld('days', 'Days to pay', e.days ?? 7, { num: 1, attr: 'required' }) : ''}${edit ? '' : fld('opening', c ? 'Old balance they owe ₹' : 'Old balance you owe ₹', '', { num: 1 })}</div><button class="btn btn-primary mt-4">${edit ? 'Save changes' : 'Add ' + type}</button></form>`,
    init() { $('#nf').validate({ rules: { phone: { mobile: true }, gstin: { gstin: true }, opening: { money: true }, limit: { money: true }, days: { whole: true } }, submitHandler: f => { const d = formData(f); if (db.parties.some(x => x !== p && x.type === type && x.phone === d.phone)) return formErr(f, 'phone', 'This number is already saved.'); const v = { name: d.name.trim(), phone: d.phone, addr: d.addr.trim(), state: d.state, gstin: d.gstin.trim().toUpperCase() }; if (dl) Object.assign(v, { contact: d.contact.trim(), days: +d.days, limit: isOwner() ? +d.limit : e.limit || 0 }); if (edit) { Object.assign(p, v); commit(); go('person-' + p.id); return later('Changes saved.'); } const n = { id: nextId('c'), type, opening: +d.opening || 0, ...v }; db.parties.push(n); commit(); if (dl && D.to === 'dealer' && D.lines.length) { D.dealer = n.id; saveDraft(); go('sell'); } else if (!c && B.lines.length + B.billNo.length) { B.suppId = n.id; saveDraft(); go('buy'); } else go('person-' + n.id); later(`${n.name} added.`); } }); }
  };
}
PAGES.personadd = t => personForm(null, ['supplier', 'dealer'].includes(t) ? t : 'customer');
PAGES.personedit = id => party(id) ? personForm(party(id), party(id).type) : null;

/* ---- QR labels ---- */
let LB = [];
const labUnit = u => ({ code: u.imei, name: unitName(u), sub: `${idl(u.imei)}${u.imei}`, price: unitPrice(u), n: 1 }), labItem = (p, n = 1) => ({ code: p.code, name: p.name, sub: p.code, price: p.price, n });
PAGES.labels = id => {
  if (id) {
    const x = get('purchases', id), p = product(id), u = unit(id), j = job(id);
    if (x) LB = x.lines.flatMap(l => l.uids.length ? l.uids.map(q => labUnit(unit(q))) : [labItem(product(l.pid), l.qty)]);
    else if (p) LB = tracked(p) ? stockUnits(id).map(labUnit) : [labItem(p, Math.max(1, p.qty))]; else if (u) LB = [labUnit(u)]; else if (j) LB = [{ code: j.no, name: j.device, sub: `${j.no}, ${party(j.custId).name}`, foot: 'Ready ' + dsm(j.due), n: 2 }];
  }
  return {
    hint: 'Scan or type an item to add its label',
    allItems: true,
    onScan: r => { const l = r.kind === 'unit' ? labUnit(r.unit) : r.kind === 'product' ? labItem(r.product) : null; if (!l) return say('Not found in stock.', true); const h = LB.find(x => x.code === l.code); if (h) h.n++; else LB.push(l); drawLab(); say(`Label for ${l.name} added.`); },
    html: `${head('QR stickers', 'Print again, or print for old stock, used phones and repair slips.', printBtn('Print stickers'))}<div class="row g-3 mb-3 noprint"><div class="col-sm-5"><label class="form-label" for="size">Paper</label><select id="size" class="form-select">${opt([...Object.entries(STICKERS).map(([k, x]) => [k, 'Sticker roll, ' + x]), ['a4', 'A4 sheet, 3 across']], stickerSet().size)}</select></div><div class="col-sm-7 d-flex align-items-end"><div class="form-check mb-2"><input class="form-check-input" type="checkbox" id="pr"${stickerSet().price ? ' checked' : ''}><label class="form-check-label" for="pr">Show the price</label></div></div></div><div id="lr" class="noprint mb-4"></div><div id="ls" class="labels"></div>${printNote}<p class="mute small noprint mt-2">You can test a scanner on these codes straight from the screen. It must be a 2D model that reads QR.</p>`,
    init(m) {
      m.on('input', '[data-n-i]', e => { const v = e.target.value; if (/^\d{1,3}$/.test(v)) { LB[$(e.target).data('nI')].n = +v; drawSheet(); } }).on('click', '[data-lrm]', e => { LB.splice($(e.target).data('lrm'), 1); drawLab(); }).on('change', '#size,#pr', drawSheet); drawLab();
    }
  };
};
function drawLab() { $('#lr').html(LB.map((l, i) => `<div class="row-a"><span><b>${esc(l.name)}</b><br><span class="mute small">${esc(l.sub)}</span></span><span class="d-flex align-items-center gap-2"><input class="form-control" style="width:78px" inputmode="numeric" data-n-i="${i}" value="${l.n}" aria-label="Number of labels"><button class="btn btn-link" data-lrm="${i}">Remove</button></span></div>`).join('') || '<div class="empty">Scan or type an item in the bar above to make its label.</div>'); drawSheet(); }
const STICKERS = { '50x25': '50 × 25 mm', '40x30': '40 × 30 mm', '50x40': '50 × 40 mm', '75x50': '75 × 50 mm' };
function stickers(el, list, o = {}) {
  const st = { ...stickerSet(), ...o }, [w, h] = st.size.split('x').map(Number), q = Math.min(h - 4, w * .44);
  $(el).css({ '--w': w + 'mm', '--h': h + 'mm', '--q': q + 'mm', '--k': Math.min(w / 50, h / 25, 1.5) }).html(list.map(l => `<div class="lab">${qr(l.code)}<div><b>${esc(l.name)}</b><span>${esc(l.sub)}</span>${l.price && st.price ? `<strong>${inr(l.price)}</strong>` : ''}<span>${esc(l.foot || db.shop.name)}</span></div></div>`).join(''));
  $('#page-style').remove(); $('head').append(`<style id="page-style">@media print{@page{${st.a4 ? 'size:A4;margin:10mm' : `size:${w}mm ${h}mm;margin:0`}}html,body{margin:0!important;padding:0!important}${st.a4 ? '.labels{gap:4mm!important}' : '.labels{display:block!important}.lab{break-after:page}.lab:last-child{break-after:auto}'}}</style>`);
}
const autoPrint = () => { if (!framed && stickerSet().auto) setTimeout(() => print(), 120); };
function drawSheet() {
  const v = $('#size').val(), all = LB.flatMap(l => Array(l.n).fill(l));
  $('#ls').toggle(!!all.length); stickers('#ls', all.slice(0, framed ? 60 : 600), { price: $('#pr')[0].checked, a4: v === 'a4', ...(v === 'a4' ? { size: '50x25' } : { size: v }) });
}

/* ---- Reports ---- */
PAGES.reports = () => {
  const t0 = dayStart(Date.now()), d = new Date();
  const P = { today: ['Today', t0, t0 + DAY], week: ['Last 7 days', t0 - 6 * DAY, t0 + DAY], month: ['This month', +new Date(d.getFullYear(), d.getMonth(), 1), t0 + DAY], last: ['Last month', +new Date(d.getFullYear(), d.getMonth() - 1, 1), +new Date(d.getFullYear(), d.getMonth(), 1)] };
  return {
    html: `${head('Reports')}<div class="seg">${Object.entries(P).map(([k, v]) => `<button data-t="${k}" class="${k === 'month' ? 'on' : ''}">${v[0]}</button>`).join('')}</div><div id="rep"></div>`,
    init(m) {
      const f = () => {
        const [, a, b] = P[m.find('.seg .on').data('t')], s = stats(a, b), sv = stockValue(), kv = (x, y) => `<div class="kv"><span>${x}</span><span>${y}</span></div>`, top = Object.entries(s.items).sort((x, y) => y[1].net - x[1].net).slice(0, 8);
        const slow = db.units.filter(u => u.status === 'stock' && Date.now() - u.ts > 30 * DAY).sort((a, b) => a.ts - b.ts);
        $('#rep').html(`<div class="figs"><div><div class="big">${rs(s.total)}</div>sales with GST</div><div><div class="big">${rs(s.profit)}</div>profit after GST</div><div><div class="big">${s.count}</div>bills</div><div><div class="big">${rs(s.bought)}</div>purchases with GST</div></div>${s.returned || s.sentBack ? `<p class="mute">After sales returns of ${rs(s.returned)} and purchase returns of ${rs(s.sentBack)}. <a href="#returns">See returns</a></p>` : ''}
<div class="half"><section><h2 class="mb-2">Profit by type</h2>${Object.keys(s.groups).length ? hbars(Object.entries(s.groups).map(([k, v]) => [k, v.profit]).sort((x, y) => y[1] - x[1])) : '<p class="mute">No sales in this period.</p>'}<p class="small mute mt-2">Before rent, salary and other expenses. <a href="#pl">See profit and loss</a></p></section>
<section><h2 class="mb-2">GST</h2>${(g => kv('GST out, sales less returns', rs2(g.O.tax)) + kv('GST in, purchases less returns', rs2(g.I.tax)))(gstOf(a, b))}<a class="btn btn-line mt-2" href="#gst">Open GST</a></section>
<section><h2 class="mb-2">Retail and dealer sales</h2>${hbars(Object.entries(s.chan).map(([k, v]) => [k, v.net]))}${kv('Profit from retail', rs(s.chan.Retail.profit)) + kv('Profit from dealers', rs(s.chan.Dealers.profit))}</section>
<section><h2 class="mb-2">Money in and out</h2>${table([{ t: 'By' }, { t: 'In', n: 1, l: 'In' }, { t: '' }, { t: 'Out', n: 1, l: 'Out' }], Object.entries(s.money).map(([k, v]) => ({ c: [`<b>${k}</b>`, rs(v.in), '', rs(v.out)] })), { empty: 'No money moved in this period.' })}</section>
<section><h2 class="mb-2">Best sellers</h2>${top.map(([k, v]) => `<div class="row-a"><span>${esc(k)}<br><span class="mute">${v.qty} sold</span></span><span class="text-end"><b>${rs(v.net)}</b><br><span class="mute">profit ${rs(v.profit)}</span></span></div>`).join('') || '<p class="mute">Nothing sold.</p>'}</section>
<section><h2 class="mb-2">Stock value now</h2>${hbars(Object.entries(sv))}<div class="kv tot"><span>Total at cost</span><span>${rs(sum(Object.values(sv), x => x))}</span></div></section>
<section><h2 class="mb-2">Phones and ACs unsold over 30 days</h2>${slow.slice(0, 8).map(u => `<a class="row-a" href="#unit-${u.id}"><span>${esc(unitName(u))}<br><span class="mute imei small">${u.imei}</span></span><span class="tag warn">${Math.floor((Date.now() - u.ts) / DAY)} days</span></a>`).join('') || '<p class="mute">None.</p>'}${slow.length > 8 ? `<p class="mute mt-2">and ${slow.length - 8} more</p>` : ''}</section></div>`);
      };
      m.on('click', '.seg button', e => { m.find('.seg button').removeClass('on'); $(e.target).addClass('on'); f(); }); f();
    }
  };
};

/* ---- Scanner check, shop, more ---- */
PAGES.scanner = () => ({
  hint: 'Scan anything to test',
  onRaw(code, key, gaps) {
    const s = parseScan(code), r = lookup(code), is = r.kind === 'unit' ? `Piece: ${unitName(r.unit)}, ${ST[r.unit.status][1].toLowerCase()}` : r.kind === 'product' ? `Item: ${r.product.name}` : r.kind === 'job' ? `Repair ${r.job.no}` : r.kind === 'sale' ? `Bill ${r.sale.no}` : s.imeis.length ? 'A valid IMEI, not in stock' : /^\d{15}$/.test(code) ? '15 digits, but not a valid IMEI' : 'Not known to the shop';
    $('#got').text(code); $('#res').html(`<div class="kv"><span class="mute">What it is</span><b>${esc(is)}</b></div><div class="kv"><span class="mute">Characters</span><span>${code.length}</span></div>${s.imeis.length ? `<div class="kv"><span class="mute">IMEI found</span><span>${s.imeis.join(', ')}</span></div>` : ''}<div class="kv"><span class="mute">Ends with</span><span>${key === 'Tab' ? 'Tab, works' : 'Enter, works'}</span></div>${gaps.length ? `<div class="kv"><span class="mute">Speed</span><span>${Math.round(sum(gaps, g => g) / gaps.length)} ms per character</span></div>` : ''}`); say('Scanner is working.');
  },
  html: (() => { const u = db.units.find(u => u.status === 'stock'), p = db.products.find(p => p.type === 'acc'); return `${head('Scanner check', 'Plug the TVS scanner into a USB port. No driver is needed.')}<div class="half"><section><h2 class="mb-2">Last scan</h2><div class="keys" id="got">Waiting for a scan…</div><div id="res" class="mt-2"></div><h2 class="mt-4 mb-2">If nothing appears</h2><ul class="ps-3"><li>Click once anywhere on this page, then scan again.</li><li>Open Notepad and scan. If the code shows there but stays on one line, set the scanner to send Enter after each scan, using the setup sheet in its box.</li><li>If it beeps for barcodes but not for QR, it is a 1D model. QR needs a 2D scanner.</li></ul></section><section><h2 class="mb-2">Practice codes</h2><p class="mute">Scan these from the screen.</p><div class="labels">${[[u.imei, unitName(u), idl(u.imei) + u.imei], [p.code, p.name, p.code]].map(([c, a, b]) => `<div class="lab" style="width:240px;height:120px;padding:10px;gap:12px;line-height:1.15"><div style="width:100px;flex:none">${qr(c).replace('<svg', '<svg style="width:100px;height:100px"')}</div><div><b style="font-size:1.05rem">${esc(a)}</b><span style="font-size:.8rem">${b}</span></div></div>`).join('')}</div></section></div>`; })()
});
PAGES.shop = () => ({
  html: `${head('Shop and printer', 'Shop details are printed on every bill.')}<form id="sf" novalidate style="max-width:760px"><div class="row g-3">${fld('name', 'Shop name', db.shop.name, { attr: 'required maxlength="60"' })}${fld('phone', 'Phone', db.shop.phone, { attr: 'required inputmode="numeric" maxlength="10"' })}${fld('addr', 'Address', db.shop.addr, { col: 'col-12', attr: 'required maxlength="160"' })}${fld('gstin', 'GSTIN', db.shop.gstin, { attr: 'required maxlength="15"' })}${fld('state', 'State', db.shop.state, { options: STATES })}${fld('prefix', 'Bill number starts with', db.shop.prefix, { attr: 'required maxlength="4"' })}${fld('terms', 'Terms on the bill', db.shop.terms, { area: 1, col: 'col-12', attr: 'maxlength="300"' })}</div><button class="btn btn-primary mt-4">Save changes</button></form><section class="panel mt-5" style="max-width:760px"><h2>Sticker printer</h2><div class="row g-3">${fld('ssize', 'Sticker size', stickerSet().size, { options: Object.entries(STICKERS), help: 'Same as the roll in the printer.' })}<div class="col-sm-6 pt-sm-4"><div class="form-check"><input class="form-check-input" type="checkbox" id="sauto"${stickerSet().auto ? ' checked' : ''}><label class="form-check-label" for="sauto">Print as soon as an item is saved</label></div><div class="form-check mt-2"><input class="form-check-input" type="checkbox" id="sprice"${stickerSet().price ? ' checked' : ''}><label class="form-check-label" for="sprice">Show the price on the sticker</label></div></div></div><div class="labels mt-3" id="ls"></div><p class="mute small mt-2 mb-0">Set the sticker printer as the default printer in Windows. To print without the print window, start Chrome with <b>--kiosk-printing</b> in its shortcut.</p></section><section class="panel" style="max-width:760px"><h2>Start the demo again</h2><p>Removes what you entered and brings back the sample data.</p><div id="rs"><button class="btn btn-del" id="rs1">Reset demo data</button></div></section>`,
  init(m) {
    $('#sf').validate({ rules: { phone: { mobile: true }, gstin: { gstin: true }, prefix: { pattern2: true } }, submitHandler: f => { const d = formData(f); d.gstin = d.gstin.toUpperCase(); d.prefix = d.prefix.toUpperCase(); Object.assign(db.shop, d); commit(); $('.side .brand + span').text(d.name); say('Changes saved.'); scrollTo(0, 0); } });
    const smp = () => { const x = db.units.find(u => u.status === 'stock'); stickers('#ls', [labUnit(x)]); }; smp();
    m.on('change', '#f-ssize,#sauto,#sprice', () => { db.shop.sticker = { size: $('#f-ssize').val(), auto: $('#sauto')[0].checked, price: $('#sprice')[0].checked }; commit(); smp(); say('Printer settings saved.'); });
    m.on('click', '#rs1', () => $('#rs').html('<b>Everything you entered will go.</b> <div class="mt-2"><button class="btn btn-del" id="rs2">Yes, reset</button> <button class="btn btn-link" id="rs3">Keep it</button></div>')).on('click', '#rs3', render).on('click', '#rs2', () => { D = blankSale(); B = blankBuy(); LB = []; S = LAST = null; RB = { suppId: '', billNo: '' }; saveRB(); saveDraft(); seed(); go('home'); later('Sample data is back.'); });
  }
});
$.validator.addMethod('pattern2', v => /^[A-Za-z0-9]{1,4}$/.test(v), 'Use 1 to 4 letters or numbers.');
PAGES.more = () => ({ html: `${head('More', '', `<button class="btn btn-primary install"${typeof installer !== 'undefined' && installer ? '' : ' hidden'}><i class="bi bi-download"></i>Install app</button>`)}${nav().filter(n => !['home', 'sell', 'stock', 'repairs'].includes(n[0])).map(n => `<a class="row-a" href="#${n[0]}" style="min-height:54px"><span class="d-flex gap-3 align-items-center"><i class="bi bi-${n[1]}" style="font-size:1.3rem;color:var(--blue)"></i>${n[2]}</span><i class="bi bi-chevron-right"></i></a>`).join('')}<div class="d-flex justify-content-between align-items-center mt-4"><span class="mute">Signed in as ${user}</span><button class="btn btn-line" data-out>Sign out</button></div>` });
