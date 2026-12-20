import express from 'express';
import { sbFetch, sbAuthSignIn } from '../supabase.mjs';
import { requireAuth, logActivity } from '../auth-supabase.mjs';
import { loginSchema } from '../validators.mjs';

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data login tidak valid.' });
    }
    const { email, password } = parsed.data;
    const session = await sbAuthSignIn(email, password);
    if (!session || !session.access_token || !session.user?.id) {
      return res.status(401).json({ error: 'Email atau password salah.' });
    }

    const rows = await sbFetch(
      `profiles?id=eq.${encodeURIComponent(session.user.id)}&select=id,full_name,email,phone,address,is_active,roles(name)`
    );
    const profile = rows?.[0];
    const role = profile?.roles?.name;
    if (!profile || !profile.is_active || !role) {
      return res.status(403).json({ error: 'Akun tidak aktif atau belum memiliki role.' });
    }

    const portal = req.body?.portal;
    if (portal === 'owner' && role !== 'owner') {
      return res.status(403).json({ error: 'Akun ini tidak memiliki akses ke Dashboard Pemilik.' });
    }
    if (portal === 'admin' && !['admin', 'owner'].includes(role)) {
      return res.status(403).json({ error: 'Akun ini tidak memiliki akses ke Admin Panel.' });
    }

    await logActivity({
      actorId: profile.id,
      actorRole: role,
      actorName: profile.full_name,
      action: 'auth.login',
      entityType: 'profile',
      entityId: profile.id,
      details: { portal: portal || 'general' },
    });

    res.json({
      token: session.access_token,
      user: {
        id: profile.id,
        fullName: profile.full_name,
        email: profile.email,
        phone: profile.phone || '',
        address: profile.address || '',
        role,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Gagal login.' });
  }
});

router.post('/register', (_req, res) => {
  res.status(403).json({
    error: 'Registrasi akun dinonaktifkan. Sistem hanya menggunakan 1 akun Admin dan 1 akun Owner; pelanggan dapat memesan langsung tanpa akun atau password.',
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', requireAuth, async (req, res) => {
  await logActivity({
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
