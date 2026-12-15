import { z } from 'zod';
import { callAgentApi } from '../auth.js';

function okResult(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  };
}

function errResult(err) {
  return {
    isError: true,
    content: [{ type: 'text', text: err.message || 'MCP tool failed' }],
  };
}

/**
 * Register all 6 e-commerce MCP tools onto an McpServer instance.
 */
export function registerAllTools(server) {
  server.registerTool(
    'list_products',
    {
      description: 'List or search products in the D2C catalog.',
      inputSchema: {
        q: z.string().optional().describe('Search keyword for title or SKU'),
        category: z.string().optional().describe('Filter by category'),
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      },
    },
    async ({ q, category, page, limit }) => {
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (category) params.set('category', category);
        if (page) params.set('page', String(page));
        if (limit) params.set('limit', String(limit));
        const qs = params.toString();
        const res = await callAgentApi(`/api/agent/catalog${qs ? `?${qs}` : ''}`);
        return okResult(res);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    'get_product',
    {
      description: 'Get full product details by SKU.',
      inputSchema: {
        sku: z.string().min(1).describe('Product SKU (e.g. BB-SHRT-001-38)'),
      },
    },
    async ({ sku }) => {
      try {
        const res = await callAgentApi(`/api/agent/products/${encodeURIComponent(sku)}`);
        return okResult(res);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    'get_inventory',
    {
      description: 'Fetch current inventory levels, optionally filtered to low-stock items.',
      inputSchema: {
        lowStock: z.boolean().optional().describe('Return only items at or below threshold'),
      },
    },
    async ({ lowStock }) => {
      try {
        const qs = lowStock ? '?lowStock=true' : '';
        const res = await callAgentApi(`/api/agent/inventory${qs}`);
        return okResult(res);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    'update_stock',
    {
      description: 'Update product inventory stock by delta or absolute newStock (requires write:inventory).',
      inputSchema: {
        sku: z.string().min(1).describe('Product SKU'),
        delta: z.number().int().optional().describe('Relative stock change (+/-)'),
        newStock: z.number().int().min(0).optional().describe('Absolute new stock level'),
        reason: z.string().optional().describe('Audit reason for stock change'),
      },
    },
    async ({ sku, delta, newStock, reason }) => {
      try {
        const res = await callAgentApi('/api/agent/inventory/update', {
          method: 'POST',
          body: { sku, delta, newStock, reason: reason || 'MCP tool update_stock' },
        });
        return okResult(res);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    'get_sales_summary',
    {
      description: 'Get aggregated sales totals and breakdown by month, channel, or product.',
      inputSchema: {
        from: z.string().optional().describe('ISO start date'),
        to: z.string().optional().describe('ISO end date'),
        groupBy: z.enum(['month', 'channel', 'product']).optional(),
      },
    },
    async ({ from, to, groupBy }) => {
      try {
        const params = new URLSearchParams();
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (groupBy) params.set('groupBy', groupBy);
        const qs = params.toString();
        const res = await callAgentApi(`/api/agent/sales/summary${qs ? `?${qs}` : ''}`);
        return okResult(res);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    'low_stock_report',
    {
      description: 'Return all items at or below their lowStockThreshold with restock deficits.',
      inputSchema: {},
    },
    async () => {
      try {
        const res = await callAgentApi('/api/agent/inventory?lowStock=true');
        const items = (res.data || []).map((item) => ({
          sku: item.sku,
          title: item.title,
          stock: item.stock,
          lowStockThreshold: item.lowStockThreshold,
          deficit: Math.max(0, item.lowStockThreshold - item.stock + 1),
        }));
        return okResult({ count: items.length, items });
      } catch (err) {
        return errResult(err);
      }
    }
  );
}
