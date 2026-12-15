const mongoose = require('mongoose');

const saleSchema = new mongoose.Schema({
  productSku: { type: String, required: true, trim: true, uppercase: true, index: true },
  productTitle: { type: String, required: true, trim: true },
  qty: { type: Number, required: true, min: 1 },
  amount: { type: Number, required: true, min: 0 },
  date: { type: Date, default: Date.now, index: true },
  channel: { type: String, default: 'Online', trim: true },
});

module.exports = mongoose.model('Sale', saleSchema);
