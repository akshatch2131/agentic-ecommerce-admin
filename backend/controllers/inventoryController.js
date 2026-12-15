const { z } = require('zod');
const Product = require('../models/Product');
const { logAudit } = require('../utils/audit');

const patchStockSchema = z.object({
  stock: z.coerce.number().int().min(0).optional(),
  delta: z.coerce.number().int().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  reason: z.string().max(200).optional(),
});

async function listInventory(req, res) {
  const { lowStock = '', q = '' } = req.query;
  const filter = {};
  if (lowStock === 'true') {
    filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
  }
  if (q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { sku: regex }, { category: regex }];
  }

  const items = await Product.find(filter)
    .select('sku title category brand price stock lowStockThreshold updatedAt')
    .sort({ stock: 1 })
    .lean();

  const lowStockCount = items.filter((p) => p.stock <= p.lowStockThreshold).length;
  res.json({ items, total: items.length, lowStockCount });
}

async function updateInventoryStock(req, res) {
  const parsed = patchStockSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stock payload' });
  }

  const sku = req.params.sku.trim().toUpperCase();
  const product = await Product.findOne({ sku });
  if (!product) {
    return res.status(404).json({ error: `Product with SKU ${sku} not found` });
  }

  let nextStock = product.stock;
  if (typeof parsed.data.stock === 'number') {
    nextStock = parsed.data.stock;
  } else if (typeof parsed.data.delta === 'number') {
    nextStock = product.stock + parsed.data.delta;
  }

  if (nextStock < 0) {
    return res.status(400).json({ error: 'Resulting stock cannot be negative' });
  }

  const previousStock = product.stock;
  product.stock = nextStock;
  if (typeof parsed.data.lowStockThreshold === 'number') {
    product.lowStockThreshold = parsed.data.lowStockThreshold;
  }
  await product.save();

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'update_stock',
    resource: `product:${product.sku}`,
    payload: { previousStock, newStock: product.stock, reason: parsed.data.reason || '' },
    req,
  });

  res.json({ product });
}

module.exports = { listInventory, updateInventoryStock };
