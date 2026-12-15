import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@blackberrys-demo.com', pass: 'Admin@123' },
  { label: 'Inventory Mgr', email: 'manager@blackberrys-demo.com', pass: 'Manager@123' },
  { label: 'Analyst', email: 'analyst@blackberrys-demo.com', pass: 'Analyst@123' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@blackberrys-demo.com');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-box">
        <h2 style={{ marginTop: 0, marginBottom: 6 }}>Agentic E-Com Admin</h2>
        <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0, marginBottom: 18 }}>
          Sign in to manage catalog, inventory, sales, and AI agents.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="form-field">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-field">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: 18, borderTop: '1px solid #e5e7eb', paddingTop: 14 }}>
          <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
            Demo quick-fill credentials:
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.label}
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
