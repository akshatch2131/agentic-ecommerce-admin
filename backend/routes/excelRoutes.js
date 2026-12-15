const router = require('express').Router();
const multer = require('multer');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const {
  uploadInventory,
  uploadSales,
  downloadInventory,
  downloadSales,
} = require('../controllers/excelController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.post(
  '/upload/inventory',
  verifyToken,
  allowRoles('admin', 'inventory_manager'),
  upload.single('file'),
  asyncHandler(uploadInventory)
);

router.post(
  '/upload/sales',
  verifyToken,
  allowRoles('admin', 'inventory_manager'),
  upload.single('file'),
  asyncHandler(uploadSales)
);

router.get(
  '/download/inventory',
  verifyToken,
  allowRoles('admin', 'inventory_manager', 'analyst'),
  asyncHandler(downloadInventory)
);

router.get(
  '/download/sales',
  verifyToken,
  allowRoles('admin', 'inventory_manager', 'analyst'),
  asyncHandler(downloadSales)
);

module.exports = router;
