# CabinShop v8 — upgrade dari v7

Patch ini memakai repo v7 yang sama, tanpa perubahan favicon, Home Screen icon, URL API, Script Properties, dan environment variables Vercel. ZIP tidak berisi data transaksi, password, URL GAS aktual, atau bridge secret.

## Urutan update
1. Tutup PWA di semua perangkat. Jangan mengedit Spreadsheet saat migrasi.
2. Buka **Google Sheets yang sudah digunakan → Extensions → Apps Script**. Salin seluruh isi `setup/Code.gs` v8, menggantikan kode lama, lalu Save.
3. Pilih fungsi **initializeCabinShopV8** dan klik Run. Tunggu **MIGRASI V8 BERHASIL** atau **V8 sudah aktif**. Fungsi ini membaca dan memverifikasi v7, membuat backup v7, lalu mengubah master produk. Riwayat transaksi dan Audit Log diperiksa ulang. Kalau error, jangan deploy sebelum diperiksa.
4. **Deploy → Manage deployments → Edit deployment Web App yang sama → New version → Deploy**. Jangan membuat deployment baru. Pertahankan konfigurasi akses yang sekarang, URL `/exec`, SHEET_ID, BRIDGE_SECRET, dan environment Vercel.
5. Ekstrak ZIP. Upload file dan folder dari patch ke root repo GitHub `luthfihd/cabinshop-mgmt-app`, replace yang bertabrakan. Jangan hapus file atau icon yang tidak ada di ZIP. Commit dan tunggu Vercel berhasil deploy. Folder `icons` di ZIP cuma berisi logo horizontal baru; jangan replace folder icons secara keseluruhan.
6. Buka lagi dari URL Vercel di Safari atau Home Screen. Kalau masih versi lama, tutup PWA lalu reload URL-nya. Service worker cache v8 akan menggantikan cache v7. Login seperti biasa.
7. Verifikasi jumlah produk, transaksi lama, Audit Log, status pembayaran dan angka dashboard. Coba input transaksi dengan beberapa varian Baju, edit, lalu ekspor PNG/PDF. Pengujian asli dilakukan hanya setelah backup.

## Daftar perubahan
- Produk: search nama/SKU/brand, filter brand, pilihan brand yang sudah ada atau tambah nama brand baru. Untuk Baju, isikan pilihan warna dan ukuran pada satu SKU.
- Di Google Sheets **Database**, kolom E = Brand, X = Warna, Y = Ukuran (tetap pada posisi v7). Isi pada baris jenis **produk**, contoh X: `Hitam, Putih, Pink`; Y: `S, M, L, XL`. Boleh juga diisi melalui form PWA, dipisahkan koma. Untuk Baju yang belum punya daftar, aplikasi menampilkan “Belum diatur”; pilihan wajib apabila daftar sudah tersedia. Opsi lama yang sudah dipilih di invoice selalu disimpan sebagai snapshot. Transaksi impor historis tetap tidak diubah otomatis.
- **Stok gabungan per SKU**, bukan per varian. Stok diisi manual dan transaksi aktif tetap mengurangi stok seperti v7; Void mengembalikan stok untuk transaksi nonhistoris, Restore mengurangi kembali jika stok cukup. Baju dengan beberapa warna/ukuran di satu invoice bisa dimasukkan sebagai beberapa baris dengan SKU yang sama. Harga per kategori tetap per SKU; harga lama, modal dan harga promo tidak berubah otomatis.
- Invoice: search produk dan filter brand saat input; pilihan warna/ukuran Baju; kolom Warna dan Ukuran saat invoice memiliki Baju (non-Baju tampil tanda — pada invoice campuran). Logo horizontal asli tanpa teks brand tambahan pada header, layar invoice, PNG dan PDF. Favicon, apple-touch-icon, icon manifest, dan logomark yang sudah ada tidak diubah.
- Navigasi: Beranda, Produk, Invoice, Transaksi; Pengaturan (dulu Lainnya) pindah ke gear sebelum Logout. Kategori Harga hilang dari menu, namun empat kategori harga tetap tersedia pada produk dan transaksi.
- Dashboard: 8 widget. Tren line, kategori donut, brand bar vertikal, produk terlaris bar horizontal, laba kotor area, margin radial, jumlah transaksi bar, jumlah unit terjual line. Tren semua waktu mempertahankan total semua data, grafik menampilkan sampai 24 bulan terbaru untuk keterbacaan; dua grafik jumlah menampilkan 12 bulan terakhir sampai bulan berjalan. Margin = Laba kotor / Omzet. Tidak ada perhitungan dari harga master saat ini. Perlu Penagihan menampilkan DP dan Belum Bayar aktif dari semua waktu, dengan sisa tagihan per transaksi sesuai pembayaran, tidak termasuk VOID.
- Gesture: drag pill navbar dan slide-down card/pull-to-refresh tetap; back swipe dari tepi kiri pada halaman utama, plus tombol Kembali di subhalaman pengaturan. Pinch/zoom Safari dibatasi dengan viewport dan event gesture; Safari/iOS atau kebutuhan aksesibilitas dapat mengabaikan pembatasan tersebut.

## Keamanan dan pengujian
Validasi server, bridge secret, sesi, revision checking, penolakan penghapusan transaksi, audit sebelum/sesudah, dan stock check dipertahankan. Aplikasi v7 tidak dapat menulis data ke schema v8. Mengedit master langsung di Sheets tetap diperbolehkan; hindari melakukan edit Sheets bersamaan dengan penyimpanan PWA. Audit transaksi tidak merekam perubahan master langsung oleh pemilik Sheet.

Lulus syntax checks; simulasi v7→v8 (termasuk VOID, transaksi impor, dan Audit Log); opsi yang diedit langsung di Sheets; dua varian satu SKU; edit/void/restore/pay; snapshot; search dan filter brand; waktu dashboard; perhitungan penagihan; pembuatan PNG dan A4 PDF multi-page. UI diuji dengan DOM simulasi, canvas invoice benar-benar dirender. Gestur dan tampilan Safari/iPhone aktual belum dapat diuji di lingkungan ini. Database produksi dan GitHub belum diubah.

Jika perlu rollback, tutup semua perangkat lebih dahulu. Backup v7 berisi kondisi sebelum migrasi, jangan memulihkannya dengan mengabaikan transaksi baru yang sudah tercatat pada v8.
