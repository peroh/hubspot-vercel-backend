import { ensureSchema, json, parseAuthToken, query } from '../_lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  await ensureSchema();
  const token = parseAuthToken(req);
  if (!token) return json(res, 401, { ok: false, error: 'missing_token' });

  const session = await query(
    'SELECT s.token, s.user_id, s.hub_id, s.expires_at FROM sessions s WHERE s.token = $1 AND s.expires_at > now()',
    [token]
  );

  if (!session.rows.length) {
    return json(res, 401, { ok: false, error: 'invalid_session' });
  }

  return json(res, 200, { ok: true, session: session.rows[0] });
}
