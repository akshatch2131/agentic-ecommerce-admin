const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');

router.use(verifyToken);
router.get('/', allowRoles('admin', 'inventory_manager', 'analyst'), asyncHandler(listProducts));
router.get('/:id', allowRoles('admin', 'inventory_manager', 'analyst'), asyncHandler(getProduct));
router.post('/', allowRoles('admin', 'inventory_manager'), asyncHandler(createProduct));
router.patch('/:id', allowRoles('admin', 'inventory_manager'), asyncHandler(updateProduct));
router.put('/:id', allowRoles('admin', 'inventory_manager'), asyncHandler(updateProduct));
router.delete('/:id', allowRoles('admin', 'inventory_manager'), asyncHandler(deleteProduct));

module.exports = router;
