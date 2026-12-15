const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

/**
 * Generate sample-data/inventory.xlsx and sample-data/sales.csv matching our upload schemas.
 */
function generateSampleFiles(products, sales, sampleDir) {
  fs.mkdirSync(sampleDir, { recursive: true });

  // Inventory Excel (.xlsx)
  const invRows = products.slice(0, 20).map((p) => ({
    sku: p.sku,
    title: p.title,
    category: p.category,
    brand: p.brand,
    price: p.price,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold ?? 10,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(invRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
  XLSX.writeFile(wb, path.join(sampleDir, 'inventory.xlsx'));

  // Sales CSV (.csv)
  const headers = ['productSku', 'productTitle', 'qty', 'amount', 'date', 'channel'];
  const csvEscape = (v) => {
    const str = String(v ?? '');
    return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.join(','),
    ...sales.slice(0, 40).map((s) =>
      [
        s.productSku,
        s.productTitle,
        s.qty,
        s.amount,
        new Date(s.date).toISOString().slice(0, 10),
        s.channel,
      ]
        .map(csvEscape)
        .join(',')
    ),
  ];
  fs.writeFileSync(path.join(sampleDir, 'sales.csv'), lines.join('\n') + '\n');
}

module.exports = { generateSampleFiles };
