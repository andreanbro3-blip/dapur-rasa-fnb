import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSseClient } from './sse.mjs';
import { isSupabaseConfigured } from './supabase.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Dynamically select FULL Supabase backend when .env has Supabase credentials,
// otherwise fall back seamlessly to local SQLite.
const useSupabase = isSupabaseConfigured;
const authMod = useSupabase ? await import('./auth-supabase.mjs') : await import('./auth.mjs');
const authRoutes = (await import(useSupabase ? './routes/auth-sb.mjs' : './routes/auth.mjs')).default;
const publicRoutes = (await import(useSupabase ? './routes/public-sb.mjs' : './routes/public.mjs')).default;
const adminRoutes = (await import(useSupabase ? './routes/admin-sb.mjs' : './routes/admin.mjs')).default;
const ownerRoutes = (await import(useSupabase ? './routes/owner-sb.mjs' : './routes/owner.mjs')).default;

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(authMod.attachUser);

// Static uploads directory (dotfiles:'allow' required when project path contains .gemini)
app.use('/uploads', express.static(UPLOADS_DIR, { dotfiles: 'allow' }));

// Realtime SSE stream
app.get('/api/events', async (req, res) => {
  const user = await authMod.getUserFromRequest(req);
  const orderNumber = typeof req.query.orderNumber === 'string' ? req.query.orderNumber.toUpperCase() : null;
  addSseClient(req, res, {
    role: user ? user.role : 'public',
    userId: user ? user.id : null,
    orderNumber,
  });
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: useSupabase ? 'supabase-postgresql' : 'local-sqlite',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/owner', ownerRoutes);

app.use((err, _req, res, _next) => {
  if (err) {
    console.error('[api error]', err.message);
    return res.status(err.status || 400).json({ error: err.message || 'Terjadi kesalahan pada server.' });
  }
  res.status(500).json({ error: 'Terjadi kesalahan internal.' });
});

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
