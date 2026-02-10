import pg from 'pg';

let schemaReady = false;
let pool;

function getConnectionString() {
  return process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.SUPABASE_DATABASE_URL ||
    '';
}

function getPool() {
  if (pool) return pool;
  const connectionString = getConnectionString();
  if (!connectionString) {
    throw new Error('Missing database connection string (DATABASE_URL/POSTGRES_URL)');
  }
  pool = new pg.Pool({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  return pool;
}

export async function query(text, params = []) {
  const client = getPool();
  return client.query(text, params);
}

export async function ensureSchema() {
  if (!schemaReady) {
    await query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id BIGINT PRIMARY KEY,
        hub_id BIGINT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS oauth_states (
        state TEXT PRIMARY KEY,
        created_at TIMESTAMPTZ DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id BIGINT NOT NULL,
        hub_id BIGINT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS tokens (
        user_id BIGINT PRIMARY KEY,
        access_token TEXT NOT NULL,
        refresh_token TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS owners (
        id TEXT PRIMARY KEY,
        user_id BIGINT,
        full_name TEXT,
        email TEXT,
        updated_at TEXT
      );

      CREATE TABLE IF NOT EXISTS companies (
        domain TEXT PRIMARY KEY,
        name TEXT,
        website TEXT,
        owner_id TEXT,
        updated_at TEXT
      );

      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_companies_name ON companies(name);
      CREATE INDEX IF NOT EXISTS idx_companies_owner ON companies(owner_id);
      CREATE INDEX IF NOT EXISTS idx_owners_name ON owners(full_name);
    `);
    schemaReady = true;
  }
  // Ensure migrations apply even on warm instances
  await query('ALTER TABLE owners ADD COLUMN IF NOT EXISTS user_id BIGINT');
  await query('CREATE INDEX IF NOT EXISTS idx_owners_user ON owners(user_id)');
}

export function normalizeDomain(input) {
  if (!input) return '';
  try {
    const url = input.includes('://') ? new URL(input) : new URL(`https://${input}`);
    let host = url.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    return host;
  } catch (err) {
    return '';
  }
}

export function normalizeWebsite(input) {
  if (!input) return '';
  try {
    const url = input.includes('://') ? new URL(input) : new URL(`https://${input}`);
    return url.toString();
  } catch (err) {
    return input;
  }
}

export async function getMeta(key) {
  const res = await query('SELECT value FROM meta WHERE key = $1', [key]);
  return res.rows[0]?.value || '';
}

export async function setMeta(key, value) {
  await query(
    'INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value',
    [key, value]
  );
}

export function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(payload));
}

export function parseAuthToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : '';
}
