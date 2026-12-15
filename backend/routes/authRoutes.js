const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../middleware/auth');
const { login, me } = require('../controllers/authController');

router.post('/login', asyncHandler(login));
router.get('/me', verifyToken, asyncHandler(me));

module.exports = router;
