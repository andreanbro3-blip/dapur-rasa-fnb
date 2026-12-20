import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSseClient } from './sse.mjs';
import { isSupabaseConfigured } from './supabase.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

try {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
} catch {
  // Serverless read-only filesystem fallback (Netlify)
}

export const useSupabase = isSupabaseConfigured;
const authMod = useSupabase ? await import('./auth-supabase.mjs') : await import('./auth.mjs');
const authRoutes = (await import(useSupabase ? './routes/auth-sb.mjs' : './routes/auth.mjs')).default;
const publicRoutes = (await import(useSupabase ? './routes/public-sb.mjs' : './routes/public.mjs')).default;
const adminRoutes = (await import(useSupabase ? './routes/admin-sb.mjs' : './routes/admin.mjs')).default;
const ownerRoutes = (await import(useSupabase ? './routes/owner-sb.mjs' : './routes/owner.mjs')).default;

export const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '6mb' }));
app.use(authMod.attachUser);

// Static uploads directory (local/VPS mode)
if (fs.existsSync(UPLOADS_DIR)) {
  app.use('/uploads', express.static(UPLOADS_DIR, { dotfiles: 'allow' }));
}

// Mount API router cleanly under BOTH /api and /.netlify/functions/api
const apiRouter = express.Router();

apiRouter.get('/events', async (req, res) => {
  const user = await authMod.getUserFromRequest(req);
  const orderNumber = typeof req.query.orderNumber === 'string' ? req.query.orderNumber.toUpperCase() : null;
  addSseClient(req, res, {
    role: user ? user.role : 'public',
    userId: user ? user.id : null,
    orderNumber,
  });
});

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    mode: useSupabase ? 'supabase-postgresql' : 'local-sqlite',
    runtime: process.env.NETLIFY ? 'netlify-functions' : 'node-server',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRoutes);
apiRouter.use('/public', publicRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/owner', ownerRoutes);

app.use('/api', apiRouter);
app.use('/.netlify/functions/api', apiRouter);

app.use((err, _req, res, _next) => {
  if (err) {
    console.error('[api error]', err.message);
    return res.status(err.status || 400).json({ error: err.message || 'Terjadi kesalahan pada server.' });
  }
  res.status(500).json({ error: 'Terjadi kesalahan internal.' });
});
