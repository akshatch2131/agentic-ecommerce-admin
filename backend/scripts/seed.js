const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { connectDB } = require('../utils/db');
const { fetchBrandCatalog, mapShopifyProducts } = require('../utils/shopifyMapper');
const { generateSampleFiles } = require('../utils/sampleFiles');
const User = require('../models/User');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const AgentClient = require('../models/AgentClient');
const AuditLog = require('../models/AuditLog');

function hashApiKey(key) {
  return crypto.createHash('sha256').update(key).digest('hex');
}

function buildFakeSales(products) {
  const channels = ['Online', 'D2C Web', 'Marketplace', 'Retail POS'];
  const sales = [];
  const now = Date.now();
  const sixMonthsDays = 180;

  for (let i = 0; i < 160; i += 1) {
    const prod = products[i % products.length];
    const daysAgo = Math.floor((i / 160) * sixMonthsDays) + (i % 5);
    const qty = (i % 4) + 1;
    const amount = Number((prod.price * qty).toFixed(2));
    sales.push({
      productSku: prod.sku,
      productTitle: prod.title,
      qty,
      amount,
      date: new Date(now - daysAgo * 24 * 60 * 60 * 1000),
      channel: channels[i % channels.length],
    });
  }
  return sales;
}

async function runSeed() {
  const brandDomain = process.env.BRAND_DOMAIN || 'blackberrys.com';
  const sampleDir = path.resolve(__dirname, '../../sample-data');
  const sampleJsonPath = path.join(sampleDir, 'products.json');

  await connectDB();

  // 1. Fetch & map products
  const { source, rawProducts } = await fetchBrandCatalog(brandDomain, sampleJsonPath);
  const mappedProducts = mapShopifyProducts(rawProducts, 'Blackberrys', 60);

  for (const prod of mappedProducts) {
    await Product.findOneAndUpdate(
      { sku: prod.sku },
      { $set: prod },
      { upsert: true, new: true, runValidators: true }
    );
  }
  const dbProducts = await Product.find().lean();

  // 2. Replace demo sales with ~6 months of realistic sales records
  await Sale.deleteMany({});
  const fakeSales = buildFakeSales(dbProducts);
  await Sale.insertMany(fakeSales);

  // 3. Generate matching sample-data/inventory.xlsx and sample-data/sales.csv
  generateSampleFiles(dbProducts, fakeSales, sampleDir);

  // 4. Create 3 demo users
  const demoUsers = [
    { name: 'Aarav Admin', email: 'admin@blackberrys-demo.com', pass: 'Admin@123', role: 'admin' },
    {
      name: 'Meera Manager',
      email: 'manager@blackberrys-demo.com',
      pass: 'Manager@123',
      role: 'inventory_manager',
    },
    { name: 'Rohan Analyst', email: 'analyst@blackberrys-demo.com', pass: 'Analyst@123', role: 'analyst' },
  ];

  for (const u of demoUsers) {
    const passwordHash = await bcrypt.hash(u.pass, 10);
    await User.findOneAndUpdate(
      { email: u.email },
      { $set: { name: u.name, email: u.email, passwordHash, role: u.role } },
      { upsert: true }
    );
  }

  // 5. Create demo AgentClients (read-write, read-only, and mcp-agent)
  const rwKey = `ag_rw_${crypto.randomBytes(16).toString('hex')}`;
  const roKey = `ag_ro_${crypto.randomBytes(16).toString('hex')}`;
  const mcpKey = `ag_mcp_${crypto.randomBytes(16).toString('hex')}`;

  await AgentClient.deleteMany({
    name: { $in: ['Demo Read-Write Agent', 'Demo Read-Only Agent', 'Demo MCP Agent'] },
  });
  await AgentClient.create([
    {
      name: 'Demo Read-Write Agent',
      apiKeyHash: hashApiKey(rwKey),
      keyPrefix: rwKey.slice(0, 12),
      scopes: ['read:catalog', 'read:inventory', 'write:inventory', 'read:sales', 'read:admin'],
      actorType: 'agent',
      active: true,
    },
    {
      name: 'Demo Read-Only Agent',
      apiKeyHash: hashApiKey(roKey),
      keyPrefix: roKey.slice(0, 12),
      scopes: ['read:catalog', 'read:inventory', 'read:sales'],
      actorType: 'agent',
      active: true,
    },
    {
      name: 'Demo MCP Agent',
      apiKeyHash: hashApiKey(mcpKey),
      keyPrefix: mcpKey.slice(0, 12),
      scopes: ['read:catalog', 'read:inventory', 'write:inventory', 'read:sales', 'read:admin'],
      actorType: 'mcp',
      active: true,
    },
  ]);

  await AuditLog.create({
    actorType: 'human',
    actorId: 'seed-script',
    action: 'seed_database',
    resource: 'all',
    payload: { source, productsCount: dbProducts.length, salesCount: fakeSales.length },
    status: 'success',
  });

  const credLines = [
    '=== SEED CREDENTIALS (DO NOT COMMIT) ===',
    ...demoUsers.map((u) => `${u.role.padEnd(18)} | ${u.email} | ${u.pass}`),
    `read-write agent  | ${rwKey}`,
    `read-only agent   | ${roKey}`,
    `mcp-agent         | ${mcpKey}`,
  ];
  fs.writeFileSync(path.resolve(__dirname, '../.seed-credentials.txt'), credLines.join('\n') + '\n');

  console.log('\n=== SEED COMPLETE ===');
  console.log(`Catalog source : ${source}`);
  console.log(`Products seeded: ${dbProducts.length}`);
  console.log(`Sales seeded   : ${fakeSales.length}`);
  console.log('\n--- Demo Human Credentials ---');
  demoUsers.forEach((u) => console.log(`  ${u.role.padEnd(18)} | ${u.email} | ${u.pass}`));
  console.log('\n--- Demo Agent API Keys (SHOWN ONCE - SAVE THESE) ---');
  console.log(`  Read-Write Agent (all scopes) : ${rwKey}`);
  console.log(`  Read-Only Agent (read only)   : ${roKey}`);
  console.log(`  MCP Agent (actorType=mcp)     : ${mcpKey}`);
  console.log('====================================================\n');

  process.exit(0);
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
