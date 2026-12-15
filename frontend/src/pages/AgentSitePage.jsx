import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE } from '../utils/api';

const AGENT_ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/agent/auth/login',
    scope: 'public (apiKey)',
    defaultBody: JSON.stringify({ apiKey: '<paste_agent_api_key>' }, null, 2),
    desc: 'Exchange an Agent API key for a 1-hour Agent JWT.',
  },
  {
    method: 'GET',
    path: '/api/agent/catalog?limit=5&page=1',
    scope: 'read:catalog',
    desc: 'Paginated product catalog with optional ?category= and ?q=.',
  },
  {
    method: 'GET',
    path: '/api/agent/products/BB-SHRT-001-38',
    scope: 'read:catalog',
    desc: 'Fetch single product by SKU.',
  },
  {
    method: 'GET',
    path: '/api/agent/inventory?lowStock=true',
    scope: 'read:inventory',
    desc: 'List inventory levels with optional ?lowStock=true filter.',
  },
  {
    method: 'POST',
    path: '/api/agent/inventory/update',
    scope: 'write:inventory',
    defaultBody: JSON.stringify(
      { sku: 'BB-SHRT-001-38', delta: 5, reason: 'Agent restock test' },
      null,
      2
    ),
    desc: 'Update stock using delta or newStock (requires write:inventory).',
  },
  {
    method: 'GET',
    path: '/api/agent/sales/summary?groupBy=month',
    scope: 'read:sales',
    desc: 'Sales totals and breakdown (?from=&to=&groupBy=month|channel|product).',
  },
  {
    method: 'GET',
    path: '/api/agent/admin/info',
    scope: 'read:admin',
    desc: 'System stats and active agent counts.',
  },
  {
    method: 'GET',
    path: '/api/agent/openapi.json',
    scope: 'public',
    desc: 'Machine-readable OpenAPI 3.0 specification.',
  },
];

export default function AgentSitePage() {
  const [apiKey, setApiKey] = useState('');
  const [agentToken, setAgentToken] = useState('');
  const [scopes, setScopes] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(1);
  const [customPath, setCustomPath] = useState(AGENT_ENDPOINTS[1].path);
  const [bodyText, setBodyText] = useState('');
  const [responseJson, setResponseJson] = useState(null);
  const [responseStatus, setResponseStatus] = useState(null);
  const [openapiSample, setOpenapiSample] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    axios
      .get(`${API_BASE}/api/agent/openapi.json`)
      .then((res) => setOpenapiSample(res.data))
      .catch(() => {});
  }, []);

  function selectEndpoint(idx) {
    setSelectedIdx(idx);
    const ep = AGENT_ENDPOINTS[idx];
    setCustomPath(ep.path);
    setBodyText(ep.defaultBody || '');
  }

  async function exchangeToken(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/api/agent/auth/login`, { apiKey: apiKey.trim() });
      setAgentToken(res.data.token);
      setScopes(res.data.scopes || []);
      setResponseStatus(res.status);
      setResponseJson(res.data);
    } catch (err) {
      setResponseStatus(err.response?.status || 500);
      setResponseJson(err.response?.data || { error: err.message });
    }
  }

  async function runTryIt() {
    setError('');
    const ep = AGENT_ENDPOINTS[selectedIdx];
    try {
      const headers = {};
      if (agentToken) headers.Authorization = `Bearer ${agentToken}`;

      let res;
      if (ep.method === 'POST') {
        const parsedBody = bodyText ? JSON.parse(bodyText) : {};
        res = await axios.post(`${API_BASE}${customPath}`, parsedBody, { headers });
      } else {
        res = await axios.get(`${API_BASE}${customPath}`, { headers });
      }
      setResponseStatus(res.status);
      setResponseJson(res.data);
    } catch (err) {
      if (err instanceof SyntaxError) {
        setError('Invalid JSON in request body');
        return;
      }
      setResponseStatus(err.response?.status || 500);
      setResponseJson(err.response?.data || { error: err.message });
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Agent Site &amp; Scoped JSON API</h1>
        <a
          className="btn btn-secondary"
          href={`${API_BASE}/api/agent/openapi.json`}
          target="_blank"
          rel="noreferrer"
        >
          View openapi.json
        </a>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <h3 className="card-title">Available Agent Endpoints</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>Path</th>
                <th>Required Scope</th>
                <th>Description</th>
                <th>Try</th>
              </tr>
            </thead>
            <tbody>
              {AGENT_ENDPOINTS.map((ep, idx) => (
                <tr key={ep.path}>
                  <td>
                    <span className={`badge ${ep.method === 'POST' ? 'badge-amber' : 'badge-blue'}`}>
                      {ep.method}
                    </span>
                  </td>
                  <td className="mono">{ep.path}</td>
                  <td>
                    <span className="badge badge-green">{ep.scope}</span>
                  </td>
                  <td>
                    <span className="truncate" title={ep.desc}>
                      {ep.desc}
                    </span>
                  </td>
                  <td>
                    <button className="btn-secondary btn-sm" onClick={() => selectEndpoint(idx)}>
                      Select
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Try It Box</h3>
          <form onSubmit={exchangeToken} className="form-grid" style={{ marginBottom: 14 }}>
            <div className="form-field">
              <label>1. Paste Agent API Key (from Seed or Agent Keys page)</label>
              <div className="toolbar" style={{ marginBottom: 0 }}>
                <input
                  style={{ flex: 1 }}
                  placeholder="ag_rw_... or ag_ro_..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  required
                />
                <button type="submit">Get Agent JWT</button>
              </div>
            </div>
          </form>

          {agentToken && (
            <div className="alert alert-info">
              <strong>Authenticated Scopes:</strong>{' '}
              <span className="mono">{scopes.join(', ')}</span>
            </div>
          )}

          <div className="form-grid">
            <div className="form-field">
              <label>2. Endpoint ({AGENT_ENDPOINTS[selectedIdx].method})</label>
              <input value={customPath} onChange={(e) => setCustomPath(e.target.value)} />
            </div>

            {AGENT_ENDPOINTS[selectedIdx].method === 'POST' && (
              <div className="form-field">
                <label>Request JSON Body</label>
                <textarea
                  rows={4}
                  className="mono"
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                />
              </div>
            )}

            <button type="button" onClick={runTryIt}>
              Send Agent Request
            </button>
          </div>
        </div>

        <div className="card">
          <div className="page-header" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Live JSON Response</h3>
            {responseStatus && (
              <span className={`badge ${responseStatus < 400 ? 'badge-green' : 'badge-red'}`}>
                HTTP {responseStatus}
              </span>
            )}
          </div>
          <pre
            className="mono"
            style={{
              background: '#111827',
              color: '#e5e7eb',
              padding: 14,
              borderRadius: 6,
              maxHeight: 340,
              overflow: 'auto',
              margin: 0,
            }}
          >
            {responseJson
              ? JSON.stringify(responseJson, null, 2)
              : openapiSample
              ? `// Sample OpenAPI Discovery (/api/agent/openapi.json)\n${JSON.stringify(
                  openapiSample,
                  null,
                  2
                )}`
              : '// Select an endpoint or exchange an API key to view live JSON'}
          </pre>
        </div>
      </div>
    </div>
  );
}
