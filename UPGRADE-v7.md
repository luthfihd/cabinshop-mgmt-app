# CabinShop v7 — upgrade dari v6
**Jangan buat database baru dan jangan ganti URL Apps Script atau env Vercel.** Paket ini merupakan patch terhadap repo v6. Tidak berisi data toko, kata sandi, atau bridge secret.

## Urutan upgrade (saat tidak ada orang bertransaksi)
1. Tutup CabinShop di semua perangkat dan sementara jangan edit tab Database di Sheets.
2. Buka spreadsheet yang sama → Extensions → Apps Script. Salin seluruh isi `setup/Code.gs` v7 menggantikan kode lama. Simpan.
3. Pilih fungsi **initializeCabinShopV7**, klik Run. Tunggu log **MIGRASI V7 BERHASIL** (atau V7 sudah aktif). Jika gagal, jangan deploy; periksa log. Fungsi membuat tab backup v6 sebelum mengubah Database.
4. Deploy → Manage deployments → edit deployment Web App yang sudah dipakai → Version: New version → Deploy. Pertahankan pengaturan akses dan URL lama. Tidak perlu mengubah Script Properties (SHEET_ID, BRIDGE_SECRET).
5. Ekstrak ZIP dan upload isi patch ke direktori root repo GitHub yang sama. Replace file yang bertabrakan, jangan hapus file lama yang lain, termasuk folder icons dan logo-circle.png. Commit ke main. Tunggu deployment Vercel berhasil.
6. Tutup dan buka ulang PWA; bila perlu reload Safari dari URL Vercel, lalu buka lagi dari Home Screen. Login seperti biasa. Cache shell v7 akan menggantikan cache v6.
7. Cek jumlah produk/transaksi, status LUNAS historis, dan angka dashboard sebelum membuat transaksi baru. Gunakan transaksi uji yang sah bila ingin cek alur Edit/Void/Restore (audit tidak dapat dihapus melalui PWA).

## Perubahan database
- A:W tetap. X = Warna, Y = Ukuran, Z = Audit Sebelum, AA = Audit Sesudah.
- Warna/ukuran untuk Baju ada di master produk; setiap kombinasi pakai SKU unik. Data lama tidak diisi dengan tebakan. Harga, modal, pembayaran, dan varian tersimpan sebagai snapshot per item. Mengubah master tidak mengubah invoice sebelumnya.
- Baris transaksi aktif: Jenis = transaksi. Void = void, kolom Qty, Omzet, Laba kotor dan Dibayar dikosongkan dari rekap, tetapi snapshot asli tetap utuh. Restore mengembalikan angka dan mengurangi stok bila cukup.
- Transaksi impor historis tidak memengaruhi stok ketika edit/void/restore karena stok awalnya tidak diketahui pernah dikurangi oleh PWA. Tidak ada refund uang otomatis.
- Audit Log di menu Lainnya dan tab Audit Log (formula dari Database). Audit dimulai sejak v7, mencatat aksi, waktu server, alasan, dan snapshot sebelum/sesudah. Akun bersama CabinShop tidak bisa membedakan operator individu. Audit ini bukan sistem anti-tampering terhadap pemilik spreadsheet; jangan edit langsung baris transaksi, audit, atau konfigurasi. Perubahan master langsung dari Sheets tetap diperbolehkan dan tidak masuk audit transaksi.
- Aksi transaksi memerlukan koneksi Sheets; versi lama ditolak ketika mencoba menulis. Revisi dan stok dicek di server, dengan Apps Script lock. Seperti v6, edit langsung bersamaan dengan PWA masih berisiko konflik; hindari edit master ketika orang sedang menyimpan.
- CSV hanya memuat transaksi aktif. Void dapat dilihat dan di-restore dari Riwayat atau Invoice. Catatan historis tetap bukan invoice asli.
- Untuk membatalkan upgrade, jangan sekadar deploy v6 di atas schema v7; simpan semua catatan/delta v7 lebih dulu dan pulihkan backup v6 hanya setelah meninjau transaksi baru.

## UI dan chart
Enam widget, empat jenis chart: line (tren), donut (kategori/stok rendah), vertical bar (brand/margin), horizontal bar (produk terlaris). Card modal menutup lewat drag ke bawah pada handle; body halaman terkunci selama card terbuka. Konten panjang dalam card tetap bisa di-scroll. Escape/Enter pada handle untuk aksesibilitas keyboard. Geser lens pada pill navbar untuk berpindah. Pull-to-refresh dari bagian atas halaman saat tidak ada card terbuka.

## Verifikasi
Syntax JavaScript dan Apps Script lulus. Pengujian simulasi migrasi v6, edit/void/restore/pembayaran, stok, audit seal dan penolakan hapus langsung lulus. UI JavaScript diuji dengan DOM simulasi; pengujian render browser nyata serta gesture Safari/iOS dan deploy GAS asli belum dilakukan. Tidak ada perubahan terhadap spreadsheet produksi.
