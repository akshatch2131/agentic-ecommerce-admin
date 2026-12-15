import React, { useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api, { downloadFile } from '../utils/api';
import {
  CHART_PALETTE,
  TOOLTIP_STYLE,
  formatCompactNumber,
  formatFullNumber,
  groupPieSlices,
  isRevenueSpec,
  normalizeChartData,
  truncateLabel,
} from '../utils/chartHelpers';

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

function ChartBlock({ spec }) {
  if (!spec || !spec.xKey || !spec.yKey) {
    return <div className="chart-empty">No chart specification returned.</div>;
  }

  const data = normalizeChartData(spec.data, spec.xKey, spec.yKey);
  if (data.length === 0) {
    return <div className="chart-empty">No data available for this chart.</div>;
  }

  const isRev = isRevenueSpec(spec);

  if (spec.type === 'table') {
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Details</th>
              <th className="num">Value</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => {
              const detail = row.title || row.category || '-';
              return (
                <tr key={idx}>
                  <td className="mono">{row[spec.xKey]}</td>
                  <td>
                    <span className="truncate" title={detail}>
                      {detail}
                    </span>
                  </td>
                  <td className="num">{formatFullNumber(row[spec.yKey], isRev)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (spec.type === 'pie') {
    const pieData = groupPieSlices(data, spec.xKey, spec.yKey, 5);
    const total = pieData.reduce((s, item) => s + Number(item[spec.yKey] || 0), 0);
    return (
      <div className="chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
            <Pie
              data={pieData}
              dataKey={spec.yKey}
              nameKey={spec.xKey}
              cx="50%"
              cy="45%"
              outerRadius={90}
              innerRadius={42}
              paddingAngle={2}
            >
              {pieData.map((_, i) => (
                <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              formatter={(val, name) => {
                const pct = total > 0 ? ((Number(val) / total) * 100).toFixed(1) : '0.0';
                return [`${formatFullNumber(val, isRev)} (${pct}%)`, name];
              }}
            />
            <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const hasLongLabels = data.some((d) => String(d[spec.xKey] || '').length > 10);

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        {spec.type === 'line' ? (
          <LineChart
            data={data}
            margin={{ top: 12, right: 20, left: 10, bottom: hasLongLabels ? 52 : 24 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis
              dataKey={spec.xKey}
              interval="preserveStartEnd"
              minTickGap={16}
              tickMargin={8}
              angle={hasLongLabels ? -30 : 0}
              textAnchor={hasLongLabels ? 'end' : 'middle'}
              height={hasLongLabels ? 62 : 34}
              tick={{ fontSize: 12, fill: '#4b5563' }}
              tickFormatter={(v) => truncateLabel(v, 15)}
            />
            <YAxis
              width={68}
              tickMargin={6}
              tick={{ fontSize: 12, fill: '#4b5563' }}
              tickFormatter={(v) => formatCompactNumber(v, isRev)}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelFormatter={(label, payload) => payload?.[0]?.payload?.title || label}
              formatter={(val) => [formatFullNumber(val, isRev), isRev ? 'Revenue' : 'Value']}
            />
            <Line
              type="monotone"
              dataKey={spec.yKey}
              stroke={CHART_PALETTE[0]}
              strokeWidth={2.5}
              dot={{ r: 4 }}
            />
          </LineChart>
        ) : (
          <BarChart
            data={data}
            margin={{ top: 12, right: 20, left: 10, bottom: hasLongLabels ? 56 : 28 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis
              dataKey={spec.xKey}
              interval={0}
              tickMargin={8}
              angle={hasLongLabels ? -30 : 0}
              textAnchor={hasLongLabels ? 'end' : 'middle'}
              height={hasLongLabels ? 66 : 36}
              tick={{ fontSize: 12, fill: '#4b5563' }}
              tickFormatter={(v) => truncateLabel(v, 15)}
            />
            <YAxis
              width={68}
              tickMargin={6}
              tick={{ fontSize: 12, fill: '#4b5563' }}
              tickFormatter={(v) => formatCompactNumber(v, isRev)}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelFormatter={(label, payload) => payload?.[0]?.payload?.title || label}
              formatter={(val) => [formatFullNumber(val, isRev), isRev ? 'Revenue' : 'Value']}
            />
            <Bar
              dataKey={spec.yKey}
              fill={CHART_PALETTE[0]}
              radius={[4, 4, 0, 0]}
              maxBarSize={56}
            />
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
        <div className="chat-thread">
          {messages.map((m, idx) => {
            const bubbleClass =
              m.role === 'user'
                ? 'user'
                : m.meta?.status === 'blocked'
                ? 'blocked'
                : 'assistant';
            return (
              <div key={idx} className={`chat-bubble ${bubbleClass}`}>
                <div>{m.text}</div>

                {m.meta?.tool && (
                  <div className="chat-meta">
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
                <div className="table-wrap" style={{ marginTop: 8 }}>
                  <table style={{ background: '#fff', color: '#111827' }}>
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Title</th>
                        <th>Category</th>
                        <th className="num">Price</th>
                        <th className="num">Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.meta.data.map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td className="mono">{row.sku}</td>
                          <td>
                            <span className="truncate" title={row.title}>
                              {row.title}
                            </span>
                          </td>
                          <td>{row.category}</td>
                          <td className="num">{formatFullNumber(row.price, true)}</td>
                          <td className="num">{formatFullNumber(row.stock)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {m.meta?.dashboard && (
                <div className="chat-chart-wrap">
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
            );
          })}
        </div>

        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt();
          }}
        >
          <input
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
