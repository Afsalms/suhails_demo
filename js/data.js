/* Data, rules and sample records. Everything lives in localStorage for this demo;
   in the Django version each function below becomes a service or a selector. */
const KEY = 'phonedesk.v1';
const DAY = 864e5;
const MODES = ['Cash', 'UPI', 'Card', 'Finance'];
const GRADES = ['Like new', 'Good', 'Fair', 'For parts'];
const ID_TYPES = ['Aadhaar', 'Driving licence', 'Voter ID', 'PAN', 'Passport'];
const STATES = ['Kerala', 'Tamil Nadu', 'Karnataka', 'Goa', 'Andhra Pradesh', 'Telangana', 'Maharashtra', 'Puducherry', 'Delhi', 'Gujarat', 'Other'];
/* Phones are followed by IMEI, ACs and appliances by serial number, the rest by quantity. */
const tracked = p => p.type === 'phone' || p.type === 'ac';
const isSerial = s => /^(?=.*\d)[A-Z0-9][A-Z0-9\-\/]{4,24}$/i.test(s);
const idl = s => /^\d{15}$/.test(s) ? 'IMEI ' : 'Serial no. ';
const TWO_CATS = ['Smartphone', 'Feature phone', 'Air conditioner'];
const HSN = { 'Air conditioner': '8415', 'Refrigerator': '8418', 'Washing machine': '8450', 'Television': '8528', 'Water heater': '8516', 'Fan': '8414', 'Light': '8539', 'Switch and socket': '8536', 'Wire': '8544', 'Iron and kettle': '8516', 'Mixer': '8509', 'Stabiliser': '9032', 'Charger': '8504', 'Cable': '8544', 'Audio': '8518', 'Case': '3926', 'Screen guard': '7007', 'Power bank': '8507', 'Memory': '8523', 'Battery': '8507' };
const CATS = { ac: ['Air conditioner', 'Refrigerator', 'Washing machine', 'Television', 'Water heater', 'Other appliance'], elec: ['Fan', 'Light', 'Switch and socket', 'Wire', 'Iron and kettle', 'Mixer', 'Stabiliser', 'Other electrical'], phone: ['Smartphone', 'Feature phone', 'Tablet'], acc: ['Charger', 'Cable', 'Audio', 'Case', 'Screen guard', 'Power bank', 'Memory', 'Other'], part: ['Display', 'Battery', 'Charging port', 'Back panel', 'Other part'] };
const TYPE_NAME = { phone: 'Phone', ac: 'AC or appliance', acc: 'Mobile accessory', elec: 'Electrical item', part: 'Spare part' };
const TYPE_GROUP = { phone: 'New phones', ac: 'AC and appliances', acc: 'Accessories', elec: 'Electrical', part: 'Spare parts' };
const JOB_STEPS = ['Received', 'Checking', 'Waiting for part', 'Ready', 'Delivered', 'Returned unrepaired'];
const STAFF_DISC = 5; // percent staff may take off without the owner

let db;
const pad = (n, w = 2) => String(n).padStart(w, '0');
const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
const fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return +new Date(y, m - 1, d); };
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { } };
const nextId = p => p + (db.seq.id = (db.seq.id || 0) + 1);
function docNo(kind, ts) {
  const d = new Date(ts), y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const n = db.seq[kind] = (db.seq[kind] || 0) + 1;
  if (kind === 'S') return `${db.shop.prefix}/${pad(y % 100)}-${pad((y + 1) % 100)}/${pad(n, 4)}`;
  return `${kind}-${pad(n, 4)}`;
}
const get = (list, id) => db[list].find(x => x.id === id);
const party = id => get('parties', id), product = id => get('products', id), unit = id => get('units', id), sale = id => get('sales', id), job = id => get('jobs', id);

/* ---- IMEI and scans ---- */
function luhn(s) {
  if (!/^\d{15}$/.test(s) || /^(\d)\1+$/.test(s)) return false;
  let t = 0;
  for (let i = 0; i < 15; i++) { let d = +s[i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } t += d; }
  return t % 10 === 0;
}
/* A box QR can hold several values in one string (IMEI 1, IMEI 2, EAN, serial). */
function parseScan(raw) {
  raw = String(raw).trim();
  const nums = raw.match(/\d+/g) || [];
  return { raw, key: raw.toUpperCase(), imeis: [...new Set(nums.filter(luhn))], eans: nums.filter(n => n.length === 13 || n.length === 12) };
}
const unitName = u => u.used ? u.name : product(u.pid).name;
const unitPrice = u => u.used ? u.price : product(u.pid).price;
/* Dealers buy at the dealer price; without one they get the normal price. */
const priceFor = (p, dl) => dl && p.dprice ? p.dprice : p.price;
const isDealer = p => !!p && p.type === 'dealer';
const owesUs = p => p.type !== 'supplier'; // customers and dealers: a plus balance is money to collect
/* Status of a piece: stock, sold, faulty (kept aside) or returned (sent back to the supplier). */
const inHand = u => u.status === 'stock' || u.status === 'faulty';
const ST = { stock: ['ok', 'In stock'], sold: ['', 'Sold'], faulty: ['bad', 'Faulty, kept aside'], returned: ['', 'Sent back to supplier'] };
const stTag = u => `<span class="tag ${ST[u.status][0]}">${ST[u.status][1]}</span>`;
function findUnit(imei) {
  const all = db.units.filter(u => u.imei === imei || u.imei2 === imei);
  return all.find(inHand) || all[all.length - 1];
}
function lookup(raw) {
  const s = parseScan(raw);
  for (const i of s.imeis) { const u = findUnit(i); if (u) return { kind: 'unit', unit: u, s }; }
  { const u = findUnit(s.key); if (u) return { kind: 'unit', unit: u, s }; }
  const p = db.products.find(p => p.code === s.key || (p.ean && (p.ean === s.key || s.eans.includes(p.ean))));
  if (p) return { kind: 'product', product: p, s };
  const j = db.jobs.find(j => j.no === s.key); if (j) return { kind: 'job', job: j, s };
  const b = db.sales.find(b => b.no.toUpperCase() === s.key); if (b) return { kind: 'sale', sale: b, s };
  return { kind: s.imeis.length ? 'newimei' : 'none', s };
}
const stockUnits = pid => db.units.filter(u => u.pid === pid && !u.used && u.status === 'stock');
const qtyOf = p => tracked(p) ? stockUnits(p.id).length : p.qty;
const costOf = p => tracked(p) ? (us => us.length ? sum(us, u => u.cost) / us.length : p.cost)(stockUnits(p.id)) : p.cost;
const isLow = p => p.active !== false && qtyOf(p) <= p.min;

/* The first 8 digits of an IMEI (TAC) name the model, so a phone can be recognised from its IMEI alone. */
const byTac = imei => { const u = db.units.filter(u => u.pid && u.imei.slice(0, 8) === imei.slice(0, 8) && luhn(u.imei)).pop(); return u ? product(u.pid) : null; };
/* A number of our own for a piece whose serial number is missing or unreadable. */
const ownSerial = () => { const n = db.seq.own = (db.seq.own || 0) + 1; return `${db.shop.prefix}-P${pad(n, 5)}`; };
const stickerSet = () => ({ size: '50x25', price: true, auto: true, ...(db.shop.sticker || {}) });

/* ---- Bill arithmetic. Selling prices include GST. ----
   Used phones follow the margin scheme: GST only on (sale price − price paid). */
function calcSale(s) {
  const gross = sum(s.lines, l => l.qty * l.rate), disc = Math.min(+s.disc || 0, gross);
  const lines = s.lines.map(l => {
    const amt = l.qty * l.rate, net = amt - (gross ? disc * amt / gross : 0), cost = l.cost * l.qty, g = l.gst;
    const base = l.margin ? Math.max(0, net - cost) : net, tax = base * g / (100 + g);
    return { ...l, amt, net, tax, taxable: base - tax, costAmt: cost, profit: net - tax - cost };
  });
  const exact = gross - disc, total = Math.round(exact);
  const ex = s.ex ? +s.ex.value || 0 : 0, paid = sum(s.pays || [], p => +p.amt || 0);
  return { gross, disc, lines, total, round: r2(total - exact), tax: sum(lines, l => l.tax), taxable: sum(lines, l => l.taxable), profit: sum(lines, l => l.profit), ex, paid, due: r2(total - ex - paid) };
}
const hist = (u, ts, t, ref) => u.hist.push({ ts, t, ref });

function fail(msg, field) { const e = new Error(msg); e.field = field; throw e; }
function addUsed(x, ts, saleId, by) {
  if (!luhn(x.imei)) fail('Check the IMEI of the old phone. It is not a valid 15-digit IMEI.', 'ex');
  const old = findUnit(x.imei); if (old && inHand(old)) fail('That IMEI is already in stock.', 'ex');
  const u = { id: nextId('u'), imei: x.imei, imei2: '', pid: null, used: true, name: x.name, grade: x.grade, cost: +x.value, price: +x.price || Math.round(x.value * 1.2 / 10) * 10, gst: 18, hsn: '8517', status: 'stock', hist: [], ts };
  const b = { id: nextId('x'), no: docNo('UB', ts), ts, uid: u.id, seller: x.seller, phone: x.phone, idType: x.idType, idNo: x.idNo, amt: +x.value, mode: saleId ? 'Exchange' : x.mode, saleId: saleId || null, by };
  db.units.push(u); db.used.push(b);
  hist(u, ts, `${saleId ? 'Taken in exchange' : 'Bought'} from ${x.seller}`, saleId ? 'bill-' + saleId : null);
  return u;
}
function makeSale(d, o = {}) {
  const ts = o.ts || Date.now(), by = o.by, c = calcSale(d);
  if (!d.lines.length) fail('Scan at least one item first.', 'scan');
  for (const l of d.lines) {
    if (!(l.qty > 0) || !(l.rate >= 0)) fail(`Check the quantity and price of ${l.name}.`, 'scan');
    if (l.uid && unit(l.uid).status !== 'stock') fail(`${l.name} (${l.imei}) is no longer in stock.`, 'scan');
    if (l.pid && !l.uid && !l.fromJob && product(l.pid).qty < l.qty) fail(`Only ${product(l.pid).qty} of ${l.name} in stock.`, 'scan');
  }
  const buyer = d.custId ? party(d.custId) : null;
  if (isDealer(buyer) && c.due > 0 && Math.max(0, balance(buyer)) + c.due > buyer.limit) fail(`This takes ${buyer.name} over the credit limit of ₹${buyer.limit.toLocaleString('en-IN')}.`, 'limit');
  if (c.paid + c.ex > c.total + 0.001) fail('Payment and exchange add up to more than the bill.', 'pay');
  const id = nextId('s');
  if (d.ex) { // check before anything is written
    if (!luhn(d.ex.imei)) fail('Check the IMEI of the old phone.', 'ex');
    const o2 = findUnit(d.ex.imei); if (o2 && inHand(o2)) fail('The old phone’s IMEI is already in stock.', 'ex');
  }
  const p = d.custId ? party(d.custId) : null;
  const s = { id, no: docNo('S', ts), ts, custId: d.custId || null, inter: !!(p && p.state !== db.shop.state), lines: d.lines.map(l => ({ ...l, ret: 0 })), disc: c.disc, pays: (d.pays || []).filter(p => +p.amt > 0).map(p => ({ mode: p.mode, amt: +p.amt, ref: p.ref || '' })), jobId: o.jobId || null, by, note: d.note || '' };
  s.ex = null;
  if (d.ex) { const u = addUsed({ ...d.ex, seller: p.name, phone: p.phone }, ts, id, by); s.ex = { uid: u.id, name: d.ex.name, imei: d.ex.imei, value: +d.ex.value }; }
  for (const l of s.lines) {
    if (l.uid) { const u = unit(l.uid); u.status = 'sold'; u.saleId = id; hist(u, ts, `Sold on ${s.no}${p ? ' to ' + p.name : ''}`, 'bill-' + id); }
    else if (l.pid && !l.fromJob) product(l.pid).qty -= l.qty;
  }
  db.sales.push(s); return s;
}
const lineUnit = (u, dl) => { const p = u.used ? null : product(u.pid), r = p ? priceFor(p, dl) : u.price; return { uid: u.id, pid: u.pid, name: unitName(u), imei: u.imei, imei2: u.imei2, wty: p ? p.wty : 0, hsn: p ? p.hsn : u.hsn, gst: p ? p.gst : u.gst, qty: 1, rate: r, list: r, cost: u.cost, margin: u.used }; };
const lineService = (name, amt) => ({ name, hsn: '9987', gst: 18, qty: 1, rate: amt, list: amt, cost: 0, svc: true });
const wtyEnd = (ts, mo) => { const d = new Date(ts); d.setMonth(d.getMonth() + mo); return +d; };
const lineItem = (p, qty = 1, dl) => ({ pid: p.id, name: p.name, wty: p.wty, hsn: p.hsn, gst: p.gst, qty, rate: priceFor(p, dl), list: priceFor(p, dl), cost: p.cost });

function makePurchase(d, o = {}) {
  const ts = o.ts || Date.now();
  if (!d.lines.length) fail('Add at least one item.', 'lines');
  const seen = new Set();
  for (const l of d.lines) {
    const p = product(l.pid);
    if (!(+l.rate > 0)) fail(`Enter the buying rate of ${p.name}.`, 'lines');
    if (tracked(p)) {
      if (!l.imeis.length) fail(`Scan the ${p.type === 'phone' ? 'IMEIs' : 'serial numbers'} of ${p.name}.`, 'lines');
      for (const [a, b] of l.imeis) for (const i of [a, b].filter(Boolean)) {
        if (seen.has(i)) fail(`${idl(i)}${i} is on this purchase twice.`, 'lines'); seen.add(i);
        const u = findUnit(i); if (u && inHand(u)) fail(`${idl(i)}${i} is already in stock.`, 'lines');
      }
    } else if (!(+l.qty > 0)) fail(`Enter the quantity of ${p.name}.`, 'lines');
  }
  const c = calcPurchase(d);
  if ((+d.paid || 0) > c.total) fail('Paid amount is more than the bill.', 'paid');
  const old = o.append && db.purchases.find(x => x.suppId === d.suppId && x.billNo.toUpperCase() === d.billNo.toUpperCase());
  if (!o.append && db.purchases.some(x => x.suppId === d.suppId && x.billNo.toUpperCase() === d.billNo.toUpperCase())) fail('This supplier’s bill number is already entered.', 'billNo');
  const id = old ? old.id : nextId('p'), sup = party(d.suppId);
  const rec = old || { id, no: docNo('PUR', ts), ts, suppId: d.suppId, billNo: d.billNo, paid: +d.paid || 0, mode: d.mode || 'UPI', by: o.by, lines: [] };
  for (const l of d.lines) {
    const p = product(l.pid), rate = +l.rate, line = { pid: p.id, name: p.name, hsn: p.hsn, gst: p.gst, rate, qty: tracked(p) ? l.imeis.length : +l.qty, uids: [] };
    if (tracked(p)) for (const [a, b] of l.imeis) { const u = { id: nextId('u'), imei: a, imei2: b || '', pid: p.id, used: false, cost: rate, status: 'stock', hist: [], ts, purId: id }; hist(u, ts, `Bought from ${sup.name}, bill ${d.billNo}`, 'purchase-' + id); db.units.push(u); line.uids.push(u.id); }
    else { p.cost = r2((Math.max(0, p.qty) * p.cost + line.qty * rate) / (Math.max(0, p.qty) + line.qty)); p.qty += line.qty; }
    if (tracked(p)) p.cost = rate;
    if (+l.price > 0) p.price = +l.price;
    if (+l.dprice > 0) p.dprice = +l.dprice;
    const same = old && rec.lines.find(x => x.pid === p.id && x.rate === rate);
    if (same) { same.qty += line.qty; same.uids.push(...line.uids); } else rec.lines.push(line);
  }
  if (!old) db.purchases.push(rec); return rec;
}
function calcPurchase(d) {
  const lines = d.lines.map(l => { const q = l.imeis && tracked(product(l.pid)) ? l.imeis.length : +l.qty || 0, amt = q * (+l.rate || 0), g = l.gst ?? product(l.pid).gst; return { ...l, q, amt, tax: amt * g / 100 }; });
  const taxable = sum(lines, l => l.amt), tax = sum(lines, l => l.tax);
  return { lines, taxable, tax, total: Math.round(taxable + tax) };
}
function makeReturn(s, picks, mode, reason, by, ts = Date.now(), faulty = false) {
  const c = calcSale(s); let amt = 0; const lines = [];
  for (const { i, qty } of picks) {
    const l = s.lines[i], cl = c.lines[i]; if (!(qty > 0)) continue;
    if (qty > l.qty - l.ret) fail('More than was sold.', 'lines');
    const f = qty / l.qty; l.ret += qty; amt += cl.net * f;
    lines.push({ i, qty, net: cl.net * f, tax: cl.tax * f, taxable: cl.taxable * f, cost: cl.costAmt * f });
    if (l.uid) { const u = unit(l.uid); u.status = faulty ? 'faulty' : 'stock'; u.saleId = null; hist(u, ts, `Returned by customer, ${s.no}${faulty ? ', faulty' : ''}`, 'bill-' + s.id); }
    else if (l.pid) { const p = product(l.pid); if (faulty) p.bad = (p.bad || 0) + qty; else p.qty += qty; }
  }
  if (!lines.length) fail('Choose what came back.', 'lines');
  const r = { id: nextId('r'), no: docNo('CN', ts), ts, saleId: s.id, custId: s.custId, lines, amt: Math.round(amt), mode, reason, by };
  db.returns.push(r); return r;
}
/* Goods sent back to a supplier or dealer: a debit note. Faulty pieces go first. */
function makePurReturn(x, picks, mode, reason, by, ts = Date.now()) {
  picks = picks.filter(k => k.qty > 0); if (!picks.length) fail('Choose what goes back.', 'lines');
  for (const { i, qty, uids } of picks) {
    const l = x.lines[i], p = product(l.pid);
    if (qty > l.qty - (l.ret || 0)) fail(`More than was bought: ${l.name}.`, 'lines');
    if (l.uids.length) { if (uids.length !== qty || uids.some(k => !l.uids.includes(k) || !inHand(unit(k)))) fail(`Choose which ${l.name} goes back.`, 'lines'); }
    else if (qty > p.qty + (p.bad || 0)) fail(`Only ${p.qty + (p.bad || 0)} of ${l.name} in the shop.`, 'lines');
  }
  const r = { id: nextId('q'), no: docNo('DN', ts), ts, purId: x.id, suppId: x.suppId, mode, reason, by, lines: [] };
  for (const { i, qty, uids } of picks) {
    const l = x.lines[i], p = product(l.pid), taxable = qty * l.rate; l.ret = (l.ret || 0) + qty;
    if (l.uids.length) uids.forEach(k => { const u = unit(k); u.status = 'returned'; hist(u, ts, `Sent back to ${party(x.suppId).name}, ${r.no}`, 'dn-' + r.id); });
    else { const b = Math.min(p.bad || 0, qty), n = qty - b; p.bad = (p.bad || 0) - b; const left = p.qty - n, v = p.qty * p.cost - n * l.rate; if (n && left > 0 && v > 0) p.cost = r2(v / left); p.qty = left; }
    r.lines.push({ i, qty, uids: l.uids.length ? uids : [], taxable, tax: taxable * l.gst / 100 });
  }
  r.taxable = sum(r.lines, l => l.taxable); r.tax = sum(r.lines, l => l.tax); r.amt = Math.round(r.taxable + r.tax); db.preturns.push(r); return r;
}
function addPayment(partyId, dir, amt, mode, ref, o = {}) {
  const p = { id: nextId('m'), no: docNo(dir === 'in' ? 'RC' : 'PV', o.ts || Date.now()), ts: o.ts || Date.now(), partyId, dir, amt: +amt, mode, ref: ref || '', jobId: o.jobId || null, by: o.by };
  db.payments.push(p); return p;
}

/* ---- Accounts ---- */
function ledger(p) {
  const rows = [];
  if (p.opening) rows.push({ ts: 0, t: 'Opening balance', d: p.opening, c: 0 });
  const add = (ts, t, d, c, link, rf) => rows.push({ ts, t, d, c, link, rf }); // rf: money given back for a return
  if (owesUs(p)) {
    db.sales.filter(s => s.custId === p.id).forEach(s => {
      const c = calcSale(s); add(s.ts, `Bill ${s.no}`, c.total, 0, 'bill-' + s.id);
      if (c.ex) add(s.ts + 1, `Exchange, ${s.ex.name}`, 0, c.ex, 'bill-' + s.id);
      s.pays.filter(x => x.mode !== 'Advance').forEach(x => add(s.ts + 2, `Paid by ${x.mode}`, 0, x.amt, 'bill-' + s.id));
    });
    db.returns.filter(r => r.custId === p.id).forEach(r => { add(r.ts, `Sales return ${r.no}`, 0, r.amt, 'cn-' + r.id); if (r.mode !== 'Account') add(r.ts + 1, `Refunded by ${r.mode}`, r.amt, 0, 'cn-' + r.id, true); });
  }
  // Buying from a dealer lowers what the dealer owes us; buying from a supplier raises what we owe.
  const dl = isDealer(p);
  db.purchases.filter(x => x.suppId === p.id).forEach(x => { const tt = calcPurchase(x).total, k = 'purchase-' + x.id; add(x.ts, `Purchase ${x.no}, bill ${x.billNo}`, dl ? 0 : tt, dl ? tt : 0, k); if (x.paid) add(x.ts + 1, `Paid by ${x.mode}`, dl ? x.paid : 0, dl ? 0 : x.paid, k); });
  db.preturns.filter(r => r.suppId === p.id).forEach(r => { add(r.ts, `Purchase return ${r.no}`, dl ? r.amt : 0, dl ? 0 : r.amt, 'dn-' + r.id); if (r.mode !== 'Account') add(r.ts + 1, `Money back by ${r.mode}`, dl ? 0 : r.amt, dl ? r.amt : 0, 'dn-' + r.id, true); });
  db.payments.filter(x => x.partyId === p.id).forEach(x => {
    const minus = owesUs(p) ? x.dir === 'in' : x.dir === 'out';
    add(x.ts, `${x.jobId ? (minus ? 'Repair advance' : 'Advance returned') : x.dir === 'in' ? 'Received' : 'Paid'} by ${x.mode}, ${x.no}`, minus ? 0 : x.amt, minus ? x.amt : 0, x.jobId ? 'repair-' + x.jobId : null);
  });
  rows.sort((a, b) => a.ts - b.ts); let bal = 0; rows.forEach(r => r.bal = bal = r2(bal + r.d - r.c));
  return rows;
}
const balance = p => { const l = ledger(p); return l.length ? l[l.length - 1].bal : 0; };
/* Later receipts clear the oldest bills first. */
function openBills(p, weOwe) { // weOwe: the dealer's bills that we have not paid
  const rows = weOwe ? ledger(p).map(r => ({ ...r, d: r.c, c: r.d })) : ledger(p), out = []; let pool = sum(rows, r => r.c) - sum(rows.filter(r => r.rf), r => r.d);
  for (const r of rows.filter(r => r.d > 0 && !r.rf)) { const u = Math.min(pool, r.d); pool -= u; if (r.d - u > 0.5) out.push({ ts: r.ts, t: r.t, link: r.link, due: r2(r.d - u) }); }
  return out;
}
const purchaseDue = x => { const p = party(x.suppId); return sum(openBills(p, isDealer(p)).filter(b => b.link === 'purchase-' + x.id), b => b.due); };
const overdueDays = p => { const o = openBills(p)[0]; return o ? Math.max(0, Math.floor((Date.now() - o.ts) / DAY) - (p.days || 0)) : 0; };
const billDue = s => { if (!s.custId) return 0; return sum(openBills(party(s.custId)).filter(b => b.link === 'bill-' + s.id), b => b.due); };

function stats(from, to) {
  const inR = x => x.ts >= from && x.ts < to, o = { count: 0, total: 0, taxable: 0, tax: 0, cost: 0, profit: 0, inTax: 0, bought: 0, exch: 0, cgst: 0, igst: 0, items: {}, groups: {}, money: {}, chan: { Retail: { net: 0, profit: 0 }, Dealers: { net: 0, profit: 0 } } };
  const chan = (s, net, pr) => { const c = o.chan[s.custId && isDealer(party(s.custId)) ? 'Dealers' : 'Retail']; c.net += net; c.profit += pr; };
  const grp = l => l.margin ? 'Used phones' : l.svc ? 'Service charges' : l.pid ? TYPE_GROUP[product(l.pid).type] : 'Other';
  const put = (l, q, net, tax, taxable, cost) => {
    o.taxable += taxable; o.tax += tax; o.cost += cost; const pr = net - tax - cost; o.profit += pr;
    const g = o.groups[grp(l)] ||= { net: 0, profit: 0, tax: 0, qty: 0 }; g.net += net; g.profit += pr; g.tax += tax; g.qty += q;
    const it = o.items[l.name] ||= { qty: 0, net: 0, profit: 0 }; it.qty += q; it.net += net; it.profit += pr;
  };
  const cash = (m, a) => { const x = o.money[m] ||= { in: 0, out: 0 }; a > 0 ? x.in += a : x.out -= a; };
  const taxSplit = (s, t) => s.inter ? o.igst += t : o.cgst += t;
  db.sales.filter(inR).forEach(s => { const c = calcSale(s); o.count++; o.total += c.total; o.exch += c.ex; chan(s, c.total, c.profit); taxSplit(s, c.tax); c.lines.forEach(l => put(l, l.qty, l.net, l.tax, l.taxable, l.costAmt)); s.pays.filter(p => p.mode !== 'Advance').forEach(p => cash(p.mode, p.amt)); });
  o.returned = 0;
  db.returns.filter(inR).forEach(r => { const s = sale(r.saleId); o.total -= r.amt; o.returned += r.amt; chan(s, -r.amt, -sum(r.lines, x => x.net - x.tax - x.cost)); r.lines.forEach(x => { put(s.lines[x.i], -x.qty, -x.net, -x.tax, -x.taxable, -x.cost); taxSplit(s, -x.tax); }); if (r.mode !== 'Account') cash(r.mode, -r.amt); });
  db.payments.filter(inR).forEach(p => cash(p.mode, p.dir === 'in' ? p.amt : -p.amt));
  db.purchases.filter(inR).forEach(p => { const c = calcPurchase(p); o.inTax += c.tax; o.bought += c.total; if (p.paid) cash(p.mode, -p.paid); });
  o.sentBack = 0; db.preturns.filter(inR).forEach(r => { o.inTax -= r.tax; o.bought -= r.amt; o.sentBack += r.amt; if (r.mode !== 'Account') cash(r.mode, r.amt); });
  db.used.filter(inR).forEach(u => { if (u.mode !== 'Exchange') cash(u.mode, -u.amt); });
  return o;
}
function stockValue() {
  const f = t => sum(db.products.filter(p => p.type === t), p => tracked(p) ? sum(stockUnits(p.id), u => u.cost) : p.qty * p.cost);
  return { 'New phones': f('phone'), 'Used phones': sum(db.units.filter(u => u.used && u.status === 'stock'), u => u.cost), 'AC and appliances': f('ac'), 'Accessories': f('acc'), 'Electrical': f('elec'), 'Spare parts': f('part'), 'Faulty, kept aside': sum(db.units.filter(u => u.status === 'faulty'), u => u.cost) + sum(db.products, p => (p.bad || 0) * p.cost) };
}

/* ---- Repairs ---- */
const jobAdvance = j => sum(db.payments.filter(p => p.jobId === j.id), p => p.dir === 'in' ? p.amt : -p.amt);
const jobTotal = j => sum(j.parts, p => p.qty * p.rate) + (+j.labour || 0);
const jobOpen = j => j.status !== 'Delivered' && j.status !== 'Returned unrepaired';
const jobLate = j => jobOpen(j) && j.status !== 'Ready' && j.due < dayStart(Date.now());
const jobStep = (j, st, by, ts = Date.now(), note = '') => { j.status = st; j.log.push({ ts, t: st, by, note }); };
function deliverJob(j, pays, by, ts = Date.now()) {
  const lines = j.parts.map(p => ({ ...lineItem(product(p.pid), p.qty), rate: p.rate, list: p.rate, cost: p.cost, fromJob: true }));
  if (+j.labour) lines.push({ name: `Repair service, ${j.device}`, hsn: '9987', gst: 18, qty: 1, rate: +j.labour, list: +j.labour, cost: 0, svc: true });
  const adv = jobAdvance(j);
  const s = makeSale({ lines, custId: j.custId, disc: 0, pays: [{ mode: 'Advance', amt: adv }, ...pays] }, { ts, by, jobId: j.id });
  j.saleId = s.id; jobStep(j, 'Delivered', by, ts); return s;
}

function samplePrice(p) { p.dprice = Math.min(p.price, Math.round(p.cost * 1.18 * (tracked(p) ? 1.035 : 1.25) / 5) * 5); }
function sampleDealers() {
  return [['Kadavu Mobiles', 'Sajid', '9846110372', 'Vadakara', 'Kerala', '32AAJFK2218M1ZV', 50000, 7], ['Thamara Cell Zone', 'Vineeth', '9539204417', 'Malappuram', 'Kerala', '32AAMFT7730L1ZC', 75000, 15], ['Palm City Phones', 'Imran', '9880415526', 'Mangaluru', 'Karnataka', '29AAPFP3391D1ZR', 40000, 7]]
    .map(([name, contact, phone, addr, state, gstin, limit, days]) => { const p = { id: nextId('c'), type: 'dealer', name, contact, phone, addr, state, gstin, limit, days, opening: 0 }; db.parties.push(p); return p; });
}
/* AC and electrical stock for the sample shop */
function sampleElectrical() {
  const add = (type, cat, brand, name, price, cost, min, wty) => { const n = db.seq.item = (db.seq.item || 0) + 1, p = { id: nextId('i'), code: db.shop.prefix + (1000 + n), ean: '8901555' + pad(20000 + n * 7, 6), type, cat, brand, name, price, cost, min, hsn: HSN[cat], gst: 18, qty: 0, wty, active: true }; samplePrice(p); db.products.push(p); return p; };
  const it = [add('ac', 'Air conditioner', 'Voltas', 'Voltas 1.5 ton 3 star inverter split AC', 36990, 27900, 1, 12), add('ac', 'Air conditioner', 'LG', 'LG 1 ton 5 star inverter split AC', 39990, 30400, 1, 12),
    add('elec', 'Fan', 'Crompton', 'Ceiling fan 1200 mm, brown', 1799, 1190, 3, 24), add('elec', 'Light', 'Philips', 'LED bulb 9 W', 110, 62, 20, 12), add('elec', 'Switch and socket', 'Anchor', 'Extension board, 4 sockets', 449, 260, 4, 0), add('elec', 'Wire', 'Finolex', 'Copper wire 1.5 sq mm, 90 m coil', 2150, 1490, 2, 0), add('elec', 'Stabiliser', 'V-Guard', 'AC stabiliser, 1.5 ton', 2390, 1610, 2, 36)];
  const s = { id: nextId('c'), type: 'supplier', name: 'Calicut Cooling and Electricals', phone: '9847055610', addr: 'Mananchira, Kozhikode', state: 'Kerala', gstin: '32AAHFC6120B1ZN', opening: 0 }; db.parties.push(s);
  const ts = dayStart(Date.now()) - 9 * DAY + 11 * 36e5, d = { suppId: s.id, billNo: 'CCE-0714', mode: 'UPI', lines: it.map((p, k) => ({ pid: p.id, rate: p.cost, qty: [0, 0, 6, 48, 9, 4, 3][k], imeis: k > 1 ? [] : Array.from({ length: 3 - k }, (_, n) => [`${k ? 'LGS1' : 'VSC15'}IN24${7031 + n * 13}`, `${k ? 'LGS1' : 'VSC15'}OU24${5118 + n * 17}`]) })) };
  d.paid = 100000; makePurchase(d, { ts, by: 'Owner' }); return it;
}
/* Expenses, money moved and opening balances for the sample shop */
function sampleBooks() {
  db.openBal = { Cash: 65000, Bank: 900000, Finance: 0 };
  const t0 = dayStart(Date.now()), E = (ago, cat, amt, mode, to, note = '', x = {}) => { const ts = t0 - ago * DAY + 10.5 * 36e5; db.expenses.push({ id: nextId('e'), no: docNo('EX', ts), ts, cat, amt, mode, to, note, gst: 0, gstin: '', billNo: '', by: 'Owner', ...x }); };
  E(32, 'Rent', 12000, 'UPI', 'Building owner', 'last month'); E(24, 'Salary', 9000, 'UPI', 'Part-time staff'); E(20, 'Rent', 12000, 'UPI', 'Building owner'); E(15, 'Electricity', 3240, 'UPI', 'KSEB'); E(11, 'Packing and stickers', 1180, 'UPI', 'Print Point', 'sticker rolls', { gst: 180, gstin: '32AAPFP5521H1ZK', billNo: 'PP-331' }); E(6, 'Internet and phone', 943, 'UPI', 'Broadband company', '', { gst: 143.85, gstin: '32AABCB7712L1ZM', billNo: 'BB-8841' }); E(4, 'Tea and food', 460, 'Cash', 'Tea shop', 'this week'); E(2, 'Transport', 650, 'Cash', 'Goods auto', 'AC delivery');
  db.moves.push({ id: nextId('v'), ts: t0 - 8 * DAY + 17 * 36e5, from: 'Cash', to: 'Bank', amt: 30000, note: 'deposit', by: 'Owner' });
}
/* ---- Sample data: an invented shop, built through the same rules ---- */
function seed() {
  let sd = 77; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[ri(0, a.length - 1)];
  const t0 = dayStart(Date.now()), now = Date.now();
  const at = (ago, h, m = 0) => { const t = t0 - ago * DAY + h * 36e5 + m * 6e4; return ago === 0 ? Math.min(t, now - 6e4 * (22 - h)) : t; };
  const mk = tac => { let s = tac + pad(ri(0, 999999), 6), t = 0; for (let i = 0; i < 14; i++) { let d = +s[i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } t += d; } return s + (10 - t % 10) % 10; };
  const ean = n => { const s = '890' + pad(n, 9); const t = [...s].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0); return s + (10 - t % 10) % 10; };
  db = { v: 1, dealers: true, elec: true, books: true, day: ymd(now), touched: false, seq: {}, shop: { name: 'Nila Mobiles', addr: 'Mavoor Road, Kozhikode, Kerala 673004', phone: '9876500123', gstin: '32ABCDE1234F1Z5', state: 'Kerala', prefix: 'NM', terms: 'Phone warranty is given by the brand’s service centre. Keep this bill. Accessories can be exchanged within 7 days with the box.' }, products: [], units: [], parties: [], sales: [], purchases: [], returns: [], preturns: [], used: [], jobs: [], payments: [], expenses: [], moves: [], openBal: {} };
  let en = 410200;
  const P = (type, cat, brand, name, price, cost, min, hsn) => { const n = db.seq.item = (db.seq.item || 0) + 1; const p = { id: nextId('i'), code: `NM${1000 + n}`, ean: type === 'part' ? '' : ean(en += 37), type, cat, brand, name, price, cost, min, hsn, gst: 18, qty: 0, active: true }; db.products.push(p); return p; };
  const ph = [
    ['Samsung', 'Samsung Galaxy A16 5G 6/128 Blue', 16499, 12650, '35291411'], ['Redmi', 'Redmi 14C 5G 4/128 Black', 10999, 8420, '86742307'], ['Vivo', 'Vivo Y29 5G 6/128 Gold', 14999, 11480, '86311506'], ['OPPO', 'OPPO A5 Pro 5G 8/128 Brown', 17999, 13790, '86540207'], ['realme', 'realme 14x 5G 6/128 Black', 14499, 11060, '86120906'], ['Apple', 'iPhone 15 128GB Black', 61900, 48900, '35448912'], ['Nokia', 'Nokia 105 Classic Charcoal', 1299, 930, '35671809']
  ].map(a => Object.assign(P('phone', a[0] === 'Nokia' ? 'Feature phone' : 'Smartphone', a[0], a[1], a[2], a[3], 2, '8517'), { tac: a[4] }));
  const ac = [
    ['Charger', 'boAt', '20W USB-C fast charger', 699, 340, 6, '8504'], ['Charger', 'Samsung', 'Samsung 25W charger', 1299, 780, 4, '8504'], ['Cable', 'Portronics', 'USB-C to USB-C cable 1 m', 299, 105, 10, '8544'], ['Cable', 'Portronics', 'Lightning cable 1 m', 399, 150, 8, '8544'], ['Audio', 'boAt', 'Wireless earbuds, black', 1499, 860, 4, '8518'], ['Audio', 'realme', 'Wired earphones with mic', 399, 170, 6, '8518'], ['Screen guard', 'Generic', 'Tempered glass, Galaxy A16', 199, 28, 15, '7007'], ['Screen guard', 'Generic', 'Tempered glass, iPhone 15', 349, 45, 10, '7007'], ['Case', 'Generic', 'Silicone case, Redmi 14C', 249, 60, 8, '3926'], ['Case', 'Spigen', 'Clear case, iPhone 15', 1199, 610, 3, '3926'], ['Power bank', 'Mi', '10000 mAh power bank', 1299, 820, 3, '8507'], ['Memory', 'SanDisk', 'microSD card 128 GB', 1049, 690, 4, '8523']
  ].map(a => P('acc', ...a));
  const pt = [['Display', 'Generic', 'Display, Redmi Note 12', 2200, 1250, 2, '8517'], ['Battery', 'Generic', 'Battery, Galaxy M31', 1100, 520, 2, '8507'], ['Charging port', 'Generic', 'USB-C charging board, Vivo Y21', 450, 140, 3, '8517'], ['Display', 'Generic', 'Display, iPhone 11', 4200, 2600, 1, '8517']].map(a => P('part', ...a));
  const T = (type, name, phone, addr, state = 'Kerala', gstin = '', opening = 0) => { const p = { id: nextId('c'), type, name, phone, addr, state, gstin, opening }; db.parties.push(p); return p; };
  const sup = [T('supplier', 'Malabar Telelinks', '9845011220', 'Palayam, Kozhikode', 'Kerala', '32AAFCM4521K1ZP'), T('supplier', 'Kochi Mobile Hub', '9845033441', 'Penta Menaka, Kochi', 'Kerala', '32AAGCK7785R1Z3'), T('supplier', 'Metro Gadget Spares', '9840088762', 'Ritchie Street, Chennai', 'Tamil Nadu', '33AABCM9087Q1Z8')];
  const cu = [['Fathima Nasrin', '9847120034', 'Feroke'], ['Arjun Menon', '9995512087', 'Chevayur'], ['Shameer K', '9746233190', 'Ramanattukara'], ['Divya Suresh', '8089945512', 'Nadakkavu'], ['Rafeeq P', '9072318845', 'Kunnamangalam'], ['Anitha Rajan', '9447781203', 'Elathur'], ['Joseph Mathew', '9633408127', 'Thiruvambady'], ['Naveen Kumar', '9562270941', 'Beypore'], ['Hiba Rahman', '7012554398', 'Koyilandy']].map(a => T('customer', ...a));
  const corp = T('customer', 'Bluewave Logistics', '9880077123', 'Bangalore Road, Mysuru', 'Karnataka', '29AACCB6612H1ZT');
  db.products.forEach(samplePrice); const dl = sampleDealers();
  const im = (p, n) => Array.from({ length: n }, () => [mk(p.tac), p.brand === 'Nokia' ? '' : mk(p.tac)]);
  const buy = (ago, s, no, lines, frac) => { const d = { suppId: s.id, billNo: no, lines: lines.map(([p, n, rate]) => ({ pid: p.id, rate: rate || p.cost, qty: n, imeis: tracked(p) ? im(p, n) : [] })), mode: 'UPI' }; const tt = calcPurchase(d).total; d.paid = frac === 1 ? tt : Math.floor(tt * frac / 100) * 100; makePurchase(d, { ts: at(ago, 11), by: 'Owner' }); };
  const oldTs = 40;
  buy(oldTs, sup[0], 'MT-2207', [[ph[0], 5], [ph[1], 6], [ph[6], 7]], 1);
  buy(28, sup[1], 'KMH/918', [[ph[2], 4], [ph[3], 3], [ph[4], 4], [ph[5], 3]], .8);
  buy(27, sup[0], 'MT-2291', ac.map(p => [p, p.min * 3 + ri(2, 8)]), 1);
  buy(20, sup[2], 'MGS-5512', [[pt[0], 4], [pt[1], 5], [pt[2], 6], [pt[3], 2]], .5);
  const ubuy = (ago, name, tac, val, price, grade, c) => addUsed({ imei: mk(tac), name, grade, value: val, price, seller: c.name, phone: c.phone, idType: 'Aadhaar', idNo: '4821 7730 1' + ri(100, 999), mode: 'Cash' }, at(ago, 15), null, 'Owner');
  const us = [ubuy(19, 'iPhone 12 64GB White', '35310811', 17500, 22900, 'Good', cu[6]), ubuy(12, 'Samsung Galaxy M31 6/128 Blue', '35218811', 4200, 5999, 'Fair', cu[7]), ubuy(5, 'OnePlus Nord CE 2 8/128 Grey', '86650205', 8000, 10900, 'Good', cu[4])];
  const sell = (ago, h, items, c, o = {}) => {
    const q = {}, D0 = isDealer(c), lines = items.map(x => x.used ? lineUnit(x) : tracked(x) ? lineUnit(stockUnits(x.id)[q[x.id] = (q[x.id] ?? -1) + 1], D0) : lineItem(x, o.qty || 1, D0));
    const d = { lines, custId: c && c.id, disc: o.disc || 0, ex: o.ex || null }, t = calcSale(d); const pay = t.total - t.ex - (o.credit || 0);
    d.pays = o.split ? [{ mode: 'Cash', amt: o.split }, { mode: 'UPI', amt: pay - o.split, ref: '4362' + ri(10000000, 99999999) }] : [{ mode: o.mode || pick(['Cash', 'UPI', 'UPI', 'Card']), amt: pay, ref: o.ref || '' }];
    return makeSale(d, { ts: at(ago, h, ri(0, 50)), by: o.by || pick(['Owner', 'Staff']) });
  };
  sell(16, 12, [ph[0], ac[6]], cu[0], { credit: 4500, by: 'Owner' });
  sell(14, 16, [ph[1], ac[8]], cu[2]); sell(13, 11, [ac[2], ac[0]], null); sell(12, 17, [ph[5], ac[9], ac[7]], cu[1], { disc: 1500, mode: 'Card', ref: '118204' });
  sell(11, 13, [ph[6]], cu[5], { mode: 'Cash' }); sell(9, 18, [ph[2]], cu[4], { credit: 3000 }); sell(9, 12, [ac[4]], null);
  sell(8, 15, [ph[3]], corp, { credit: 17999, by: 'Owner' });
  const day = [[6, [[12, [ph[1]], cu[7]], [17, [ac[10], ac[2]], null]]], [5, [[11, [ph[4], ac[0]], cu[3]], [16, [ac[6]], null], [19, [ac[5]], null]]], [4, [[13, [us[0]], cu[8]], [18, [ac[11]], null]]], [3, [[12, [ph[6], ac[5]], cu[5]], [18, [ac[4], ac[2]], null]]], [2, [[11, [ph[0], ac[6]], cu[6]], [15, [ac[1]], null], [18, [ac[3], ac[7]], null]]], [1, [[12, [ph[2], ac[4]], cu[2]], [17, [ac[0], ac[2]], null]]]];
  day.forEach(([a, l]) => l.forEach(([h, it, c]) => sell(a, h, it, c)));
  addPayment(cu[0].id, 'in', 2000, 'UPI', '436288120045', { ts: at(7, 12), by: 'Staff' });
  addPayment(sup[1].id, 'out', 25000, 'UPI', 'NEFT 88120', { ts: at(10, 13), by: 'Owner' });
  buy(13, sup[0], 'MT-2310', [[ph[1], 6], [ph[0], 4], [ph[4], 3]], 1);
  sell(12, 12, [ph[1], ph[1], ph[1]], dl[0], { credit: 20000, by: 'Owner', mode: 'UPI', ref: '436233120981' });
  sell(6, 13, [ph[0], ph[0], ph[4]], dl[1], { credit: 30000, by: 'Owner', mode: 'UPI', ref: '436239004410' });
  sell(3, 14, [ac[0], ac[2]], dl[0], { qty: 5, by: 'Owner', mode: 'Cash' });
  sell(2, 16, [ph[1], ph[4]], dl[2], { credit: 15000, by: 'Owner', mode: 'UPI', ref: '436244871203' });
  addPayment(dl[0].id, 'in', 8000, 'UPI', '436241120077', { ts: at(4, 12), by: 'Owner' });
  buy(4, dl[1], 'TCZ-118', [[ph[3], 1]], 0);
  buy(1, sup[0], 'MT-2344', [[ph[1], 2], [ph[0], 2]], 0);
  sell(0, 10, [ac[6], ac[2]], null, { mode: 'UPI' });
  sell(0, 11, [ph[4], ac[0]], cu[3], { split: 4000, ex: { name: 'Redmi Note 10 4/64 Grey', imei: mk('86430105'), grade: 'Fair', value: 3500, price: 4999, idType: 'Aadhaar', idNo: '7719 2204 5518' }, by: 'Owner' });
  sell(0, 12, [ac[4]], null, { mode: 'Cash' });
  const el = sampleElectrical(), acU = stockUnits(el[0].id)[0];
  makeSale({ custId: cu[0].id, disc: 0, lines: [lineUnit(acU), lineItem(el[6]), lineService('AC installation', 1500)], pays: [{ mode: 'Finance', amt: 30000, ref: 'LN-770418' }, { mode: 'UPI', amt: 10880, ref: '436250019873' }] }, { ts: at(5, 14), by: 'Owner' });
  sell(1, 16, [el[3], el[4]], null, { mode: 'Cash' });
  const J = (ago, c, device, problem, labour, est, dueIn, steps, o = {}) => {
    const j = { id: nextId('j'), no: docNo('JOB', at(ago, 10)), ts: at(ago, 10), custId: c.id, device, imei: o.imei || mk('86742307'), problem, cond: o.cond || 'Light scratches', given: o.given || 'Phone only', est, labour, due: t0 + dueIn * DAY, parts: [], status: 'Received', log: [], by: 'Staff' };
    jobStep(j, 'Received', 'Staff', at(ago, 10)); (o.parts || []).forEach(p => { p.qty--; j.parts.push({ pid: p.id, name: p.name, qty: 1, rate: p.price, cost: p.cost }); });
    db.jobs.push(j); if (o.adv) addPayment(c.id, 'in', o.adv, 'Cash', '', { ts: at(ago, 10, 5), by: 'Staff', jobId: j.id }); steps.forEach((s, k) => jobStep(j, s, 'Owner', at(Math.max(0, ago - k), 11 + k))); return j;
  };
  const j1 = J(6, cu[8], 'Vivo Y21', 'Not charging', 300, 750, -4, ['Checking', 'Ready'], { parts: [pt[2]] }); deliverJob(j1, [{ mode: 'UPI', amt: 750 }], 'Staff', at(3, 16));
  J(3, cu[1], 'iPhone 11', 'Cracked display, touch not working on left side', 600, 4800, 0, ['Checking', 'Ready'], { parts: [pt[3]], adv: 1500, given: 'Phone and case', cond: 'Glass broken' });
  J(4, cu[7], 'Redmi Note 12', 'Display lines after a fall', 500, 2700, -1, ['Checking'], { parts: [pt[0]], adv: 500, cond: 'Dent on corner' });
  J(2, cu[5], 'Samsung Galaxy M31', 'Battery drains in 2 hours', 250, 1350, 1, ['Checking', 'Waiting for part'], {});
  J(0, cu[4], 'realme Narzo 50', 'No sound from speaker', 0, 600, 2, [], {});
  ac[3].qty = 5; ac[10].qty = 2;
  { const s = db.sales.find(s => s.lines.some(l => l.pid === ac[5].id)), i = s.lines.findIndex(l => l.pid === ac[5].id), x = db.purchases.find(x => x.lines.some(l => l.pid === ac[5].id));
    makeReturn(s, [{ i, qty: 1 }], 'Cash', 'Faulty', 'Staff', at(2, 11), true); makePurReturn(x, [{ i: x.lines.findIndex(l => l.pid === ac[5].id), qty: 2, uids: [] }], 'Account', 'Faulty', 'Owner', at(1, 10)); }
  sampleBooks();
  // number the sample bills in date order
  db.seq.S = 0; db.sales.sort((a, b) => a.ts - b.ts).forEach(s => { const old = s.no; s.no = docNo('S', s.ts); db.units.forEach(u => u.hist.forEach(h => { if (h.ref === 'bill-' + s.id) h.t = h.t.replace(old, s.no); })); });
  db.products.forEach(p => { delete p.tac; p.wty ??= p.type === 'phone' ? 12 : p.type === 'part' ? 3 : 6; });
  save();
}
function loadDb() {
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
  if (!db || db.v !== 1 || (!db.touched && (db.day !== ymd(Date.now()) || !db.dealers || !db.elec || !db.books))) seed();
  else if (!db.dealers) { db.products.filter(p => p.cost > 0).forEach(samplePrice); sampleDealers(); db.dealers = true; save(); } // keep what was already entered
  db.preturns ||= [];
  if (!db.books) { db.expenses = []; db.moves = []; sampleBooks(); db.books = true; save(); }
  if (!db.elec) { sampleElectrical(); db.elec = true; save(); }
}
const commit = () => { db.touched = true; save(); };
