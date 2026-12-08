'use strict';
/* Duitku – simple money tracker. All data stays on this device (localStorage + IndexedDB). */

// ---------- Config ----------
// LHDN relief categories. Limits follow the latest published YA (2025) values – please double-check
// against the official YA2026 guide on hasil.gov.my and edit here if they change.
const TAX_YEAR_DEFAULT = new Date().getFullYear();
const RELIEFS = [
  { id: 'lifestyle', name: 'Gaya hidup', hint: 'Buku, telefon/PC/tablet, internet, kursus kemahiran', limit: 2500, icon: '📱' },
  { id: 'sports', name: 'Sukan', hint: 'Peralatan sukan, gim, yuran kemudahan sukan', limit: 1000, icon: '🏸' },
  { id: 'medical', name: 'Perubatan', hint: 'Penyakit serius, kesuburan, pergigian', limit: 10000, icon: '🩺' },
  { id: 'checkup', name: 'Saringan kesihatan / vaksin', hint: 'Pemeriksaan perubatan, vaksin, kesihatan mental', limit: 1000, icon: '💉' },
  { id: 'parents', name: 'Perubatan ibu bapa', hint: 'Rawatan, keperluan khas & penjaga ibu bapa', limit: 8000, icon: '👵' },
  { id: 'education', name: 'Pendidikan (sendiri)', hint: 'Yuran kursus: undang-undang, perakaunan, teknologi, dll.', limit: 7000, icon: '🎓' },
  { id: 'childcare', name: 'Penjagaan anak', hint: 'Taska / tadika (anak ≤ 6 tahun)', limit: 3000, icon: '🧸' },
  { id: 'breastfeeding', name: 'Peralatan penyusuan', hint: 'Sekali setiap 2 tahun', limit: 1000, icon: '🍼' },
  { id: 'sspn', name: 'Simpanan SSPN', hint: 'Deposit bersih SSPN', limit: 8000, icon: '🏦' },
  { id: 'lifeins', name: 'Insurans hayat / takaful', hint: 'Premium (KWSP dituntut berasingan)', limit: 3000, icon: '🛡️' },
  { id: 'medins', name: 'Insurans pendidikan & perubatan', hint: 'Premium', limit: 4000, icon: '🏥' },
  { id: 'prs', name: 'PRS / anuiti', hint: 'Skim Persaraan Swasta', limit: 3000, icon: '🌴' },
  { id: 'socso', name: 'PERKESO / SIP', hint: 'Caruman', limit: 350, icon: '👷' },
  { id: 'ev', name: 'Pengecasan EV', hint: 'Kemudahan pengecasan, pemasangan, sewa', limit: 2500, icon: '🔌' },
];
const CATS = [
  { id: 'food', name: 'Makanan', icon: '🍜' }, { id: 'groceries', name: 'Barangan dapur', icon: '🛒' },
  { id: 'transport', name: 'Pengangkutan', icon: '⛽' }, { id: 'shopping', name: 'Membeli-belah', icon: '🛍️' },
  { id: 'health', name: 'Kesihatan', icon: '💊' }, { id: 'fun', name: 'Hiburan', icon: '🎮' },
  { id: 'education', name: 'Pendidikan', icon: '📚' }, { id: 'family', name: 'Keluarga', icon: '👨‍👩‍👧' },
  { id: 'other', name: 'Lain-lain', icon: '📦' },
];
const BILL_ICONS = ['🏠', '🚗', '📱', '💡', '🌐', '🛡️', '💳', '🎓', '📺', '📦'];

// ---------- Helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rm = n => 'RM ' + (Number(n) || 0).toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const catOf = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];
const reliefOf = id => RELIEFS.find(r => r.id === id);
const sum = a => a.reduce((t, x) => t + (Number(x.amount) || 0), 0);
const monthName = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' });
const pct = (v, t) => (t > 0 ? Math.min(100, Math.round((v / t) * 100)) : 0);
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1800); }

// ---------- State ----------
const KEY = 'duitku.v1';
const blank = () => ({ salaries: [], bills: [], paid: {}, expenses: [], budgets: {} });
let S = blank();
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ignore */ }
const save = () => { localStorage.setItem(KEY, JSON.stringify(S)); };

let tab = 'home';
let month = isoDate(new Date()).slice(0, 7);
let taxYear = TAX_YEAR_DEFAULT;

// ---------- Receipts (IndexedDB) ----------
const idb = new Promise(res => {
  const r = indexedDB.open('duitku', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('receipts');
  r.onsuccess = () => res(r.result);
  r.onerror = () => res(null);
});
async function store(mode, fn) {
  const db = await idb; if (!db) return null;
  return new Promise(res => { const t = db.transaction('receipts', mode); const rq = fn(t.objectStore('receipts')); t.oncomplete = () => res(rq ? rq.result : null); t.onerror = () => res(null); });
}
const putReceipt = (id, blob) => store('readwrite', s => s.put(blob, id));
const getReceipt = id => store('readonly', s => s.get(id));
const delReceipt = id => store('readwrite', s => s.delete(id));
function compress(file, max = 1400) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); c.toBlob(b => (b ? resolve(b) : reject()), 'image/jpeg', 0.78);
    };
    img.onerror = reject; img.src = url;
  });
}
const blobToDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });

// ---------- Derived numbers ----------
const monthExpenses = ym => S.expenses.filter(e => e.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date));
const monthSalary = ym => sum(S.salaries.filter(s => s.month === ym));
const billsTotal = () => sum(S.bills);

// ---------- Rendering ----------
const view = $('#view');
function render() {
  $('#monthLabel').textContent = tab === 'tax' ? 'Pelepasan cukai ' + taxYear : monthName(month);
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('.fab').hidden = false;
  view.innerHTML = { home: homeView, expenses: expensesView, bills: billsView, tax: taxView }[tab]();
}

function trendChart() {
  const data = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 - i, 1), m = isoDate(d).slice(0, 7);
    data.push({ m, label: d.toLocaleDateString('ms-MY', { month: 'short' }), inc: monthSalary(m), out: billsTotal() + sum(monthExpenses(m)) });
  }
  const max = Math.max(1, ...data.flatMap(d => [d.inc, d.out])), W = 320, H = 130, gw = W / data.length, bw = 16;
  const h = v => Math.round((v / max) * H);
  const bars = data.map((d, i) => {
    const x = i * gw + (gw - bw * 2 - 3) / 2, cur = d.m === month;
    return `<g opacity="${cur ? 1 : 0.7}">
      <rect class="b-inc" x="${x}" y="${H - h(d.inc)}" width="${bw}" height="${h(d.inc)}" rx="3"><title>${esc(d.label)}: gaji ${rm(d.inc)}</title></rect>
      <rect class="b-out" x="${x + bw + 3}" y="${H - h(d.out)}" width="${bw}" height="${h(d.out)}" rx="3"><title>${esc(d.label)}: keluar ${rm(d.out)}</title></rect>
      <text x="${i * gw + gw / 2}" y="${H + 16}" text-anchor="middle" class="b-lbl${cur ? ' cur' : ''}">${esc(d.label)}</text></g>`;
  }).join('');
  const any = data.some(d => d.inc || d.out);
  return `<section class="card"><h2>Trend 6 bulan</h2>
    ${any ? `<svg viewBox="0 0 ${W} ${H + 24}" role="img" aria-label="Graf gaji berbanding perbelanjaan enam bulan terakhir">${bars}</svg>
    <div class="legend"><span><i class="b-inc"></i>Gaji</span><span><i class="b-out"></i>Keluar (komitmen + belanja)</span><span class="note">Maks ${rm(max)}</span></div>`
    : '<div class="empty">Graf akan muncul selepas anda catat gaji atau belanja.</div>'}
  </section>`;
}

function homeView() {
  const sal = monthSalary(month), bills = billsTotal(), spent = sum(monthExpenses(month));
  const left = sal - bills - spent;
  const cats = CATS.map(c => ({ ...c, spent: sum(monthExpenses(month).filter(e => e.cat === c.id)), budget: Number(S.budgets[c.id]) || 0 }));
  const budgeted = cats.filter(c => c.budget > 0);
  const totalBudget = budgeted.reduce((t, c) => t + c.budget, 0);
  const budgetSpent = budgeted.reduce((t, c) => t + c.spent, 0);
  const salRows = S.salaries.filter(s => s.month === month).map(s => `
    <div class="row" data-action="edit-salary" data-id="${s.id}"><div class="ico">💰</div>
      <div class="grow">${esc(s.note || 'Gaji')}</div><div class="amt">${rm(s.amount)}</div></div>`).join('');
  return `
  <section class="card hero ${left < 0 ? 'neg' : ''}">
    <div class="label">Baki bulan ini</div>
    <div class="big">${rm(left)}</div>
    <div class="stats">
      <div>Gaji<b>${rm(sal)}</b></div><div>Komitmen<b>${rm(bills)}</b></div><div>Belanja<b>${rm(spent)}</b></div>
    </div>
  </section>
  ${trendChart()}
  <section class="card"><h2>Gaji <button class="btn sm" data-action="add-salary">+ Catat</button></h2>
    ${salRows || '<div class="empty">Belum ada gaji dicatat bulan ini.</div>'}
  </section>
  <section class="card"><h2>Bajet <button class="btn sm ghost" data-action="edit-budgets">Tetapkan</button></h2>
    ${budgeted.length ? `<div class="split"><span>Belanja ${rm(budgetSpent)}</span><span>daripada ${rm(totalBudget)}</span></div>` : ''}
    ${budgeted.map(c => {
      const p = pct(c.spent, c.budget), cls = c.spent > c.budget ? 'over' : p >= 80 ? 'warn' : '';
      return `<div class="row"><div class="ico">${c.icon}</div><div class="grow"><div>${c.name}</div>
        <div class="bar ${cls}"><i style="width:${p}%"></i></div></div>
        <div class="amt" style="text-align:right">${rm(c.budget - c.spent)}<small style="display:block;font-weight:400;color:var(--mute)">${c.spent > c.budget ? 'lebih' : 'baki'}</small></div></div>`;
    }).join('') || '<div class="empty">Tetapkan bajet bulanan setiap kategori untuk lihat berapa baki anda.</div>'}
  </section>
  <section class="card"><h2>Sandaran</h2>
    <div class="btns"><button class="btn ghost sm" data-action="backup">Eksport sandaran</button>
    <button class="btn ghost sm" data-action="restore">Import sandaran</button></div>
    <input type="file" id="restoreFile" accept="application/json" hidden>
    <p class="note">Data disimpan dalam telefon ini sahaja. Eksport sandaran sekali-sekala.</p>
  </section>`;
}

function expenseRow(e, showTax = true) {
  const c = catOf(e.cat), r = reliefOf(e.tax);
  return `<div class="row" data-action="edit-expense" data-id="${e.id}"><div class="ico">${c.icon}</div>
    <div class="grow"><div>${esc(e.note || c.name)}</div>
      <small>${e.date.slice(8)}/${e.date.slice(5, 7)} · ${c.name}${e.hasReceipt ? ' · 📎' : ''}</small>
      ${showTax && r ? `<span class="tag">LHDN: ${esc(r.name)}</span>` : ''}</div>
    <div class="amt">${rm(e.amount)}</div></div>`;
}

function expensesView() {
  const list = monthExpenses(month);
  const byCat = CATS.map(c => ({ ...c, t: sum(list.filter(e => e.cat === c.id)) })).filter(c => c.t > 0).sort((a, b) => b.t - a.t);
  return `
  <section class="card"><h2>Jumlah belanja <span>${rm(sum(list))}</span></h2>
    ${byCat.map(c => `<div class="row"><div class="ico">${c.icon}</div><div class="grow">${c.name}
      <div class="bar"><i style="width:${pct(c.t, sum(list))}%"></i></div></div><div class="amt">${rm(c.t)}</div></div>`).join('')
      || '<div class="empty">Belum ada belanja. Tekan + untuk tambah.</div>'}
  </section>
  ${list.length ? `<section class="card"><h2>Semua belanja</h2>${list.map(e => expenseRow(e)).join('')}</section>` : ''}`;
}

function billsView() {
  const paid = S.paid[month] || {};
  const total = billsTotal(), paidAmt = sum(S.bills.filter(b => paid[b.id]));
  return `
  <section class="card"><h2>Komitmen bulanan <button class="btn sm" data-action="add-bill">+ Tambah</button></h2>
    <div class="split"><span>Dibayar ${rm(paidAmt)}</span><span>Jumlah ${rm(total)}</span></div>
    <div class="bar"><i style="width:${pct(paidAmt, total)}%"></i></div>
    ${[...S.bills].sort((a, b) => (a.day || 0) - (b.day || 0)).map(b => `
      <div class="row"><button class="chk ${paid[b.id] ? 'on' : ''}" data-action="toggle-paid" data-id="${b.id}" aria-label="Tanda sudah bayar">${paid[b.id] ? '✓' : ''}</button>
        <div class="grow" data-action="edit-bill" data-id="${b.id}"><div>${b.icon || '📌'} ${esc(b.name)}</div><small>${b.day ? 'Bayar pada hari ke-' + b.day : 'Tiada tarikh bayar'}</small></div>
        <div class="amt">${rm(b.amount)}</div></div>`).join('')
      || '<div class="empty">Tambah sewa, pinjaman kereta, bil telefon dll. Ia berulang setiap bulan.</div>'}
  </section>`;
}

function taxView() {
  const list = S.expenses.filter(e => e.tax && e.date.startsWith(String(taxYear)));
  const rows = RELIEFS.map(r => ({ ...r, used: sum(list.filter(e => e.tax === r.id)) }));
  const used = rows.filter(r => r.used > 0);
  return `
  <section class="card"><h2>Tahun taksiran
    <span class="btns"><button class="btn sm ghost" data-action="prev-year">‹</button><b>${taxYear}</b><button class="btn sm ghost" data-action="next-year">›</button></span></h2>
    <div class="split"><span>Resit: ${list.length}</span><span>Dituntut ${rm(sum(list))}</span></div>
    <div class="btns" style="margin-top:10px"><button class="btn sm" data-action="export-csv">Eksport CSV untuk pemfailan</button></div>
  </section>
  <section class="card"><h2>Kategori pelepasan</h2>
    ${rows.map(r => {
      const over = r.used > r.limit;
      return `<div class="row"><div class="ico">${r.icon}</div><div class="grow"><div>${esc(r.name)}</div><small>${esc(r.hint)}</small>
        <div class="bar ${over ? 'over' : pct(r.used, r.limit) >= 80 ? 'warn' : ''}"><i style="width:${pct(r.used, r.limit)}%"></i></div></div>
        <div class="amt" style="text-align:right">${rm(r.used)}<small style="display:block;font-weight:400;color:var(--mute)">/ ${rm(r.limit)}</small></div></div>`;
    }).join('')}
    <p class="note">Had yang dipaparkan ialah nilai terkini yang diterbitkan LHDN; sahkan had YA${taxYear} di hasil.gov.my sebelum memfail. Jumlah melebihi had tidak boleh ditolak.</p>
  </section>
  ${used.length ? `<section class="card"><h2>Resit</h2>${used.map(r => `<div class="note" style="margin:10px 0 2px"><b>${esc(r.name)}</b></div>${list.filter(e => e.tax === r.id).sort((a, b) => a.date.localeCompare(b.date)).map(e => expenseRow(e, false)).join('')}`).join('')}</section>` : ''}`;
}

// ---------- Sheets ----------
const sheet = $('#sheet');
const openSheet = html => { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); };
const closeSheet = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
const val = id => $('#' + id).value;
const num = id => Math.round((parseFloat(val(id)) || 0) * 100) / 100;

let pendingReceipt = null, pendingUrl = null, removeReceipt = false;
async function expenseSheet(id) {
  const e = S.expenses.find(x => x.id === id) || { date: isoDate(new Date()).slice(0, 7) === month ? isoDate(new Date()) : month + '-01', cat: 'food', amount: '', note: '', tax: '' };
  pendingReceipt = null; removeReceipt = false;
  if (pendingUrl) { URL.revokeObjectURL(pendingUrl); pendingUrl = null; }
  if (id && e.hasReceipt) { const b = await getReceipt(id); if (b) pendingUrl = URL.createObjectURL(b); }
  openSheet(`
    <h3>${id ? 'Edit belanja' : 'Tambah belanja'}</h3>
    <label>Jumlah (RM)</label><input id="f_amount" class="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${esc(e.amount)}">
    <label>Kategori</label><div class="chips" id="f_cats">${CATS.map(c => `<button type="button" class="chip ${c.id === e.cat ? 'on' : ''}" data-cat="${c.id}">${c.icon} ${c.name}</button>`).join('')}</div>
    <label>Tarikh</label><input id="f_date" type="date" value="${e.date}">
    <label>Catatan</label><input id="f_note" type="text" placeholder="cth. Farmasi" value="${esc(e.note)}">
    <label>Pelepasan cukai LHDN (pilihan)</label>
    <select id="f_tax"><option value="">Bukan untuk pelepasan cukai</option>${RELIEFS.map(r => `<option value="${r.id}" ${r.id === e.tax ? 'selected' : ''}>${r.name} (had ${rm(r.limit)})</option>`).join('')}</select>
    <label>Gambar resit</label><input id="f_file" type="file" accept="image/*">
    <img id="f_thumb" class="thumb" alt="Resit" ${pendingUrl ? `src="${pendingUrl}"` : 'hidden'}>
    <div class="btns" style="margin-top:16px">
      <button class="btn" data-action="save-expense" data-id="${id || ''}" style="flex:1">Simpan</button>
      ${id ? '<button class="btn danger" data-action="delete-expense" data-id="' + id + '">Padam</button>' : ''}
      <button class="btn ghost" data-action="close">Batal</button></div>`);
  $('#f_cats').dataset.cat = e.cat;
  $('#f_cats').addEventListener('click', ev => {
    const b = ev.target.closest('[data-cat]'); if (!b) return;
    $('#f_cats').dataset.cat = b.dataset.cat;
    $('#f_cats').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
  });
  $('#f_file').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try { pendingReceipt = await compress(f); } catch { toast('Gambar tidak dapat dibaca'); return; }
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    pendingUrl = URL.createObjectURL(pendingReceipt); $('#f_thumb').src = pendingUrl; $('#f_thumb').hidden = false;
  });
  if (!id) setTimeout(() => $('#f_amount').focus(), 50);
}

async function saveExpense(id) {
  const amount = num('f_amount');
  if (!(amount > 0)) { toast('Masukkan jumlah'); return; }
  const prev = S.expenses.find(x => x.id === id);
  const e = prev || { id: uid() };
  Object.assign(e, { amount, cat: $('#f_cats').dataset.cat, date: val('f_date') || isoDate(new Date()), note: val('f_note').trim(), tax: val('f_tax') });
  if (pendingReceipt) { await putReceipt(e.id, pendingReceipt); e.hasReceipt = true; }
  if (e.tax && !e.hasReceipt) toast('Disimpan – jangan lupa lampirkan resit');
  if (!prev) S.expenses.push(e);
  save(); closeSheet(); if (!(e.tax && !e.hasReceipt)) toast('Disimpan');
  const ym = e.date.slice(0, 7); if (tab !== 'tax' && ym !== month) month = ym;
  render();
}

function salarySheet(id) {
  const s = S.salaries.find(x => x.id === id) || { amount: '', note: '' };
  openSheet(`<h3>${id ? 'Edit' : 'Catat'} gaji – ${monthName(month)}</h3>
    <label>Jumlah (RM)</label><input id="f_amount" class="amount" type="number" inputmode="decimal" step="0.01" value="${esc(s.amount)}">
    <label>Catatan</label><input id="f_note" type="text" placeholder="Gaji, bonus, pendapatan sampingan…" value="${esc(s.note)}">
    <div class="btns" style="margin-top:16px"><button class="btn" data-action="save-salary" data-id="${id || ''}" style="flex:1">Simpan</button>
    ${id ? `<button class="btn danger" data-action="delete-salary" data-id="${id}">Padam</button>` : ''}<button class="btn ghost" data-action="close">Batal</button></div>`);
}

function billSheet(id) {
  const b = S.bills.find(x => x.id === id) || { name: '', amount: '', day: '', icon: '🏠' };
  openSheet(`<h3>${id ? 'Edit' : 'Tambah'} komitmen</h3>
    <label>Nama</label><input id="f_name" type="text" placeholder="Sewa, pinjaman kereta, bil telefon…" value="${esc(b.name)}">
    <label>Jumlah sebulan (RM)</label><input id="f_amount" class="amount" type="number" inputmode="decimal" step="0.01" value="${esc(b.amount)}">
    <label>Hari bayar setiap bulan (pilihan)</label><input id="f_day" type="number" inputmode="numeric" min="1" max="31" value="${esc(b.day)}">
    <label>Ikon</label><div class="chips" id="f_icons" data-icon="${b.icon}">${BILL_ICONS.map(i => `<button type="button" class="chip ${i === b.icon ? 'on' : ''}" data-icon="${i}">${i}</button>`).join('')}</div>
    <div class="btns" style="margin-top:16px"><button class="btn" data-action="save-bill" data-id="${id || ''}" style="flex:1">Simpan</button>
    ${id ? `<button class="btn danger" data-action="delete-bill" data-id="${id}">Padam</button>` : ''}<button class="btn ghost" data-action="close">Batal</button></div>`);
  $('#f_icons').addEventListener('click', ev => { const c = ev.target.closest('[data-icon]'); if (!c) return; $('#f_icons').dataset.icon = c.dataset.icon; $('#f_icons').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c)); });
}

function budgetSheet() {
  openSheet(`<h3>Bajet bulanan setiap kategori</h3>
    ${CATS.map(c => `<label>${c.icon} ${c.name}</label><input class="f_budget" data-cat="${c.id}" type="number" inputmode="decimal" min="0" step="1" placeholder="Tiada bajet" value="${S.budgets[c.id] || ''}">`).join('')}
    <div class="btns" style="margin-top:16px"><button class="btn" data-action="save-budgets" style="flex:1">Simpan</button><button class="btn ghost" data-action="close">Batal</button></div>`);
}

// ---------- Export / import ----------
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportCsv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const list = S.expenses.filter(e => e.tax && e.date.startsWith(String(taxYear))).sort((a, b) => a.date.localeCompare(b.date));
  const lines = [['Tarikh', 'Kategori pelepasan', 'Jumlah (RM)', 'Keterangan', 'Resit dilampirkan'].map(q).join(',')]
    .concat(list.map(e => [e.date, reliefOf(e.tax)?.name, e.amount.toFixed(2), e.note, e.hasReceipt ? 'Ya' : 'Tidak'].map(q).join(',')));
  RELIEFS.forEach(r => { const t = sum(list.filter(e => e.tax === r.id)); if (t) lines.push(['', 'JUMLAH ' + r.name, t.toFixed(2), 'Had ' + r.limit, ''].map(q).join(',')); });
  download(`tax-relief-${taxYear}.csv`, lines.join('\n'), 'text/csv'); toast('CSV dimuat turun');
}
async function backup() {
  const receipts = {};
  for (const e of S.expenses) if (e.hasReceipt) { const b = await getReceipt(e.id); if (b) receipts[e.id] = await blobToDataURL(b); }
  download(`duitku-backup-${isoDate(new Date())}.json`, JSON.stringify({ v: 1, data: S, receipts }), 'application/json'); toast('Sandaran dimuat turun');
}
async function restore(file) {
  try {
    const j = JSON.parse(await file.text());
    if (!j.data || !Array.isArray(j.data.expenses)) throw new Error();
    if (!confirm('Ganti semua data semasa dengan sandaran ini?')) return;
    S = Object.assign(blank(), j.data); save();
    for (const [id, url] of Object.entries(j.receipts || {})) await putReceipt(id, await (await fetch(url)).blob());
    toast('Sandaran dipulihkan'); render();
  } catch { toast('Fail itu bukan sandaran yang sah'); }
}

// ---------- Events ----------
const shiftMonth = d => { const dt = new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 + d, 1); month = isoDate(dt).slice(0, 7); render(); };
const A = {
  'prev-month': () => (tab === 'tax' ? (taxYear--, render()) : shiftMonth(-1)),
  'next-month': () => (tab === 'tax' ? (taxYear++, render()) : shiftMonth(1)),
  'prev-year': () => { taxYear--; render(); }, 'next-year': () => { taxYear++; render(); },
  'add-expense': () => expenseSheet(), 'edit-expense': id => expenseSheet(id),
  'save-expense': id => saveExpense(id),
  'delete-expense': async id => { if (!confirm('Padam belanja ini?')) return; S.expenses = S.expenses.filter(e => e.id !== id); await delReceipt(id); save(); closeSheet(); render(); },
  'add-salary': () => salarySheet(), 'edit-salary': id => salarySheet(id),
  'save-salary': id => {
    const amount = num('f_amount'); if (!(amount > 0)) return toast('Masukkan jumlah');
    const s = S.salaries.find(x => x.id === id) || (S.salaries.push({ id: uid(), month }), S.salaries[S.salaries.length - 1]);
    s.amount = amount; s.note = val('f_note').trim(); save(); closeSheet(); render(); toast('Disimpan');
  },
  'delete-salary': id => { S.salaries = S.salaries.filter(s => s.id !== id); save(); closeSheet(); render(); },
  'add-bill': () => billSheet(), 'edit-bill': id => billSheet(id),
  'save-bill': id => {
    const name = val('f_name').trim(), amount = num('f_amount');
    if (!name || !(amount > 0)) return toast('Masukkan nama dan jumlah');
    const b = S.bills.find(x => x.id === id) || (S.bills.push({ id: uid() }), S.bills[S.bills.length - 1]);
    Object.assign(b, { name, amount, day: parseInt(val('f_day')) || '', icon: $('#f_icons').dataset.icon }); save(); closeSheet(); render(); toast('Disimpan');
  },
  'delete-bill': id => { if (!confirm('Padam komitmen ini?')) return; S.bills = S.bills.filter(b => b.id !== id); save(); closeSheet(); render(); },
  'toggle-paid': id => { const p = (S.paid[month] = S.paid[month] || {}); p[id] = !p[id]; save(); render(); },
  'edit-budgets': () => budgetSheet(),
  'save-budgets': () => { S.budgets = {}; document.querySelectorAll('.f_budget').forEach(i => { const v = parseFloat(i.value); if (v > 0) S.budgets[i.dataset.cat] = v; }); save(); closeSheet(); render(); toast('Bajet disimpan'); },
  'export-csv': exportCsv, backup, restore: () => $('#restoreFile').click(), close: closeSheet,
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); scrollTo(0, 0); return; }
  const a = e.target.closest('[data-action]'); if (a && A[a.dataset.action]) { e.stopPropagation(); A[a.dataset.action](a.dataset.id || undefined); }
});
document.addEventListener('change', e => { if (e.target.id === 'restoreFile' && e.target.files[0]) restore(e.target.files[0]); });

render();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
