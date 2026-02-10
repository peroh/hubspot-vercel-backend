import { ensureSchema, json, normalizeDomain, normalizeWebsite, getMeta, setMeta, query } from './_lib/db.js';
import { config } from './_lib/config.js';
import { hubspotRequest } from './_lib/hubspot.js';

async function syncOwnersIfNeeded() {
  const last = Number(await getMeta('owners_last_sync_ms') || 0);
  const maxAge = config.ownersSyncHours * 60 * 60 * 1000;
  if (last && Date.now() - last < maxAge) return { skipped: true };

  let total = 0;
  for (const archived of [false, true]) {
    let after = undefined;
    while (true) {
      const params = new URLSearchParams({ limit: '500', archived: archived ? 'true' : 'false' });
      if (after) params.set('after', String(after));
      const data = await hubspotRequest(`/crm/v3/owners/?${params.toString()}`);
      for (const owner of data.results || []) {
        const first = (owner.firstName || '').trim();
        const lastName = (owner.lastName || '').trim();
        const full = `${first} ${lastName}`.trim() || (owner.email || '').trim() || '';
        const userId = owner.userId ? Number(owner.userId) : null;
        await query(
          'INSERT INTO owners (id, user_id, full_name, email, updated_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT(id) DO UPDATE SET user_id = EXCLUDED.user_id, full_name = EXCLUDED.full_name, email = EXCLUDED.email, updated_at = EXCLUDED.updated_at',
          [String(owner.id), userId, full, owner.email || '', owner.updatedAt || '']
        );
        total += 1;
      }
      if (!data.paging?.next?.after) break;
      after = data.paging.next.after;
    }
  }

  await setMeta('owners_last_sync_ms', String(Date.now()));
  return { total };
}

async function syncCompaniesFull(pages) {
  let after = await getMeta('companies_full_after');
  let total = 0;
  let page = 0;

  while (page < pages) {
    const params = new URLSearchParams({
      limit: '100',
      properties: 'domain,website,name,hubspot_owner_id,hs_lastmodifieddate'
    });
    if (after) params.set('after', String(after));
    const data = await hubspotRequest(`/crm/v3/objects/companies?${params.toString()}`);

    for (const item of data.results || []) {
      const props = item.properties || {};
      const domain = normalizeDomain(props.domain || props.website || '');
      if (!domain) continue;
      const name = (props.name || '').trim();
      const website = normalizeWebsite(props.website || props.domain || '');
      const ownerId = props.hubspot_owner_id || '';
      const updatedAt = props.hs_lastmodifieddate || item.updatedAt || '';
      await query(
        'INSERT INTO companies (domain, name, website, owner_id, updated_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT(domain) DO UPDATE SET name = EXCLUDED.name, website = EXCLUDED.website, owner_id = EXCLUDED.owner_id, updated_at = EXCLUDED.updated_at',
        [domain, name, website, ownerId, updatedAt]
      );
      total += 1;
    }

    if (!data.paging?.next?.after) {
      await setMeta('companies_full_after', '');
      await setMeta('companies_last_sync_ms', String(Date.now()));
      return { total, done: true };
    }
    after = data.paging.next.after;
    await setMeta('companies_full_after', String(after));
    page += 1;
  }

  return { total, done: false, after };
}

async function syncCompaniesIncremental(pages) {
  const lastSync = Number(await getMeta('companies_last_sync_ms') || 0);
  if (!lastSync) {
    return syncCompaniesFull(pages);
  }

  let after = await getMeta('companies_after');
  let total = 0;
  let page = 0;

  while (page < pages) {
    const body = {
      filterGroups: [
        {
          filters: [
            { propertyName: 'hs_lastmodifieddate', operator: 'GT', value: String(lastSync) }
          ]
        }
      ],
      properties: ['domain', 'website', 'name', 'hubspot_owner_id', 'hs_lastmodifieddate'],
      limit: 100,
      after: after || undefined
    };

    const data = await hubspotRequest('/crm/v3/objects/companies/search', {
      method: 'POST',
      body: JSON.stringify(body)
    });

    for (const item of data.results || []) {
      const props = item.properties || {};
      const domain = normalizeDomain(props.domain || props.website || '');
      if (!domain) continue;
      const name = (props.name || '').trim();
      const website = normalizeWebsite(props.website || props.domain || '');
      const ownerId = props.hubspot_owner_id || '';
      const updatedAt = props.hs_lastmodifieddate || item.updatedAt || '';
      await query(
        'INSERT INTO companies (domain, name, website, owner_id, updated_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT(domain) DO UPDATE SET name = EXCLUDED.name, website = EXCLUDED.website, owner_id = EXCLUDED.owner_id, updated_at = EXCLUDED.updated_at',
        [domain, name, website, ownerId, updatedAt]
      );
      total += 1;
    }

    if (!data.paging?.next?.after) {
      await setMeta('companies_after', '');
      await setMeta('companies_last_sync_ms', String(Date.now()));
      return { total, done: true };
    }

    after = data.paging.next.after;
    await setMeta('companies_after', String(after));
    page += 1;
  }

  return { total, done: false, after };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  try {
    await ensureSchema();
    if (!config.privateAppToken) {
      return json(res, 500, { ok: false, error: 'missing_private_app_token' });
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const mode = (url.searchParams.get('mode') || 'incremental').toLowerCase();
    const pagesParam = Number(url.searchParams.get('pages') || config.syncPagesPerRun || 3);
    const pages = Number.isFinite(pagesParam) && pagesParam > 0 ? pagesParam : 3;

    const owners = await syncOwnersIfNeeded();
    let companies;
    if (mode === 'full') {
      companies = await syncCompaniesFull(pages);
    } else {
      companies = await syncCompaniesIncremental(pages);
    }

    return json(res, 200, { ok: true, mode, owners, companies, pages });
  } catch (err) {
    return json(res, 500, { ok: false, error: String(err.message || err) });
  }
}
