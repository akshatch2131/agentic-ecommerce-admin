import React, { useEffect, useState } from 'react';
import api from '../utils/api';

const DEFAULT_SCOPES = ['read:catalog', 'read:inventory', 'write:inventory', 'read:sales', 'read:admin'];

export default function AgentKeysPage() {
  const [clients, setClients] = useState([]);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState(['read:catalog', 'read:inventory', 'read:sales']);
  const [newKey, setNewKey] = useState('');
  const [error, setError] = useState('');

  async function loadClients() {
    try {
      const res = await api.get('/api/agent-clients');
      setClients(res.data.clients);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load agent keys');
    }
  }

  useEffect(() => {
    loadClients();
  }, []);

  function toggleScope(scope) {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setNewKey('');
    try {
      const res = await api.post('/api/agent-clients', { name, scopes });
      setNewKey(res.data.apiKey);
      setName('');
      loadClients();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create agent key');
    }
  }

  async function handleRevoke(id) {
    if (!window.confirm('Revoke this agent API key?')) return;
    try {
      await api.delete(`/api/agent-clients/${id}`);
      loadClients();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to revoke key');
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Agent API Keys (Admin)</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {newKey && (
        <div className="alert alert-success">
          <strong>New Agent API Key (shown once — copy it now):</strong>
          <div className="mono" style={{ marginTop: 6, userSelect: 'all' }}>
            {newKey}
          </div>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Create Agent Key</h3>
          <form onSubmit={handleCreate} className="form-grid">
            <div className="form-field">
              <label>Agent Name</label>
              <input
                placeholder="e.g. Warehouse Sync Bot"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label>Scopes</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {DEFAULT_SCOPES.map((sc) => (
                  <label key={sc} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={scopes.includes(sc)}
                      onChange={() => toggleScope(sc)}
                    />
                    <span className="mono">{sc}</span>
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" disabled={scopes.length === 0}>
              Generate API Key
            </button>
          </form>
        </div>

        <div className="card">
          <h3 className="card-title">Registered Agent Clients</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Prefix</th>
                  <th>Scopes</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c._id}>
                    <td>{c.name}</td>
                    <td className="mono">{c.keyPrefix}...</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {c.scopes.map((s) => (
                          <span key={s} className="badge badge-blue">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${c.active ? 'badge-green' : 'badge-red'}`}>
                        {c.active ? 'Active' : 'Revoked'}
                      </span>
                    </td>
                    <td>
                      {c.active && (
                        <button className="btn-danger btn-sm" onClick={() => handleRevoke(c._id)}>
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
