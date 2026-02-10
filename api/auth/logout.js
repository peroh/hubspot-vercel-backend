import { ensureSchema, json, parseAuthToken, query } from '../_lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  await ensureSchema();
  const token = parseAuthToken(req);
  if (!token) return json(res, 401, { ok: false, error: 'missing_token' });

  await query('DELETE FROM sessions WHERE token = $1', [token]);
  return json(res, 200, { ok: true });
}
