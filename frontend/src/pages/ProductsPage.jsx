import React, { useEffect, useState } from 'react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';

const emptyForm = {
  title: '',
  sku: '',
  category: 'Formal Shirts',
  brand: 'Blackberrys',
  price: 1995,
  stock: 20,
  lowStockThreshold: 10,
};

export default function ProductsPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'inventory_manager';

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [lowStock, setLowStock] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  async function loadProducts(targetPage = page) {
    try {
      const res = await api.get('/api/products', {
        params: { q, category, lowStock: lowStock ? 'true' : '', page: targetPage, limit: 15 },
      });
      setProducts(res.data.products);
      setCategories(res.data.categories || []);
      setPagination(res.data.pagination);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load products');
    }
  }

  useEffect(() => {
    loadProducts(1);
    setPage(1);
  }, [category, lowStock]);

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p._id);
    setForm({
      title: p.title,
      sku: p.sku,
      category: p.category,
      brand: p.brand,
      price: p.price,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      if (editingId) {
        await api.patch(`/api/products/${editingId}`, form);
      } else {
        await api.post('/api/products', form);
      }
      setModalOpen(false);
      loadProducts(page);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save product');
    }
  }

  async function handleDelete(p) {
    if (!window.confirm(`Delete product ${p.sku} (${p.title})?`)) return;
    try {
      await api.delete(`/api/products/${p._id}`);
      loadProducts(page);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete product');
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Products ({pagination.total})</h1>
        {canEdit && <button onClick={openAdd}>+ Add Product</button>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadProducts(1);
          }}
        >
          <input
            placeholder="Search title, SKU, category..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ minWidth: 230 }}
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={lowStock}
              onChange={(e) => setLowStock(e.target.checked)}
            />
            Low Stock Only
          </label>
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Title</th>
                <th>Category</th>
                <th className="num">Price</th>
                <th className="num">Stock</th>
                {canEdit && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const isOut = p.stock <= 0;
                const isLow = !isOut && p.stock <= p.lowStockThreshold;
                const badgeClass = isOut ? 'badge-red' : isLow ? 'badge-amber' : 'badge-green';
                const statusSuffix = isOut ? ' (Out)' : isLow ? ' (Low)' : '';
                return (
                  <tr key={p._id}>
                    <td className="mono">{p.sku}</td>
                    <td>
                      <span className="truncate" title={p.title}>
                        {p.title}
                      </span>
                    </td>
                    <td>{p.category}</td>
                    <td className="num">₹{Number(p.price).toLocaleString()}</td>
                    <td className="num">
                      <span className={`badge ${badgeClass}`}>
                        {p.stock}
                        {statusSuffix}
                      </span>
                    </td>
                    {canEdit && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn-secondary btn-sm" onClick={() => openEdit(p)}>
                            Edit
                          </button>
                          <button className="btn-danger btn-sm" onClick={() => handleDelete(p)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="toolbar" style={{ marginTop: 14, marginBottom: 0 }}>
          <button
            className="btn-secondary btn-sm"
            disabled={page <= 1}
            onClick={() => {
              const next = page - 1;
              setPage(next);
              loadProducts(next);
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
              loadProducts(next);
            }}
          >
            Next
          </button>
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>{editingId ? 'Edit Product' : 'Add Product'}</h3>
            <form onSubmit={handleSave} className="form-grid">
              <div className="form-field">
                <label>Title</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-field">
                <label>SKU</label>
                <input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  disabled={Boolean(editingId)}
                  required
                />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-field">
                  <label>Category</label>
                  <input
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Brand</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-field">
                  <label>Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label>Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="form-field">
                <label>Low Stock Threshold</label>
                <input
                  type="number"
                  min="0"
                  value={form.lowStockThreshold}
                  onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
