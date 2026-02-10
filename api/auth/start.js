import { v4 as uuid } from 'uuid';
import { ensureSchema, json, query } from '../_lib/db.js';
import { config, requireConfig } from '../_lib/config.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  try {
    requireConfig(['clientId', 'redirectUri']);
    await ensureSchema();

    const state = uuid();
    await query('INSERT INTO oauth_states (state) VALUES ($1)', [state]);

    const scope = encodeURIComponent('crm.objects.companies.read crm.objects.owners.read');
    const authUrl = `https://app.hubspot.com/oauth/authorize?client_id=${encodeURIComponent(config.clientId)}&redirect_uri=${encodeURIComponent(config.redirectUri)}&scope=${scope}&state=${state}`;

    return json(res, 200, { ok: true, authUrl, state });
  } catch (err) {
    return json(res, 500, { ok: false, error: String(err.message || err) });
  }
}
