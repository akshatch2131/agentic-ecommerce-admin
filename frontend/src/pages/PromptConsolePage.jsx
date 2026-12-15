import React, { useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api, { downloadFile } from '../api';

const EXAMPLE_PROMPTS = [
  'Show low stock products',
  'Build dashboard for top products as bar chart',
  'Build dashboard for sales by month',
  'Download low stock inventory as excel',
  'Upload inventory file',
  'Update stock for BB-SHRT-001-38 to 25',
  'Create product called Merino Scarf sku BB-SCARF-01 price 1495 stock 18',
  'Delete product BB-SCARF-01',
];

const PIE_COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];

function ChartBlock({ spec }) {
  if (!spec || !spec.data) return null;
  if (spec.type === 'table') {
    return (
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Details</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {spec.data.map((row, idx) => (
            <tr key={idx}>
              <td className="mono">{row[spec.xKey]}</td>
              <td>{row.title || row.category || '-'}</td>
              <td>{row[spec.yKey]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer>
        {spec.type === 'line' ? (
          <LineChart data={spec.data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={spec.xKey} />
            <YAxis />
            <Tooltip />
            <Line type="monotone" dataKey={spec.yKey} stroke="#2563eb" strokeWidth={2} />
          </LineChart>
        ) : spec.type === 'pie' ? (
          <PieChart>
            <Pie
              data={spec.data}
              dataKey={spec.yKey}
              nameKey={spec.xKey}
              cx="50%"
              cy="50%"
              outerRadius={80}
              label
            >
              {spec.data.map((_, i) => (
                <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        ) : (
          <BarChart data={spec.data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={spec.xKey} />
            <YAxis />
            <Tooltip />
            <Bar dataKey={spec.yKey} fill="#2563eb" />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export default function PromptConsolePage() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Ask me to search products, update stock, export Excel/CSV, upload spreadsheets, or build dashboards.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [pinned, setPinned] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('pinnedDashboards') || '[]');
    } catch {
      return [];
    }
  });
  const [uploadTarget, setUploadTarget] = useState('inventory');
  const fileInputRef = useRef(null);

  function savePin(spec) {
    const next = [...pinned, { ...spec, pinnedAt: Date.now() }];
    setPinned(next);
    sessionStorage.setItem('pinnedDashboards', JSON.stringify(next));
  }

  function removePin(idx) {
    const next = pinned.filter((_, i) => i !== idx);
    setPinned(next);
    sessionStorage.setItem('pinnedDashboards', JSON.stringify(next));
  }

  async function sendPrompt(promptText) {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: 'user', text }]);
    if (!promptText) setInput('');
    setLoading(true);

    try {
      const res = await api.post('/api/prompt', { message: text, history });
      const data = res.data;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.message,
          meta: data,
        },
      ]);

      if (data.action === 'open_upload_picker') {
        setUploadTarget(data.target || 'inventory');
        setTimeout(() => fileInputRef.current?.click(), 100);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.response?.data?.error || 'Prompt request failed.',
          meta: { status: 'error' },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(pendingId, msgIndex) {
    try {
      const res = await api.post(`/api/prompt/confirm/${pendingId}`);
      setMessages((prev) => [
        ...prev.map((m, i) => (i === msgIndex ? { ...m, handled: true } : m)),
        { role: 'assistant', text: res.data.message },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err.response?.data?.error || 'Confirmation failed.' },
      ]);
    }
  }

  async function handleCancel(pendingId, msgIndex) {
    await api.post(`/api/prompt/cancel/${pendingId}`).catch(() => {});
    setMessages((prev) => [
      ...prev.map((m, i) => (i === msgIndex ? { ...m, handled: true } : m)),
      { role: 'assistant', text: 'Cancelled pending action.' },
    ]);
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post(`/api/upload/${uploadTarget}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const d = res.data;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Uploaded ${file.name} (${uploadTarget}): inserted ${d.inserted}, updated ${d.updated}, failed ${d.failed}.`,
          meta: { uploadSummary: d },
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.response?.data?.error || 'Upload failed.',
          meta: { status: 'error' },
        },
      ]);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Prompt Console</h1>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        style={{ display: 'none' }}
        onChange={handleFileSelected}
      />

      <div className="card">
        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>Quick Prompts:</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {EXAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => sendPrompt(p)}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {pinned.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pinned Dashboards (In-Session)</h3>
          <div className="grid-2">
            {pinned.map((spec, idx) => (
              <div key={spec.pinnedAt} className="card" style={{ marginBottom: 0 }}>
                <div className="page-header" style={{ marginBottom: 8 }}>
                  <strong>{spec.title}</strong>
                  <button className="btn-secondary btn-sm" onClick={() => removePin(idx)}>
                    Unpin
                  </button>
                </div>
                <ChartBlock spec={spec} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 14 }}>
          {messages.map((m, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                background:
                  m.role === 'user'
                    ? '#2563eb'
                    : m.meta?.status === 'blocked'
                    ? '#fee2e2'
                    : '#f3f4f6',
                color:
                  m.role === 'user'
                    ? '#fff'
                    : m.meta?.status === 'blocked'
                    ? '#991b1b'
                    : '#111827',
                padding: '10px 14px',
                borderRadius: 8,
              }}
            >
              <div>{m.text}</div>

              {m.meta?.tool && (
                <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>
                  tool: <span className="mono">{m.meta.tool}</span> ({m.meta.provider})
                </div>
              )}

              {m.meta?.pendingAction && !m.handled && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    className="btn-danger btn-sm"
                    onClick={() => handleConfirm(m.meta.pendingAction.id, idx)}
                  >
                    Confirm Delete
                  </button>
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => handleCancel(m.meta.pendingAction.id, idx)}
                  >
                    Cancel
                  </button>
                </div>
              )}

              {m.meta?.action === 'open_upload_picker' && (
                <div style={{ marginTop: 8 }}>
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setUploadTarget(m.meta.target || 'inventory');
                      fileInputRef.current?.click();
                    }}
                  >
                    Choose {m.meta.target || 'inventory'} File (.xlsx / .csv)
                  </button>
                </div>
              )}

              {m.meta?.downloadUrl && (
                <div style={{ marginTop: 8 }}>
                  <button
                    className="btn-sm"
                    onClick={() => downloadFile(m.meta.downloadUrl, m.meta.filename)}
                  >
                    Download {m.meta.filename}
                  </button>
                </div>
              )}

              {m.meta?.data && !Array.isArray(m.meta.data) && (
                <pre
                  className="mono"
                  style={{
                    marginTop: 8,
                    background: '#fff',
                    color: '#111827',
                    padding: 10,
                    borderRadius: 6,
                    overflowX: 'auto',
                  }}
                >
                  {JSON.stringify(m.meta.data, null, 2)}
                </pre>
              )}

              {Array.isArray(m.meta?.data) && m.meta.data.length > 0 && (
                <table style={{ marginTop: 8, background: '#fff', color: '#111827' }}>
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.meta.data.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="mono">{row.sku}</td>
                        <td>{row.title}</td>
                        <td>{row.category}</td>
                        <td>₹{row.price}</td>
                        <td>{row.stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {m.meta?.dashboard && (
                <div style={{ marginTop: 10, background: '#fff', padding: 12, borderRadius: 6 }}>
                  <div className="page-header" style={{ marginBottom: 8 }}>
                    <strong>{m.meta.dashboard.title}</strong>
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => savePin(m.meta.dashboard)}
                    >
                      Pin Dashboard
                    </button>
                  </div>
                  <ChartBlock spec={m.meta.dashboard} />
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          className="toolbar"
          style={{ marginBottom: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt();
          }}
        >
          <input
            style={{ flex: 1 }}
            placeholder="e.g. Build dashboard for top products as bar chart..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" disabled={loading || !input.trim()}>
            {loading ? 'Running...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
}
