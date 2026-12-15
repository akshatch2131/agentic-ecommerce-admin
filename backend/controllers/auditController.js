const AuditLog = require('../models/AuditLog');

async function listAuditLogs(req, res) {
  const { actorType = '', limit = '100' } = req.query;
  const limitNum = Math.min(200, Math.max(1, Number.parseInt(limit, 10) || 100));
  const filter = actorType ? { actorType } : {};

  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(limitNum).lean();
  res.json({ logs });
}

module.exports = { listAuditLogs };
