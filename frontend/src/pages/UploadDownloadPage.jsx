import React, { useState } from 'react';
import api, { downloadFile } from '../utils/api';
import { useAuth } from '../context/AuthContext';

export default function UploadDownloadPage() {
  const { user } = useAuth();
  const canUpload = user?.role === 'admin' || user?.role === 'inventory_manager';

  const [invFile, setInvFile] = useState(null);
  const [salesFile, setSalesFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleUpload(type, file) {
    if (!file) return;
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post(`/api/upload/${type}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult({ type, ...res.data });
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Excel &amp; CSV Upload / Download</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Upload Spreadsheets</h3>
          {!canUpload ? (
            <div className="alert alert-info">
              Role <strong>{user?.role}</strong> is read-only. Uploading is restricted to Admin and
              Inventory Manager.
            </div>
          ) : (
            <div className="form-grid">
              <div className="form-field">
                <label>
                  <strong>Inventory (.xlsx / .csv)</strong>
                </label>
                <small style={{ color: '#6b7280' }}>
                  Required columns: <code>sku, title, price, stock</code> (optional:{' '}
                  <code>category, brand, lowStockThreshold</code>)
                </small>
                <div className="toolbar" style={{ marginTop: 6, marginBottom: 0 }}>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => setInvFile(e.target.files[0])}
                  />
                  <button
                    disabled={!invFile || busy}
                    onClick={() => handleUpload('inventory', invFile)}
                  >
                    Upload Inventory
                  </button>
                </div>
              </div>

              <hr style={{ border: 0, borderTop: '1px solid #e5e7eb', width: '100%' }} />

              <div className="form-field">
                <label>
                  <strong>Sales (.xlsx / .csv)</strong>
                </label>
                <small style={{ color: '#6b7280' }}>
                  Required columns: <code>productSku, qty, amount</code> (optional:{' '}
                  <code>productTitle, date, channel</code>)
                </small>
                <div className="toolbar" style={{ marginTop: 6, marginBottom: 0 }}>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => setSalesFile(e.target.files[0])}
                  />
                  <button
                    disabled={!salesFile || busy}
                    onClick={() => handleUpload('sales', salesFile)}
                  >
                    Upload Sales
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Download Reports</h3>
          <p style={{ fontSize: 13, color: '#6b7280' }}>
            Export current inventory or sales records as Excel or CSV.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <button
                className="btn-secondary"
                onClick={() => downloadFile('/api/download/inventory?format=xlsx', 'inventory.xlsx')}
              >
                Inventory (.xlsx)
              </button>
              <button
                className="btn-secondary"
                onClick={() => downloadFile('/api/download/inventory?format=csv', 'inventory.csv')}
              >
                Inventory (.csv)
              </button>
            </div>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <button
                className="btn-secondary"
                onClick={() =>
                  downloadFile(
                    '/api/download/inventory?format=xlsx&lowStock=true',
                    'inventory-low-stock.xlsx'
                  )
                }
              >
                Low Stock Inventory (.xlsx)
              </button>
              <button
                className="btn-secondary"
                onClick={() =>
                  downloadFile(
                    '/api/download/inventory?format=csv&lowStock=true',
                    'inventory-low-stock.csv'
                  )
                }
              >
                Low Stock Inventory (.csv)
              </button>
            </div>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <button
                className="btn-secondary"
                onClick={() => downloadFile('/api/download/sales?format=xlsx', 'sales.xlsx')}
              >
                Sales (.xlsx)
              </button>
              <button
                className="btn-secondary"
                onClick={() => downloadFile('/api/download/sales?format=csv', 'sales.csv')}
              >
                Sales (.csv)
              </button>
            </div>
          </div>
        </div>
      </div>

      {result && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Upload Summary ({result.type})</h3>
          <div className="toolbar">
            <span className="badge badge-green">Inserted: {result.inserted}</span>
            <span className="badge badge-blue">Updated: {result.updated}</span>
            <span className={`badge ${result.failed > 0 ? 'badge-red' : 'badge-green'}`}>
              Failed: {result.failed}
            </span>
          </div>

          {result.errors?.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="num">Row #</th>
                    <th>SKU</th>
                    <th>Validation Error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.errors.map((err, idx) => (
                    <tr key={idx}>
                      <td className="num">{err.row}</td>
                      <td className="mono">{err.sku || '-'}</td>
                      <td style={{ color: '#991b1b' }}>{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
