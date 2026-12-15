import React, { useEffect, useState } from 'react';
import api from '../utils/api';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [actorType, setActorType] = useState('');
  const [error, setError] = useState('');

  async function loadLogs() {
    try {
      const res = await api.get('/api/audit-logs', { params: { actorType, limit: 100 } });
      setLogs(res.data.logs);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load audit logs');
    }
  }

  useEffect(() => {
    loadLogs();
  }, [actorType]);

  return (
    <div>
      <div className="page-header">
        <h1>Audit Logs</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="toolbar">
          <select value={actorType} onChange={(e) => setActorType(e.target.value)}>
            <option value="">All Actor Types</option>
            <option value="human">human</option>
            <option value="agent">agent</option>
            <option value="mcp">mcp</option>
          </select>
          <button className="btn-secondary" onClick={loadLogs}>
            Refresh
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l._id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString()}</td>
                  <td>
                    <span
                      className={`badge ${
                        l.actorType === 'mcp'
                          ? 'badge-amber'
                          : l.actorType === 'agent'
                          ? 'badge-blue'
                          : 'badge-green'
                      }`}
                    >
                      {l.actorType}
                    </span>
                  </td>
                  <td className="mono">{l.actorId}</td>
                  <td className="mono">{l.action}</td>
                  <td className="mono">
                    <span className="truncate" title={l.resource || '-'}>
                      {l.resource || '-'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${l.status === 'success' ? 'badge-green' : 'badge-red'}`}>
                      {l.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
