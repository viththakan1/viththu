import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const CustomerSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: false, default: '' },
  googleId: { type: String, sparse: true, unique: true, trim: true },
  avatar: { type: String, default: '' },
  phone1: { type: String, default: '', trim: true },
  phone2: { type: String, default: '', trim: true },
  telephone1: { type: String, default: '', trim: true },
  telephone2: { type: String, default: '', trim: true },
  address: { type: String, default: '', trim: true },
  district: { type: String, default: '', trim: true },
  city: { type: String, default: '', trim: true },
  dob: { type: String, default: '' },
  status: { type: String, default: 'Active', enum: ['Active', 'Suspended'] },
  createdAt: { type: String, default: () => new Date().toISOString().split('T')[0] }
}, {
  timestamps: true,
  toJSON: {
    transform: (doc, ret) => {
      delete ret.password;
      delete ret.__v;
      return ret;
    }
  }
});

CustomerSchema.pre('save', async function () {
  // Keep phone1/telephone1 and phone2/telephone2 synchronized
  if (this.phone1 && !this.telephone1) this.telephone1 = this.phone1;
  if (this.telephone1 && !this.phone1) this.phone1 = this.telephone1;
  if (this.phone2 && !this.telephone2) this.telephone2 = this.phone2;
  if (this.telephone2 && !this.phone2) this.phone2 = this.telephone2;

  if (!this.isModified('password') || !this.password) return;
  if (!/^\$2[aby]\$\d{2}\$/.test(this.password)) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

export const Customer = mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);

