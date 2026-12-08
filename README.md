# Duitku – Penjejak Duit (PWA)

Simple mobile-first money tracker: salary, monthly commitments, daily expenses by category,
budgets, and receipts sorted by LHDN tax relief category. Installable and works offline.

- Plain HTML/CSS/JS, no build step. Data stays on the device (localStorage + IndexedDB for receipt photos).
- Host the folder on any HTTPS static host (GitHub Pages, Netlify, Cloudflare Pages), open it on your phone,
  then "Add to Home screen" / "Install app".
- Tax relief limits live in `RELIEFS` at the top of `app.js` – verify against the official YA2026 guide (hasil.gov.my).
