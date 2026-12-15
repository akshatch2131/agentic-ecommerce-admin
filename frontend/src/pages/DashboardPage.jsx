import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api from '../utils/api';
import {
  CHART_PALETTE,
  TOOLTIP_STYLE,
  formatCompactNumber,
  formatFullNumber,
  normalizeChartData,
  truncateLabel,
} from '../utils/chartHelpers';

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/api/sales/summary')
      .then((res) => setSummary(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load dashboard'));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!summary) return <p>Loading dashboard...</p>;

  const { totals } = summary;
  const byMonth = normalizeChartData(summary.byMonth, 'month', 'revenue');
  const byChannel = normalizeChartData(summary.byChannel, 'channel', 'revenue');
  const topProducts = summary.topProducts || [];

  return (
    <div>
      <div className="page-header">
        <h1>Overview Dashboard</h1>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Revenue (6M)</div>
          <div className="kpi-value" title={formatFullNumber(totals.totalRevenue, true)}>
            {formatFullNumber(totals.totalRevenue, true)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Units Sold</div>
          <div className="kpi-value">{formatFullNumber(totals.totalUnits)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Orders</div>
          <div className="kpi-value">{formatFullNumber(totals.orderCount)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Active Products</div>
          <div className="kpi-value">{formatFullNumber(totals.totalProducts)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Low Stock Alerts</div>
          <div
            className="kpi-value"
            style={{ color: totals.lowStockProducts > 0 ? 'var(--danger)' : 'var(--success)' }}
          >
            {formatFullNumber(totals.lowStockProducts)}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Monthly Revenue</h3>
          {byMonth.length === 0 ? (
            <div className="chart-empty">No monthly revenue data yet.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={byMonth} margin={{ top: 12, right: 20, left: 10, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="month"
                    interval="preserveStartEnd"
                    minTickGap={20}
                    tickMargin={10}
                    padding={{ left: 14, right: 14 }}
                    tick={{ fontSize: 12, fill: '#4b5563' }}
                  />
                  <YAxis
                    width={68}
                    tickMargin={6}
                    tick={{ fontSize: 12, fill: '#4b5563' }}
                    tickFormatter={(v) => formatCompactNumber(v, true)}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val) => [formatFullNumber(val, true), 'Revenue']}
                  />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke={CHART_PALETTE[0]}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">Revenue by Channel</h3>
          {byChannel.length === 0 ? (
            <div className="chart-empty">No channel revenue data yet.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byChannel} margin={{ top: 12, right: 20, left: 10, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="channel"
                    interval={0}
                    tickMargin={10}
                    tick={{ fontSize: 12, fill: '#4b5563' }}
                    tickFormatter={(v) => truncateLabel(v, 14)}
                  />
                  <YAxis
                    width={68}
                    tickMargin={6}
                    tick={{ fontSize: 12, fill: '#4b5563' }}
                    tickFormatter={(v) => formatCompactNumber(v, true)}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val) => [formatFullNumber(val, true), 'Revenue']}
                  />
                  <Bar dataKey="revenue" fill={CHART_PALETTE[0]} radius={[4, 4, 0, 0]} maxBarSize={64} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">Top Selling Products</h3>
        {topProducts.length === 0 ? (
          <div className="chart-empty">No sales records available.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Title</th>
                  <th className="num">Units</th>
                  <th className="num">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((p) => (
                  <tr key={p.sku}>
                    <td className="mono">{p.sku}</td>
                    <td>
                      <span className="truncate" title={p.title}>
                        {p.title}
                      </span>
                    </td>
                    <td className="num">{formatFullNumber(p.units)}</td>
                    <td className="num">{formatFullNumber(p.revenue, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
