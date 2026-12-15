const XLSX = require('xlsx');
const { parse } = require('csv-parse/sync');
const { z } = require('zod');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const { logAudit } = require('../utils/audit');

function parseSpreadsheetBuffer(file) {
  const name = (file.originalname || '').toLowerCase();
  if (name.endsWith('.csv') || file.mimetype === 'text/csv') {
    return parse(file.buffer.toString('utf-8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  }
  const wb = XLSX.read(file.buffer, { type: 'buffer' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
}

const inventoryRowSchema = z.object({
  sku: z.string().trim().min(1, 'sku is required').transform((s) => s.toUpperCase()),
  title: z.string().trim().min(1, 'title is required'),
  category: z.string().trim().optional().default('Uncategorized'),
  brand: z.string().trim().optional().default('Blackberrys'),
  price: z.coerce.number({ invalid_type_error: 'price must be a number' }).min(0, 'price must be >= 0'),
  stock: z.coerce
    .number({ invalid_type_error: 'stock must be an integer' })
    .int('stock must be an integer')
    .min(0, 'stock must be >= 0'),
  lowStockThreshold: z.coerce.number().int().min(0).optional().default(10),
});

const salesRowSchema = z.object({
  productSku: z.string().trim().min(1, 'productSku is required').transform((s) => s.toUpperCase()),
  productTitle: z.string().trim().optional().default(''),
  qty: z.coerce.number({ invalid_type_error: 'qty must be an integer' }).int().min(1, 'qty must be >= 1'),
  amount: z.coerce.number({ invalid_type_error: 'amount must be a number' }).min(0, 'amount must be >= 0'),
  date: z
    .string()
    .optional()
    .transform((val) => (val ? new Date(val) : new Date()))
    .refine((d) => !Number.isNaN(d.getTime()), 'date must be valid ISO/date string'),
  channel: z.string().trim().optional().default('Online'),
});

async function uploadInventory(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload an .xlsx or .csv file under field "file"' });
  }

  let rows;
  try {
    rows = parseSpreadsheetBuffer(req.file);
  } catch (err) {
    return res.status(400).json({ error: `Failed to parse file: ${err.message}` });
  }

  if (!rows.length) {
    return res.status(400).json({ error: 'Uploaded file contains no data rows' });
  }

  const requiredCols = ['sku', 'title', 'price', 'stock'];
  const presentCols = Object.keys(rows[0]).map((c) => c.trim());
  const missingCols = requiredCols.filter((c) => !presentCols.includes(c));
  if (missingCols.length) {
    return res.status(400).json({
      error: `Missing required columns: ${missingCols.join(', ')}. Expected: sku, title, category, brand, price, stock, lowStockThreshold`,
    });
  }

  let inserted = 0;
  let updated = 0;
  let failed = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNum = i + 2; // +1 header, +1 1-indexed
    const parsed = inventoryRowSchema.safeParse(rows[i]);
    if (!parsed.success) {
      failed += 1;
      errors.push({
        row: rowNum,
        sku: rows[i]?.sku || '',
        message: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
      });
      continue;
    }

    const data = parsed.data;
    const existing = await Product.findOne({ sku: data.sku });
    if (existing) {
      await Product.updateOne({ _id: existing._id }, { $set: data });
      updated += 1;
    } else {
      await Product.create(data);
      inserted += 1;
    }
  }

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'upload_inventory',
    resource: req.file.originalname,
    payload: { inserted, updated, failed },
    req,
  });

  res.json({ inserted, updated, failed, errors });
}

async function uploadSales(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload an .xlsx or .csv file under field "file"' });
  }

  let rows;
  try {
    rows = parseSpreadsheetBuffer(req.file);
  } catch (err) {
    return res.status(400).json({ error: `Failed to parse file: ${err.message}` });
  }

  if (!rows.length) {
    return res.status(400).json({ error: 'Uploaded file contains no data rows' });
  }

  const requiredCols = ['productSku', 'qty', 'amount'];
  const presentCols = Object.keys(rows[0]).map((c) => c.trim());
  const missingCols = requiredCols.filter((c) => !presentCols.includes(c));
  if (missingCols.length) {
    return res.status(400).json({
      error: `Missing required columns: ${missingCols.join(', ')}. Expected: productSku, productTitle, qty, amount, date, channel`,
    });
  }

  let inserted = 0;
  const updated = 0;
  let failed = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNum = i + 2;
    const raw = { ...rows[i], date: rows[i].date ? String(rows[i].date) : undefined };
    const parsed = salesRowSchema.safeParse(raw);
    if (!parsed.success) {
      failed += 1;
      errors.push({
        row: rowNum,
        sku: rows[i]?.productSku || '',
        message: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
      });
      continue;
    }

    const data = parsed.data;
    if (!data.productTitle) {
      const prod = await Product.findOne({ sku: data.productSku }).select('title').lean();
      data.productTitle = prod ? prod.title : data.productSku;
    }

    await Sale.create(data);
    inserted += 1;
  }

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'upload_sales',
    resource: req.file.originalname,
    payload: { inserted, updated, failed },
    req,
  });

  res.json({ inserted, updated, failed, errors });
}

function sendWorkbook(res, rows, sheetName, fileBase, format) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.csv"`);
    return res.send(csv);
  }

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.xlsx"`);
  return res.send(buffer);
}

async function downloadInventory(req, res) {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const lowStock = req.query.lowStock === 'true';

  const filter = lowStock ? { $expr: { $lte: ['$stock', '$lowStockThreshold'] } } : {};
  const products = await Product.find(filter).sort({ sku: 1 }).lean();

  const rows = products.map((p) => ({
    sku: p.sku,
    title: p.title,
    category: p.category,
    brand: p.brand,
    price: p.price,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
  }));

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'download_inventory',
    resource: `inventory.${format}`,
    payload: { lowStock, count: rows.length },
    req,
  });

  return sendWorkbook(
    res,
    rows,
    'Inventory',
    lowStock ? 'inventory-low-stock' : 'inventory',
    format
  );
}

async function downloadSales(req, res) {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const sales = await Sale.find().sort({ date: -1 }).lean();

  const rows = sales.map((s) => ({
    productSku: s.productSku,
    productTitle: s.productTitle,
    qty: s.qty,
    amount: s.amount,
    date: new Date(s.date).toISOString().slice(0, 10),
    channel: s.channel,
  }));

  await logAudit({
    actorType: 'human',
    actorId: req.user.email,
    action: 'download_sales',
    resource: `sales.${format}`,
    payload: { count: rows.length },
    req,
  });

  return sendWorkbook(res, rows, 'Sales', 'sales', format);
}

module.exports = { uploadInventory, uploadSales, downloadInventory, downloadSales };
