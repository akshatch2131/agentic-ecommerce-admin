const Sale = require('../models/Sale');
const Product = require('../models/Product');

async function listSales(req, res) {
  const { channel = '', q = '', page = '1', limit = '30' } = req.query;
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 30));

  const filter = {};
  if (channel.trim()) {
    filter.channel = channel.trim();
  }
  if (q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ productSku: regex }, { productTitle: regex }];
  }

  const [sales, total] = await Promise.all([
    Sale.find(filter)
      .sort({ date: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Sale.countDocuments(filter),
  ]);

  res.json({
    sales,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

async function getSalesSummary(req, res) {
  const { from, to } = req.query;
  const match = {};
  if (from || to) {
    match.date = {};
    if (from) match.date.$gte = new Date(from);
    if (to) match.date.$lte = new Date(to);
  }

  const [totalsAgg, byMonth, byChannel, topProducts, totalProducts, lowStockProducts] =
    await Promise.all([
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$amount' },
            totalUnits: { $sum: '$qty' },
            orderCount: { $sum: 1 },
          },
        },
      ]),
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
            revenue: { $sum: '$amount' },
            units: { $sum: '$qty' },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, month: '$_id', revenue: { $round: ['$revenue', 2] }, units: 1 } },
      ]),
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$channel',
            revenue: { $sum: '$amount' },
            units: { $sum: '$qty' },
          },
        },
        { $sort: { revenue: -1 } },
        { $project: { _id: 0, channel: '$_id', revenue: { $round: ['$revenue', 2] }, units: 1 } },
      ]),
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$productSku',
            productTitle: { $first: '$productTitle' },
            revenue: { $sum: '$amount' },
            units: { $sum: '$qty' },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
        {
          $project: {
            _id: 0,
            sku: '$_id',
            title: '$productTitle',
            revenue: { $round: ['$revenue', 2] },
            units: 1,
          },
        },
      ]),
      Product.countDocuments(),
      Product.countDocuments({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } }),
    ]);

  const totals = totalsAgg[0] || { totalRevenue: 0, totalUnits: 0, orderCount: 0 };

  res.json({
    totals: {
      totalRevenue: Number((totals.totalRevenue || 0).toFixed(2)),
      totalUnits: totals.totalUnits || 0,
      orderCount: totals.orderCount || 0,
      totalProducts,
      lowStockProducts,
    },
    byMonth,
    byChannel,
    topProducts,
  });
}

module.exports = { listSales, getSalesSummary };
