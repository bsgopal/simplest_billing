import mongoose from 'mongoose';

const retailerLedgerSchema = new mongoose.Schema({
  retailerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Retailer', required: true, index: true },
  date: { type: Date, default: Date.now, index: true },
  type: { type: String, enum: ['Bill', 'DownPayment', 'EMI Payment', 'Discount', 'Opening'], required: true },
  billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', default: null },
  billNo: { type: String, default: '' },
  emiPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'RetailerEmiPlan', default: null },
  particulars: { type: String, required: true },
  debit: { type: Number, default: 0 },
  credit: { type: Number, default: 0 },
  balance: { type: Number, required: true },
  mode: { type: String, default: 'Cash' },
  collectedBy: { type: String, default: '' },
  status: { type: String, default: '' },
  note: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.models.RetailerLedger || mongoose.model('RetailerLedger', retailerLedgerSchema);
