import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect } from '../middleware/auth.js';
import { withIdempotency } from '../utils/idempotency.js';
import { parseIstDateInput, isFutureIstDate } from '../utils/istDate.js';

const router = express.Router();

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

router.get('/', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const suppliers = await models.Supplier.find({ isActive: true }).sort({ name: 1 });
    res.json(suppliers);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching suppliers', error: error.message });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const { id, name, companyName, phone, address, gstin, openingBalance } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Supplier name is required' });
    }

    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (phone && String(phone).trim() && cleanPhone.length !== 10) {
      return res.status(400).json({ message: 'Phone number must be 10 digits' });
    }

    const cleanGstin = String(gstin || '').trim().toUpperCase();
    if (cleanGstin && !GSTIN_REGEX.test(cleanGstin)) {
      return res.status(400).json({ message: 'Invalid 15-character GSTIN format' });
    }

    const models = getTenantDb(req.customerCode);
    if (id) {
      const updated = await models.Supplier.findByIdAndUpdate(
        id,
        {
          name: String(name).trim(),
          companyName: String(companyName || '').trim(),
          phone: cleanPhone || String(phone || '').trim(),
          address: String(address || '').trim(),
          gstin: cleanGstin
        },
        { new: true }
      );
      return res.json(updated);
    }

    const opBal = Math.max(0, parseFloat(openingBalance) || 0);
    const supplier = await models.Supplier.create({
      name: String(name).trim(),
      companyName: String(companyName || '').trim(),
      phone: cleanPhone || String(phone || '').trim(),
      address: String(address || '').trim(),
      gstin: cleanGstin,
      openingBalance: opBal,
      balanceDue: opBal
    });
    res.status(201).json(supplier);
  } catch (error) {
    res.status(500).json({ message: 'Error creating supplier', error: error.message });
  }
});

router.get('/:id/payments', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const payments = await models.SupplierPayment.find({ supplierId: req.params.id }).sort({ date: -1, createdAt: -1 });
    res.json(payments);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching supplier payments', error: error.message });
  }
});

router.post('/:id/pay', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    return await withIdempotency(models, req, res, `supplier_pay:${req.params.id}`, async () => {
      const { amount, paymentMode = 'CASH', mode, notes = '', note = '', date } = req.body;
      const pay = parseFloat(amount);
      if (!pay || pay <= 0) {
        return res.status(400).json({ message: 'Enter a valid payment amount greater than zero' });
      }

      const supp = await models.Supplier.findById(req.params.id);
      if (!supp) return res.status(404).json({ message: 'Supplier not found' });

      const currentDue = Math.max(0, parseFloat(supp.balanceDue) || 0);
      if (pay > currentDue + 0.01) {
        return res.status(400).json({ message: `Payment cannot exceed payable balance (₹${currentDue.toFixed(2)})` });
      }

      const paymentDate = date ? parseIstDateInput(date) : new Date();
      if (isFutureIstDate(paymentDate)) {
        return res.status(400).json({ message: 'Payment date cannot be in the future' });
      }

      const resolvedMode = String(mode || paymentMode || 'CASH').toUpperCase() === 'UPI' ? 'UPI' : 'CASH';
      const actualPay = Math.min(pay, currentDue);
      const newBal = Math.max(0, Math.round((currentDue - actualPay) * 100) / 100);

      supp.balanceDue = newBal;
      await supp.save();

      const payment = await models.SupplierPayment.create({
        supplierId: supp._id,
        supplierName: supp.name,
        amount: actualPay,
        mode: resolvedMode,
        date: paymentDate,
        recordedBy: req.user?.name || 'Owner',
        note: String(notes || note || '').trim(),
        balanceAfter: newBal
      });

      return res.json({ message: 'Payment recorded', balanceDue: newBal, payment });
    });
  } catch (error) {
    res.status(500).json({ message: 'Error recording supplier payment', error: error.message });
  }
});

export default router;
