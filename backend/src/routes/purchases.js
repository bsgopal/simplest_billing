import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect } from '../middleware/auth.js';
import { withIdempotency } from '../utils/idempotency.js';
import { parseIstDateInput } from '../utils/istDate.js';

const router = express.Router();

async function computeNextPurchaseNo(models) {
  const settings = await models.ShopSetting.findOne();
  const prefix = settings?.purchasePrefix ?? 'PUR-';
  const startNum = parseInt(settings?.purchaseStartNumber, 10) || 1001;
  const digits = parseInt(settings?.purchaseDigits, 10) || 4;
  const autoGen = settings?.purchaseAutoGenerate !== false;

  const lastPurchase = await models.Purchase.findOne().sort({ createdAt: -1 });
  const lastNum = lastPurchase?.purchaseNo ? parseInt(lastPurchase.purchaseNo.replace(/\D/g, ''), 10) : 0;
  const count = await models.Purchase.countDocuments();
  const nextSeq = Math.max(startNum, (lastNum || 0) + 1, startNum + count);
  const purchaseNo = `${prefix}${String(nextSeq).padStart(digits, '0')}`;
  return { purchaseNo, autoGen, prefix, nextSeq, digits };
}

router.get('/next-number', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const info = await computeNextPurchaseNo(models);
    res.json(info);
  } catch (error) {
    res.status(500).json({ message: 'Error generating next purchase number', error: error.message });
  }
});

router.get('/', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const purchases = await models.Purchase.find().sort({ date: -1 });
    res.json(purchases);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching purchases', error: error.message });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    return await withIdempotency(models, req, res, 'purchase_create', async () => {
      const {
        supplierId,
        supplierBillNo,
        invoiceNumber,
        purchaseDate,
        date,
        items,
        paidNow,
        paidAmount,
        paymentMode = 'CASH',
        updateItemRates = true,
        notes
      } = req.body;

      if (!supplierId || !items || !items.length) {
        return res.status(400).json({ message: 'Supplier and at least 1 item are required' });
      }

      const supplier = await models.Supplier.findById(supplierId);
      if (!supplier) return res.status(404).json({ message: 'Supplier not found' });

      let totalAmount = 0;
      const processedItems = items.map(item => {
        const qty = parseFloat(item.qty ?? item.quantity) || 0;
        const costRate = parseFloat(item.costRate ?? item.costPrice) || 0;
        const sellRate = parseFloat(item.sellRate ?? item.sellPrice) || 0;
        const amt = item.total !== undefined ? (parseFloat(item.total) || qty * costRate) : (qty * costRate);
        totalAmount += amt;
        return {
          itemId: item.itemId || null,
          name: item.name || item.itemName || 'Item',
          qty,
          unit: item.unit || 'pcs',
          costRate,
          sellRate,
          amount: amt
        };
      });

      const normalizedMode = ['CASH', 'UPI', 'CREDIT'].includes(String(paymentMode).toUpperCase())
        ? String(paymentMode).toUpperCase()
        : 'CASH';
      const paid = normalizedMode === 'CREDIT'
        ? 0
        : Math.min(totalAmount, Math.max(0, parseFloat(paidNow ?? paidAmount) || 0));
      const balanceDue = Math.max(0, Math.round((totalAmount - paid) * 100) / 100);

      const { purchaseNo, autoGen } = await computeNextPurchaseNo(models);

      const parsedDate = (purchaseDate || date) ? parseIstDateInput(purchaseDate || date) : new Date();
      const rawBillNo = (supplierBillNo ?? invoiceNumber ?? '').trim();
      const effectiveBillNo = rawBillNo || (autoGen ? purchaseNo : '');

      const purchase = await models.Purchase.create({
        purchaseNo,
        supplierId: supplier._id,
        supplierName: supplier.name,
        supplierBillNo: effectiveBillNo,
        date: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
        items: processedItems,
        totalAmount,
        paidAmount: paid,
        paymentMode: normalizedMode,
        balanceDue,
        notes: notes || ''
      });

      for (const item of processedItems) {
        const updateData = { $inc: { currentStock: item.qty } };
        if (updateItemRates) {
          updateData.$set = { purchasePrice: item.costRate };
          if (item.sellRate > 0) updateData.$set.sellingPrice = item.sellRate;
        }
        if (item.itemId) {
          await models.Item.findByIdAndUpdate(item.itemId, updateData);
        }
      }

      if (balanceDue > 0) {
        supplier.balanceDue = (supplier.balanceDue || 0) + balanceDue;
        await supplier.save();
      }

      return res.status(201).json(purchase);
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating purchase', error: error.message });
  }
});

export default router;
