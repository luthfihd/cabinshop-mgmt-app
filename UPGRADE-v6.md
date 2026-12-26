# CabinShop v6 — UI and four price categories
Update for the existing v5 Google Sheets deployment. This patch changes only the files listed in ZIP; no new database, secrets, password, API URL, or Vercel variables are required.

## Step 1 — migrate Apps Script once
1. Close the PWA on all devices; do not edit the Sheet during migration.
2. Spreadsheet > Extensions > Apps Script. Replace all code in `Code.gs` with file `setup/Code.gs` from this patch. Save. Do not change Script Properties.
3. In the function dropdown select **initializeCabinShopV6**, click Run. The owner has confirmed all 68 imported historical sale records are fully paid. This one-time migration verifies the number is exactly 68, creates a backup tab, consolidates the four price tiers, drops the reseller contact list, and sets paid amounts equal to transaction totals for imported historical records only. Product master values, old transaction snapshots (except paid), stock quantities, revenue, and gross profit are not recomputed.
4. Expect `MIGRASI V6 BERHASIL ... LUNAS historis: 68 ... backup ...`. If it reports conflicting old reseller prices, stop and decide which price should be kept; the script refuses to guess. If the count differs, it stops before writing. Do not delete the backup.
5. Deploy > Manage deployments > edit existing deployment > New version > Deploy. Same URL /exec, same HMAC secret.
6. Upload patch files to the same repo path (replace existing). Vercel redeploys from production branch. No changes are needed to `api/sync.js`, Liquid Glass, invoice export, or Vercel environment variables.
7. After Ready, open online and reload PWA. Verify four categories and 68 LUNAS status. Test edits only for real prices/stock, and validate both directions.
If already v6 but historical rows weren't marked paid, run `markHistoricalPaid` explicitly; idempotent and only works if there are exactly 68 imported historical rows.

## Four price categories and event promos
H: Harga jual (Normal); U: Harga: Reseller; V: Harga: Promo; W: Harga: Promo Reseller. Do not rename/add/delete/reorder these headers. Normal = former Retail; reseller prices with any previous custom names merge into Reseller; existing explicit Promo and Promo Reseller are preserved. If two configured prices map to the same new tier and differ, migration stops and no price is discarded.
Unconfigured prices remain blank and fall back to Normal until set (an explicitly set zero is zero, not blank).
The former reseller contact directory is removed from current database but remains in backup. Reseller as a price category remains. Old transaction tier labels are retained exactly, independent of the current four categories. Event promos remain supported with a specific category or Semua (scope, not a price category). The actual final price remains in the transaction snapshot.
Do not edit/hapus rows of type transaksi or konfigurasi. Directly modify master products or promo rows only. Avoid simultaneous manual Sheet edit and PWA save (Sheets editor isn't locked by Apps Script). Manual refresh and auto-refresh (~60 seconds while idle) continue.

## UI
- Original system font, lowercase cabin/shop with #d86b8d and #8f5b9f, circular logo and favicon.
- Standard 192/512 icon has round transparent alpha. iOS/OS determines installed PWA icon mask; existing Apple Touch and maskable icons retained for platform compatibility.
- Dashboard 2 KPI cards, no reseller count/directory; quick menu contains transaction/product/promo only.
- Numbered transaction history (renumbers with filtering), LUNAS status; no generated fake historical invoice.
- Sheets status and refresh in Lainnya, top-right logout with confirmation.
- Circular branded spinner on save/load/manual refresh, no intrusive spinner on background refresh; accessible status text.
- Search input height 50%. No changes to glass engine or invoice files.

## Verification
Logic tested locally against current database (88 products/68 imported sale records). Migration includes a backup, rejects price conflicts and count mismatch, preserves exact historical record fields except paid, keeps revenue and gross profit intact. Rendered HTML and JS syntax checked. Not deployed or tested on physical iPhone in this environment.
