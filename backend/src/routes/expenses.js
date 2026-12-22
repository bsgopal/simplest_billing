import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect } from '../middleware/auth.js';
import { withIdempotency } from '../utils/idempotency.js';
import { parseIstDateInput, isFutureIstDate } from '../utils/istDate.js';

const router = express.Router();

router.get('/', protect, async (req, res) => {
  try {
    const { date, startDate, endDate } = req.query;
    const models = getTenantDb(req.customerCode);

    const query = {};
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(`${startDate}T00:00:00.000+05:30`);
      if (endDate) query.date.$lte = new Date(`${endDate}T23:59:59.999+05:30`);
    } else if (date) {
      query.date = {
        $gte: new Date(`${date}T00:00:00.000+05:30`),
        $lte: new Date(`${date}T23:59:59.999+05:30`)
      };
    }

    const expenses = await models.Expense.find(query).sort({ date: -1 });
    const totalToday = expenses.reduce((s, e) => s + (e.amount || 0), 0);
    res.json({ expenses, totalToday });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching expenses', error: error.message });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    return await withIdempotency(models, req, res, 'expense_create', async () => {
      const { category, description, amount, mode, date } = req.body;
      if (!amount || parseFloat(amount) <= 0) {
        return res.status(400).json({ message: 'Valid amount is required' });
      }

      const expDate = date ? parseIstDateInput(date) : new Date();
      if (isFutureIstDate(expDate)) {
        return res.status(400).json({ message: 'Expense date cannot be in the future' });
      }

      const exp = await models.Expense.create({
        category: category || 'Other',
        description: description || '',
        amount: parseFloat(amount),
        mode: mode || 'Cash',
        date: expDate,
        recordedBy: req.user.name
      });

      return res.status(201).json(exp);
    });
  } catch (error) {
    res.status(500).json({ message: 'Error adding expense', error: error.message });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    await models.Expense.findByIdAndDelete(req.params.id);
    res.json({ message: 'Expense deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting expense', error: error.message });
  }
});

router.get('/categories', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const categories = await models.Expense.distinct('category');
    res.json(categories.filter(Boolean));
  } catch (error) {
    res.status(500).json({ message: 'Error fetching expense categories', error: error.message });
  }
});

export default router;
