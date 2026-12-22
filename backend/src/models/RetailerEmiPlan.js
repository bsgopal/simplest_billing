import mongoose from 'mongoose';

const installmentSchema = new mongoose.Schema({
  installmentNo: { type: Number, required: true },
  dueDate: { type: Date, required: true },
  amount: { type: Number, required: true },
  paidAmount: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['Pending', 'Partial', 'Paid', 'Overdue'],
    default: 'Pending'
  },
  paidAt: { type: Date, default: null }
}, { _id: false });

const paymentHistorySchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  remainingAmount: { type: Number, required: true },
  collectedBy: { type: String, required: true, default: 'Owner' },
  paidAt: { type: Date, required: true, default: Date.now },
  mode: { type: String, default: 'Cash' },
  status: { type: String, default: 'Paid' },
  note: { type: String, default: '' }
}, { _id: true });

const retailerEmiPlanSchema = new mongoose.Schema({
  retailerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Retailer', required: true, index: true },
  billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
  billNo: { type: String, required: true },
  totalBillAmount: { type: Number, required: true },
  downPayment: { type: Number, default: 0 },
  emiPrincipal: { type: Number, required: true },
  installmentCount: { type: Number, required: true, min: 1 },
  frequency: {
    type: String,
    enum: ['daily', 'weekly', 'biweekly', 'monthly'],
    default: 'monthly'
  },
  installmentAmount: { type: Number, required: true },
  startDate: { type: Date, required: true },
  nextDueDate: { type: Date, default: null, index: true },
  paidAmount: { type: Number, default: 0 },
  remainingAmount: { type: Number, required: true },
  paidInstallments: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['Active', 'Partial', 'Due Soon', 'Overdue', 'Completed', 'Cancelled'],
    default: 'Active',
    index: true
  },
  installments: [installmentSchema],
  paymentHistory: [paymentHistorySchema]
}, { timestamps: true });

export default mongoose.models.RetailerEmiPlan || mongoose.model('RetailerEmiPlan', retailerEmiPlanSchema);
