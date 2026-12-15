/**
 * Manages Agent JWT exchange, in-memory caching, and automatic refresh on expiry/401.
 * Calls only the backend /api/agent/* endpoints (never touches MongoDB directly).
 */
let cachedToken = null;
let expiresAtMs = 0;

function getBackendUrl() {
  const url = (process.env.BACKEND_URL || '').trim();
  if (!url) {
    throw new Error('Missing required environment variable: BACKEND_URL');
  }
  return url.replace(/\/+$/, '');
}

async function loginAgent() {
  const apiKey = (process.env.AGENT_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('agent auth failed: AGENT_API_KEY is not configured');
  }

  const res = await fetch(`${getBackendUrl()}/api/agent/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ apiKey }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('agent auth failed');
  }
  if (!res.ok) {
    throw new Error(`agent auth failed (HTTP ${res.status})`);
  }

  const data = await res.json();
  cachedToken = data.token;
  // Refresh 60 seconds before 1-hour expiry
  expiresAtMs = Date.now() + 59 * 60 * 1000;
  return cachedToken;
}

async function getAgentToken(forceRefresh = false) {
  if (!forceRefresh && cachedToken && Date.now() < expiresAtMs) {
    return cachedToken;
  }
  return loginAgent();
}

function mapHttpError(status, fallbackMsg) {
  if (status === 401) return 'agent auth failed';
  if (status === 403) return 'permission denied for this agent';
  if (status === 429) return 'rate limited';
  return fallbackMsg || `backend error (HTTP ${status})`;
}

/**
 * Call a backend /api/agent/* endpoint with cached JWT and 1 auto-refresh retry on 401.
 */
export async function callAgentApi(path, { method = 'GET', body = null } = {}) {
  let token = await getAgentToken(false);

  const doFetch = (jwt) =>
    fetch(`${getBackendUrl()}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    cachedToken = null;
    token = await getAgentToken(true);
    res = await doFetch(token);
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok) {
    const backendMsg = json?.error?.message || json?.error || '';
    throw new Error(mapHttpError(res.status, backendMsg));
  }

  return json;
}
