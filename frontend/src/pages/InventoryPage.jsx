import React, { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../AuthContext';

export default function InventoryPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'inventory_manager';

  const [items, setItems] = useState([]);
  const [lowStock, setLowStock] = useState(false);
  const [q, setQ] = useState('');
  const [edits, setEdits] = useState({});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function loadInventory() {
    try {
      const res = await api.get('/api/inventory', {
        params: { lowStock: lowStock ? 'true' : '', q },
      });
      setItems(res.data.items);
      const map = {};
      res.data.items.forEach((it) => {
        map[it.sku] = it.stock;
      });
      setEdits(map);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load inventory');
    }
  }

  useEffect(() => {
    loadInventory();
  }, [lowStock]);

  async function saveStock(sku) {
    setMsg('');
    setError('');
    try {
      await api.patch(`/api/inventory/${sku}`, {
        stock: Number(edits[sku]),
        reason: 'Manual admin stock edit',
      });
      setMsg(`Updated stock for ${sku}`);
      loadInventory();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update stock');
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Inventory Management</h1>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            loadInventory();
          }}
        >
          <input
            placeholder="Filter by SKU or title..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={lowStock}
              onChange={(e) => setLowStock(e.target.checked)}
            />
            Show Low Stock Only
          </label>
          <button type="submit" className="btn-secondary">
            Filter
          </button>
        </form>

        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Product</th>
              <th>Category</th>
              <th>Threshold</th>
              <th>Status</th>
              <th>Stock</th>
              {canEdit && <th>Update</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const isLow = it.stock <= it.lowStockThreshold;
              return (
                <tr key={it.sku}>
                  <td className="mono">{it.sku}</td>
                  <td>{it.title}</td>
                  <td>{it.category}</td>
                  <td>{it.lowStockThreshold}</td>
                  <td>
                    <span className={`badge ${isLow ? 'badge-red' : 'badge-green'}`}>
                      {isLow ? 'Low Stock' : 'Healthy'}
                    </span>
                  </td>
                  <td>
                    {canEdit ? (
                      <input
                        type="number"
                        min="0"
                        style={{ width: 85 }}
                        value={edits[it.sku] ?? it.stock}
                        onChange={(e) => setEdits({ ...edits, [it.sku]: e.target.value })}
                      />
                    ) : (
                      it.stock
                    )}
                  </td>
                  {canEdit && (
                    <td>
                      <button className="btn-sm" onClick={() => saveStock(it.sku)}>
                        Save
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
