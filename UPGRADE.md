# CabinShop v5 — sinkronisasi dua arah
Patch untuk versi produksi CabinShop v4. Tidak perlu mengganti spreadsheet, konfigurasi Vercel, URL Apps Script, password, secret, atau desain PWA.

## 1. Persiapan & migrasi
1. Tutup CabinShop di semua perangkat. Jangan edit spreadsheet selama migrasi.
2. Buka spreadsheet CabinShop yang sama > Extensions > Apps Script. Salin isi seluruh file `setup/Code.gs` ini dan **ganti seluruh isi Code.gs** lama. Save. Project Settings / Script Properties jangan diubah.
3. Pilih fungsi **initializeBidirectionalSync** pada dropdown fungsi, kemudian klik Run satu kali. Ini membaca database v4, membuat salinan tab Database sebagai backup internal di spreadsheet yang sama, dan memperluas kolom Database. Produk, harga reseller dan promo disalin dari data sebelumnya, perubahan kolom master produk yang valid juga dipertahankan. Riwayat transaksi tidak dihitung ulang.
4. Tunggu log `MIGRASI BERHASIL. Produk: ..., transaksi: ...`. Jika error, hentikan proses, jangan deploy; laporkan pesan error. Jika backup sudah dibuat, jangan hapus.
5. Deploy > Manage deployments > pilih deployment yang sudah dipakai > Edit (pensil) > New version > Deploy. Pilih deployment yang sama agar URL /exec tetap. Tidak perlu mengubah Script Properties.
6. Upload hanya `sync.js`, `sw.js`, `api/sync.js` (dan opsional salinan `setup/Code.gs` untuk dokumentasi) ke path yang sama di repo. Jangan upload data spreadsheet atau secret. Vercel redeploy otomatis dari branch production; pastikan status Ready.
7. Buka PWA online dan login. Verifikasi rekap masih sama, edit satu master yang memang ingin diubah, klik Segarkan, dan pastikan nilai cocok di kedua arah. Jangan buat transaksi fiktif di database produksi.
   - Apps Script v5 kompatibel dengan request PWA v4, tetapi fitur Segarkan dan pesan error yang lebih jelas memerlukan file JS di langkah 6.
   - Jangan gunakan Apps Script v4 lagi setelah format Database diperluas.

## 2. Edit dari Google Sheets
Gunakan tab **Database**. Filter kolom A (Jenis) ke `produk`, `reseller`, atau `promo` untuk memudahkan edit. Jangan edit/hapus baris transaksi atau konfigurasi. Kolom N (Snapshot JSON) disembunyikan; jangan ubah atau delete. Jangan ganti nama atau urutan kolom A:T.

### Produk
- A = produk; B = ID yang sudah ada (jangan ubah); C = nama; D = kategori; E = brand (opsional).
- H = harga jual Retail; I = harga modal; J = stok saat ini dalam pcs; O = SKU.
- U dst. = masing-masing harga reseller. Isi angka bulat Rupiah tanpa teks Rp. Kosong berarti belum diatur/fallback Retail, bukan harga 0. Harga 0 ditulis angka 0.
- Tambah produk: buat baris baru di bawah isi yang ada, isi A, C,D,H,I,J,O, opsional E/kolom harga tier. ID B boleh kosong (dibuat stabil dari SKU sampai simpan PWA berikutnya), atau isi ID unik. SKU wajib unik. Kategori yang didukung: Parfum, Baju, Bulu Mata, Kuku Palsu, Tas, Lainnya.

### Kategori harga / harga reseller
- Kolom U dst. bernama `Harga: Reseller A`, `Harga: Reseller B`, dst. Sesuaikan tarif per baris produk.
- Untuk kategori baru, tambah kolom langsung di kanan kolom harga terakhir dan isi header `Harga: Reseller C`. Isi harga sesuai produk. Jangan sisipkan kolom di tengah A:T atau sisakan header kosong. Retail tetap H, bukan header tambahan.
- Ganti nama kategori disarankan dari PWA agar harga promo dan reseller yang memakai kategori itu ikut diperbarui. Jika rename header langsung di Sheets, perbarui kolom P pada baris reseller/promo yang memakai nama lama; histori tetap tidak berubah.

### Reseller
Baris baru/yang ada: A = reseller, B = ID (boleh kosong untuk baris baru), C = nama, P = kategori harga (nama persis sesuai header), T = nomor kontak. Kolom lain biarkan kosong. Untuk menambah, pastikan kategori harga telah ada.

### Promo
Baris baru/yang ada: A = promo, B = ID (boleh kosong untuk baris baru), C = nama event, F = tanggal mulai, H = harga promo, P = kategori harga (contoh Reseller A atau Semua), Q = tanggal akhir, R = ID produk (lihat kolom B baris produk, atau `all` untuk semua), S = TRUE/FALSE untuk aktif/nonaktif. Tanggal gunakan YYYY-MM-DD atau tanggal native Sheets. Kolom lain biarkan kosong.
Untuk menghapus event/reseller, hapus hanya baris master terkait, bukan baris transaksi atau konfigurasi. Penghapusan produk ditolak jika masih direferensikan oleh promo.

## 3. Sinkronisasi
- Dari PWA ke Sheet: setiap simpan ke server, seperti v4.
- Dari Sheet ke PWA: refresh/reopen, tombol Segarkan, atau pembaruan otomatis kira-kira 60 detik saat PWA terbuka dan tidak sedang mengisi formulir. Jika formulir sedang terbuka, pembaruan ditunda.
- Sheet adalah sumber master; jangan pakai rumus pada kolom master (PWA menulis nilai, bukan rumus). Rumus laporan tetap di tab Ringkasan.
- Validasi harga/stok, ID, SKU, kategori, promo, dan integritas snapshot akan menolak data tidak valid. Koreksi input yang salah lalu Segarkan.
- Optimistic revision dan Apps Script lock menjaga konflik antar-PWA; cek ulang sebelum penulisan juga mendeteksi sebagian besar perubahan manual di Sheet. **Hindari edit Sheets bersamaan dengan menyimpan transaksi di PWA**, karena lock Apps Script tidak mengunci pengetikan manual dari editor Sheets. Ada celah waktu kecil antara pengecekan terakhir dan penulisan.
- Snapshot transaksi lama tetap dilindungi checksum; jika baris historis dihapus/diubah, API berhenti membaca/menulis sampai dipulihkan. Checksum adalah proteksi terhadap kesalahan, bukan perlindungan terhadap pemilik yang sengaja mengubah script dan database. Cadangkan secara berkala.
- Script tidak menambah permission scope; HMAC, sesi login, origin check, secret, dan URL tetap. Tidak ada akses file perangkat lokal atau kredensial/data toko dalam patch.
- Uji lokal menggunakan struktur data terkini (88 produk, 68 transaksi) dengan simulator Apps Script: migrasi, integritas, perubahan dua arah, konflik, input rusak, autentikasi. Belum dites di deployment Apps Script/Vercel asli setelah patch.
