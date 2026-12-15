const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken, allowRoles } = require('../middleware/auth');
const {
  listAgentClients,
  createAgentClient,
  revokeAgentClient,
} = require('../controllers/agentClientController');

router.use(verifyToken, allowRoles('admin'));
router.get('/', asyncHandler(listAgentClients));
router.post('/', asyncHandler(createAgentClient));
router.delete('/:id', asyncHandler(revokeAgentClient));

module.exports = router;
