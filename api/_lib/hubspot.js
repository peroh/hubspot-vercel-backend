import { config } from './config.js';

export async function hubspotRequest(path, options = {}) {
  if (!config.privateAppToken) {
    throw new Error('Missing config.privateAppToken');
  }
  const url = `https://api.hubapi.com${path}`;
  const resp = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.privateAppToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const correlation = resp.headers.get('x-hubspot-correlation-id') || '';
    const corrText = correlation ? ` correlationId=${correlation}` : '';
    throw new Error(`HubSpot ${resp.status} (${path})${corrText}: ${text}`);
  }
  return resp.json();
}

export async function oauthTokenRequest(body) {
  const resp = await fetch('https://api.hubapi.com/oauth/v1/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(body)
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`HubSpot OAuth ${resp.status}: ${text}`);
  }
  return resp.json();
}

export async function oauthAccessTokenInfo(accessToken) {
  const resp = await fetch(`https://api.hubapi.com/oauth/v1/access-tokens/${accessToken}`);
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`HubSpot OAuth info ${resp.status}: ${text}`);
  }
  return resp.json();
}
