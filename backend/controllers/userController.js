const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const { logAudit } = require('../utils/audit');

const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['admin', 'inventory_manager', 'analyst']),
});

async function listUsers(req, res) {
  const users = await User.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
  res.json({ users });
}

async function createUser(req, res) {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user payload' });
  }

  const { name, email, password, role } = parsed.data;
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(409).json({ error: 'Email already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email: email.toLowerCase(), passwordHash, role });

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'create_user',
    resource: `user:${user.email}`,
    payload: { role },
    req,
  });

  res.status(201).json({
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    },
  });
}

async function deleteUser(req, res) {
  const { id } = req.params;
  if (String(req.user._id) === String(id)) {
    return res.status(400).json({ error: 'Cannot delete your own admin account' });
  }

  const deleted = await User.findByIdAndDelete(id);
  if (!deleted) {
    return res.status(404).json({ error: 'User not found' });
  }

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'delete_user',
    resource: `user:${deleted.email}`,
    req,
  });

  res.json({ ok: true, deletedId: id });
}

module.exports = { listUsers, createUser, deleteUser };
