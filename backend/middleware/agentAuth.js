const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const AgentClient = require('../models/AgentClient');

function sendEnvelope(res, status, { success, data = null, meta = {}, error = null }) {
  return res.status(status).json({
    success,
    data,
    meta: { timestamp: new Date().toISOString(), ...meta },
    error,
  });
}

// Rate limiter for external Agent & MCP API traffic
const agentRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    sendEnvelope(res, 429, {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many agent requests, slow down.' },
    }),
});

/**
 * Verify short-lived Agent JWT signed with AGENT_JWT_SECRET.
 */
async function verifyAgent(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return sendEnvelope(res, 401, {
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Agent bearer token required' },
      });
    }

    const decoded = jwt.verify(token, process.env.AGENT_JWT_SECRET);
    const client = await AgentClient.findById(decoded.clientId).lean();
    if (!client || !client.active) {
      return sendEnvelope(res, 401, {
        success: false,
        error: { code: 'AGENT_REVOKED', message: 'Agent client is inactive or revoked' },
      });
    }

    req.agent = {
      id: client._id.toString(),
      name: client.name,
      scopes: client.scopes || [],
      actorType: req.headers['x-actor-type'] === 'mcp' ? 'mcp' : 'agent',
    };
    next();
  } catch (err) {
    return sendEnvelope(res, 401, {
      success: false,
      error: { code: 'INVALID_AGENT_TOKEN', message: 'Invalid or expired agent token' },
    });
  }
}

/**
 * Enforce required OAuth-style scope on an authenticated AgentClient.
 */
function requireScope(scope) {
  return (req, res, next) => {
    if (!req.agent || !req.agent.scopes.includes(scope)) {
      return sendEnvelope(res, 403, {
        success: false,
        error: {
          code: 'INSUFFICIENT_SCOPE',
          message: `Missing required scope: ${scope}`,
          requiredScope: scope,
          agentScopes: req.agent?.scopes || [],
        },
      });
    }
    next();
  };
}

module.exports = { sendEnvelope, agentRateLimiter, verifyAgent, requireScope };
