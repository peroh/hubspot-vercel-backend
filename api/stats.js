import { ensureSchema, json, getMeta, query } from './_lib/db.js';

export default async function handler(req, res) {
  await ensureSchema();
  const companies = await query('SELECT COUNT(*)::int AS count FROM companies');
  const owners = await query('SELECT COUNT(*)::int AS count FROM owners');
  const lastSyncMs = Number(await getMeta('companies_last_sync_ms') || 0);
  return json(res, 200, {
    ok: true,
    companies: companies.rows[0]?.count || 0,
    owners: owners.rows[0]?.count || 0,
    lastSyncMs
  });
}
