const { z } = require('zod');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const PendingAction = require('../models/PendingAction');
const { logAudit } = require('./audit');

// Roles permitted per tool
const TOOL_ROLES = {
  list_products: ['admin', 'inventory_manager', 'analyst'],
  get_product: ['admin', 'inventory_manager', 'analyst'],
  create_product: ['admin', 'inventory_manager'],
  update_product: ['admin', 'inventory_manager'],
  delete_product: ['admin', 'inventory_manager'],
  update_stock: ['admin', 'inventory_manager'],
  export_inventory: ['admin', 'inventory_manager', 'analyst'],
  export_sales: ['admin', 'inventory_manager', 'analyst'],
  get_sales_summary: ['admin', 'inventory_manager', 'analyst'],
  build_dashboard: ['admin', 'inventory_manager', 'analyst'],
  request_upload: ['admin', 'inventory_manager'],
};

const TOOL_SCHEMAS = {
  list_products: z.object({
    q: z.string().optional().default(''),
    category: z.string().optional().default(''),
    lowStock: z.boolean().optional().default(false),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  }),
  get_product: z.object({
    sku: z.string().trim().min(1).transform((s) => s.toUpperCase()),
  }),
  create_product: z.object({
    title: z.string().trim().min(1),
    sku: z.string().trim().min(1).transform((s) => s.toUpperCase()),
    category: z.string().trim().optional().default('Apparel'),
    brand: z.string().trim().optional().default('Blackberrys'),
    price: z.coerce.number().min(0),
    stock: z.coerce.number().int().min(0).optional().default(0),
  }),
  update_product: z.object({
    sku: z.string().trim().min(1).transform((s) => s.toUpperCase()),
    title: z.string().trim().optional(),
    category: z.string().trim().optional(),
    price: z.coerce.number().min(0).optional(),
    lowStockThreshold: z.coerce.number().int().min(0).optional(),
  }),
  delete_product: z.object({
    sku: z.string().trim().min(1).transform((s) => s.toUpperCase()),
  }),
  update_stock: z.object({
    sku: z.string().trim().min(1).transform((s) => s.toUpperCase()),
    newStock: z.coerce.number().int().min(0).optional(),
    delta: z.coerce.number().int().optional(),
    reason: z.string().optional().default('Prompt Console update'),
  }),
  export_inventory: z.object({
    format: z.enum(['xlsx', 'csv']).optional().default('xlsx'),
    lowStock: z.boolean().optional().default(false),
  }),
  export_sales: z.object({
    format: z.enum(['xlsx', 'csv']).optional().default('xlsx'),
  }),
  get_sales_summary: z.object({
    from: z.string().optional(),
    to: z.string().optional(),
  }),
  build_dashboard: z.object({
    metric: z.enum([
      'top_products',
      'sales_by_month',
      'sales_by_category',
      'stock_by_category',
      'low_stock',
    ]),
    chartType: z.enum(['bar', 'line', 'pie', 'table']).optional(),
  }),
  request_upload: z.object({
    target: z.enum(['inventory', 'sales']).optional().default('inventory'),
  }),
};

// Safe pre-written aggregation pipelines for dashboards
async function runDashboardAggregation(metric, chartType) {
  if (metric === 'top_products') {
    const data = await Sale.aggregate([
      {
        $group: {
          _id: '$productSku',
          title: { $first: '$productTitle' },
          revenue: { $sum: '$amount' },
          units: { $sum: '$qty' },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 8 },
      { $project: { _id: 0, label: '$_id', title: 1, value: { $round: ['$revenue', 2] }, units: 1 } },
    ]);
    return { type: chartType || 'bar', title: 'Top Products by Revenue', xKey: 'label', yKey: 'value', data };
  }

  if (metric === 'sales_by_month') {
    const data = await Sale.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
          revenue: { $sum: '$amount' },
          units: { $sum: '$qty' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, label: '$_id', value: { $round: ['$revenue', 2] }, units: 1 } },
    ]);
    return { type: chartType || 'line', title: 'Monthly Revenue Trend', xKey: 'label', yKey: 'value', data };
  }

  if (metric === 'sales_by_category') {
    const data = await Sale.aggregate([
      {
        $lookup: {
          from: 'products',
          localField: 'productSku',
          foreignField: 'sku',
          as: 'product',
        },
      },
      {
        $addFields: {
          category: { $ifNull: [{ $arrayElemAt: ['$product.category', 0] }, 'Other'] },
        },
      },
      { $group: { _id: '$category', revenue: { $sum: '$amount' }, units: { $sum: '$qty' } } },
      { $sort: { revenue: -1 } },
      { $project: { _id: 0, label: '$_id', value: { $round: ['$revenue', 2] }, units: 1 } },
    ]);
    return { type: chartType || 'bar', title: 'Sales by Category', xKey: 'label', yKey: 'value', data };
  }

  if (metric === 'stock_by_category') {
    const data = await Product.aggregate([
      { $group: { _id: '$category', totalStock: { $sum: '$stock' }, skus: { $sum: 1 } } },
      { $sort: { totalStock: -1 } },
      { $project: { _id: 0, label: '$_id', value: '$totalStock', skus: 1 } },
    ]);
    return { type: chartType || 'pie', title: 'Inventory Stock by Category', xKey: 'label', yKey: 'value', data };
  }

  // low_stock
  const items = await Product.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
    .select('sku title category stock lowStockThreshold -_id')
    .sort({ stock: 1 })
    .lean();
  const data = items.map((i) => ({
    label: i.sku,
    title: i.title,
    category: i.category,
    value: i.stock,
    threshold: i.lowStockThreshold,
  }));
  return { type: chartType || 'table', title: 'Low Stock Items', xKey: 'label', yKey: 'value', data };
}

function getRoleErrorMessage(role, tool) {
  if (role === 'analyst') {
    if (tool === 'request_upload') return "Analysts can't upload inventory or sales files.";
    return "Analysts can't modify products or inventory.";
  }
  return `Role "${role}" is not permitted to run "${tool}".`;
}

/**
 * Validate args + RBAC and execute the selected tool (or create a PendingAction for deletes).
 */
async function executePromptTool({ tool, rawArgs, user, req }) {
  const allowed = TOOL_ROLES[tool];
  if (!allowed) {
    return { status: 'error', message: `Unknown tool: ${tool}` };
  }

  if (!allowed.includes(user.role)) {
    const message = getRoleErrorMessage(user.role, tool);
    await logAudit({
      actorType: 'human',
      actorId: user.email,
      action: `prompt:${tool}`,
      resource: 'prompt-console',
      payload: rawArgs,
      status: 'blocked_rbac',
      req,
    });
    return { status: 'blocked', message, tool };
  }

  const parsed = TOOL_SCHEMAS[tool].safeParse(rawArgs || {});
  if (!parsed.success) {
    return {
      status: 'error',
      message: `Invalid arguments for ${tool}: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      tool,
    };
  }
  const args = parsed.data;

  // Destructive delete requires confirmation via PendingAction
  if (tool === 'delete_product') {
    const target = await Product.findOne({ sku: args.sku }).lean();
    if (!target) {
      return { status: 'error', message: `Product with SKU ${args.sku} was not found.`, tool };
    }
    const pending = await PendingAction.create({
      userId: user._id,
      tool,
      args: { sku: target.sku, title: target.title },
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    await logAudit({
      actorType: 'human',
      actorId: user.email,
      action: 'prompt:delete_product_pending',
      resource: `product:${target.sku}`,
      payload: { pendingId: pending._id },
      req,
    });

    return {
      status: 'pending_confirmation',
      message: `Confirm deletion of ${target.sku} (${target.title})?`,
      tool,
      pendingAction: {
        id: pending._id,
        tool,
        args: pending.args,
        expiresAt: pending.expiresAt,
      },
    };
  }

  let result;
  if (tool === 'list_products') {
    const filter = {};
    if (args.q) {
      const regex = new RegExp(args.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { sku: regex }, { category: regex }];
    }
    if (args.category) filter.category = args.category;
    if (args.lowStock) filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
    const products = await Product.find(filter)
      .select('sku title category price stock lowStockThreshold -_id')
      .limit(args.limit)
      .lean();
    result = {
      status: 'ok',
      tool,
      message: `Found ${products.length} product(s).`,
      data: products,
    };
  } else if (tool === 'get_product') {
    const product = await Product.findOne({ sku: args.sku }).lean();
    if (!product) return { status: 'error', tool, message: `Product ${args.sku} not found.` };
    result = { status: 'ok', tool, message: `Details for ${product.sku}:`, data: product };
  } else if (tool === 'create_product') {
    const exists = await Product.findOne({ sku: args.sku });
    if (exists) return { status: 'error', tool, message: `SKU ${args.sku} already exists.` };
    const created = await Product.create(args);
    result = {
      status: 'ok',
      tool,
      message: `Created product ${created.sku} (${created.title}) at ₹${created.price} with stock ${created.stock}.`,
      data: created,
    };
  } else if (tool === 'update_product') {
    const { sku, ...updates } = args;
    const updated = await Product.findOneAndUpdate({ sku }, { $set: updates }, { new: true }).lean();
    if (!updated) return { status: 'error', tool, message: `Product ${sku} not found.` };
    result = { status: 'ok', tool, message: `Updated product ${updated.sku}.`, data: updated };
  } else if (tool === 'update_stock') {
    const prod = await Product.findOne({ sku: args.sku });
    if (!prod) return { status: 'error', tool, message: `Product ${args.sku} not found.` };
    const next =
      typeof args.newStock === 'number'
        ? args.newStock
        : typeof args.delta === 'number'
        ? prod.stock + args.delta
        : prod.stock;
    if (next < 0) return { status: 'error', tool, message: 'Resulting stock cannot be negative.' };
    prod.stock = next;
    await prod.save();
    result = {
      status: 'ok',
      tool,
      message: `Updated stock for ${prod.sku} to ${prod.stock}.`,
      data: { sku: prod.sku, stock: prod.stock },
    };
  } else if (tool === 'export_inventory') {
    const qs = new URLSearchParams({
      format: args.format,
      ...(args.lowStock ? { lowStock: 'true' } : {}),
    });
    const ext = args.format;
    const fname = args.lowStock ? `inventory-low-stock.${ext}` : `inventory.${ext}`;
    result = {
      status: 'ok',
      tool,
      message: `Your ${args.lowStock ? 'low-stock ' : ''}inventory ${ext.toUpperCase()} export is ready.`,
      downloadUrl: `/api/download/inventory?${qs.toString()}`,
      filename: fname,
    };
  } else if (tool === 'export_sales') {
    const ext = args.format;
    result = {
      status: 'ok',
      tool,
      message: `Your sales ${ext.toUpperCase()} export is ready.`,
      downloadUrl: `/api/download/sales?format=${ext}`,
      filename: `sales.${ext}`,
    };
  } else if (tool === 'get_sales_summary') {
    const match = {};
    if (args.from || args.to) {
      match.date = {};
      if (args.from) match.date.$gte = new Date(args.from);
      if (args.to) match.date.$lte = new Date(args.to);
    }
    const [totals] = await Sale.aggregate([
      { $match: match },
      { $group: { _id: null, revenue: { $sum: '$amount' }, units: { $sum: '$qty' }, orders: { $sum: 1 } } },
    ]);
    const summary = totals || { revenue: 0, units: 0, orders: 0 };
    result = {
      status: 'ok',
      tool,
      message: `Sales summary: ₹${Math.round(summary.revenue).toLocaleString()} across ${summary.units} units (${summary.orders} orders).`,
      data: summary,
    };
  } else if (tool === 'build_dashboard') {
    const chartSpec = await runDashboardAggregation(args.metric, args.chartType);
    result = {
      status: 'ok',
      tool,
      message: `Generated "${chartSpec.title}" dashboard.`,
      dashboard: chartSpec,
    };
  } else if (tool === 'request_upload') {
    result = {
      status: 'ok',
      tool,
      message: `Select an .xlsx or .csv file to upload ${args.target} records.`,
      action: 'open_upload_picker',
      target: args.target,
    };
  }

  await logAudit({
    actorType: 'human',
    actorId: user.email,
    action: `prompt:${tool}`,
    resource: args.sku ? `product:${args.sku}` : 'prompt-console',
    payload: args,
    status: result.status === 'ok' ? 'success' : 'error',
    req,
  });

  return result;
}

/**
 * Execute a stored PendingAction after user confirmation.
 */
async function confirmPendingAction({ pendingId, user, req }) {
  const pending = await PendingAction.findOne({
    _id: pendingId,
    userId: user._id,
    expiresAt: { $gt: new Date() },
  });
  if (!pending) {
    return { status: 404, body: { error: 'Pending action not found or expired' } };
  }

  if (!TOOL_ROLES[pending.tool]?.includes(user.role)) {
    return { status: 403, body: { error: getRoleErrorMessage(user.role, pending.tool) } };
  }

  if (pending.tool === 'delete_product') {
    const deleted = await Product.findOneAndDelete({ sku: pending.args.sku });
    await pending.deleteOne();

    if (!deleted) {
      return { status: 404, body: { error: `Product ${pending.args.sku} no longer exists` } };
    }

    await logAudit({
      actorType: 'human',
      actorId: user.email,
      action: 'prompt:delete_product_confirmed',
      resource: `product:${deleted.sku}`,
      payload: { title: deleted.title },
      req,
    });

    return {
      status: 200,
      body: {
        status: 'ok',
        message: `Deleted product ${deleted.sku} (${deleted.title}).`,
        deletedSku: deleted.sku,
      },
    };
  }

  await pending.deleteOne();
  return { status: 400, body: { error: `Unsupported pending tool: ${pending.tool}` } };
}

module.exports = { executePromptTool, confirmPendingAction };
