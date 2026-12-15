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
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
      return cb(null, true);
    }
    const err = new Error('Only .xlsx, .xls, or .csv files are allowed');
    err.status = 400;
    return cb(err);
  },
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
