import { ensureSchema, json, normalizeDomain, parseAuthToken, query } from './_lib/db.js';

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
  if (req.method !== 'GET') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  await ensureSchema();
  const session = await requireSession(req);
  if (!session) return json(res, 401, { ok: false, error: 'unauthorized' });

  const domainParam = new URL(req.url, `http://${req.headers.host}`).searchParams.get('domain') || '';
  const domain = normalizeDomain(domainParam);
  if (!domain) return json(res, 400, { ok: false, error: 'missing_domain' });

  const row = await query(
    'SELECT c.*, o.full_name AS owner_name, o.email AS owner_email FROM companies c LEFT JOIN owners o ON c.owner_id = o.id WHERE c.domain = $1',
    [domain]
  );

  if (!row.rows.length) {
    return json(res, 200, { ok: true, status: 'not_found', domain });
  }

  const company = row.rows[0];
  const ownerId = company.owner_id || '';
  const status = ownerId ? 'has_owner' : 'no_owner';
  return json(res, 200, {
    ok: true,
    status,
    domain,
    company: {
      name: company.name || '',
      domain: company.domain,
      website: company.website || '',
      ownerId,
      ownerName: company.owner_name || '',
      ownerEmail: company.owner_email || ''
    }
  });
}
