import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { app, ROOT_DIR, useSupabase } from './app.mjs';

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';

// Serve built SPA in production with strong caching for hashed assets & food images
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use('/assets', express.static(path.join(distDir, 'assets'), { dotfiles: 'allow', maxAge: '365d', immutable: true }));
  app.use('/images', express.static(path.join(distDir, 'images'), { dotfiles: 'allow', maxAge: '7d' }));
  app.use(express.static(distDir, { dotfiles: 'allow' }));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
    }
    res.sendFile(path.join(distDir, 'index.html'), { dotfiles: 'allow' });
  });
}

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

const server = app.listen(PORT, HOST, () => {
  const lanIp = getLocalIp();
  console.log(`[Dapur Rasa API] Server aktif (mode: ${useSupabase ? 'FULL SUPABASE POSTGRESQL' : 'local SQLite'})`);
  console.log(`  - Lokal (PC)    : http://localhost:${PORT}`);
  console.log(`  - Loopback      : http://127.0.0.1:${PORT}`);
  if (lanIp) {
    console.log(`  - Android (WiFi): http://${lanIp}:${PORT}`);
  }
  console.log(`  - Admin Panel   : http://localhost:${PORT}/admin/login`);
  console.log(`  - Owner Portal  : http://localhost:${PORT}/owner/login`);
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`[ERROR] Port ${PORT} sedang dipakai proses lain. Tutup server lama atau jalankan dengan PORT=3002.`);
  } else {
    console.error('[ERROR] Server gagal dijalankan:', err);
  }
  process.exit(1);
});

const keepAlive = setInterval(() => {}, 60 * 60 * 1000);
process.on('SIGINT', () => { clearInterval(keepAlive); server.close(() => process.exit(0)); });
process.on('SIGTERM', () => { clearInterval(keepAlive); server.close(() => process.exit(0)); });
