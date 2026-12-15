const mongoose = require('mongoose');

const agentClientSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  apiKeyHash: { type: String, required: true, unique: true },
  keyPrefix: { type: String, default: '' }, // Non-secret prefix for display in Admin UI
  scopes: {
    type: [String],
    default: ['read:catalog', 'read:inventory'],
  },
  active: { type: Boolean, default: true },
  lastUsedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('AgentClient', agentClientSchema);
