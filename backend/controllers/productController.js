const { z } = require('zod');
const Product = require('../models/Product');
const { logAudit } = require('../utils/audit');

const variantSchema = z.object({
  size: z.string().optional().default('Default'),
  color: z.string().optional().default('Default'),
  sku: z.string().optional().default(''),
  stock: z.coerce.number().int().min(0).optional().default(0),
});

const createProductSchema = z.object({
  title: z.string().min(1).max(200),
  sku: z.string().min(1).max(80).transform((s) => s.trim().toUpperCase()),
  category: z.string().optional().default('Uncategorized'),
  brand: z.string().optional().default('Blackberrys'),
  price: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0).optional().default(0),
  lowStockThreshold: z.coerce.number().int().min(0).optional().default(10),
  image: z.string().optional().default(''),
  variants: z.array(variantSchema).optional().default([]),
});

const updateProductSchema = createProductSchema.partial();

async function listProducts(req, res) {
  const { q = '', category = '', lowStock = '', page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));

  const filter = {};
  if (q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { sku: regex }, { category: regex }, { brand: regex }];
  }
  if (category.trim()) {
    filter.category = category.trim();
  }
  if (lowStock === 'true') {
    filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
  }

  const [products, total, categories] = await Promise.all([
    Product.find(filter)
      .sort({ updatedAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Product.countDocuments(filter),
    Product.distinct('category'),
  ]);

  res.json({
    products,
    categories: categories.filter(Boolean).sort(),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

async function getProduct(req, res) {
  const { id } = req.params;
  const product = id.match(/^[0-9a-fA-F]{24}$/)
    ? await Product.findById(id).lean()
    : await Product.findOne({ sku: id.toUpperCase() }).lean();

  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json({ product });
}

async function createProduct(req, res) {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product data' });
  }

  const exists = await Product.findOne({ sku: parsed.data.sku });
  if (exists) {
    return res.status(409).json({ error: `SKU ${parsed.data.sku} already exists` });
  }

  const product = await Product.create(parsed.data);

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'create_product',
    resource: `product:${product.sku}`,
    payload: { title: product.title, price: product.price, stock: product.stock },
    req,
  });

  res.status(201).json({ product });
}

async function updateProduct(req, res) {
  const parsed = updateProductSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update data' });
  }

  const product = await Product.findByIdAndUpdate(
    req.params.id,
    { $set: parsed.data },
    { new: true, runValidators: true }
  );

  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'update_product',
    resource: `product:${product.sku}`,
    payload: parsed.data,
    req,
  });

  res.json({ product });
}

async function deleteProduct(req, res) {
  const deleted = await Product.findByIdAndDelete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Product not found' });
  }

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'delete_product',
    resource: `product:${deleted.sku}`,
    payload: { title: deleted.title },
    req,
  });

  res.json({ ok: true, deletedSku: deleted.sku });
}

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct };
