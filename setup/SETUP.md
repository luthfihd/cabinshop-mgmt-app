# CabinShop v4 — koneksi Google Sheets
File Excel asli tidak disentuh. Database Google Sheets baru telah dibuat terpisah. Jangan upload file database/ekspor penjualan ke GitHub; ZIP ini hanya berisi kode dan aset.

## 1. Google Apps Script (satu kali)
- Buka Google Sheet baru **CabinShop - Database PWA**, pilih Extensions > Apps Script.
- Salin isi `setup/Code.gs` ke editor. Simpan.
- Project Settings > Script Properties: buat `SHEET_ID` (ID dari URL sheet tersebut) dan `BRIDGE_SECRET` (acak, minimal 32 karakter; disarankan 64 hex). Simpan secara privat.
- Deploy > New deployment > Web app; Execute as **Me**, Who has access **Anyone**. Endpoint menerima POST bertanda tangan HMAC saja; jangan set sharing spreadsheet menjadi public. Salin URL deployment yang berakhir /exec. Otorisasi script akses spreadsheet. Tidak ada scope akses file perangkat lokal.
- Untuk merotasi kode deploy versi baru. Jangan tempel rahasia ke repo.

## 2. Vercel
- Upload isi ZIP ke root repo yang sama (Framework Other, tanpa build). Folder `api` adalah serverless function Node.js, bukan aset front-end.
- Vercel project > Settings > Environment Variables (Production):
  - CABINSHOP_GAS_URL: URL /exec.
  - CABINSHOP_BRIDGE_SECRET: sama persis dengan Script Properties.
  - CABINSHOP_SESSION_SECRET: rahasia acak berbeda (min 32 karakter).
  - CABINSHOP_PASSWORD: passphrase acak milik sendiri, min 20 karakter. Jangan gunakan password Google.
  - CABINSHOP_ORIGIN: https://cabinshop-mgmt-app.vercel.app (ganti bila domain production berbeda; tanpa slash akhir).
- Buat nilai acak via terminal lokal, misalnya `openssl rand -hex 32` (jalankan terpisah untuk tiap secret/password). Jangan kirim nilainya ke chat.
- Redeploy production setelah environment variables disimpan. Buka PWA online, login dengan CABINSHOP_PASSWORD. Cookie sesi HttpOnly/Secure/SameSite Strict berlaku 12 jam. API tidak di-cache oleh service worker.

## 3. Uji
- Cek dashboard semua waktu: 68 catatan, 90 pcs, Rp3.045.000 omzet, Rp1.296.000 laba kotor; 2 baris terpisah di Perlu Review.
- Coba ubah harga produk, cek catatan historis tetap sama. Buat satu transaksi nyata atau di spreadsheet/uji deployment terpisah (tidak di database produksi).
- Pastikan catatan muncul di Database, sheet Ringkasan berubah, lalu reload di perangkat lain.
- Data browser lama tidak otomatis digabung, supaya demo/duplikasi tidak masuk database. Jika ada transaksi asli yang tersimpan lokal, ekspor CSV dari versi lama sebelum deploy dan rekonsiliasi secara terpisah.
- Cloud mode memerlukan internet untuk penyimpanan. Bila gagal, aplikasi tidak mengklaim sukses; ada opsi unduh JSON perubahan belum sinkron dan muat ulang. Jangan edit kolom JSON atau baris Database langsung. Database adalah sumber kebenaran; update beberapa perangkat memakai versi optimistik dan lock. Apps Script memiliki kuota dan batas ukuran; fase ini cocok untuk operasional toko kecil.

## Akuntansi
Omzet = jumlah harga final × qty − diskon transaksi, tanpa ongkir; HPP = harga modal snapshot × qty; laba kotor = omzet − HPP; tagihan = omzet + ongkir. Ongkir dianggap titipan dan tidak dianggap pendapatan. Belum mengurangi biaya operasional. Reseller yang belum memiliki harga khusus memakai harga retail sementara; tidak ada tarif reseller fiktif. Historis adalah catatan baris sumber, bukan invoice asli; status pembayaran tidak diketahui, tidak dihitung sebagai piutang.
