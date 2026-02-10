import { ensureSchema, json, parseAuthToken, query } from './_lib/db.js';
import { config, requireConfig } from './_lib/config.js';

async function requireSession(req) {
  const token = parseAuthToken(req);
  if (!token) return null;
  const session = await query(
    'SELECT s.user_id, s.hub_id FROM sessions s WHERE s.token = $1 AND s.expires_at > now()',
    [token]
  );
  return session.rows[0] || null;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.end();
  }

  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  try {
    requireConfig(['freckleWebhookUrl']);
    await ensureSchema();
    const session = await requireSession(req);
    if (!session) return json(res, 401, { ok: false, error: 'unauthorized' });

    let body = '';
    await new Promise((resolve) => {
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', resolve);
    });
    const payload = body ? JSON.parse(body) : {};

    const ownerRow = await query(
      'SELECT id, full_name, email FROM owners WHERE user_id = $1 LIMIT 1',
      [session.user_id]
    );
    const owner = ownerRow.rows[0] || null;

    const enriched = {
      ...payload,
      hubspotUserId: session.user_id,
      hubspotHubId: session.hub_id,
      hubspotOwnerId: owner ? owner.id : '',
      hubspotOwnerName: owner ? owner.full_name || '' : '',
      hubspotOwnerEmail: owner ? owner.email || '' : ''
    };

    const resp = await fetch(config.freckleWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(enriched)
    });
    const text = await resp.text().catch(() => '');

    return json(res, 200, { ok: true, status: resp.status, body: text });
  } catch (err) {
    return json(res, 500, { ok: false, error: String(err.message || err) });
  }
}
