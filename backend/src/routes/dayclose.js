import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

function getIstTodayRange() {
  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  return {
    todayIst,
    start: new Date(`${todayIst}T00:00:00.000+05:30`),
    end: new Date(`${todayIst}T23:59:59.999+05:30`)
  };
}

function toIstDateKey(d) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(d));
}

router.get('/current', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const { start, end } = getIstTodayRange();

    const existingTodayClose = await models.DayClose.findOne({
      date: { $gte: start, $lte: end }
    }).sort({ closedAt: -1 });

    const lastCloseBeforeToday = await models.DayClose.findOne({
      date: { $lt: start }
    }).sort({ date: -1 });
    const openingCash = lastCloseBeforeToday ? (lastCloseBeforeToday.actualCashCounted || 0) : 0;

    const bills = await models.Bill.find({
      date: { $gte: start, $lte: end },
      status: { $ne: 'Cancelled' }
    });

    let cashSales = 0, upiSales = 0, cardSales = 0, creditSales = 0;
    for (const b of bills) {
      cashSales += (b.payments?.cash || 0);
      upiSales += (b.payments?.upi || 0);
      cardSales += (b.payments?.card || 0);
      creditSales += (b.payments?.credit || 0);
    }

    const [custPayments, retailerPayments] = await Promise.all([
      models.CustomerLedger.find({
        date: { $gte: start, $lte: end },
        type: 'Payment',
        mode: 'Cash'
      }),
      models.RetailerLedger.find({
        date: { $gte: start, $lte: end },
        type: { $in: ['EMI Payment', 'Payment'] },
        mode: 'Cash'
      })
    ]);
    const creditCashReceived =
      custPayments.reduce((s, p) => s + (p.credit || 0), 0) +
      retailerPayments.reduce((s, p) => s + (p.credit || 0), 0);

    const expenses = await models.Expense.find({
      date: { $gte: start, $lte: end },
      mode: 'Cash'
    });
    const cashExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);

    const [todayPurchases, todaySupplierPayments] = await Promise.all([
      models.Purchase.find({ date: { $gte: start, $lte: end } }),
      models.SupplierPayment.find({ date: { $gte: start, $lte: end } })
    ]);
    const cashPurchases = todayPurchases
      .filter((p) => (p.paymentMode || 'CASH') === 'CASH')
      .reduce((s, p) => s + (p.paidAmount || 0), 0);
    const upiPurchases = todayPurchases
      .filter((p) => p.paymentMode === 'UPI')
      .reduce((s, p) => s + (p.paidAmount || 0), 0);
    const cashSupplierPayments = todaySupplierPayments
      .filter((p) => (p.mode || 'CASH') === 'CASH')
      .reduce((s, p) => s + (p.amount || 0), 0);
    const upiSupplierPayments = todaySupplierPayments
      .filter((p) => p.mode === 'UPI')
      .reduce((s, p) => s + (p.amount || 0), 0);

    const cashPaidToSuppliers = cashPurchases + cashSupplierPayments;
    const upiPaidToSuppliers = upiPurchases + upiSupplierPayments;

    const expectedCash = (openingCash + cashSales + creditCashReceived) - cashExpenses - cashPaidToSuppliers;

    // Detect earlier days (up to 30 days back) that had transactions but no DayClose
    const lookbackStart = new Date(start.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [priorBills, priorCloses] = await Promise.all([
      models.Bill.find({ date: { $gte: lookbackStart, $lt: start }, status: { $ne: 'Cancelled' } }).select('date'),
      models.DayClose.find({ date: { $gte: lookbackStart, $lt: start } }).select('date')
    ]);
    const closedDateSet = new Set(priorCloses.map((c) => toIstDateKey(c.date)));
    const unclosedSet = new Set();
    priorBills.forEach((b) => {
      const k = toIstDateKey(b.date);
      if (!closedDateSet.has(k)) unclosedSet.add(k);
    });
    const unclosedPreviousDays = Array.from(unclosedSet).sort().reverse();

    res.json({
      date: new Date(),
      openingCash,
      cashSales,
      creditCashReceived,
      cashExpenses,
      cashRefunds: 0,
      cashPurchases,
      upiPurchases,
      cashPaidToSuppliers,
      upiPaidToSuppliers,
      expectedCash,
      upiSales,
      cardSales,
      creditSales,
      totalBills: bills.length,
      alreadyClosed: Boolean(existingTodayClose),
      todayClose: existingTodayClose || null,
      unclosedPreviousDays
    });
  } catch (error) {
    res.status(500).json({ message: 'Error calculating day close', error: error.message });
  }
});

router.post('/', protect, authorize('owner'), async (req, res) => {
  try {
    const { actualCashCounted, note } = req.body;
    const actual = parseFloat(actualCashCounted);
    if (isNaN(actual) || actual < 0) {
      return res.status(400).json({ message: 'Actual cash counted is required' });
    }

    const models = getTenantDb(req.customerCode);
    const { start, end } = getIstTodayRange();

    const existingTodayClose = await models.DayClose.findOne({
      date: { $gte: start, $lte: end }
    }).sort({ closedAt: -1 });
    if (existingTodayClose) {
      return res.status(409).json({
        message: 'Day has already been closed for today',
        dayClose: existingTodayClose
      });
    }

    const lastCloseBeforeToday = await models.DayClose.findOne({
      date: { $lt: start }
    }).sort({ date: -1 });
    const openingCash = lastCloseBeforeToday ? (lastCloseBeforeToday.actualCashCounted || 0) : 0;

    const bills = await models.Bill.find({
      date: { $gte: start, $lte: end },
      status: { $ne: 'Cancelled' }
    });

    let cashSales = 0, upiSales = 0, cardSales = 0, creditSales = 0;
    for (const b of bills) {
      cashSales += (b.payments?.cash || 0);
      upiSales += (b.payments?.upi || 0);
      cardSales += (b.payments?.card || 0);
      creditSales += (b.payments?.credit || 0);
    }

    const [custPayments, retailerPayments] = await Promise.all([
      models.CustomerLedger.find({
        date: { $gte: start, $lte: end },
        type: 'Payment',
        mode: 'Cash'
      }),
      models.RetailerLedger.find({
        date: { $gte: start, $lte: end },
        type: { $in: ['EMI Payment', 'Payment'] },
        mode: 'Cash'
      })
    ]);
    const creditCashReceived =
      custPayments.reduce((s, p) => s + (p.credit || 0), 0) +
      retailerPayments.reduce((s, p) => s + (p.credit || 0), 0);

    const expenses = await models.Expense.find({
      date: { $gte: start, $lte: end },
      mode: 'Cash'
    });
    const cashExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);

    const [todayPurchases, todaySupplierPayments] = await Promise.all([
      models.Purchase.find({ date: { $gte: start, $lte: end } }),
      models.SupplierPayment.find({ date: { $gte: start, $lte: end } })
    ]);
    const cashPurchases = todayPurchases
      .filter((p) => (p.paymentMode || 'CASH') === 'CASH')
      .reduce((s, p) => s + (p.paidAmount || 0), 0);
    const upiPurchases = todayPurchases
      .filter((p) => p.paymentMode === 'UPI')
      .reduce((s, p) => s + (p.paidAmount || 0), 0);
    const cashSupplierPayments = todaySupplierPayments
      .filter((p) => (p.mode || 'CASH') === 'CASH')
      .reduce((s, p) => s + (p.amount || 0), 0);
    const upiSupplierPayments = todaySupplierPayments
      .filter((p) => p.mode === 'UPI')
      .reduce((s, p) => s + (p.amount || 0), 0);

    const cashPaidToSuppliers = cashPurchases + cashSupplierPayments;
    const upiPaidToSuppliers = upiPurchases + upiSupplierPayments;

    const expectedCash = (openingCash + cashSales + creditCashReceived) - cashExpenses - cashPaidToSuppliers;
    const difference = actual - expectedCash;

    const record = await models.DayClose.create({
      date: new Date(),
      openingCash,
      cashSales,
      creditPaymentsReceived: creditCashReceived,
      cashExpenses,
      cashPurchases,
      upiPurchases,
      cashPaidToSuppliers,
      upiPaidToSuppliers,
      expectedCash,
      actualCashCounted: actual,
      difference,
      note: note || '',
      upiSales,
      cardSales,
      creditSales,
      totalBills: bills.length,
      closedBy: req.user.name,
      closedAt: new Date()
    });

    res.status(201).json({ message: 'Day closed and reconciled', dayClose: record });
  } catch (error) {
    res.status(500).json({ message: 'Error closing day', error: error.message });
  }
});

router.get('/history', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const history = await models.DayClose.find().sort({ date: -1 }).limit(30);
    res.json(history);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching history', error: error.message });
  }
});

export default router;
