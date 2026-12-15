const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const { listUsers, createUser, deleteUser } = require('../controllers/userController');

router.use(verifyToken, allowRoles('admin'));
router.get('/', asyncHandler(listUsers));
router.post('/', asyncHandler(createUser));
router.delete('/:id', asyncHandler(deleteUser));

module.exports = router;
