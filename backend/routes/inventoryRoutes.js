const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const { listInventory, updateInventoryStock } = require('../controllers/inventoryController');

router.use(verifyToken);
router.get('/', allowRoles('admin', 'inventory_manager', 'analyst'), asyncHandler(listInventory));
router.patch('/:sku', allowRoles('admin', 'inventory_manager'), asyncHandler(updateInventoryStock));

module.exports = router;
