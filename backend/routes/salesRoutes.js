const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const { listSales, getSalesSummary } = require('../controllers/salesController');

router.use(verifyToken, allowRoles('admin', 'inventory_manager', 'analyst'));
router.get('/', asyncHandler(listSales));
router.get('/summary', asyncHandler(getSalesSummary));

module.exports = router;
