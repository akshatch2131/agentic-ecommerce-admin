const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actorType: { type: String, enum: ['human', 'agent', 'mcp'], required: true },
  actorId: { type: String, required: true },
  action: { type: String, required: true },
  resource: { type: String, default: '' },
  payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, default: 'success' },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
