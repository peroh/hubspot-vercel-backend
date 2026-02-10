import dotenv from 'dotenv';

dotenv.config();

export const config = {
  portalId: Number(process.env.HUBSPOT_PORTAL_ID || 0),
  clientId: process.env.HUBSPOT_OAUTH_CLIENT_ID || '',
  clientSecret: process.env.HUBSPOT_OAUTH_CLIENT_SECRET || '',
  redirectUri: process.env.HUBSPOT_REDIRECT_URI || '',
  privateAppToken: process.env.HUBSPOT_PRIVATE_APP_TOKEN || '',
  freckleWebhookUrl: process.env.FRECKLE_WEBHOOK_URL || '',
  sessionDays: Number(process.env.SESSION_DAYS || 30),
  syncPagesPerRun: Number(process.env.SYNC_PAGES_PER_RUN || 3),
  ownersSyncHours: Number(process.env.OWNERS_SYNC_HOURS || 6)
};

export function requireConfig(keys) {
  const missing = keys.filter((k) => !config[k]);
  if (missing.length) {
    const list = missing.join(', ');
    throw new Error(`Missing config: ${list}`);
  }
}
