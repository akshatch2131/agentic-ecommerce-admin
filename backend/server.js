const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { connectDB } = require('./utils/db');

const REQUIRED_ENV = ['MONGO_URI', 'JWT_SECRET', 'AGENT_JWT_SECRET', 'PORT', 'FRONTEND_URL'];
for (const key of REQUIRED_ENV) {
  if (!process.env[key] || !process.env[key].trim()) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const app = express();

// Security & CORS middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL.split(',').map((s) => s.trim()).filter(Boolean),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Reject nested query objects (e.g. ?q[$ne]=...) to block NoSQL query-operator injection
app.use((req, res, next) => {
  for (const val of Object.values(req.query || {})) {
    if (typeof val === 'object' && val !== null) {
      return res.status(400).json({ error: 'Invalid query parameter format' });
    }
  }
  return next();
});

// Health check route
app.get('/api/health', (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const dbState = states[mongoose.connection.readyState] || 'unknown';
  res.json({
    ok: true,
    service: 'agentic-ecom-backend',
    db: dbState,
    timestamp: new Date().toISOString(),
  });
});

// Phase 1 API routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/agent-clients', require('./routes/agentClientRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/inventory', require('./routes/inventoryRoutes'));
app.use('/api/sales', require('./routes/salesRoutes'));
app.use('/api/audit-logs', require('./routes/auditRoutes'));
app.use('/api/prompt', require('./routes/promptRoutes'));
app.use('/api/agent', require('./routes/agentRoutes'));
app.use('/api', require('./routes/excelRoutes'));

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Generic error handler
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Uploaded file exceeds 5MB limit' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: err.message });
  }
  if (!err.status || err.status >= 500) {
    console.error(err);
  }
  return res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT;

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Backend listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
