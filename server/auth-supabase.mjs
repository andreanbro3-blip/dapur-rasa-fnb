import { sbFetch, sbAuthGetUser } from './supabase.mjs';

export function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.query && typeof req.query.token === 'string' && req.query.token) {
    return req.query.token;
  }
  return null;
}

export async function getUserFromRequest(req) {
  const token = extractToken(req);
  if (!token) return null;
  const authUser = await sbAuthGetUser(token);
  if (!authUser || !authUser.id) return null;
  try {
    const rows = await sbFetch(
      `profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,full_name,email,phone,address,is_active,roles(name)`
    );
    const row = rows?.[0];
    if (!row || !row.is_active || !row.roles?.name) return null;
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone || '',
      address: row.address || '',
      role: row.roles.name,
    };
  } catch {
    return null;
  }
}

export async function attachUser(req, _res, next) {
  try {
    req.user = await getUserFromRequest(req);
  } catch {
    req.user = null;
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  }
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Anda tidak memiliki izin untuk mengakses sumber daya ini.' });
    }
    next();
  };
}

export async function logActivity({
  actorId = null,
  actorRole = null,
  actorName = null,
  action,
  entityType,
  entityId = null,
  details = null,
}) {
  try {
    await sbFetch('activity_logs', {
      method: 'POST',
      body: {
        actor_id: actorId,
        actor_role: actorRole,
        actor_name: actorName,
        action,
        entity_type: entityType,
        entity_id: entityId !== null ? String(entityId) : null,
        details_json: details || null,
      },
    });
  } catch (err) {
    console.error('[activity_log] Supabase insert failed:', err.message);
  }
}
