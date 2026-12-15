const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const { listAuditLogs } = require('../controllers/auditController');

router.get('/', verifyToken, allowRoles('admin'), asyncHandler(listAuditLogs));

module.exports = router;
