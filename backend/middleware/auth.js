const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Verify human JWT from Authorization: Bearer <token> (or ?token= for direct download links).
 */
async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token && req.method === 'GET' && req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-passwordHash').lean();
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Enforce role-based access control on authenticated human users.
 */
function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: requires role ${roles.join(' or ')}`,
      });
    }
    next();
  };
}

module.exports = { verifyToken, allowRoles };
