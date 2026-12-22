import mongoose from 'mongoose';

const supplierPaymentSchema = new mongoose.Schema({
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  supplierName: { type: String, required: true },
  amount: { type: Number, required: true },
  mode: { type: String, enum: ['CASH', 'UPI'], default: 'CASH' },
  date: { type: Date, default: Date.now, index: true },
  recordedBy: { type: String, default: 'Owner' },
  note: { type: String, default: '' },
  balanceAfter: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.models.SupplierPayment || mongoose.model('SupplierPayment', supplierPaymentSchema);
