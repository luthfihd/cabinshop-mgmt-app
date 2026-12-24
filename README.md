# CabinShop v3

Mobile-first sales management PWA with vanilla HTML, CSS and JavaScript.

## Deploy
Upload all files/folders from this archive into the repository root, replacing existing files with the same names. Vercel static deployment (Framework preset: Other; no build) remains unchanged. Existing sales data still uses the original `ruangjual-v1` browser localStorage key.

## Changes
- Text-free shopping bag emblem, regular/maskable PWA icons, Apple Touch Icon and favicon.
- Floating toolbar, active lens and action menu integrate the supplied [Liquid Glass LHD](https://github.com/luthfihd/liquid-glass-lhd) CSS and JavaScript. Auto mode adapts to browser-exposed reduced transparency and contrast. Clear/Tinted/Solid are optional manual overrides in Settings. Safari receives the CSS material; SVG backdrop refraction is Chromium-only. iOS native Liquid Glass Clear/Tinted setting is not exposed to webpages.
- Product categories: Parfum, Baju, Bulu Mata, Kuku Palsu, Tas, Lainnya. Existing uncategorized products display as Lainnya.
- Download invoices as PNG or paginated image-based A4 PDF, generated locally without internet. Data comes from the transaction snapshot. Existing WhatsApp/payment functions remain.
- Updated service worker caches the new assets. Google Sheets is not connected yet.

## Notes
After deployment reload the site with internet access. If the home screen still shows an older icon, back up records first and refresh or reinstall the home-screen shortcut without clearing website storage.
