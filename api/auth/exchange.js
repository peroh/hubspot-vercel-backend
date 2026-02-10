import { ensureSchema, json, query } from '../_lib/db.js';
import { config, requireConfig } from '../_lib/config.js';
import { oauthTokenRequest, oauthAccessTokenInfo } from '../_lib/hubspot.js';
import { v4 as uuid } from 'uuid';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  try {
    requireConfig(['clientId', 'clientSecret', 'redirectUri', 'portalId']);
    await ensureSchema();

    let body = '';
    await new Promise((resolve) => {
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', resolve);
    });
    const payload = body ? JSON.parse(body) : {};
    const code = payload.code || '';
    const state = payload.state || '';
    if (!code || !state) {
      return json(res, 400, { ok: false, error: 'missing_code_or_state' });
    }

    const stateRow = await query('SELECT state FROM oauth_states WHERE state = $1', [state]);
    if (!stateRow.rows.length) {
      return json(res, 400, { ok: false, error: 'invalid_state' });
    }
    await query('DELETE FROM oauth_states WHERE state = $1', [state]);

    const tokenData = await oauthTokenRequest({
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      code
    });

    const accessToken = tokenData.access_token;
    const refreshToken = tokenData.refresh_token;
    const expiresIn = Number(tokenData.expires_in || 0);

    const info = await oauthAccessTokenInfo(accessToken);
    const hubId = Number(info.hub_id || 0);
    const userId = Number(info.user_id || 0);

    if (!hubId || !userId) {
      return json(res, 400, { ok: false, error: 'invalid_token_info' });
    }
    if (hubId !== config.portalId) {
      return json(res, 403, { ok: false, error: 'hub_not_allowed' });
    }

    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    await query(
      'INSERT INTO users (user_id, hub_id) VALUES ($1, $2) ON CONFLICT(user_id) DO UPDATE SET hub_id = EXCLUDED.hub_id, updated_at = now()',
      [userId, hubId]
    );
    await query(
      'INSERT INTO tokens (user_id, access_token, refresh_token, expires_at) VALUES ($1, $2, $3, $4) ON CONFLICT(user_id) DO UPDATE SET access_token = EXCLUDED.access_token, refresh_token = EXCLUDED.refresh_token, expires_at = EXCLUDED.expires_at, updated_at = now()',
      [userId, accessToken, refreshToken, expiresAt.toISOString()]
    );

    const sessionToken = uuid();
    const sessionExpires = new Date(Date.now() + config.sessionDays * 24 * 60 * 60 * 1000);
    await query(
      'INSERT INTO sessions (token, user_id, hub_id, expires_at) VALUES ($1, $2, $3, $4)',
      [sessionToken, userId, hubId, sessionExpires.toISOString()]
    );

    return json(res, 200, { ok: true, sessionToken, hubId, userId, expiresAt: sessionExpires.toISOString() });
  } catch (err) {
    return json(res, 500, { ok: false, error: String(err.message || err) });
  }
}
