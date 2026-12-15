const { GoogleGenerativeAI } = require('@google/generative-ai');

const TOOL_DECLARATIONS = [
  {
    name: 'list_products',
    description: 'Search or list products in the catalog with optional category or lowStock filter.',
    parameters: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Search text for title, SKU, or category' },
        category: { type: 'string', description: 'Filter by exact category' },
        lowStock: { type: 'boolean', description: 'Only return items at or below lowStockThreshold' },
        limit: { type: 'number', description: 'Max rows to return (default 10)' },
      },
    },
  },
  {
    name: 'get_product',
    description: 'Get full details of a single product by SKU.',
    parameters: {
      type: 'object',
      properties: {
        sku: { type: 'string', description: 'Product SKU' },
      },
      required: ['sku'],
    },
  },
  {
    name: 'create_product',
    description: 'Create a new product in the catalog.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        sku: { type: 'string' },
        category: { type: 'string' },
        brand: { type: 'string' },
        price: { type: 'number' },
        stock: { type: 'number' },
      },
      required: ['title', 'sku', 'price'],
    },
  },
  {
    name: 'update_product',
    description: 'Update an existing product by SKU (title, category, price, lowStockThreshold).',
    parameters: {
      type: 'object',
      properties: {
        sku: { type: 'string' },
        title: { type: 'string' },
        category: { type: 'string' },
        price: { type: 'number' },
        lowStockThreshold: { type: 'number' },
      },
      required: ['sku'],
    },
  },
  {
    name: 'delete_product',
    description: 'Request deletion of a product by SKU (requires human confirmation).',
    parameters: {
      type: 'object',
      properties: {
        sku: { type: 'string' },
      },
      required: ['sku'],
    },
  },
  {
    name: 'update_stock',
    description: 'Update stock quantity for a SKU by setting newStock or applying a delta.',
    parameters: {
      type: 'object',
      properties: {
        sku: { type: 'string' },
        newStock: { type: 'number' },
        delta: { type: 'number' },
        reason: { type: 'string' },
      },
      required: ['sku'],
    },
  },
  {
    name: 'export_inventory',
    description: 'Generate a download link for inventory as xlsx or csv, optionally low-stock only.',
    parameters: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['xlsx', 'csv'] },
        lowStock: { type: 'boolean' },
      },
    },
  },
  {
    name: 'export_sales',
    description: 'Generate a download link for sales records as xlsx or csv.',
    parameters: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['xlsx', 'csv'] },
      },
    },
  },
  {
    name: 'get_sales_summary',
    description: 'Retrieve overall sales KPIs, revenue, units sold, and channel breakdown.',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Optional ISO start date' },
        to: { type: 'string', description: 'Optional ISO end date' },
      },
    },
  },
  {
    name: 'build_dashboard',
    description:
      'Build a structured chart or table dashboard from pre-approved aggregations: top_products, sales_by_month, sales_by_category, stock_by_category, low_stock.',
    parameters: {
      type: 'object',
      properties: {
        metric: {
          type: 'string',
          enum: [
            'top_products',
            'sales_by_month',
            'sales_by_category',
            'stock_by_category',
            'low_stock',
          ],
        },
        chartType: { type: 'string', enum: ['bar', 'line', 'pie', 'table'] },
      },
      required: ['metric'],
    },
  },
  {
    name: 'request_upload',
    description: 'Open the file upload picker for inventory or sales spreadsheets.',
    parameters: {
      type: 'object',
      properties: {
        target: { type: 'string', enum: ['inventory', 'sales'] },
      },
    },
  },
];

function extractSku(text) {
  const match = text.match(/\b([A-Z]{2,}[A-Z0-9-]{2,})\b/);
  return match ? match[1] : '';
}

/**
 * Deterministic keyword fallback when LLM_API_KEY is missing or provider call fails.
 */
function keywordFallback(message) {
  const text = message.trim();
  const lower = text.toLowerCase();

  // Upload intent
  if (/\bupload\b/.test(lower)) {
    const target = lower.includes('sales') ? 'sales' : 'inventory';
    return { tool: 'request_upload', args: { target }, provider: 'keyword-fallback' };
  }

  // Export / download intent
  if (/\b(download|export)\b/.test(lower)) {
    const format = lower.includes('csv') ? 'csv' : 'xlsx';
    if (lower.includes('sales')) {
      return { tool: 'export_sales', args: { format }, provider: 'keyword-fallback' };
    }
    const lowStock = lower.includes('low stock') || lower.includes('low-stock');
    return { tool: 'export_inventory', args: { format, lowStock }, provider: 'keyword-fallback' };
  }

  // Dashboard / chart intent
  if (/\b(dashboard|chart|graph|plot|visualize|top products|by month|by category)\b/.test(lower)) {
    let metric = 'sales_by_month';
    let chartType = 'line';
    if (lower.includes('top') || lower.includes('best')) {
      metric = 'top_products';
      chartType = 'bar';
    } else if (lower.includes('stock') && lower.includes('category')) {
      metric = 'stock_by_category';
      chartType = 'pie';
    } else if (lower.includes('category')) {
      metric = 'sales_by_category';
      chartType = 'bar';
    } else if (lower.includes('low stock') || lower.includes('low-stock')) {
      metric = 'low_stock';
      chartType = 'table';
    }
    if (lower.includes('pie')) chartType = 'pie';
    if (lower.includes('bar')) chartType = 'bar';
    if (lower.includes('line')) chartType = 'line';
    if (lower.includes('table')) chartType = 'table';
    return { tool: 'build_dashboard', args: { metric, chartType }, provider: 'keyword-fallback' };
  }

  // Delete product intent
  if (/\b(delete|remove)\b/.test(lower) && /\bproduct\b|[A-Z]{2,}-[A-Z0-9-]+/.test(text)) {
    const sku = extractSku(text) || 'UNKNOWN-SKU';
    return { tool: 'delete_product', args: { sku }, provider: 'keyword-fallback' };
  }

  // Create product intent
  if (/\b(create|add|new)\b/.test(lower) && /\bproduct\b/.test(lower)) {
    const skuMatch = text.match(/sku[:\s]+([A-Za-z0-9-]+)/i);
    const priceMatch = text.match(/price[:\s]+(\d+(?:\.\d+)?)/i);
    const stockMatch = text.match(/stock[:\s]+(\d+)/i);
    const titleMatch = text.match(/(?:called|named|title[:\s]+)["']?([^,"']+?)(?=\s+(?:sku|price|stock)\b|$)/i);
    const sku = (skuMatch ? skuMatch[1] : `BB-NEW-${Date.now().toString().slice(-4)}`).toUpperCase();
    return {
      tool: 'create_product',
      args: {
        title: titleMatch ? titleMatch[1].trim() : `New Product ${sku}`,
        sku,
        price: priceMatch ? Number(priceMatch[1]) : 1995,
        stock: stockMatch ? Number(stockMatch[1]) : 25,
        category: 'Apparel',
      },
      provider: 'keyword-fallback',
    };
  }

  // Update stock intent
  if (/\b(stock|restock|inventory)\b/.test(lower) && /\b(set|update|add|increase|decrease|to)\b/.test(lower)) {
    const sku = extractSku(text);
    const numMatch = text.match(/\bto\s+(\d+)\b/i) || text.match(/\bstock\s+(\d+)\b/i);
    const deltaMatch = text.match(/(?:add|increase|\+)\s*(\d+)/i);
    if (sku && (numMatch || deltaMatch)) {
      return {
        tool: 'update_stock',
        args: {
          sku,
          ...(numMatch ? { newStock: Number(numMatch[1]) } : {}),
          ...(deltaMatch && !numMatch ? { delta: Number(deltaMatch[1]) } : {}),
          reason: 'Prompt stock update',
        },
        provider: 'keyword-fallback',
      };
    }
  }

  // Update product intent
  if (/\bupdate\b/.test(lower) && extractSku(text)) {
    const sku = extractSku(text);
    const priceMatch = text.match(/price\s*(?:to|=|:)?\s*(\d+(?:\.\d+)?)/i);
    return {
      tool: 'update_product',
      args: {
        sku,
        ...(priceMatch ? { price: Number(priceMatch[1]) } : {}),
      },
      provider: 'keyword-fallback',
    };
  }

  // Sales summary
  if (/\b(sales summary|revenue|total sales|how are sales)\b/.test(lower)) {
    return { tool: 'get_sales_summary', args: {}, provider: 'keyword-fallback' };
  }

  // Get single product
  if (extractSku(text) && /\b(get|show|find|details|check)\b/.test(lower)) {
    return { tool: 'get_product', args: { sku: extractSku(text) }, provider: 'keyword-fallback' };
  }

  // Default: list products (with lowStock / search)
  const lowStock = lower.includes('low stock') || lower.includes('low-stock');
  const qMatch = text.match(/(?:search|find|about|for)\s+([a-zA-Z0-9\s-]+)/i);
  return {
    tool: 'list_products',
    args: {
      lowStock,
      q: !lowStock && qMatch ? qMatch[1].trim() : '',
      limit: 10,
    },
    provider: 'keyword-fallback',
  };
}

/**
 * Pick one fixed tool + arguments from a natural language prompt.
 * Swappable via LLM_PROVIDER env var; falls back to keyword parser on missing key or error.
 */
async function selectToolFromPrompt(message, history = []) {
  const provider = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();
  const apiKey = (process.env.LLM_API_KEY || '').trim();

  if (provider !== 'gemini' || !apiKey || apiKey.startsWith('replace_')) {
    return keywordFallback(message);
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.0-flash',
      tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
      systemInstruction:
        'You are an e-commerce admin assistant. Always pick the single best tool from the provided tools to answer the user request. Never invent SQL or Mongo queries.',
    });

    const recentHistory = (history || [])
      .slice(-6)
      .map((h) => `${h.role}: ${h.text}`)
      .join('\n');

    const promptText = recentHistory ? `${recentHistory}\nuser: ${message}` : message;
    const result = await model.generateContent(promptText);
    const call = result.response.functionCalls?.()?.[0];

    if (call && call.name) {
      return {
        tool: call.name,
        args: call.args || {},
        provider: 'gemini',
      };
    }

    const replyText = result.response.text?.() || '';
    if (replyText) {
      return {
        tool: null,
        args: {},
        textReply: replyText,
        provider: 'gemini',
      };
    }
    return keywordFallback(message);
  } catch (err) {
    console.warn(`LLM provider (${provider}) failed, falling back to keyword parser:`, err.message);
    return keywordFallback(message);
  }
}

module.exports = { selectToolFromPrompt, TOOL_DECLARATIONS };
