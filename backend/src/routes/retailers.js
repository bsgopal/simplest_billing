import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect } from '../middleware/auth.js';
import { withIdempotency } from '../utils/idempotency.js';
import { parseIstDateInput, isFutureIstDate, getIstDayRange } from '../utils/istDate.js';

const router = express.Router();

// List all active retailers
router.get('/', protect, async (req, res) => {
  try {
    const { search, dueOnly } = req.query;
    const models = getTenantDb(req.customerCode);

    const query = { isActive: true };
    if (dueOnly === 'true') {
      query.balanceDue = { $gt: 0 };
    }
    if (search) {
      query.$or = [
        { name: new RegExp(search, 'i') },
        { businessName: new RegExp(search, 'i') },
        { phone: new RegExp(search, 'i') }
      ];
    }

    const retailers = await models.Retailer.find(query).sort({ balanceDue: -1, name: 1 });
    const totalPending = retailers.reduce((sum, r) => sum + (r.balanceDue || 0), 0);

    res.json({ retailers, totalPending });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching retailers', error: error.message });
  }
});

// Create or update a retailer customer (completely separate from regular Customer)
router.post('/', protect, async (req, res) => {
  try {
    const { id, name, businessName, phone, address, gstin, notes } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Retailer name is required' });
    }

    const models = getTenantDb(req.customerCode);

    if (id) {
      const updated = await models.Retailer.findByIdAndUpdate(
        id,
        {
          name: name.trim(),
          businessName: (businessName || '').trim(),
          phone: (phone || '').trim(),
          address: (address || '').trim(),
          gstin: (gstin || '').trim().toUpperCase(),
          notes: (notes || '').trim()
        },
        { new: true }
      );
      return res.json(updated);
    }

    const retailer = await models.Retailer.create({
      name: name.trim(),
      businessName: (businessName || '').trim(),
      phone: (phone || '').trim(),
      address: (address || '').trim(),
      gstin: (gstin || '').trim().toUpperCase(),
      notes: (notes || '').trim(),
      balanceDue: 0
    });

    res.status(201).json(retailer);
  } catch (error) {
    res.status(500).json({ message: 'Error saving retailer', error: error.message });
  }
});

// Weekly due EMI notification endpoint for owner
router.get('/due-this-week', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const now = new Date();
    const endOfWeek = new Date(now);
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    endOfWeek.setHours(23, 59, 59, 999);

    const plans = await models.RetailerEmiPlan.find({
      remainingAmount: { $gt: 0 },
      status: { $ne: 'Completed' },
      nextDueDate: { $ne: null, $lte: endOfWeek }
    })
      .populate('retailerId', 'name businessName phone')
      .sort({ nextDueDate: 1 });

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const dues = plans.map((p) => {
      const dueDate = new Date(p.nextDueDate);
      const isOverdue = dueDate < startOfToday;
      return {
        planId: p._id,
        retailerId: p.retailerId?._id || p.retailerId,
        retailerName: p.retailerId?.name || 'Retailer',
        businessName: p.retailerId?.businessName || '',
        phone: p.retailerId?.phone || '',
        billNo: p.billNo,
        nextDueDate: p.nextDueDate,
        installmentAmount: p.installmentAmount,
        remainingAmount: p.remainingAmount,
        frequency: p.frequency,
        paidInstallments: p.paidInstallments,
        installmentCount: p.installmentCount,
        urgency: isOverdue ? 'overdue' : 'due_this_week',
        status: isOverdue ? 'Overdue' : 'Due Soon'
      };
    });

    res.json({
      count: dues.length,
      overdueCount: dues.filter((d) => d.urgency === 'overdue').length,
      dues
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching weekly EMI dues', error: error.message });
  }
});

// Get all retailer ledger, EMI plans & retailer bills across all retailers (for standalone /retailer-ledger view)
router.get('/ledger/all', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const [ledger, emiPlans, bills] = await Promise.all([
      models.RetailerLedger.find({}).sort({ date: -1 }),
      models.RetailerEmiPlan.find({}).sort({ createdAt: -1 }),
      models.Bill.find({ customerType: 'RETAILER' }).sort({ date: -1 }).limit(100)
    ]);
    res.json({ ledger, emiPlans, bills });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching retailer ledger', error: error.message });
  }
});

// Get full retailer ledger, EMI plans & retailer bills
router.get('/:id/ledger', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const retailer = await models.Retailer.findById(req.params.id);
    if (!retailer) return res.status(404).json({ message: 'Retailer not found' });

    const [ledger, emiPlans, bills] = await Promise.all([
      models.RetailerLedger.find({ retailerId: req.params.id }).sort({ date: -1 }),
      models.RetailerEmiPlan.find({ retailerId: req.params.id }).sort({ createdAt: -1 }),
      models.Bill.find({ customerType: 'RETAILER', 'retailer.retailerId': req.params.id }).sort({ date: -1 }).limit(100)
    ]);

    res.json({ retailer, ledger, emiPlans, bills });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching retailer ledger', error: error.message });
  }
});

// Record / update an EMI payment with full audit history (user name, date/time, remaining amount, status)
router.post('/emi/:planId/pay', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    return await withIdempotency(models, req, res, `emi_pay:${req.params.planId}`, async () => {
      const {
        amount,
        mode = 'Cash',
        paidAt,
        note = ''
      } = req.body;

      const payAmount = parseFloat(amount);
      if (!payAmount || payAmount <= 0) {
        return res.status(400).json({ message: 'Enter a valid payment amount' });
      }

      const plan = await models.RetailerEmiPlan.findById(req.params.planId);
      if (!plan) return res.status(404).json({ message: 'EMI plan not found' });
      if (plan.status === 'Completed' || plan.status === 'Cancelled' || plan.remainingAmount <= 0) {
        return res.status(400).json({ message: 'This EMI plan has no remaining balance' });
      }
      if (payAmount > plan.remainingAmount + 0.01) {
        return res.status(400).json({ message: `Payment cannot exceed remaining balance (₹${plan.remainingAmount.toFixed(2)})` });
      }

      const retailer = await models.Retailer.findById(plan.retailerId);
      if (!retailer) return res.status(404).json({ message: 'Retailer not found' });

      const paymentDate = paidAt ? parseIstDateInput(paidAt) : new Date();
      if (isFutureIstDate(paymentDate)) {
        return res.status(400).json({ message: 'Payment date cannot be in the future' });
      }

      // Always take collector from logged-in user on the server
      const collectorName = req.user?.name || 'Owner';

      const actualPay = Math.min(payAmount, plan.remainingAmount);
      const newRemaining = Math.max(0, Math.round((plan.remainingAmount - actualPay) * 100) / 100);
      const newPaidAmount = Math.round(((plan.paidAmount || 0) + actualPay) * 100) / 100;

      // Allocate payment across pending installments sequentially
      let toAllocate = actualPay;
      let paidInstallmentsCount = 0;
      let nextUnpaidDueDate = null;
      const { start: todayStart } = getIstDayRange();
      let hasOverdueInstallment = false;

      if (Array.isArray(plan.installments) && plan.installments.length > 0) {
        for (const inst of plan.installments) {
          const instRemaining = Math.max(0, inst.amount - (inst.paidAmount || 0));
          if (toAllocate > 0 && instRemaining > 0) {
            const applied = Math.min(toAllocate, instRemaining);
            inst.paidAmount = Math.round(((inst.paidAmount || 0) + applied) * 100) / 100;
            toAllocate = Math.round((toAllocate - applied) * 100) / 100;
            if (inst.paidAmount >= inst.amount - 0.01) {
              inst.status = 'Paid';
              inst.paidAt = paymentDate;
            } else {
              inst.status = 'Partial';
            }
          }
          if (inst.status === 'Paid') {
            paidInstallmentsCount += 1;
          } else if (newRemaining <= 0.01) {
            inst.status = 'Paid';
            inst.paidAt = paymentDate;
            paidInstallmentsCount += 1;
          } else {
            if (!nextUnpaidDueDate) {
              nextUnpaidDueDate = inst.dueDate;
            }
            if (inst.dueDate && new Date(inst.dueDate) < todayStart) {
              hasOverdueInstallment = true;
            }
          }
        }
      }

      // Calculate status automatically on server
      const derivedStatus = newRemaining <= 0.01
        ? 'Completed'
        : hasOverdueInstallment
          ? 'Overdue'
          : 'Partial';

      const historyEntryStatus = newRemaining <= 0.01 ? 'Completed' : 'Paid';

      plan.paidAmount = newPaidAmount;
      plan.remainingAmount = newRemaining <= 0.01 ? 0 : newRemaining;
      plan.paidInstallments = paidInstallmentsCount;
      plan.nextDueDate = newRemaining <= 0.01 ? null : nextUnpaidDueDate;
      plan.status = derivedStatus;

      plan.paymentHistory.push({
        amount: actualPay,
        remainingAmount: plan.remainingAmount,
        collectedBy: collectorName,
        paidAt: paymentDate,
        mode,
        status: historyEntryStatus,
        note
      });

      await plan.save();

      const newRetailerBalance = Math.max(0, Math.round(((retailer.balanceDue || 0) - actualPay) * 100) / 100);
      await models.Retailer.findByIdAndUpdate(retailer._id, { balanceDue: newRetailerBalance });

      const ledgerEntry = await models.RetailerLedger.create({
        retailerId: retailer._id,
        date: paymentDate,
        type: 'EMI Payment',
        billId: plan.billId,
        billNo: plan.billNo,
        emiPlanId: plan._id,
        particulars: `EMI Payment - Bill ${plan.billNo} (${mode})`,
        debit: 0,
        credit: actualPay,
        balance: newRetailerBalance,
        mode,
        collectedBy: collectorName,
        status: historyEntryStatus,
        note
      });

      return res.json({
        message: `EMI payment of ₹${actualPay.toFixed(2)} recorded`,
        plan,
        balanceDue: newRetailerBalance,
        ledgerEntry
      });
    });
  } catch (error) {
    res.status(500).json({ message: 'Error recording EMI payment', error: error.message });
  }
});

export default router;
