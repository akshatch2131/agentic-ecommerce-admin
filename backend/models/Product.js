const mongoose = require('mongoose');

const variantSchema = new mongoose.Schema(
  {
    size: { type: String, default: 'Default' },
    color: { type: String, default: 'Default' },
    sku: { type: String, trim: true },
    stock: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    sku: { type: String, required: true, unique: true, trim: true, uppercase: true },
    category: { type: String, default: 'Uncategorized', trim: true },
    brand: { type: String, default: 'Blackberrys', trim: true },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 10, min: 0 },
    image: { type: String, default: '' },
    variants: { type: [variantSchema], default: [] },
  },
  { timestamps: true }
);

productSchema.index({ title: 'text', sku: 'text', category: 'text' });

module.exports = mongoose.model('Product', productSchema);
