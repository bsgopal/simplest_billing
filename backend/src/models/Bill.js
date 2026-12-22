import mongoose from 'mongoose';

const billItemSchema = new mongoose.Schema({
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item' },
  name: { type: String, required: true },
  qty: { type: Number, required: true, min: 0.001 },
  unit: { type: String, required: true },
  rate: { type: Number, required: true, min: 0 },
  lineDiscount: { type: Number, default: 0, min: 0 },
  amount: { type: Number, required: true },
  purchasePrice: { type: Number, default: 0 },
  gstPercent: { type: Number, default: 0 },
  hsn: { type: String, default: '' },
  taxableAmount: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  cgst: { type: Number, default: 0 },
  sgst: { type: Number, default: 0 }
}, { _id: false });

const billSchema = new mongoose.Schema({
  billNo: { type: String, required: true, unique: true, index: true },
  billSequence: { type: Number, required: true, index: true },
  date: { type: Date, default: Date.now, index: true },
  customer: {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    name: { type: String, default: 'Walk-in Customer' },
    phone: { type: String, default: '' }
  },
  customerType: { type: String, enum: ['REGULAR', 'RETAILER'], default: 'REGULAR', index: true },
  retailer: {
    retailerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Retailer', default: null },
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    businessName: { type: String, default: '' }
  },
  retailerDiscountPercent: { type: Number, default: 0 },
  paymentFormat: { type: String, enum: ['STANDARD', 'FULL_DISCOUNT', 'EMI'], default: 'STANDARD' },
  emiPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'RetailerEmiPlan', default: null },
  items: [billItemSchema],
  subTotal: { type: Number, required: true },
  billDiscount: { type: Number, default: 0 },
  taxableAmount: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  cgstAmount: { type: Number, default: 0 },
  sgstAmount: { type: Number, default: 0 },
  roundOff: { type: Number, default: 0 },
  grandTotal: { type: Number, required: true },
  payments: {
    cash: { type: Number, default: 0 },
    upi: { type: Number, default: 0 },
    card: { type: Number, default: 0 },
    credit: { type: Number, default: 0 }
  },
  receivedAmount: { type: Number, default: 0 },
  changeReturned: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['Paid', 'Credit', 'EMI', 'Cancelled', 'Returned'],
    default: 'Paid',
    index: true
  },
  isGstBill: { type: Boolean, default: true, index: true },
  billType: { type: String, enum: ['GST', 'NON_GST'], default: 'GST', index: true },
  billTitle: { type: String, default: 'TAX INVOICE' },
  cancelReason: { type: String, default: '' },
  cancelledBy: { type: String, default: '' },
  cancelledAt: { type: Date },
  notes: { type: String, default: '' },
  cashierId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cashierName: { type: String, default: 'Owner' }
}, { timestamps: true });

export default mongoose.models.Bill || mongoose.model('Bill', billSchema);
