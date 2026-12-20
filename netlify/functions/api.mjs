import express from 'express';
import cors from 'cors';
import serverless from 'serverless-http';
import { attachUser, getUserFromRequest } from '../../server/auth-supabase.mjs';
import { addSseClient } from '../../server/sse.mjs';
import { isSupabaseConfigured } from '../../server/supabase.mjs';
import authRoutes from '../../server/routes/auth-sb.mjs';
import publicRoutes from '../../server/routes/public-sb.mjs';
import adminRoutes from '../../server/routes/admin-sb.mjs';
import ownerRoutes from '../../server/routes/owner-sb.mjs';

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '6mb' }));
app.use(attachUser);

const apiRouter = express.Router();

apiRouter.get('/events', async (req, res) => {
  const user = await getUserFromRequest(req);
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
    mode: isSupabaseConfigured ? 'supabase-postgresql' : 'missing-supabase-env',
    runtime: 'netlify-functions',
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
  console.error('[netlify api error]', err?.message || err);
  return res.status(err?.status || 500).json({ error: err?.message || 'Terjadi kesalahan pada server.' });
});

export const handler = serverless(app);
