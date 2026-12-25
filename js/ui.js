/* Shell, scanner, router and small helpers. $ is jQuery. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n, d = 0) => { const v = Math.abs(r2(n)) < 0.005 ? 0 : n; return (v < 0 ? '−' : '') + '₹' + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d || (Number.isInteger(r2(v)) ? 0 : 2) }); };
const rs = n => inr(Math.round(n)), rs2 = n => inr(n, 2);
const dt = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const dsm = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const tm = t => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const when = t => { const k = Math.round((dayStart(Date.now()) - dayStart(t)) / DAY); return k === 0 ? 'Today, ' + tm(t) : k === 1 ? 'Yesterday, ' + tm(t) : dt(t); };
const dueWord = t => { const k = Math.round((dayStart(t) - dayStart(Date.now())) / DAY); return k === 0 ? 'today' : k === 1 ? 'tomorrow' : k < 0 ? `${-k} day${k < -1 ? 's' : ''} late` : dsm(t); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const qr = txt => { const q = qrcode(0, 'M'); q.addData(String(txt)); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }); };
const framed = self !== top;
const opt = (list, sel) => list.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const fld = (name, label, val = '', o = {}) => `<div class="${o.col || 'col-sm-6'}"><label class="form-label" for="f-${name}">${label}</label>${o.options ? `<select class="form-select" id="f-${name}" name="${name}" ${o.attr || ''}>${opt(o.options, val)}</select>` : o.area ? `<textarea class="form-control" id="f-${name}" name="${name}" rows="2" ${o.attr || ''}>${esc(val)}</textarea>` : `<input class="form-control" id="f-${name}" name="${name}" value="${esc(val)}" type="${o.type || 'text'}" ${o.num ? 'inputmode="decimal"' : ''} ${o.attr || ''}>`}${o.help ? `<div class="form-text">${o.help}</div>` : ''}</div>`;
const table = (cols, rows, o = {}) => rows.length ? `<table class="t stack"><thead><tr>${cols.map(c => `<th class="${c.n ? 'num' : ''}">${c.t}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.go ? ` data-go="${r.go}"` : ''}>${r.c.map((x, i) => `<td class="${cols[i].n ? 'num' : ''}"${cols[i].l ? ` data-l="${cols[i].l}"` : ''}>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<div class="empty">${o.empty || 'Nothing here yet.'}</div>`;
const head = (title, sub = '', btns = '', back = '') => `${back ? `<a class="back" href="#${back[0]}"><i class="bi bi-arrow-left"></i>${back[1]}</a>` : ''}<div class="head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${btns}</div>`;
const btn = (href, icon, text, cls = 'btn-line') => `<a class="btn ${cls}" href="#${href}"><i class="bi bi-${icon}"></i>${text}</a>`;
const printBtn = t => framed ? '' : `<button class="btn btn-primary" data-print><i class="bi bi-printer"></i>${t}</button>`;
const printNote = framed ? '<p class="mute small noprint mt-3">The Print button shows when you run the downloaded copy. This preview can’t open the printer.</p>' : '';
const wa = (phone, text, label = 'WhatsApp') => `<a class="btn btn-line" target="_blank" rel="noopener" href="https://wa.me/91${esc(phone)}?text=${encodeURIComponent(text)}"><i class="bi bi-whatsapp"></i>${label}</a>`;
const waNum = p => p && /^[6-9]\d{9}$/.test(p);

let user = null, page = {};
try { user = sessionStorage.getItem('phonedesk.user'); } catch (e) { }
const isOwner = () => user === 'Owner';
const setUser = u => { user = u; try { u ? sessionStorage.setItem('phonedesk.user', u) : sessionStorage.removeItem('phonedesk.user'); } catch (e) { } };
const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
const say = (msg, bad) => { const el = $('#said'); el.text(msg).toggleClass('bad', !!bad); if (bad) buzz(); };
let ac;
function buzz() { try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 190; g.gain.value = .08; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + .22); } catch (e) { } }

/* ---- Scanner. A USB scanner types the code like a very fast keyboard and presses Enter.
   Codes are caught wherever the cursor is, and never left behind in another field. ---- */
const burst = { s: '', t: 0, el: null, before: '', gaps: [] };
document.addEventListener('keydown', e => {
  if (!user || e.ctrlKey || e.altKey || e.metaKey) return;
  const now = performance.now(), gap = now - burst.t;
  if (e.key === 'Enter' || e.key === 'Tab') {
    const fast = burst.s.length >= 4 && gap < 250 && burst.gaps.length && sum(burst.gaps, g => g) / burst.gaps.length < 50;
    if (fast) {
      e.preventDefault(); e.stopImmediatePropagation();
      const code = burst.s, el = burst.el, gaps = burst.gaps;
      burst.s = ''; burst.gaps = [];
      if (el && el.dataset && 'imei' in el.dataset) { el.value = parseScan(code).imeis[0] || code; $(el).trigger('input'); return; }
      if (el && el.id !== 'scan' && 'value' in el) { el.value = burst.before; $(el).trigger('input'); }
      if (page.onRaw) page.onRaw(code, e.key, gaps); else scanned(code);
    }
    burst.s = ''; burst.gaps = []; return;
  }
  if (e.key.length !== 1) return;
  if (gap > 120) { burst.s = ''; burst.gaps = []; burst.el = document.activeElement; burst.before = burst.el && 'value' in burst.el ? burst.el.value : ''; }
  else burst.gaps.push(gap);
  burst.s += e.key; burst.t = now;
}, true);

function scanned(raw) {
  raw = String(raw).trim(); $('#scan').val(''); $('#sug').remove(); if (!raw) return;
  const bar = $('.scan').removeClass('hit'); void bar[0].offsetWidth; bar.addClass('hit');
  if (page.onRaw) return page.onRaw(raw, 'Enter', []);
  const r = lookup(raw);
  if (page.onScan && page.onScan(r) !== false) return;
  if (r.kind === 'unit') {
    if (r.unit.status === 'stock') { startBill(r); } else { go('unit-' + r.unit.id); setTimeout(() => say(`${unitName(r.unit)}: ${ST[r.unit.status][1].toLowerCase()}. Here is its history.`), 30); }
  } else if (r.kind === 'product') {
    if (r.product.type === 'acc' && r.product.qty > 0) startBill(r); else { go('item-' + r.product.id); say(r.product.name); }
  } else if (r.kind === 'job') { go('repair-' + r.job.id); say(`${r.job.no}, ${r.job.device}`); }
  else if (r.kind === 'sale') { go('bill-' + r.sale.id); say(`Bill ${r.sale.no}`); }
  else if (r.kind === 'newimei' || /^\d{12,14}$/.test(r.s.key)) { S = null; go('receive'); setTimeout(() => recvScan(lookup(raw)), 40); }
  else say(`${raw} is not in stock, repairs or bills.`, true);
}
function suggest(q) {
  $('#sug').remove(); q = q.trim().toLowerCase(); if (q.length < 2) return;
  const hit = s => q.split(/\s+/).every(w => String(s).toLowerCase().includes(w)), out = [];
  db.units.filter(u => u.status === 'stock' && hit(`${unitName(u)} ${u.imei} ${u.imei2}`)).slice(0, 5).forEach(u => out.push([u.imei, unitName(u) + (u.used ? ' (used)' : ''), idl(u.imei) + u.imei]));
  db.products.filter(p => p.active && (!tracked(p) || page.allItems) && hit(`${p.name} ${p.code} ${p.ean} ${p.cat}`)).slice(0, 6).forEach(p => out.push([p.code, p.name, `${qtyOf(p)} in stock`]));
  if (!page.onScan) { db.jobs.filter(j => hit(`${j.no} ${j.device} ${party(j.custId).name} ${party(j.custId).phone}`)).slice(0, 3).forEach(j => out.push([j.no, `${j.device}, ${party(j.custId).name}`, j.status])); }
  if (!out.length) return;
  $('.scan .fld').append(`<div id="sug">${out.slice(0, 8).map(([c, a, b]) => `<button type="button" data-code="${esc(c)}"><span>${esc(a)}</span><span class="mute small">${esc(b)}</span></button>`).join('')}</div>`);
}

const backTo = p => isDealer(p) ? ['dealers', 'Dealers'] : ['people', 'Customers and suppliers'];
const NAV = [['home', 'house', 'Home'], ['sell', 'upc-scan', 'New bill'], ['bills', 'receipt', 'Bills'], ['receive', 'box-arrow-in-down', 'Add stock'], ['purchases', 'journal-text', 'Purchases'], ['returns', 'arrow-return-left', 'Returns'], ['stock', 'phone', 'Stock'], ['used', 'arrow-left-right', 'Used phones'], ['repairs', 'tools', 'Repairs'], ['dealers', 'shop-window', 'Dealers'], ['people', 'people', 'Customers and suppliers'], ['labels', 'qr-code', 'QR stickers'], ['accounts', 'cash-stack', 'Accounts', 1], ['gst', 'percent', 'GST', 1], ['reports', 'bar-chart', 'Reports', 1], ['scanner', 'usb-symbol', 'Scanner check'], ['shop', 'shop', 'Shop and printer', 1]];
const nav = () => NAV.filter(n => !n[3] || isOwner());
const GROUP = { book: 'accounts', pl: 'accounts', expense: 'accounts', expenses: 'accounts', move: 'accounts', bill: 'bills', return: 'returns', preturn: 'returns', cn: 'returns', dn: 'returns', buy: 'purchases', purchase: 'purchases', item: 'stock', itemedit: 'stock', itemadd: 'stock', personadd: 'people', unit: 'stock', repair: 'repairs', deliver: 'repairs', person: 'people', personedit: 'people', pay: 'people', usedbuy: 'used' };
const PAGES = {};
const OWNER_ONLY = ['preturn', 'dn', 'accounts', 'gst', 'book', 'pl', 'expense', 'expenses', 'move', 'reports', 'shop', 'itemedit'];
function shell() {
  $('#root').html(`<aside class="side"><a class="brand" href="#home">PhoneDesk</a><span>${esc(db.shop.name)}</span><nav aria-label="Main">${nav().map(n => `<a href="#${n[0]}" data-n="${n[0]}"><i class="bi bi-${n[1]}"></i>${n[2]}</a>`).join('')}</nav><div class="who"><button class="btn btn-link install d-block mb-2" hidden>Install app</button>Signed in as ${user}<br><button class="btn btn-link" data-out>Sign out</button></div></aside>
<header class="scan"><form autocomplete="off"><div class="fld"><i class="bi bi-qr-code-scan q"></i><input id="scan" aria-label="Scan or type a code, IMEI or name" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><div class="laser"></div></div><button class="go">Find</button></form><div id="said" role="status"></div></header>
<main id="main"></main>
<nav class="bar" aria-label="Main">${[['home', 'house', 'Home'], ['repairs', 'tools', 'Repairs'], ['sell', 'upc-scan', 'Sell'], ['stock', 'phone', 'Stock'], ['more', 'grid', 'More']].map(n => `<a href="#${n[0]}" data-n="${n[0]}" class="${n[0] === 'sell' ? 'sell' : ''}"><i class="bi bi-${n[1]}"></i>${n[2]}</a>`).join('')}</nav>`);
}
function render() {
  if (!user) return loginPage();
  if (!$('#main').length) shell();
  const h = (location.hash.slice(1) || 'home'), k = h.indexOf('-'), name = k < 0 ? h : h.slice(0, k), arg = k < 0 ? '' : h.slice(k + 1);
  $('#sug').remove(); $('#scan').val(''); say('');
  let fn = PAGES[name] || PAGES.home;
  if (OWNER_ONLY.includes(name) && !isOwner()) fn = () => ({ html: head('Only the owner can open this', 'Sign in as the owner to continue.') });
  try { page = fn(arg) || {}; } catch (e) { console.error(e); page = null; }
  if (!page || !page.html) page = { html: head('Not found', 'This record is no longer here.', btn('home', 'house', 'Go to Home', 'btn-primary')) };
  $('#main').off().html(page.html); $('#page-style').remove();
  $('#scan').attr('placeholder', page.hint || 'Scan or type IMEI, barcode, QR or name');
  const g = page.group || GROUP[name] || name; $('[data-n]').removeClass('on').removeAttr('aria-current').filter(`[data-n="${g}"]`).addClass('on').attr('aria-current', 'page');
  scrollTo(0, 0); if (page.init) page.init($('#main'));
  if (matchMedia('(min-width:801px) and (hover:hover)').matches && !$('#main [autofocus]').length) $('#scan').trigger('focus');
}
/* Forms */
$.validator.setDefaults({ onfocusout: false, /* an error vanishing on blur would move the button away from the click */ errorElement: 'div', errorClass: 'invalid-feedback', highlight: e => $(e).addClass('is-invalid').attr('aria-invalid', 'true'), unhighlight: e => $(e).removeClass('is-invalid').removeAttr('aria-invalid'), errorPlacement: (er, el) => er.insertAfter(el) });
$.validator.addMethod('mobile', function (v, e) { return this.optional(e) || /^[6-9]\d{9}$/.test(v); }, 'Enter a 10-digit mobile number.');
$.validator.addMethod('gstin', function (v, e) { return this.optional(e) || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(v.toUpperCase()); }, 'Enter a valid 15-character GSTIN.');
$.validator.addMethod('imei', function (v, e) { return this.optional(e) || luhn(v.trim()); }, 'This is not a valid 15-digit IMEI. Dial *#06# on the phone to see it.');
$.validator.addMethod('anyno', function (v, e) { return this.optional(e) || (/^\d{15}$/.test(v.trim()) ? luhn(v.trim()) : isSerial(v.trim())); }, 'Check this number. An IMEI has 15 digits; a serial number has letters and digits.');
$.validator.addMethod('money', function (v, e) { return this.optional(e) || /^\d+(\.\d{1,2})?$/.test(v); }, 'Enter an amount, for example 1500.');
$.validator.addMethod('whole', function (v, e) { return this.optional(e) || /^\d+$/.test(v); }, 'Enter a whole number.');
$.extend($.validator.messages, { required: 'This is needed.' });
const formData = f => Object.fromEntries(new FormData(f));
const formErr = (f, name, msg) => $(f).validate().showErrors({ [name]: msg });
const need = (cond, el, msg) => { $(el).html(cond ? '' : `<div class="note bad">${esc(msg)}</div>`); if (!cond) $(el)[0].scrollIntoView({ block: 'center' }); return cond; };

$(document).on('submit', '.scan form', e => { e.preventDefault(); const on = $('#sug .on'); const v = $('#scan').val(); if (on.length) return scanned(on.data('code')); const first = $('#sug button'); if (lookup(v).kind === 'none' && first.length === 1) return scanned(String(first.data('code'))); if (lookup(v).kind === 'none' && first.length) return; scanned(v); })
  .on('input', '#scan', e => suggest(e.target.value))
  .on('keydown', '#scan', e => { const b = $('#sug button'); if (!b.length) return; let i = b.index(b.filter('.on')); if (e.key === 'ArrowDown') i++; else if (e.key === 'ArrowUp') i--; else { if (e.key === 'Escape') $('#sug').remove(); return; } e.preventDefault(); b.removeClass('on').eq((i + b.length) % b.length).addClass('on'); })
  .on('click', '#sug button', e => scanned(String($(e.currentTarget).attr('data-code'))))
  .on('click', '[data-scan]', e => scanned($(e.currentTarget).attr('data-scan')))
  .on('click', e => { if (!$(e.target).closest('.scan').length) $('#sug').remove(); })
  .on('click', 'tr[data-go]', e => { if (!$(e.target).closest('a,button,input').length) go($(e.currentTarget).data('go')); })
  .on('click', '[data-print]', () => print())
  .on('click', '[data-out]', () => { setUser(null); location.hash = 'home'; $('#root').empty(); render(); });

function loginPage() {
  const u0 = stockUnits(db.products[0].id)[0] || db.units.find(u => u.status === 'stock') || db.units[0];
  $('#root').html(`<div class="login"><section class="l"><div class="brand p-0">PhoneDesk</div><h1>Scan the box. Bill the phone. Stock is done.</h1><div class="boxlab">${qr(u0.imei)}<div><div class="h3">${esc(unitName(u0))}</div><div class="small imei mt-2">${idl(u0.imei)}${u0.imei}</div><div class="big mt-2" style="font-size:1.8rem">${inr(unitPrice(u0))}</div></div></div></section>
<section class="r"><h2 class="mb-1" style="font-size:2rem">Sign in</h2><p class="mute">Demo with sample data for an invented shop.</p><form novalidate><div class="row g-3">${fld('u', 'Username', '', { col: 'col-12', attr: 'autocomplete="username" autocapitalize="off" required' })}${fld('p', 'Password', '', { col: 'col-12', type: 'password', attr: 'autocomplete="current-password" required' })}<div class="col-12"><button class="btn btn-primary w-100">Sign in</button></div></div></form>
<div class="mt-4"><p class="mb-2">Or open it directly:</p><div class="d-flex gap-2 flex-wrap"><button class="btn btn-line" data-as="Owner">As owner</button><button class="btn btn-line" data-as="Staff">As counter staff</button></div><p class="mute small mt-3">Logins: owner / owner123 and staff / staff123. Staff can’t see cost, profit or reports.</p></div></section></div>`);
  const inn = u => { setUser(u); $('#root').empty(); render(); };
  $('.login form').validate({ submitHandler: f => { const d = formData(f), u = { owner: 'Owner', staff: 'Staff' }[d.u.trim().toLowerCase()]; if (u && d.p === d.u.trim().toLowerCase() + '123') inn(u); else formErr(f, 'p', 'Username or password is wrong.'); } });
  $('[data-as]').on('click', e => inn($(e.target).data('as')));
}
