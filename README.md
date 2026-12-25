# CabinShop v4
Mobile-first PWA based on the latest CabinShop repository, with existing Material 3 / Liquid Glass UI, PWA icons, invoice PNG/PDF and product categories preserved.

## Deploy
Upload all files and folders in this archive to the same repository root, replacing matching files. Vercel framework preset Other (no build), Node serverless API. **Read `setup/SETUP.md` before deploying.** Google Sheets integration requires one-time Apps Script deployment and private Vercel environment variables. No secret or original shop data is bundled. Cloud mode has login and only uses confirmed server saves; source records remain in the private Google Sheet. The original Excel remains unmodified.

## V4
- Six horizontally swipeable dashboard widgets: sales & gross profit trend, category revenue, brand revenue, bestselling items, low stock, gross margin.
- Merchandise revenue excludes shipping, subtracts actual discount, and uses recorded final prices. Gross profit subtracts recorded cost, not current master price. Invoices use the full billed amount including shipping.
- Categories, brand, reseller price tiers and event promos remain configurable. Empty reseller prices explicitly fall back to retail until configured; historic price/cost snapshots are immutable against later price changes.
- Imported historical rows are not fake original invoices, and unknown payments are excluded from known receivables.
- No channel master or chart.
- No local file scanning, no third-party scripts, no secrets in client. Private sheet remains private; API uses HttpOnly session, origin check and HMAC authentication to Apps Script. Use a strong random password; inline event handlers are retained for compatibility, so this is not a claim of a completed penetration test.
- Service worker updated and does not cache API requests.

## Notes
Do not delete existing browser website storage or merge it automatically into the new sheet. Export any real old local sales before deployment for separate reconciliation. UI and liquid glass implementation follow the latest repository; iOS Safari still does not run SVG backdrop refraction.
