const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { agentRateLimiter, verifyAgent, requireScope } = require('../middleware/agentAuth');
const {
  agentLogin,
  getCatalog,
  getProductBySku,
  getInventory,
  updateInventory,
  getSalesSummary,
  getAdminInfo,
  getOpenApiSpec,
} = require('../controllers/agentController');

router.use(agentRateLimiter);

router.post('/auth/login', asyncHandler(agentLogin));
router.get('/openapi.json', getOpenApiSpec);

router.get('/catalog', verifyAgent, requireScope('read:catalog'), asyncHandler(getCatalog));
router.get('/products/:sku', verifyAgent, requireScope('read:catalog'), asyncHandler(getProductBySku));
router.get('/inventory', verifyAgent, requireScope('read:inventory'), asyncHandler(getInventory));
router.post(
  '/inventory/update',
  verifyAgent,
  requireScope('write:inventory'),
  asyncHandler(updateInventory)
);
router.get('/sales/summary', verifyAgent, requireScope('read:sales'), asyncHandler(getSalesSummary));
router.get('/admin/info', verifyAgent, requireScope('read:admin'), asyncHandler(getAdminInfo));

module.exports = router;
