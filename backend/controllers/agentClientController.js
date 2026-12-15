const crypto = require('crypto');
const { z } = require('zod');
const AgentClient = require('../models/AgentClient');
const { logAudit } = require('../utils/audit');

const ALL_SCOPES = ['read:catalog', 'read:inventory', 'write:inventory', 'read:sales', 'read:admin'];

const createAgentSchema = z.object({
  name: z.string().min(2).max(100),
  scopes: z.array(z.enum(ALL_SCOPES)).min(1),
});

async function listAgentClients(req, res) {
  const clients = await AgentClient.find()
    .select('-apiKeyHash')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ clients, availableScopes: ALL_SCOPES });
}

async function createAgentClient(req, res) {
  const parsed = createAgentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid agent payload' });
  }

  const plainKey = `ag_${crypto.randomBytes(18).toString('hex')}`;
  const apiKeyHash = crypto.createHash('sha256').update(plainKey).digest('hex');

  const client = await AgentClient.create({
    name: parsed.data.name,
    apiKeyHash,
    keyPrefix: plainKey.slice(0, 11),
    scopes: parsed.data.scopes,
    active: true,
  });

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'create_agent_key',
    resource: `agent:${client.name}`,
    payload: { scopes: client.scopes },
    req,
  });

  // Plaintext apiKey is returned ONCE here and never stored
  res.status(201).json({
    client: {
      _id: client._id,
      name: client.name,
      keyPrefix: client.keyPrefix,
      scopes: client.scopes,
      active: client.active,
      createdAt: client.createdAt,
    },
    apiKey: plainKey,
  });
}

async function revokeAgentClient(req, res) {
  const { id } = req.params;
  const client = await AgentClient.findByIdAndUpdate(
    id,
    { $set: { active: false } },
    { new: true }
  ).select('-apiKeyHash');

  if (!client) {
    return res.status(404).json({ error: 'Agent client not found' });
  }

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'revoke_agent_key',
    resource: `agent:${client.name}`,
    req,
  });

  res.json({ client });
}

module.exports = { listAgentClients, createAgentClient, revokeAgentClient, ALL_SCOPES };
