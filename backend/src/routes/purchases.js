import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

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
    const {
      supplierId,
      supplierBillNo,
      invoiceNumber,
      purchaseDate,
      date,
      items,
      paidNow,
      paidAmount,
      updateItemRates = true,
      notes
    } = req.body;

    if (!supplierId || !items || !items.length) {
      return res.status(400).json({ message: 'Supplier and at least 1 item are required' });
    }

    const models = getTenantDb(req.customerCode);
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

    const paid = parseFloat(paidNow ?? paidAmount) || 0;
    const balanceDue = Math.max(0, totalAmount - paid);

    const lastPurchase = await models.Purchase.findOne().sort({ createdAt: -1 });
    const lastNum = lastPurchase?.purchaseNo ? parseInt(lastPurchase.purchaseNo.replace(/\D/g, ''), 10) : 0;
    const count = await models.Purchase.countDocuments();
    const nextSeq = Math.max(lastNum || 0, count) + 1;
    const purchaseNo = `P-${String(nextSeq).padStart(4, '0')}`;

    const parsedDate = (purchaseDate || date) ? new Date(purchaseDate || date) : new Date();

    const purchase = await models.Purchase.create({
      purchaseNo,
      supplierId: supplier._id,
      supplierName: supplier.name,
      supplierBillNo: supplierBillNo ?? invoiceNumber ?? '',
      date: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
      items: processedItems,
      totalAmount,
      paidAmount: paid,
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

    res.status(201).json(purchase);
  } catch (error) {
    res.status(500).json({ message: 'Error creating purchase', error: error.message });
  }
});

export default router;
