# Panduan Deployment & Penggunaan Sistem

## 1. Menjalankan untuk Bisnis Lokal / Uji Coba (Windows, macOS, Linux)
1. Pastikan **Node.js v22+** sudah terinstal (untuk dukungan `node:sqlite` bawaan).
2. Di folder proyek:
   ```bash
   npm install
   npm run build
   npm start
   ```
3. Buka browser (desktop atau smartphone Android/iOS di jaringan Wi-Fi yang sama):
   - Komputer: `http://localhost:3001`
   - Android/iOS di Wi-Fi lokal: `http://<IP-KOMPUTER>:3001`

## 2. Deployment ke VPS / Cloud (Produksi)
1. Salin `.env.example` menjadi `.env` dan isi:
   - `NODE_ENV=production`
   - `PORT=3001`
   - `SESSION_SECRET=<string acak minimal 32 karakter>`
   - `CORS_ORIGIN=https://domain-anda.com`
2. Build aplikasi:
   ```bash
   npm ci
   npm run build
   ```
3. Jalankan dengan process manager seperti `pm2`:
   ```bash
   pm2 start server/index.mjs --name fnb-system
   ```
4. Gunakan Nginx / Caddy dengan HTTPS (SSL Let's Encrypt) sebagai reverse proxy — **HTTPS wajib** agar fitur instalasi **PWA di Android (Add to Home Screen)** dan Service Worker aktif di internet publik.
5. Lakukan backup berkala terhadap folder `data/` (`fnb.sqlite`) dan `uploads/`.

## 3. Memasang PWA di Android & iOS
- **Android (Chrome/Edge):** Buka website → tekan banner **Pasang** atau menu `⋮` → **Tambahkan ke layar utama / Instal aplikasi**.
- **iOS (Safari):** Buka website → tekan tombol **Share** → **Add to Home Screen**.

## 4. Keamanan Produksi
- Segera ganti password bawaan akun `owner@dapurrasa.id`, `admin@dapurrasa.id`, dan `customer@dapurrasa.id` sebelum dipakai di produksi.
- Unggah gambar **QRIS resmi** bisnis Anda melalui **Admin → Pengaturan**.
- Verifikasi pembayaran QRIS dilakukan manual oleh admin (belum terhubung ke payment gateway otomatis).
