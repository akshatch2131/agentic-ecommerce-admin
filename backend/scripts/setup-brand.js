const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const XLSX = require('xlsx');
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { connectDB } = require('../utils/db');
const { fetchBrandCatalog, mapShopifyProducts } = require('../utils/shopifyMapper');
const Product = require('../models/Product');
const AgentClient = require('../models/AgentClient');
const AuditLog = require('../models/AuditLog');

function parseArgs(argv) {
  const args = { brand: process.env.BRAND_URL || process.env.BRAND_DOMAIN || 'blackberrys.com', file: '' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--brand' && argv[i + 1]) {
      args.brand = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--file' && argv[i + 1]) {
      args.file = argv[i + 1];
      i += 1;
    } else if (!argv[i].startsWith('--') && i === 0) {
      args.brand = argv[i];
    }
  }
  return args;
}

function loadFromSpreadsheet(filePath) {
  const abs = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Spreadsheet not found: ${abs}`);
  }
  const wb = XLSX.readFile(abs);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  return rows
    .filter((r) => r.sku && r.title)
    .map((r) => ({
      sku: String(r.sku).trim().toUpperCase(),
      title: String(r.title).trim(),
      category: String(r.category || 'Apparel').trim(),
      brand: String(r.brand || 'CustomBrand').trim(),
      price: Number(r.price) || 0,
      stock: Number.parseInt(r.stock, 10) || 0,
      lowStockThreshold: Number.parseInt(r.lowStockThreshold, 10) || 10,
      image: String(r.image || ''),
      variants: [],
    }));
}

function csvEscape(val) {
  const s = String(val ?? '');
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeShopifyExportCsv(products, outPath) {
  const headers = [
    'Handle',
    'Title',
    'Vendor',
    'Type',
    'Published',
    'Option1 Name',
    'Option1 Value',
    'Variant SKU',
    'Variant Inventory Qty',
    'Variant Price',
    'Image Src',
  ];

  const lines = [headers.join(',')];
  for (const p of products) {
    const handle = p.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const row = [
      handle || p.sku.toLowerCase(),
      p.title,
      p.brand || 'Brand',
      p.category || 'Apparel',
      'TRUE',
      'Size',
      p.variants?.[0]?.size || 'Default',
      p.sku,
      p.stock,
      p.price,
      p.image || '',
    ];
    lines.push(row.map(csvEscape).join(','));
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join('\n') + '\n');
}

async function main() {
  const { brand, file } = parseArgs(process.argv.slice(2));
  const cleanDomain = brand.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const brandLabel = cleanDomain.split('.')[0] || 'Brand';
  const rootDir = path.resolve(__dirname, '../..');
  const sampleDir = path.join(rootDir, 'sample-data');

  await connectDB();

  let products;
  let source;
  if (file) {
    products = loadFromSpreadsheet(file);
    source = file;
  } else {
    const fetched = await fetchBrandCatalog(cleanDomain, path.join(sampleDir, 'products.json'));
    source = fetched.source;
    products = mapShopifyProducts(fetched.rawProducts, brandLabel, 60);
  }

  for (const p of products) {
    await Product.findOneAndUpdate(
      { sku: p.sku },
      { $set: p },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const csvOutPath = path.join(sampleDir, 'shopify-export.csv');
  writeShopifyExportCsv(products, csvOutPath);

  // Create a brand-specific AgentClient key
  const plainKey = `ag_${brandLabel.toLowerCase().slice(0, 6)}_${crypto
    .randomBytes(16)
    .toString('hex')}`;
  const apiKeyHash = crypto.createHash('sha256').update(plainKey).digest('hex');
  const scopes = ['read:catalog', 'read:inventory', 'write:inventory', 'read:sales', 'read:admin'];

  await AgentClient.create({
    name: `${brandLabel} Setup Agent`,
    apiKeyHash,
    keyPrefix: plainKey.slice(0, 12),
    scopes,
    active: true,
  });

  const rawBackendUrl = (process.env.BACKEND_URL || '').trim();
  if (!rawBackendUrl) {
    throw new Error('Missing required environment variable: BACKEND_URL');
  }
  const backendUrl = rawBackendUrl.replace(/\/+$/, '');
  const agentConfig = {
    brand: cleanDomain,
    generatedAt: new Date().toISOString(),
    backendUrl,
    authEndpoint: `${backendUrl}/api/agent/auth/login`,
    openApiSpec: `${backendUrl}/api/agent/openapi.json`,
    scopes,
    endpoints: [
      { method: 'GET', path: '/api/agent/catalog', scope: 'read:catalog' },
      { method: 'GET', path: '/api/agent/products/:sku', scope: 'read:catalog' },
      { method: 'GET', path: '/api/agent/inventory', scope: 'read:inventory' },
      { method: 'POST', path: '/api/agent/inventory/update', scope: 'write:inventory' },
      { method: 'GET', path: '/api/agent/sales/summary', scope: 'read:sales' },
      { method: 'GET', path: '/api/agent/admin/info', scope: 'read:admin' },
    ],
  };

  const configPath = path.join(rootDir, 'agent-config.json');
  fs.writeFileSync(configPath, JSON.stringify(agentConfig, null, 2));

  await AuditLog.create({
    actorType: 'human',
    actorId: 'setup-brand-script',
    action: 'setup_brand',
    resource: cleanDomain,
    payload: { source, count: products.length },
    status: 'success',
  });

  console.log('\n=== BRAND SETUP COMPLETE ===');
  console.log(`Source           : ${source}`);
  console.log(`Products upserted: ${products.length}`);
  console.log(`Shopify CSV      : ${csvOutPath}`);
  console.log(`Agent Config     : ${configPath}`);
  console.log(`Agent API Key    : ${plainKey} (SHOWN ONCE - SAVE THIS)`);
  console.log('============================\n');

  process.exit(0);
}

main().catch((err) => {
  console.error('setup-brand failed:', err);
  process.exit(1);
});
