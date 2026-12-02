import mongoose from 'mongoose';

const CouponSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  description: { type: String, default: '' },
  discountType: { type: String, enum: ['percentage', 'fixed'], default: 'percentage' },
  discountValue: { type: Number, required: true, min: 0 },
  scope: { type: String, enum: ['all', 'product', 'brand', 'category'], default: 'all' },
  targetProductIds: [{ type: String }],
  targetBrands: [{ type: String }],
  targetCategories: [{ type: String }],
  minOrderAmount: { type: Number, default: 0 },
  maxDiscountAmount: { type: Number, default: 0 },
  expiresAt: { type: String, default: '' },
  usageLimit: { type: Number, default: 0 },
  usedCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true }
}, {
  timestamps: true,
  strict: false,
  toJSON: {
    transform: (doc, ret) => {
      delete ret.__v;
      return ret;
    }
  }
});

export const Coupon = mongoose.model('Coupon', CouponSchema);
