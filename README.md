# CabinShop

Mobile-first sales management PWA built with standalone HTML, CSS and JavaScript.

## Deploy
Deploy this repository as a static site on Vercel (Framework Preset: Other, no build command). Keep index.html, cabinshop.css, manifest.webmanifest, sw.js and icons/ together at the root.

## PWA
Open via HTTPS and install on the home screen. The manifest includes regular and maskable icons. Safari uses apple-touch-icon.png. The service worker caches the application shell for offline use; transaction records remain in the browser's existing localStorage key. Google Sheets is not connected yet.

## Design
CabinShop pink #D86A8D and purple #8E5B9E, sampled from the supplied logo. Floating controls and spring-like motion inspired by the MIT-licensed MaterialGlass Android exploration (https://github.com/Rahkeen/MaterialGlass), implemented independently with web CSS and JavaScript. Glass uses translucent surfaces, blur and highlights; it does not reproduce the Android AGSL shader.
