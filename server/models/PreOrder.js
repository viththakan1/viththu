import mongoose from 'mongoose';

const PreOrderSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  customerName: { type: String, required: true, trim: true },
  customerPhone: { type: String, required: true, trim: true },
  productId: { type: String, default: '' },
  productName: { type: String, default: '', trim: true },
  productImage: { type: String, default: '' },
  quantity: { type: Number, default: 1, min: 1 },
  products: [{
    productId: { type: String, default: '' },
    productName: { type: String, required: true, trim: true },
    productImage: { type: String, default: '' },
    quantity: { type: Number, default: 1, min: 1 }
  }],
  notes: { type: String, default: '', trim: true },
  status: {
    type: String,
    enum: ['Pending', 'Notified', 'Fulfilled', 'Cancelled'],
    default: 'Pending'
  }
}, {
  timestamps: true,
  toJSON: {
    transform: (doc, ret) => {
      delete ret.__v;
      return ret;
    }
  }
});

export const PreOrder = mongoose.model('PreOrder', PreOrderSchema);
