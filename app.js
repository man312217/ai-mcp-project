'use strict';
/* Duitku – simple money tracker. All data stays on this device (localStorage + IndexedDB). */

// ---------- Config ----------
// LHDN relief categories. Limits follow the latest published YA (2025) values – please double-check
// against the official YA2026 guide on hasil.gov.my and edit here if they change.
const TAX_YEAR_DEFAULT = new Date().getFullYear();
const RELIEFS = [
  { id: 'lifestyle', name: 'Lifestyle', hint: 'Books, phone/PC/tablet, internet, skill courses', limit: 2500, icon: '📱' },
  { id: 'sports', name: 'Sports', hint: 'Sports equipment, gym, sports facility fees', limit: 1000, icon: '🏸' },
  { id: 'medical', name: 'Medical', hint: 'Serious illness, fertility, dental (examination/treatment)', limit: 10000, icon: '🩺' },
  { id: 'checkup', name: 'Health checkup / vaccine', hint: 'Medical exam, vaccination, mental health', limit: 1000, icon: '💉' },
  { id: 'parents', name: 'Parents medical', hint: 'Medical, special needs & carer for parents', limit: 8000, icon: '👵' },
  { id: 'education', name: 'Education (self)', hint: 'Course fees: law, accounting, tech, etc.', limit: 7000, icon: '🎓' },
  { id: 'childcare', name: 'Childcare', hint: 'Nursery / kindergarten (child ≤ 6)', limit: 3000, icon: '🧸' },
  { id: 'breastfeeding', name: 'Breastfeeding equipment', hint: 'Once every 2 years', limit: 1000, icon: '🍼' },
  { id: 'sspn', name: 'SSPN savings', hint: 'Net deposit in SSPN', limit: 8000, icon: '🏦' },
  { id: 'lifeins', name: 'Life insurance / takaful', hint: 'Premium (EPF is claimed separately)', limit: 3000, icon: '🛡️' },
  { id: 'medins', name: 'Education & medical insurance', hint: 'Premium', limit: 4000, icon: '🏥' },
  { id: 'prs', name: 'PRS / annuity', hint: 'Private Retirement Scheme', limit: 3000, icon: '🌴' },
  { id: 'socso', name: 'SOCSO / EIS', hint: 'Contributions', limit: 350, icon: '👷' },
  { id: 'ev', name: 'EV charging', hint: 'Charging facility, installation, rental', limit: 2500, icon: '🔌' },
];
const CATS = [
  { id: 'food', name: 'Food', icon: '🍜' }, { id: 'groceries', name: 'Groceries', icon: '🛒' },
  { id: 'transport', name: 'Transport', icon: '⛽' }, { id: 'shopping', name: 'Shopping', icon: '🛍️' },
  { id: 'health', name: 'Health', icon: '💊' }, { id: 'fun', name: 'Fun', icon: '🎮' },
  { id: 'education', name: 'Education', icon: '📚' }, { id: 'family', name: 'Family', icon: '👨‍👩‍👧' },
  { id: 'other', name: 'Other', icon: '📦' },
];
const BILL_ICONS = ['🏠', '🚗', '📱', '💡', '🌐', '🛡️', '💳', '🎓', '📺', '📦'];

// ---------- Helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rm = n => 'RM ' + (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const catOf = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];
const reliefOf = id => RELIEFS.find(r => r.id === id);
const sum = a => a.reduce((t, x) => t + (Number(x.amount) || 0), 0);
const monthName = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' });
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
  $('#monthLabel').textContent = tab === 'tax' ? 'Tax relief ' + taxYear : monthName(month);
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('.fab').hidden = false;
  view.innerHTML = { home: homeView, expenses: expensesView, bills: billsView, tax: taxView }[tab]();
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
      <div class="grow">${esc(s.note || 'Salary')}</div><div class="amt">${rm(s.amount)}</div></div>`).join('');
  return `
  <section class="card hero ${left < 0 ? 'neg' : ''}">
    <div class="label">Left this month</div>
    <div class="big">${rm(left)}</div>
    <div class="stats">
      <div>Salary<b>${rm(sal)}</b></div><div>Commitments<b>${rm(bills)}</b></div><div>Spent<b>${rm(spent)}</b></div>
    </div>
  </section>
  <section class="card"><h2>Salary <button class="btn sm" data-action="add-salary">+ Log</button></h2>
    ${salRows || '<div class="empty">No salary logged for this month yet.</div>'}
  </section>
  <section class="card"><h2>Budget <button class="btn sm ghost" data-action="edit-budgets">Set</button></h2>
    ${budgeted.length ? `<div class="split"><span>Spent ${rm(budgetSpent)}</span><span>of ${rm(totalBudget)}</span></div>` : ''}
    ${budgeted.map(c => {
      const p = pct(c.spent, c.budget), cls = c.spent > c.budget ? 'over' : p >= 80 ? 'warn' : '';
      return `<div class="row"><div class="ico">${c.icon}</div><div class="grow"><div>${c.name}</div>
        <div class="bar ${cls}"><i style="width:${p}%"></i></div></div>
        <div class="amt" style="text-align:right">${rm(c.budget - c.spent)}<small style="display:block;font-weight:400;color:var(--mute)">${c.spent > c.budget ? 'over' : 'left'}</small></div></div>`;
    }).join('') || '<div class="empty">Set a monthly budget per category to see how much you have left.</div>'}
  </section>
  <section class="card"><h2>Backup</h2>
    <div class="btns"><button class="btn ghost sm" data-action="backup">Export backup</button>
    <button class="btn ghost sm" data-action="restore">Import backup</button></div>
    <input type="file" id="restoreFile" accept="application/json" hidden>
    <p class="note">Data is stored only on this phone. Export a backup now and then.</p>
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
  <section class="card"><h2>Total spent <span>${rm(sum(list))}</span></h2>
    ${byCat.map(c => `<div class="row"><div class="ico">${c.icon}</div><div class="grow">${c.name}
      <div class="bar"><i style="width:${pct(c.t, sum(list))}%"></i></div></div><div class="amt">${rm(c.t)}</div></div>`).join('')
      || '<div class="empty">Nothing yet. Tap + to add your first expense.</div>'}
  </section>
  ${list.length ? `<section class="card"><h2>All expenses</h2>${list.map(e => expenseRow(e)).join('')}</section>` : ''}`;
}

function billsView() {
  const paid = S.paid[month] || {};
  const total = billsTotal(), paidAmt = sum(S.bills.filter(b => paid[b.id]));
  return `
  <section class="card"><h2>Monthly commitments <button class="btn sm" data-action="add-bill">+ Add</button></h2>
    <div class="split"><span>Paid ${rm(paidAmt)}</span><span>Total ${rm(total)}</span></div>
    <div class="bar"><i style="width:${pct(paidAmt, total)}%"></i></div>
    ${[...S.bills].sort((a, b) => (a.day || 0) - (b.day || 0)).map(b => `
      <div class="row"><button class="chk ${paid[b.id] ? 'on' : ''}" data-action="toggle-paid" data-id="${b.id}" aria-label="Mark paid">${paid[b.id] ? '✓' : ''}</button>
        <div class="grow" data-action="edit-bill" data-id="${b.id}"><div>${b.icon || '📌'} ${esc(b.name)}</div><small>${b.day ? 'Due on the ' + b.day + 'th' : 'No due date'}</small></div>
        <div class="amt">${rm(b.amount)}</div></div>`).join('')
      || '<div class="empty">Add rent, car loan, phone bill, etc. They repeat every month.</div>'}
  </section>`;
}

function taxView() {
  const list = S.expenses.filter(e => e.tax && e.date.startsWith(String(taxYear)));
  const rows = RELIEFS.map(r => ({ ...r, used: sum(list.filter(e => e.tax === r.id)) }));
  const used = rows.filter(r => r.used > 0);
  return `
  <section class="card"><h2>Year of assessment
    <span class="btns"><button class="btn sm ghost" data-action="prev-year">‹</button><b>${taxYear}</b><button class="btn sm ghost" data-action="next-year">›</button></span></h2>
    <div class="split"><span>Receipts: ${list.length}</span><span>Claimed ${rm(sum(list))}</span></div>
    <div class="btns" style="margin-top:10px"><button class="btn sm" data-action="export-csv">Export CSV for filing</button></div>
  </section>
  <section class="card"><h2>Relief categories</h2>
    ${rows.map(r => {
      const over = r.used > r.limit;
      return `<div class="row"><div class="ico">${r.icon}</div><div class="grow"><div>${esc(r.name)}</div><small>${esc(r.hint)}</small>
        <div class="bar ${over ? 'over' : pct(r.used, r.limit) >= 80 ? 'warn' : ''}"><i style="width:${pct(r.used, r.limit)}%"></i></div></div>
        <div class="amt" style="text-align:right">${rm(r.used)}<small style="display:block;font-weight:400;color:var(--mute)">/ ${rm(r.limit)}</small></div></div>`;
    }).join('')}
    <p class="note">Limits shown are the latest published LHDN values; confirm the YA${taxYear} limits on hasil.gov.my before filing. Amounts above a limit are not deductible.</p>
  </section>
  ${used.length ? `<section class="card"><h2>Receipts</h2>${used.map(r => `<div class="note" style="margin:10px 0 2px"><b>${esc(r.name)}</b></div>${list.filter(e => e.tax === r.id).sort((a, b) => a.date.localeCompare(b.date)).map(e => expenseRow(e, false)).join('')}`).join('')}</section>` : ''}`;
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
    <h3>${id ? 'Edit expense' : 'Add expense'}</h3>
    <label>Amount (RM)</label><input id="f_amount" class="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${esc(e.amount)}">
    <label>Category</label><div class="chips" id="f_cats">${CATS.map(c => `<button type="button" class="chip ${c.id === e.cat ? 'on' : ''}" data-cat="${c.id}">${c.icon} ${c.name}</button>`).join('')}</div>
    <label>Date</label><input id="f_date" type="date" value="${e.date}">
    <label>Note</label><input id="f_note" type="text" placeholder="e.g. Pharmacy" value="${esc(e.note)}">
    <label>LHDN tax relief (optional)</label>
    <select id="f_tax"><option value="">Not for tax relief</option>${RELIEFS.map(r => `<option value="${r.id}" ${r.id === e.tax ? 'selected' : ''}>${r.name} (max ${rm(r.limit)})</option>`).join('')}</select>
    <label>Receipt photo</label><input id="f_file" type="file" accept="image/*">
    <img id="f_thumb" class="thumb" alt="Receipt" ${pendingUrl ? `src="${pendingUrl}"` : 'hidden'}>
    <div class="btns" style="margin-top:16px">
      <button class="btn" data-action="save-expense" data-id="${id || ''}" style="flex:1">Save</button>
      ${id ? '<button class="btn danger" data-action="delete-expense" data-id="' + id + '">Delete</button>' : ''}
      <button class="btn ghost" data-action="close">Cancel</button></div>`);
  $('#f_cats').dataset.cat = e.cat;
  $('#f_cats').addEventListener('click', ev => {
    const b = ev.target.closest('[data-cat]'); if (!b) return;
    $('#f_cats').dataset.cat = b.dataset.cat;
    $('#f_cats').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
  });
  $('#f_file').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try { pendingReceipt = await compress(f); } catch { toast('Could not read that image'); return; }
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    pendingUrl = URL.createObjectURL(pendingReceipt); $('#f_thumb').src = pendingUrl; $('#f_thumb').hidden = false;
  });
  if (!id) setTimeout(() => $('#f_amount').focus(), 50);
}

async function saveExpense(id) {
  const amount = num('f_amount');
  if (!(amount > 0)) { toast('Enter an amount'); return; }
  const prev = S.expenses.find(x => x.id === id);
  const e = prev || { id: uid() };
  Object.assign(e, { amount, cat: $('#f_cats').dataset.cat, date: val('f_date') || isoDate(new Date()), note: val('f_note').trim(), tax: val('f_tax') });
  if (pendingReceipt) { await putReceipt(e.id, pendingReceipt); e.hasReceipt = true; }
  if (e.tax && !e.hasReceipt) toast('Saved – remember to attach the receipt');
  if (!prev) S.expenses.push(e);
  save(); closeSheet(); if (!(e.tax && !e.hasReceipt)) toast('Saved');
  const ym = e.date.slice(0, 7); if (tab !== 'tax' && ym !== month) month = ym;
  render();
}

function salarySheet(id) {
  const s = S.salaries.find(x => x.id === id) || { amount: '', note: '' };
  openSheet(`<h3>${id ? 'Edit' : 'Log'} salary – ${monthName(month)}</h3>
    <label>Amount (RM)</label><input id="f_amount" class="amount" type="number" inputmode="decimal" step="0.01" value="${esc(s.amount)}">
    <label>Note</label><input id="f_note" type="text" placeholder="Salary, bonus, side income…" value="${esc(s.note)}">
    <div class="btns" style="margin-top:16px"><button class="btn" data-action="save-salary" data-id="${id || ''}" style="flex:1">Save</button>
    ${id ? `<button class="btn danger" data-action="delete-salary" data-id="${id}">Delete</button>` : ''}<button class="btn ghost" data-action="close">Cancel</button></div>`);
}

function billSheet(id) {
  const b = S.bills.find(x => x.id === id) || { name: '', amount: '', day: '', icon: '🏠' };
  openSheet(`<h3>${id ? 'Edit' : 'Add'} commitment</h3>
    <label>Name</label><input id="f_name" type="text" placeholder="Rent, car loan, phone bill…" value="${esc(b.name)}">
    <label>Amount per month (RM)</label><input id="f_amount" class="amount" type="number" inputmode="decimal" step="0.01" value="${esc(b.amount)}">
    <label>Due day of month (optional)</label><input id="f_day" type="number" inputmode="numeric" min="1" max="31" value="${esc(b.day)}">
    <label>Icon</label><div class="chips" id="f_icons" data-icon="${b.icon}">${BILL_ICONS.map(i => `<button type="button" class="chip ${i === b.icon ? 'on' : ''}" data-icon="${i}">${i}</button>`).join('')}</div>
    <div class="btns" style="margin-top:16px"><button class="btn" data-action="save-bill" data-id="${id || ''}" style="flex:1">Save</button>
    ${id ? `<button class="btn danger" data-action="delete-bill" data-id="${id}">Delete</button>` : ''}<button class="btn ghost" data-action="close">Cancel</button></div>`);
  $('#f_icons').addEventListener('click', ev => { const c = ev.target.closest('[data-icon]'); if (!c) return; $('#f_icons').dataset.icon = c.dataset.icon; $('#f_icons').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c)); });
}

function budgetSheet() {
  openSheet(`<h3>Monthly budget per category</h3>
    ${CATS.map(c => `<label>${c.icon} ${c.name}</label><input class="f_budget" data-cat="${c.id}" type="number" inputmode="decimal" min="0" step="1" placeholder="No budget" value="${S.budgets[c.id] || ''}">`).join('')}
    <div class="btns" style="margin-top:16px"><button class="btn" data-action="save-budgets" style="flex:1">Save</button><button class="btn ghost" data-action="close">Cancel</button></div>`);
}

// ---------- Export / import ----------
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportCsv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const list = S.expenses.filter(e => e.tax && e.date.startsWith(String(taxYear))).sort((a, b) => a.date.localeCompare(b.date));
  const lines = [['Date', 'Relief category', 'Amount (RM)', 'Description', 'Receipt attached'].map(q).join(',')]
    .concat(list.map(e => [e.date, reliefOf(e.tax)?.name, e.amount.toFixed(2), e.note, e.hasReceipt ? 'Yes' : 'No'].map(q).join(',')));
  RELIEFS.forEach(r => { const t = sum(list.filter(e => e.tax === r.id)); if (t) lines.push(['', 'TOTAL ' + r.name, t.toFixed(2), 'Limit ' + r.limit, ''].map(q).join(',')); });
  download(`tax-relief-${taxYear}.csv`, lines.join('\n'), 'text/csv'); toast('CSV downloaded');
}
async function backup() {
  const receipts = {};
  for (const e of S.expenses) if (e.hasReceipt) { const b = await getReceipt(e.id); if (b) receipts[e.id] = await blobToDataURL(b); }
  download(`duitku-backup-${isoDate(new Date())}.json`, JSON.stringify({ v: 1, data: S, receipts }), 'application/json'); toast('Backup downloaded');
}
async function restore(file) {
  try {
    const j = JSON.parse(await file.text());
    if (!j.data || !Array.isArray(j.data.expenses)) throw new Error();
    if (!confirm('Replace all current data with this backup?')) return;
    S = Object.assign(blank(), j.data); save();
    for (const [id, url] of Object.entries(j.receipts || {})) await putReceipt(id, await (await fetch(url)).blob());
    toast('Backup restored'); render();
  } catch { toast('That file is not a valid backup'); }
}

// ---------- Events ----------
const shiftMonth = d => { const dt = new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 + d, 1); month = isoDate(dt).slice(0, 7); render(); };
const A = {
  'prev-month': () => (tab === 'tax' ? (taxYear--, render()) : shiftMonth(-1)),
  'next-month': () => (tab === 'tax' ? (taxYear++, render()) : shiftMonth(1)),
  'prev-year': () => { taxYear--; render(); }, 'next-year': () => { taxYear++; render(); },
  'add-expense': () => expenseSheet(), 'edit-expense': id => expenseSheet(id),
  'save-expense': id => saveExpense(id),
  'delete-expense': async id => { if (!confirm('Delete this expense?')) return; S.expenses = S.expenses.filter(e => e.id !== id); await delReceipt(id); save(); closeSheet(); render(); },
  'add-salary': () => salarySheet(), 'edit-salary': id => salarySheet(id),
  'save-salary': id => {
    const amount = num('f_amount'); if (!(amount > 0)) return toast('Enter an amount');
    const s = S.salaries.find(x => x.id === id) || (S.salaries.push({ id: uid(), month }), S.salaries[S.salaries.length - 1]);
    s.amount = amount; s.note = val('f_note').trim(); save(); closeSheet(); render(); toast('Saved');
  },
  'delete-salary': id => { S.salaries = S.salaries.filter(s => s.id !== id); save(); closeSheet(); render(); },
  'add-bill': () => billSheet(), 'edit-bill': id => billSheet(id),
  'save-bill': id => {
    const name = val('f_name').trim(), amount = num('f_amount');
    if (!name || !(amount > 0)) return toast('Enter a name and amount');
    const b = S.bills.find(x => x.id === id) || (S.bills.push({ id: uid() }), S.bills[S.bills.length - 1]);
    Object.assign(b, { name, amount, day: parseInt(val('f_day')) || '', icon: $('#f_icons').dataset.icon }); save(); closeSheet(); render(); toast('Saved');
  },
  'delete-bill': id => { if (!confirm('Delete this commitment?')) return; S.bills = S.bills.filter(b => b.id !== id); save(); closeSheet(); render(); },
  'toggle-paid': id => { const p = (S.paid[month] = S.paid[month] || {}); p[id] = !p[id]; save(); render(); },
  'edit-budgets': () => budgetSheet(),
  'save-budgets': () => { S.budgets = {}; document.querySelectorAll('.f_budget').forEach(i => { const v = parseFloat(i.value); if (v > 0) S.budgets[i.dataset.cat] = v; }); save(); closeSheet(); render(); toast('Budget saved'); },
  'export-csv': exportCsv, backup, restore: () => $('#restoreFile').click(), close: closeSheet,
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); scrollTo(0, 0); return; }
  const a = e.target.closest('[data-action]'); if (a && A[a.dataset.action]) { e.stopPropagation(); A[a.dataset.action](a.dataset.id || undefined); }
});
document.addEventListener('change', e => { if (e.target.id === 'restoreFile' && e.target.files[0]) restore(e.target.files[0]); });

render();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
