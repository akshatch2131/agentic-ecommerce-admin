const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../middleware/auth');
const { handlePrompt, handleConfirm, handleCancel } = require('../controllers/promptController');

router.use(verifyToken);
router.post('/', asyncHandler(handlePrompt));
router.post('/confirm/:id', asyncHandler(handleConfirm));
router.post('/cancel/:id', asyncHandler(handleCancel));

module.exports = router;
