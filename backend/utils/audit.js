const AuditLog = require('../models/AuditLog');

/**
 * Record an audit log entry without blocking the main API response on failure.
 */
async function logAudit({
  actorType = 'human',
  actorId = 'anonymous',
  action,
  resource = '',
  payload = {},
  status = 'success',
  req = null,
}) {
  try {
    const ip = req
      ? req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || ''
      : '';
    await AuditLog.create({
      actorType,
      actorId: String(actorId),
      action,
      resource,
      payload,
      status,
      ip,
    });
  } catch (err) {
    console.error('AuditLog write failed:', err.message);
  }
}

module.exports = { logAudit };
