import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import InventoryPage from './pages/InventoryPage';
import SalesPage from './pages/SalesPage';
import UploadDownloadPage from './pages/UploadDownloadPage';
import PromptConsolePage from './pages/PromptConsolePage';
import AgentSitePage from './pages/AgentSitePage';
import UsersPage from './pages/UsersPage';
import AgentKeysPage from './pages/AgentKeysPage';
import AuditLogsPage from './pages/AuditLogsPage';

function PrivateRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 24 }}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route path="upload-download" element={<UploadDownloadPage />} />
            <Route path="prompt" element={<PromptConsolePage />} />
            <Route path="agent-site" element={<AgentSitePage />} />
            <Route
              path="users"
              element={
                <PrivateRoute roles={['admin']}>
                  <UsersPage />
                </PrivateRoute>
              }
            />
            <Route
              path="agent-keys"
              element={
                <PrivateRoute roles={['admin']}>
                  <AgentKeysPage />
                </PrivateRoute>
              }
            />
            <Route
              path="audit-logs"
              element={
                <PrivateRoute roles={['admin']}>
                  <AuditLogsPage />
                </PrivateRoute>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
