# Panduan Migrasi ke Supabase (PostgreSQL)

Saat ini aplikasi **berjalan penuh secara lokal** menggunakan **Node.js + Express + SQLite (`node:sqlite`)** dan **Server-Sent Events (SSE)** untuk sinkronisasi real-time, tanpa membutuhkan koneksi eksternal.

Ketika Anda siap memindahkan database ke Supabase:

1. Buat project baru di Supabase Dashboard.
2. Buka **SQL Editor** dan jalankan seluruh isi file `supabase/migrations/0001_initial_schema.sql`.
3. Buka **Storage** dan buat bucket `product-images`, `qris-proofs`, dan `receipts`.
4. Buka **Database → Replication** dan aktifkan Realtime untuk tabel:
   - `orders`, `payments`, `products`, `stock_movements`, `expenses`, `store_settings`
5. Salin `.env.example` menjadi `.env` lalu isi:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (khusus backend server — **jangan pernah** menaruhnya di frontend React!)
6. Pastikan proses pembuatan pesanan (`orders` + pengurangan `stock_qty` atomik + snapshot harga/HPP) dijalankan melalui PostgreSQL RPC function (`SECURITY DEFINER`) atau backend server agar tidak bisa dimanipulasi dari browser.
