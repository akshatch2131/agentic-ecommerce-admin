const fs = require('fs');
const path = require('path');

/**
 * Fetch Shopify /products.json with pagination (?limit=250&page=N).
 * Falls back to sample-data/products.json if the network fetch fails or returns empty.
 */
async function fetchBrandCatalog(brandDomain = 'blackberrys.com', sampleJsonPath) {
  const cleanDomain = brandDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const allProducts = [];

  try {
    for (let page = 1; page <= 5; page += 1) {
      const url = `https://${cleanDomain}/products.json?limit=250&page=${page}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'AgenticEcomAdmin/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${url}`);
      }
      const data = await res.json();
      if (!data.products || data.products.length === 0) {
        break;
      }
      allProducts.push(...data.products);
      if (data.products.length < 250) {
        break;
      }
    }

    if (allProducts.length > 0) {
      // Save a copy of every successful live fetch as fallback
      fs.mkdirSync(path.dirname(sampleJsonPath), { recursive: true });
      fs.writeFileSync(sampleJsonPath, JSON.stringify({ products: allProducts }, null, 2));
      return { source: `https://${cleanDomain}/products.json`, rawProducts: allProducts };
    }
    throw new Error('Empty catalog returned');
  } catch (err) {
    console.warn(`Live fetch from ${cleanDomain} failed (${err.message}). Using fallback ${sampleJsonPath}`);
    if (!fs.existsSync(sampleJsonPath)) {
      throw new Error(`Fallback file missing: ${sampleJsonPath}`);
    }
    const raw = JSON.parse(fs.readFileSync(sampleJsonPath, 'utf-8'));
    return { source: sampleJsonPath, rawProducts: raw.products || [] };
  }
}

function makeSku(item, idx) {
  const firstSku = item.variants?.[0]?.sku?.trim();
  if (firstSku) return firstSku.toUpperCase();
  const slug = (item.handle || item.title || 'PROD')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();
  return `${slug}-${String(item.id || idx + 1000).slice(-4)}`;
}

/**
 * Map raw Shopify product objects into our Mongoose Product shape with realistic stock.
 */
function mapShopifyProducts(rawProducts, defaultBrand = 'Blackberrys', limit = 60) {
  const slice = rawProducts.slice(0, limit);
  const seenSkus = new Set();

  return slice.map((item, idx) => {
    let sku = makeSku(item, idx);
    if (seenSkus.has(sku)) {
      sku = `${sku}-${idx + 1}`;
    }
    seenSkus.add(sku);

    const firstVariant = item.variants?.[0] || {};
    const price = Number.parseFloat(firstVariant.price) || 1999;

    // Seed intentional low-stock items (~20%) so low-stock alerts & reports are useful immediately
    const isLowStock = idx % 5 === 0;
    const baseStock = isLowStock ? (idx % 8) + 2 : 18 + ((idx * 13) % 85);

    const variants = (item.variants || []).slice(0, 4).map((v, vIdx) => ({
      size: v.option1 || v.title || 'M',
      color: v.option2 || 'Classic',
      sku: (v.sku && v.sku.trim().toUpperCase()) || `${sku}-V${vIdx + 1}`,
      stock: Math.max(1, Math.round(baseStock / Math.max(1, Math.min(4, item.variants?.length || 1)))),
    }));

    const totalStock =
      variants.length > 0 ? variants.reduce((sum, v) => sum + v.stock, 0) : baseStock;

    return {
      title: item.title || `Product ${idx + 1}`,
      sku,
      category: item.product_type?.trim() || 'Apparel',
      brand: item.vendor?.trim() || defaultBrand,
      price,
      stock: totalStock,
      lowStockThreshold: 10,
      image: item.images?.[0]?.src || '',
      variants,
    };
  });
}

module.exports = { fetchBrandCatalog, mapShopifyProducts };
