# HubSpot Vercel Backend

Backend for the Chrome extension. Handles HubSpot OAuth, company/owner sync, lookup API, and webhook proxy.

## Env vars
Copy `.env.example` to `.env` for local development. In Vercel, set these as project env vars:

- `HUBSPOT_PORTAL_ID=21089778`
- `HUBSPOT_OAUTH_CLIENT_ID=...`
- `HUBSPOT_OAUTH_CLIENT_SECRET=...`
- `HUBSPOT_REDIRECT_URI=https://lophkjmdeenkainifjhdhpnkpdplpjeh.chromiumapp.org/`
- `HUBSPOT_PRIVATE_APP_TOKEN=...`
- `FRECKLE_WEBHOOK_URL=https://webhooks.freckle.io/v1/f/6b2466b3-291f-4bf4-adc3-672ecf3cb979`
- `SESSION_DAYS=30`
- `SYNC_PAGES_PER_RUN=3`
- `OWNERS_SYNC_HOURS=6`
- `DATABASE_URL=...` (Supabase/Neon connection string)

## Endpoints
- `GET /api/health`
- `GET /api/stats`
- `GET /api/auth/start`
- `POST /api/auth/exchange`
- `GET /api/auth/status` (Authorization: Bearer <sessionToken>)
- `POST /api/auth/logout`
- `GET /api/lookup?domain=...`
- `POST /api/webhook`
- `GET|POST /api/sync?mode=full|incremental&pages=3`

`/api/webhook` injects `hubspotUserId`, `hubspotHubId`, and `hubspotOwnerId` at the top level.

## Sync behavior
- Owners are synced every `OWNERS_SYNC_HOURS` hours.
- Companies sync runs in batches to fit serverless time limits.
- For initial full sync, call `/api/sync?mode=full&pages=10` repeatedly until `done: true`.

## Deploy
Use Vercel with Postgres. The cron in `vercel.json` hits `/api/sync` every 10 minutes.
