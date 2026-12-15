const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const AgentClient = require('../models/AgentClient');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { logAudit } = require('../utils/audit');
const { sendEnvelope } = require('../middleware/agentAuth');

const agentLoginSchema = z.object({
  apiKey: z.string().trim().min(10, 'apiKey is required'),
});

const inventoryUpdateSchema = z
  .object({
    sku: z.string().trim().min(1).transform((s) => s.toUpperCase()),
    delta: z.coerce.number().int().optional(),
    newStock: z.coerce.number().int().min(0).optional(),
    reason: z.string().max(200).optional().default('Agent inventory update'),
  })
  .refine((d) => typeof d.delta === 'number' || typeof d.newStock === 'number', {
    message: 'Provide either delta or newStock',
  });

async function agentLogin(req, res) {
  const parsed = agentLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendEnvelope(res, 400, {
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'apiKey is required' },
    });
  }

  const hash = crypto.createHash('sha256').update(parsed.data.apiKey).digest('hex');
  const client = await AgentClient.findOne({ apiKeyHash: hash, active: true });
  if (!client) {
    return sendEnvelope(res, 401, {
      success: false,
      error: { code: 'INVALID_API_KEY', message: 'Invalid or revoked agent API key' },
    });
  }

  client.lastUsedAt = new Date();
  await client.save();

  const token = jwt.sign(
    { clientId: client._id.toString(), name: client.name, scopes: client.scopes },
    process.env.AGENT_JWT_SECRET,
    { expiresIn: '1h' }
  );

  const actorType = client.actorType === 'mcp' ? 'mcp' : 'agent';
  await logAudit({
    actorType,
    actorId: client.name,
    action: 'agent_login',
    resource: 'agent-auth',
    payload: { scopes: client.scopes },
    req,
  });

  return res.json({
    success: true,
    token,
    expiresIn: '1h',
    scopes: client.scopes,
    data: { token, expiresIn: '1h', scopes: client.scopes },
    meta: { agentName: client.name, timestamp: new Date().toISOString() },
    error: null,
  });
}

async function getCatalog(req, res) {
  const { q = '', category = '', page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));

  const filter = {};
  if (q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { sku: regex }, { category: regex }];
  }
  if (category.trim()) filter.category = category.trim();

  const [products, total] = await Promise.all([
    Product.find(filter)
      .select('sku title category brand price stock lowStockThreshold image variants -_id')
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Product.countDocuments(filter),
  ]);

  await logAudit({
    actorType: req.agent.actorType,
    actorId: req.agent.name,
    action: 'get_catalog',
    resource: 'catalog',
    payload: { q, category, page: pageNum },
    req,
  });

  return sendEnvelope(res, 200, {
    success: true,
    data: products,
    meta: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

async function getProductBySku(req, res) {
  const sku = req.params.sku.trim().toUpperCase();
  const product = await Product.findOne({ sku }).select('-_id -__v').lean();

  if (!product) {
    return sendEnvelope(res, 404, {
      success: false,
      error: { code: 'NOT_FOUND', message: `Product ${sku} not found` },
    });
  }

  await logAudit({
    actorType: req.agent.actorType,
    actorId: req.agent.name,
    action: 'get_product',
    resource: `product:${sku}`,
    req,
  });

  return sendEnvelope(res, 200, { success: true, data: product });
}

async function getInventory(req, res) {
  const lowStock = req.query.lowStock === 'true';
  const filter = lowStock ? { $expr: { $lte: ['$stock', '$lowStockThreshold'] } } : {};

  const items = await Product.find(filter)
    .select('sku title category price stock lowStockThreshold updatedAt -_id')
    .sort({ stock: 1 })
    .lean();

  await logAudit({
    actorType: req.agent.actorType,
    actorId: req.agent.name,
    action: 'get_inventory',
    resource: 'inventory',
    payload: { lowStock },
    req,
  });

  return sendEnvelope(res, 200, {
    success: true,
    data: items,
    meta: {
      total: items.length,
      lowStockOnly: lowStock,
    },
  });
}

async function updateInventory(req, res) {
  const parsed = inventoryUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendEnvelope(res, 400, {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid inventory update payload',
      },
    });
  }

  const { sku, delta, newStock, reason } = parsed.data;
  const product = await Product.findOne({ sku });
  if (!product) {
    return sendEnvelope(res, 404, {
      success: false,
      error: { code: 'NOT_FOUND', message: `Product ${sku} not found` },
    });
  }

  const previousStock = product.stock;
  const computedStock = typeof newStock === 'number' ? newStock : previousStock + delta;
  if (computedStock < 0) {
    return sendEnvelope(res, 400, {
      success: false,
      error: { code: 'INVALID_STOCK', message: 'Resulting stock cannot be negative' },
    });
  }

  product.stock = computedStock;
  await product.save();

  await logAudit({
    actorType: req.agent.actorType,
    actorId: req.agent.name,
    action: 'update_inventory',
    resource: `product:${sku}`,
    payload: { previousStock, newStock: computedStock, reason },
    req,
  });

  return sendEnvelope(res, 200, {
    success: true,
    data: {
      sku: product.sku,
      title: product.title,
      previousStock,
      stock: product.stock,
      lowStockThreshold: product.lowStockThreshold,
      reason,
    },
  });
}

async function getSalesSummary(req, res) {
  const { from, to, groupBy = 'month' } = req.query;
  const match = {};
  if (from || to) {
    match.date = {};
    if (from) match.date.$gte = new Date(from);
    if (to) match.date.$lte = new Date(to);
  }

  const [totalsAgg, byMonth, byChannel, topProducts] = await Promise.all([
    Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amount' },
          totalUnits: { $sum: '$qty' },
          orderCount: { $sum: 1 },
        },
      },
    ]),
    Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
          revenue: { $sum: '$amount' },
          units: { $sum: '$qty' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, key: '$_id', revenue: { $round: ['$revenue', 2] }, units: 1 } },
    ]),
    Sale.aggregate([
      { $match: match },
      { $group: { _id: '$channel', revenue: { $sum: '$amount' }, units: { $sum: '$qty' } } },
      { $sort: { revenue: -1 } },
      { $project: { _id: 0, key: '$_id', revenue: { $round: ['$revenue', 2] }, units: 1 } },
    ]),
    Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$productSku',
          title: { $first: '$productTitle' },
          revenue: { $sum: '$amount' },
          units: { $sum: '$qty' },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          key: '$_id',
          title: 1,
          revenue: { $round: ['$revenue', 2] },
          units: 1,
        },
      },
    ]),
  ]);

  const breakdown =
    groupBy === 'channel' ? byChannel : groupBy === 'product' ? topProducts : byMonth;

  await logAudit({
    actorType: req.agent.actorType,
    actorId: req.agent.name,
    action: 'get_sales_summary',
    resource: 'sales',
    payload: { from, to, groupBy },
    req,
  });

  return sendEnvelope(res, 200, {
    success: true,
    data: {
      totals: totalsAgg[0] || { totalRevenue: 0, totalUnits: 0, orderCount: 0 },
      groupBy,
      breakdown,
    },
  });
}

async function getAdminInfo(req, res) {
  const [usersCount, productsCount, salesCount, activeAgents, auditCount] = await Promise.all([
    User.countDocuments(),
    Product.countDocuments(),
    Sale.countDocuments(),
    AgentClient.countDocuments({ active: true }),
    AuditLog.countDocuments(),
  ]);

  await logAudit({
    actorType: req.agent.actorType,
    actorId: req.agent.name,
    action: 'get_admin_info',
    resource: 'admin',
    req,
  });

  return sendEnvelope(res, 200, {
    success: true,
    data: {
      brand: process.env.BRAND_DOMAIN || 'blackberrys.com',
      usersCount,
      productsCount,
      salesCount,
      activeAgents,
      auditCount,
    },
  });
}

function getOpenApiSpec(req, res) {
  const serverUrl = (process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`).replace(
    /\/+$/,
    ''
  );
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Agentic E-Commerce Agent API',
      version: '1.0.0',
      description: 'Scoped JSON API for AI agents and MCP servers.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        AgentBearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    paths: {
      '/api/agent/auth/login': {
        post: {
          summary: 'Exchange an Agent API key for a 1-hour Agent JWT',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', properties: { apiKey: { type: 'string' } }, required: ['apiKey'] },
              },
            },
          },
          responses: { '200': { description: 'Agent JWT + scopes' }, '401': { description: 'Invalid key' } },
        },
      },
      '/api/agent/catalog': {
        get: {
          summary: 'List/search products (scope: read:catalog)',
          security: [{ AgentBearerAuth: [] }],
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
          ],
          responses: { '200': { description: 'Paginated catalog envelope' } },
        },
      },
      '/api/agent/products/{sku}': {
        get: {
          summary: 'Fetch single product by SKU (scope: read:catalog)',
          security: [{ AgentBearerAuth: [] }],
          parameters: [{ name: 'sku', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Product details' }, '404': { description: 'Not found' } },
        },
      },
      '/api/agent/inventory': {
        get: {
          summary: 'Fetch inventory levels (scope: read:inventory)',
          security: [{ AgentBearerAuth: [] }],
          parameters: [{ name: 'lowStock', in: 'query', schema: { type: 'boolean' } }],
          responses: { '200': { description: 'Inventory array' } },
        },
      },
      '/api/agent/inventory/update': {
        post: {
          summary: 'Adjust stock by delta or newStock (scope: write:inventory)',
          security: [{ AgentBearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sku: { type: 'string' },
                    delta: { type: 'integer' },
                    newStock: { type: 'integer' },
                    reason: { type: 'string' },
                  },
                  required: ['sku'],
                },
              },
            },
          },
          responses: { '200': { description: 'Updated stock' }, '403': { description: 'Missing scope' } },
        },
      },
      '/api/agent/sales/summary': {
        get: {
          summary: 'Get sales totals & grouped breakdown (scope: read:sales)',
          security: [{ AgentBearerAuth: [] }],
          parameters: [
            { name: 'from', in: 'query', schema: { type: 'string' } },
            { name: 'to', in: 'query', schema: { type: 'string' } },
            { name: 'groupBy', in: 'query', schema: { type: 'string', enum: ['month', 'channel', 'product'] } },
          ],
          responses: { '200': { description: 'Sales summary' } },
        },
      },
      '/api/agent/admin/info': {
        get: {
          summary: 'Get system counts (scope: read:admin)',
          security: [{ AgentBearerAuth: [] }],
          responses: { '200': { description: 'Admin summary' }, '403': { description: 'Missing scope' } },
        },
      },
    },
  });
}

module.exports = {
  agentLogin,
  getCatalog,
  getProductBySku,
  getInventory,
  updateInventory,
  getSalesSummary,
  getAdminInfo,
  getOpenApiSpec,
};
