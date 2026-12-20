# Dapur Rasa — F&B Management System

Sistem bisnis kuliner full-stack terdiri dari **2 website terintegrasi** dalam **1 backend & 1 database** (lokal SQLite + SSE Realtime, dilengkapi migrasi SQL Supabase PostgreSQL).

## Arsitektur Portal
1. **Website 1 — Customer Website + Admin Panel**
   - `/` — Homepage (hero, banner promo, kategori, best seller, menu terbaru, rekomendasi, jam operasional)
   - `/menu` — Katalog produk dengan pencarian, filter kategori, urutan, modal varian & add-on
   - `/cart` — Keranjang belanja & validasi kode promo
   - `/checkout` — Checkout delivery/pickup, COD/QRIS (validasi harga & stok server-side)
   - `/orders` — Pelacakan pesanan & riwayat via nomor WhatsApp (tanpa akun/password) + unggah bukti QRIS
   - `/admin` — Admin Dashboard (penjualan hari ini, antrean pesanan, verifikasi QRIS, stok menipis, grafik 7 hari)
   - `/admin/products` — CRUD produk, foto, kategori, varian, add-on, harga jual, dan biaya modal (HPP)
   - `/admin/orders` — Kelola pesanan, ubah status (7 tahap), batalkan dengan alasan (auto-restok), verifikasi COD/QRIS
   - `/admin/inventory` — Stok masuk, keluar, opname/penyesuaian, riwayat perubahan, proteksi stok negatif
   - `/admin/transactions` — Daftar seluruh transaksi operasional
   - `/admin/settings` — Pengaturan nama gerai, jam operasional, ongkir, pickup, QRIS, logo, dan kode promo

2. **Website 2 — Owner Dashboard** (khusus role `owner`)
   - `/owner/login` — Login khusus pemilik bisnis
   - `/owner/dashboard` — 7 KPI eksekutif + target bulanan + grafik revenue/profit + breakdown pembayaran + top produk
   - `/owner/analytics` — Grafik penjualan harian/mingguan/bulanan/tahunan + volume transaksi
   - `/owner/products` — Analisis produk terlaris/terlambat, pendapatan kategori, kontribusi %
   - `/owner/transactions` — Monitoring transaksi menyeluruh
   - `/owner/finance` — Laporan Laba Rugi (Omzet, HPP, Gross Profit, Pengeluaran, Net Profit) + CRUD Pengeluaran
   - `/owner/reports` — Laporan harian/mingguan/bulanan/tahunan, stok, produk, keuangan + Export **Excel (.xlsx)** & **PDF**
   - `/owner/settings` — Profil bisnis, target omzet bulanan, daftar akun pengelola, & audit log aktivitas

## Akun Bawaan (Database Lokal)
Sistem hanya menggunakan **1 akun Owner** dan **1 akun Admin**. Pelanggan memesan & memantau pesanan langsung tanpa akun/password.

| Role | Email | Password |
|------|-------|----------|
| **Owner** | `owner@dapurrasa.id` | `Owner123!` |
| **Admin** | `admin@dapurrasa.id` | `Admin123!` |

> **Catatan Kejujuran:** Database awal berisi katalog produk & akun default **tanpa transaksi palsu** (dashboard dimulai dari Rp0 sesuai aturan empty state jujur). Jika Anda ingin mengisi transaksi sampel untuk mencoba grafik & ekspor laporan, jalankan `npm run seed:demo`.

## Menjalankan Secara Lokal
```bash
npm install
npm run dev      # Menjalankan Backend API (:3001) + Vite Frontend (:5173)
```

### Build Production
```bash
npm run build
npm start        # Menjalankan API + SPA hasil build + PWA di http://localhost:3001
```

### Skrip Tambahan
- `npm run seed:demo` — Menambahkan transaksi & pengeluaran sampel ke SQLite lokal
- `npm run reset:db` — Mereset database lokal ke kondisi bersih

## Dukungan Mobile-First & PWA (Android / iOS)
- Seluruh halaman responsif untuk smartphone Android, iOS, tablet, laptop, dan desktop.
- Bottom navigation bar nyaman untuk sentuhan (tap target ≥ 44px) pada Customer, Admin, dan Owner.
- Dilengkapi `manifest.webmanifest`, ikon SVG/maskable, dan service worker (`public/sw.js`) sehingga dapat ditambahkan ke Home Screen Android (*Add to Home Screen*).
