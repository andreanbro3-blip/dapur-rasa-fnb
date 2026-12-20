import express from 'express';
import { db } from '../db.mjs';
import { hashPassword, verifyPassword, signToken, requireAuth, logActivity } from '../auth.mjs';
import { loginSchema, registerSchema } from '../validators.mjs';

const router = express.Router();

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data login tidak valid.' });
  }
  const { email, password } = parsed.data;
  const user = db
    .prepare(
      `SELECT p.id, p.full_name, p.email, p.phone, p.address, p.password_hash, p.is_active, r.name AS role
       FROM profiles p
       JOIN roles r ON r.id = p.role_id
       WHERE LOWER(p.email) = LOWER(?)`
    )
    .get(email);

  if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email atau password salah.' });
  }

  // Optional portal check to keep Owner login strictly owner-only
  const portal = req.body?.portal;
  if (portal === 'owner' && user.role !== 'owner') {
    return res.status(403).json({ error: 'Akun ini tidak memiliki akses ke Owner Dashboard.' });
  }
  if (portal === 'admin' && !['admin', 'owner'].includes(user.role)) {
    return res.status(403).json({ error: 'Akun ini tidak memiliki akses ke Admin Panel.' });
  }

  const token = signToken({ sub: user.id, role: user.role });
  logActivity({
    actorId: user.id,
    actorRole: user.role,
    actorName: user.full_name,
    action: 'auth.login',
    entityType: 'profile',
    entityId: user.id,
    details: { portal: portal || 'general' },
  });

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone || '',
      address: user.address || '',
      role: user.role,
    },
  });
});

router.post('/register', (_req, res) => {
  return res.status(403).json({
    error: 'Registrasi akun dinonaktifkan. Sistem hanya menggunakan 1 akun Admin dan 1 akun Owner; pelanggan dapat memesan langsung tanpa akun atau password.',
  });
});

router.get('/me', requireAuth, (req, res) => {
  const row = db
    .prepare(
      `SELECT p.id, p.full_name, p.email, p.phone, p.address, r.name AS role
       FROM profiles p
       JOIN roles r ON r.id = p.role_id
       WHERE p.id = ?`
    )
    .get(req.user.id);
  if (!row) return res.status(401).json({ error: 'Sesi tidak valid.' });
  res.json({
    user: {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone || '',
      address: row.address || '',
      role: row.role,
    },
  });
});

router.post('/logout', requireAuth, (req, res) => {
  logActivity({
    actorId: req.user.id,
    actorRole: req.user.role,
    actorName: req.user.fullName,
    action: 'auth.logout',
    entityType: 'profile',
    entityId: req.user.id,
  });
  res.json({ ok: true });
});

export default router;
