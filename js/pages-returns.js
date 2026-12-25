/* Sales returns (credit notes), purchase returns (debit notes) and faulty items kept aside */
let PRE = null; // the item to tick when a return form opens: { uid } or { pid }
let RT = 'sales';
const refundWord = (r, sup) => r.mode === 'Account' ? (sup ? 'Cut from what you owe' : 'Cut from balance') : `${sup ? 'Received' : 'Refunded'} by ${r.mode}`;
const faultyList = () => [...db.units.filter(u => u.status === 'faulty').map(u => ({ u, name: unitName(u), sub: idl(u.imei) + u.imei, n: 1 })), ...db.products.filter(p => p.bad > 0).map(p => ({ p, name: p.name, sub: p.code, n: p.bad }))];
const canSendBack = (x, l) => l.uids.length ? l.uids.filter(i => inHand(unit(i)) && unit(i).purId === x.id).length : Math.min(l.qty - (l.ret || 0), product(l.pid).qty + (product(l.pid).bad || 0));
const purchasesOf = pid => db.purchases.filter(x => x.lines.some(l => l.pid === pid && canSendBack(x, l) > 0)).sort((a, b) => b.ts - a.ts);
const billsOf = pid => db.sales.filter(s => s.lines.some(l => l.pid === pid && !l.uid && !l.fromJob && l.qty > l.ret)).sort((a, b) => b.ts - a.ts);

function returnScan(r) {
  if (r.kind === 'sale') return go('return-' + r.sale.id);
  if (r.kind === 'unit') {
    const u = r.unit;
    if (u.status === 'sold') { PRE = { uid: u.id }; go('return-' + u.saleId); return later(`${unitName(u)}, sold on ${sale(u.saleId).no}.`); }
    if (inHand(u) && u.purId && isOwner()) { PRE = { uid: u.id }; go('preturn-' + u.purId); return later(`${unitName(u)}, bought from ${party(get('purchases', u.purId).suppId).name}.`); }
    return say(u.status === 'returned' ? 'This piece is already sent back to the supplier.' : u.used ? 'This phone was bought from a customer, so there is no supplier bill.' : 'Only the owner can return items to a supplier.', true);
  }
  if (r.kind !== 'product') return say('That item was not sold or bought here.', true);
  const p = r.product; if (tracked(p)) return say(`Scan the ${p.type === 'phone' ? 'IMEI' : 'serial number'} or our sticker. The barcode doesn’t tell which piece it is.`, true);
  const row = (h, a, b, c) => `<a class="row-a" href="#${h}" data-pre="${p.id}"><span><b>${esc(a)}</b><br><span class="mute">${esc(b)}</span></span><span>${c}</span></a>`, s = billsOf(p.id).slice(0, 6), b = isOwner() ? purchasesOf(p.id).slice(0, 6) : [];
  $('#pick').html(`<section class="panel"><h2>${esc(p.name)}: which bill?</h2><div class="half"><div><h3 class="mb-1">Customer returned it</h3>${s.map(x => row('return-' + x.id, x.custId ? party(x.custId).name : 'Walk-in', `${x.no}, ${when(x.ts)}`, `${sum(x.lines.filter(l => l.pid === p.id), l => l.qty - l.ret)} sold`)).join('') || '<p class="mute">Not on any bill.</p>'}</div>${isOwner() ? `<div><h3 class="mb-1">Send back to supplier</h3>${b.map(x => row('preturn-' + x.id, party(x.suppId).name, `Bill ${x.billNo}, ${dt(x.ts)}`, `${sum(x.lines.filter(l => l.pid === p.id), l => canSendBack(x, l))} can go back`)).join('') || '<p class="mute">Nothing left to send back.</p>'}</div>` : ''}</div></section>`);
  say(`${p.name}. Choose the bill.`);
}
PAGES.returns = () => {
  const tabs = [['sales', 'Sales returns'], ...(isOwner() ? [['buy', 'Purchase returns']] : []), ['bad', `Faulty items (${sum(faultyList(), x => x.n)})`]]; if (!tabs.some(t => t[0] === RT)) RT = 'sales';
  const ex = [db.units.find(u => u.status === 'sold' && !u.used), isOwner() && db.units.find(u => u.status === 'stock' && u.purId)].filter(Boolean), a = db.products.find(p => p.type === 'acc' && billsOf(p.id).length);
  return {
    hint: 'Scan the item to return, or the bill QR', onScan: returnScan,
    html: `${head('Returns', 'Scan the item. A sold item opens the customer’s bill, and an item in stock opens the supplier’s bill.')}<div id="pick"></div><div class="mb-4">${sampleCodes([...ex.map((u, i) => [u.imei, unitName(u), i ? 'In stock, goes back to supplier' : 'Sold, comes back from customer']), a && [a.ean, a.name, 'Choose which bill']].filter(Boolean))}</div><div class="seg">${tabs.map(([k, t]) => `<button data-t="${k}" class="${k === RT ? 'on' : ''}">${t}</button>`).join('')}</div><div id="list"></div>`,
    init(m) {
      const f = () => {
        if (RT === 'bad') return $('#list').html('<p class="mute">Faulty items can’t be sold. Send them back to the supplier, or put them back in stock after repair.</p>' + (faultyList().map(x => `<div class="row-a"><span><b>${esc(x.name)}</b><br><span class="mute">${esc(x.sub)}${x.p ? `, ${plural(x.n, 'piece')}` : ''}</span></span><span class="d-flex flex-wrap gap-2 justify-content-end">${isOwner() && (x.p || x.u.purId) ? `<button class="btn btn-line" data-send="${x.u ? x.u.id : x.p.id}">Send back</button>` : ''}<button class="btn btn-link" data-fix="${x.u ? x.u.id : x.p.id}">Put in stock</button></span></div>`).join('') || '<div class="empty">No faulty items.</div>'));
        const sup = RT === 'buy', l = (sup ? db.preturns : db.returns).slice().sort((a, b) => b.ts - a.ts);
        $('#list').html(table([{ t: 'Item' }, { t: 'Amount', n: 1 }, { t: sup ? 'Supplier' : 'Customer' }, { t: 'Money', n: 1 }], l.map(r => { const o = sup ? get('purchases', r.purId) : sale(r.saleId), h = (sup ? 'dn-' : 'cn-') + r.id; return { go: h, c: [`<a href="#${h}"><b>${esc(o.lines[r.lines[0].i].name)}</b></a>${r.lines.length > 1 ? ` and ${r.lines.length - 1} more` : ''}<br><span class="mute small">${r.no}, ${when(r.ts)}, ${esc(r.reason.toLowerCase())}</span>`, `<b>${inr(r.amt)}</b>`, esc(sup ? party(o.suppId).name : o.custId ? party(o.custId).name : 'Walk-in'), `<span class="tag">${refundWord(r, sup)}</span>`] }; }), { empty: sup ? 'Nothing sent back yet.' : 'No customer returns yet.' }));
      };
      m.on('click', '.seg button', e => { RT = $(e.target).data('t'); m.find('.seg button').removeClass('on'); $(e.target).addClass('on'); f(); })
        .on('click', '[data-pre]', e => { PRE = { pid: $(e.currentTarget).data('pre') }; })
        .on('click', '[data-send]', e => { const k = String($(e.target).data('send')), u = unit(k); if (u) { PRE = { uid: k }; return go('preturn-' + u.purId); } scrollTo(0, 0); returnScan({ kind: 'product', product: product(k) }); })
        .on('click', '[data-fix]', e => { const k = String($(e.target).data('fix')), u = unit(k); if (u) { u.status = 'stock'; hist(u, Date.now(), 'Put back in stock'); } else { const p = product(k); p.qty += p.bad; p.bad = 0; } commit(); render(); say('Back in stock.'); });
      f();
    }
  };
};

/* ---- Send items back to the supplier ---- */
PAGES.preturn = id => {
  const x = get('purchases', id); if (!x) return null; const s = party(x.suppId), pre = PRE; PRE = null; const inter = s.state !== db.shop.state;
  const rows = x.lines.map((l, i) => ({ l, i, left: canSendBack(x, l), us: l.uids.map(unit).filter(u => inHand(u) && u.purId === id) })).filter(r => r.left > 0);
  return {
    hint: 'Scan each item that goes back',
    onScan: r => {
      if (r.kind === 'unit') { const $c = $(`#u${r.unit.id}`); if (!$c.length) return say('That piece is not on this supplier bill, or is not in the shop.', true); $c.prop('checked', true).trigger('change'); return say(`${unitName(r.unit)} added to the return.`); }
      const w = r.kind === 'product' && rows.find(w => w.l.pid === r.product.id); if (!w) return say('That item is not on this supplier bill.', true);
      if (w.us.length) return say('Scan the IMEI or serial number of the piece.', true);
      const $q = $('#pq' + w.i); $q.val(Math.min(w.left, (+$q.val() || 0) + 1)).trigger('change'); say(`${w.l.name}, ${$q.val()} going back`);
    },
    html: `${head('Return to supplier', `${esc(s.name)}, bill ${esc(x.billNo)}, ${dt(x.ts)}`, '', ['purchase-' + id, 'Purchase ' + esc(x.billNo)])}<form id="pf" novalidate style="max-width:760px">${rows.map(w => `<div class="row-a align-items-start"><span class="flex-grow-1"><b>${esc(w.l.name)}</b><br><span class="mute">${rs2(w.l.rate)} each before GST</span>${w.us.map(u => `<label class="form-check mt-2 mb-0"><input type="checkbox" class="form-check-input pu" id="u${u.id}" data-i="${w.i}" value="${u.id}"${pre && pre.uid === u.id ? ' checked' : ''}> <span class="imei">${idl(u.imei)}${u.imei}</span>${u.status === 'faulty' ? ' <span class="tag bad">Faulty</span>' : ''}</label>`).join('')}</span>${w.us.length ? '' : `<label class="d-flex gap-2 align-items-center">Return <select class="form-select pq" id="pq${w.i}" data-i="${w.i}" style="width:84px">${opt([...Array(w.left + 1).keys()], pre && pre.pid === w.l.pid ? Math.max(1, Math.min(w.left, product(w.l.pid).bad || 1)) : 0)}</select></label>`}</div>`).join('') || '<div class="empty">Nothing from this bill is left in the shop.</div>'}
<div class="row g-3 mt-2">${fld('reason', 'Reason', '', { options: [['', 'Choose'], 'Faulty', 'Wrong item sent', 'Extra or unsold stock', 'Damaged on arrival', 'Other'], attr: 'required' })}${fld('mode', 'How you get the money', 'Account', { options: [['Account', isDealer(s) ? 'Add to dealer account' : 'Cut from what you owe'], ['Cash', 'Cash received'], ['UPI', 'UPI or bank received']] })}</div><div class="mt-3" id="pt"></div><div id="err" class="mt-3"></div><button class="btn btn-primary mt-2">Save return</button></form>`,
    init() {
      const picks = () => rows.map(w => { const uids = $(`.pu[data-i=${w.i}]:checked`).get().map(e => e.value); return { i: w.i, uids, qty: w.us.length ? uids.length : +$('#pq' + w.i).val() }; });
      const tot = () => { const l = picks().map(k => ({ a: k.qty * x.lines[k.i].rate, g: x.lines[k.i].gst })), tb = sum(l, k => k.a), tx = sum(l, k => k.a * k.g / 100); $('#pt').html(kvr('Before GST', rs2(tb)) + kvr((inter ? 'IGST' : 'CGST + SGST') + ' (GST in goes down)', rs2(tx)) + kvr('Total', rs(tb + tx), 'tot')); };
      $('#pf').on('change', '.pu,.pq', tot); tot();
      $('#pf').validate({ ignore: '.pu,.pq', submitHandler: f => { const d = formData(f); try { const r = makePurReturn(x, picks(), d.mode, d.reason, user); commit(); go('dn-' + r.id); later('Return saved. Stock, GST and the supplier’s account are updated.'); } catch (e) { need(false, '#err', e.message); } } });
    }
  };
};

/* ---- Credit note and debit note ---- */
function notePage(r, sup) {
  if (!r) return null; const o = sup ? get('purchases', r.purId) : sale(r.saleId), p = sup ? party(o.suppId) : o.custId ? party(o.custId) : null, inter = sup ? p.state !== db.shop.state : o.inter;
  const rows = r.lines.map(x => { const l = o.lines[x.i]; return { ...x, l, ids: sup ? x.uids.map(i => unit(i).imei) : l.uid ? [l.imei] : [] }; }), tb = sum(rows, x => x.taxable), tx = sum(rows, x => x.tax), ref = sup ? `Supplier bill ${o.billNo}, ${dt(o.ts)}` : `Bill ${o.no}, ${dt(o.ts)}`, title = sup ? 'Debit note' : 'Credit note';
  const msg = `${db.shop.name}\n${title} ${r.no}, ${dt(r.ts)}\n${ref}\n${rows.map(x => `${x.l.name} x${x.qty}`).join('\n')}\nAmount ${inr(r.amt)}\nReason: ${r.reason}`;
  return { group: 'returns', html: `${head(`${title} ${r.no}`, `${when(r.ts)}, by ${r.by}`, `<div class="d-flex flex-wrap gap-2">${p && waNum(p.phone) ? wa(p.phone, msg, 'Send') : ''}${btn(sup ? 'purchase-' + o.id : 'bill-' + o.id, 'receipt', sup ? 'Purchase' : 'Bill')}${printBtn('Print')}</div>`, ['returns', 'Returns'])}
<article class="paper">${shopTop(title, `No. ${r.no}<br>${dt(r.ts)}<br>${esc(ref)}`)}<div class="mb-3"><b>${sup ? 'To supplier' : 'To customer'}</b><br>${p ? `${esc(p.name)}<br>${esc(p.phone)}${p.gstin ? '<br>GSTIN ' + esc(p.gstin) : ''}` : 'Cash customer'}</div>
<table><thead><tr><th>Item returned</th><th class="hide-s">HSN/SAC</th><th class="num">Qty</th><th class="num hide-s">Taxable</th><th class="num">Amount</th></tr></thead><tbody>${rows.map(x => `<tr><td><b>${esc(x.l.name)}</b>${x.ids.map(i => `<br><span class="imei small">${idl(i)}${esc(i)}</span>`).join('')}</td><td class="hide-s">${x.l.hsn}</td><td class="num">${x.qty}</td><td class="num hide-s">${x.l.margin ? '' : rs2(x.taxable)}</td><td class="num">${rs2(x.taxable + x.tax + (x.l.margin ? x.net - x.taxable - x.tax : 0))}</td></tr>`).join('')}</tbody></table>
<div class="ft"><div class="small">${rows.some(x => x.l.margin) ? 'Used phone, margin scheme.' : inter ? `IGST ${rs2(tx)} on ${rs2(tb)}` : `CGST ${rs2(tx / 2)} and SGST ${rs2(tx / 2)} on ${rs2(tb)}`}<p class="mt-2 mb-2"><b>Rupees ${words(r.amt)} only</b></p>Reason: ${esc(r.reason)}</div><div><div class="kv tot"><span>Total</span><span>${inr(r.amt)}</span></div><div class="text-end">${refundWord(r, sup)}</div></div></div><div class="text-end small mt-5">For ${esc(db.shop.name)}<br><br>Authorised signature</div></article>${printNote}` };
}
PAGES.cn = id => notePage(get('returns', id), false);
PAGES.dn = id => notePage(get('preturns', id), true);
