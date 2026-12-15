import React, { useEffect, useState } from 'react';
import api from '../api';

export default function SalesPage() {
  const [sales, setSales] = useState([]);
  const [channel, setChannel] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [error, setError] = useState('');

  async function loadSales(targetPage = page) {
    try {
      const res = await api.get('/api/sales', {
        params: { channel, q, page: targetPage, limit: 25 },
      });
      setSales(res.data.sales);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load sales');
    }
  }

  useEffect(() => {
    loadSales(1);
    setPage(1);
  }, [channel]);

  return (
    <div>
      <div className="page-header">
        <h1>Sales Records ({pagination.total})</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadSales(1);
          }}
        >
          <input
            placeholder="Search SKU or product..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">All Channels</option>
            <option value="Online">Online</option>
            <option value="D2C Web">D2C Web</option>
            <option value="Marketplace">Marketplace</option>
            <option value="Retail POS">Retail POS</option>
          </select>
          <button type="submit" className="btn-secondary">
            Filter
          </button>
        </form>

        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>SKU</th>
              <th>Product</th>
              <th>Channel</th>
              <th>Qty</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((s) => (
              <tr key={s._id}>
                <td>{new Date(s.date).toISOString().slice(0, 10)}</td>
                <td className="mono">{s.productSku}</td>
                <td>{s.productTitle}</td>
                <td>
                  <span className="badge badge-blue">{s.channel}</span>
                </td>
                <td>{s.qty}</td>
                <td>₹{Number(s.amount).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="toolbar" style={{ marginTop: 14, marginBottom: 0 }}>
          <button
            className="btn-secondary btn-sm"
            disabled={page <= 1}
            onClick={() => {
              const next = page - 1;
              setPage(next);
              loadSales(next);
            }}
          >
            Prev
          </button>
          <span style={{ fontSize: 13 }}>
            Page {page} of {pagination.totalPages}
          </span>
          <button
            className="btn-secondary btn-sm"
            disabled={page >= pagination.totalPages}
            onClick={() => {
              const next = page + 1;
              setPage(next);
              loadSales(next);
            }}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
