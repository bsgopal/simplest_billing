import mongoose from 'mongoose';

const retailerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  businessName: { type: String, trim: true, default: '' },
  phone: { type: String, trim: true, default: '' },
  address: { type: String, default: '' },
  gstin: { type: String, trim: true, default: '' },
  balanceDue: { type: Number, default: 0 },
  notes: { type: String, default: '' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.models.Retailer || mongoose.model('Retailer', retailerSchema);
