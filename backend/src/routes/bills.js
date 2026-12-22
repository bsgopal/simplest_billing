import express from 'express';
import { getTenantDb } from '../config/tenantConnectionManager.js';
import { protect, authorize } from '../middleware/auth.js';
import { withIdempotency } from '../utils/idempotency.js';

const router = express.Router();

async function generateBillNo(models, isWithoutGst = false) {
  const query = isWithoutGst ? { isGstBill: false } : { isGstBill: true };
  const lastBill = await models.Bill.findOne(query).sort({ billSequence: -1 }) ||
                   await models.Bill.findOne().sort({ billSequence: -1 });
  const nextSeq = lastBill && lastBill.billSequence ? lastBill.billSequence + 1 : 1;
  const settings = await models.ShopSetting.findOne();
  const prefix = isWithoutGst
    ? (settings?.withoutGstBillPrefix || 'EST-')
    : (settings?.billPrefix || 'BILL-');
  const padded = String(nextSeq).padStart(5, '0');
  return { billNo: `${prefix}${padded}`, billSequence: nextSeq };
}

function addFrequencyInterval(baseDate, frequency, step) {
  const d = new Date(baseDate);
  if (frequency === 'daily') {
    d.setDate(d.getDate() + step);
  } else if (frequency === 'weekly') {
    d.setDate(d.getDate() + step * 7);
  } else if (frequency === 'biweekly') {
    d.setDate(d.getDate() + step * 14);
  } else {
    const origDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + step);
    const lastDayOfTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(origDay, lastDayOfTargetMonth));
  }
  return d;
}

router.post('/', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    return await withIdempotency(models, req, res, 'bill_create', async () => {
    const {
      items,
      customer,
      customerType = 'REGULAR',
      retailer,
      retailerDiscountPercent = 0,
      paymentFormat = 'STANDARD',
      emiConfig,
      billDiscount = 0,
      payments,
      notes,
      isWithoutGst = false,
      billType
    } = req.body;
    const isNonGst = Boolean(isWithoutGst || billType === 'NON_GST');
    const isRetailerSale = customerType === 'RETAILER';

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Please add at least one item to the bill' });
    }

    const settings = await models.ShopSetting.findOne();
    const effectiveChargeGst = isNonGst ? false : Boolean(settings?.chargeGst);

    let subTotal = 0;
    let taxAmount = 0;
    let taxableAmount = 0;
    const processedItems = [];

    for (const line of items) {
      const qty = parseFloat(line.qty) || 1;
      const rate = parseFloat(line.rate) || 0;
      const lineDisc = parseFloat(line.lineDiscount) || 0;
      const lineAmount = Math.max(0, (qty * rate) - lineDisc);
      subTotal += lineAmount;

      const gst = effectiveChargeGst ? (parseFloat(line.gstPercent) || 0) : 0;
      let lineTax = 0;
      let lineTaxable = lineAmount;

      if (effectiveChargeGst && gst > 0) {
        if (settings?.priceIncludesGst) {
          lineTaxable = lineAmount / (1 + (gst / 100));
          lineTax = lineAmount - lineTaxable;
        } else {
          lineTaxable = lineAmount;
          lineTax = lineAmount * (gst / 100);
        }
      }

      taxAmount += lineTax;
      taxableAmount += lineTaxable;
      const lineCgst = lineTax / 2;
      const lineSgst = lineTax / 2;

      processedItems.push({
        itemId: line.itemId || null,
        name: line.name,
        qty,
        unit: line.unit || 'pcs',
        rate,
        lineDiscount: lineDisc,
        amount: lineAmount,
        purchasePrice: line.purchasePrice || 0,
        gstPercent: gst,
        hsn: line.hsn || '',
        taxableAmount: Math.round(lineTaxable * 100) / 100,
        taxAmount: Math.round(lineTax * 100) / 100,
        cgst: Math.round(lineCgst * 100) / 100,
        sgst: Math.round(lineSgst * 100) / 100
      });
    }

    const totalDiscount = parseFloat(billDiscount) || 0;
    const taxableAfterDisc = Math.max(0, subTotal - totalDiscount);
    let grandTotal = settings?.chargeGst && !settings?.priceIncludesGst
      ? (taxableAfterDisc + taxAmount)
      : taxableAfterDisc;

    let roundOff = 0;
    if (settings?.roundOff !== false) {
      const rounded = Math.round(grandTotal);
      roundOff = rounded - grandTotal;
      grandTotal = rounded;
    }

    const cash = parseFloat(payments?.cash) || 0;
    const upi = parseFloat(payments?.upi) || 0;
    const card = parseFloat(payments?.card) || 0;
    let credit = parseFloat(payments?.credit) || 0;

    const nonCreditPaid = cash + upi + card;

    let customerDoc = null;
    let retailerDoc = null;

    if (isRetailerSale) {
      if (!retailer?.retailerId) {
        return res.status(400).json({ message: 'Please select a Retailer Customer' });
      }
      retailerDoc = await models.Retailer.findById(retailer.retailerId);
      if (!retailerDoc) {
        return res.status(404).json({ message: 'Selected Retailer Customer not found' });
      }
      if (paymentFormat === 'EMI') {
        credit = Math.max(0, grandTotal - nonCreditPaid);
        if (credit <= 0) {
          return res.status(400).json({ message: 'EMI remaining principal must be greater than ₹0' });
        }
      }
    } else if (credit > 0 || (nonCreditPaid < grandTotal && customer?.customerId)) {
      if (!customer?.customerId && (!customer?.name || customer.name === 'Walk-in Customer')) {
        return res.status(400).json({ message: 'Credit (Udhar) sale requires a named customer' });
      }
      
      if (nonCreditPaid < grandTotal) {
        credit = grandTotal - nonCreditPaid;
      }

      if (customer?.customerId) {
        customerDoc = await models.Customer.findById(customer.customerId);
      } else if (customer?.name) {
        customerDoc = await models.Customer.findOne({ name: customer.name });
        if (!customerDoc) {
          customerDoc = await models.Customer.create({
            name: customer.name,
            phone: customer.phone || '',
            creditLimit: 0,
            balanceDue: 0
          });
        }
      }
    }

    const totalReceived = cash + upi + card + credit;
    if (totalReceived < grandTotal - 0.5) {
      return res.status(400).json({ message: `Payment (₹${totalReceived.toFixed(2)}) is less than Grand Total (₹${grandTotal.toFixed(2)})` });
    }

    const changeReturned = Math.max(0, (cash + upi + card) - (grandTotal - credit));
    const { billNo, billSequence } = await generateBillNo(models, isNonGst);
    const billStatus = (isRetailerSale && paymentFormat === 'EMI')
      ? 'EMI'
      : (credit > 0 ? 'Credit' : 'Paid');

    const billTitle = isNonGst
      ? (settings?.withoutGstBillTitle || 'ESTIMATE / CASH MEMO')
      : (settings?.chargeGst ? 'TAX INVOICE' : 'RETAIL INVOICE');

    const newBill = await models.Bill.create({
      billNo,
      billSequence,
      date: new Date(),
      isGstBill: !isNonGst,
      billType: isNonGst ? 'NON_GST' : 'GST',
      billTitle,
      customerType: isRetailerSale ? 'RETAILER' : 'REGULAR',
      customer: isRetailerSale
        ? {
            customerId: null,
            name: retailerDoc.businessName
              ? `${retailerDoc.name} (${retailerDoc.businessName})`
              : retailerDoc.name,
            phone: retailerDoc.phone || ''
          }
        : {
            customerId: customerDoc?._id || customer?.customerId || null,
            name: customerDoc?.name || customer?.name || 'Walk-in Customer',
            phone: customerDoc?.phone || customer?.phone || ''
          },
      retailer: isRetailerSale
        ? {
            retailerId: retailerDoc._id,
            name: retailerDoc.name,
            phone: retailerDoc.phone || '',
            businessName: retailerDoc.businessName || ''
          }
        : { retailerId: null, name: '', phone: '', businessName: '' },
      retailerDiscountPercent: isRetailerSale ? (parseFloat(retailerDiscountPercent) || 0) : 0,
      paymentFormat: isRetailerSale ? paymentFormat : 'STANDARD',
      items: processedItems,
      subTotal,
      billDiscount: totalDiscount,
      taxableAmount: Math.round(taxableAfterDisc * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      cgstAmount: Math.round((taxAmount / 2) * 100) / 100,
      sgstAmount: Math.round((taxAmount / 2) * 100) / 100,
      roundOff: Math.round(roundOff * 100) / 100,
      grandTotal,
      payments: { cash, upi, card, credit },
      receivedAmount: totalReceived,
      changeReturned,
      status: billStatus,
      notes: notes || '',
      cashierId: req.user._id,
      cashierName: req.user.name
    });

    if (settings?.trackStock !== false) {
      for (const line of processedItems) {
        if (line.itemId) {
          await models.Item.findByIdAndUpdate(line.itemId, {
            $inc: { currentStock: -line.qty }
          });
        }
      }
    }

    if (isRetailerSale && retailerDoc) {
      const currentBal = retailerDoc.balanceDue || 0;

      if (paymentFormat === 'EMI') {
        const downPayment = Math.min(grandTotal, nonCreditPaid);
        const emiPrincipal = Math.max(0, Math.round((grandTotal - downPayment) * 100) / 100);
        const instCount = Math.max(1, parseInt(emiConfig?.installmentCount, 10) || 4);
        const frequency = ['daily', 'weekly', 'biweekly', 'monthly'].includes(emiConfig?.frequency)
          ? emiConfig.frequency
          : 'weekly';
        const firstDueDate = emiConfig?.startDate ? new Date(emiConfig.startDate) : addFrequencyInterval(new Date(), frequency, 1);

        const baseInst = Math.floor((emiPrincipal / instCount) * 100) / 100;
        const installments = [];
        let allocated = 0;
        for (let i = 0; i < instCount; i++) {
          const isLast = i === instCount - 1;
          const amt = isLast
            ? Math.round((emiPrincipal - allocated) * 100) / 100
            : baseInst;
          allocated += amt;
          installments.push({
            installmentNo: i + 1,
            dueDate: addFrequencyInterval(firstDueDate, frequency, i),
            amount: amt,
            paidAmount: 0,
            status: 'Pending'
          });
        }

        const emiPlan = await models.RetailerEmiPlan.create({
          retailerId: retailerDoc._id,
          billId: newBill._id,
          billNo: newBill.billNo,
          totalBillAmount: grandTotal,
          downPayment,
          emiPrincipal,
          installmentCount: instCount,
          frequency,
          installmentAmount: baseInst,
          startDate: firstDueDate,
          nextDueDate: installments[0]?.dueDate || firstDueDate,
          paidAmount: 0,
          remainingAmount: emiPrincipal,
          paidInstallments: 0,
          status: 'Active',
          installments,
          paymentHistory: downPayment > 0
            ? [{
                amount: downPayment,
                remainingAmount: emiPrincipal,
                collectedBy: req.user?.name || 'Owner',
                paidAt: new Date(),
                mode: cash > 0 ? 'Cash' : (upi > 0 ? 'UPI' : 'Card'),
                status: 'DownPayment',
                note: `Initial down payment on Bill ${newBill.billNo}`
              }]
            : []
        });

        await models.Bill.findByIdAndUpdate(newBill._id, { emiPlanId: emiPlan._id });

        const afterBillBal = Math.round((currentBal + grandTotal) * 100) / 100;
        await models.RetailerLedger.create({
          retailerId: retailerDoc._id,
          date: new Date(),
          type: 'Bill',
          billId: newBill._id,
          billNo: newBill.billNo,
          emiPlanId: emiPlan._id,
          particulars: `EMI Bill ${newBill.billNo} (${instCount} ${frequency} installments)`,
          debit: grandTotal,
          credit: 0,
          balance: afterBillBal,
          mode: 'EMI',
          collectedBy: req.user?.name || 'Owner',
          status: 'Active',
          note: notes || ''
        });

        const finalBal = Math.round((afterBillBal - downPayment) * 100) / 100;
        if (downPayment > 0) {
          await models.RetailerLedger.create({
            retailerId: retailerDoc._id,
            date: new Date(),
            type: 'DownPayment',
            billId: newBill._id,
            billNo: newBill.billNo,
            emiPlanId: emiPlan._id,
            particulars: `Down Payment - Bill ${newBill.billNo}`,
            debit: 0,
            credit: downPayment,
            balance: finalBal,
            mode: cash > 0 ? 'Cash' : (upi > 0 ? 'UPI' : 'Card'),
            collectedBy: req.user?.name || 'Owner',
            status: 'DownPayment',
            note: notes || ''
          });
        }

        await models.Retailer.findByIdAndUpdate(retailerDoc._id, { balanceDue: finalBal });
      } else {
        // Full payment retailer bill (with optional % discount)
        const payMode = cash > 0 ? 'Cash' : (upi > 0 ? 'UPI' : 'Card');
        await models.RetailerLedger.create({
          retailerId: retailerDoc._id,
          date: new Date(),
          type: 'Bill',
          billId: newBill._id,
          billNo: newBill.billNo,
          particulars: `Full Paid Bill ${newBill.billNo}${retailerDiscountPercent > 0 ? ` (${retailerDiscountPercent}% Disc)` : ''}`,
          debit: grandTotal,
          credit: grandTotal,
          balance: currentBal,
          mode: payMode,
          collectedBy: req.user?.name || 'Owner',
          status: 'Paid',
          note: notes || ''
        });
      }
    } else if (credit > 0 && customerDoc) {
      const newBal = (customerDoc.balanceDue || 0) + credit;
      await models.Customer.findByIdAndUpdate(customerDoc._id, { balanceDue: newBal });
      await models.CustomerLedger.create({
        customerId: customerDoc._id,
        date: new Date(),
        type: 'Bill',
        billId: newBill._id,
        billNo: newBill.billNo,
        particulars: `Bill ${newBill.billNo}`,
        debit: credit,
        credit: 0,
        balance: newBal,
        mode: 'Credit',
        note: notes || ''
      });
    }

    return res.status(201).json({
      message: 'Bill created successfully',
      bill: newBill
    });
    });
  } catch (error) {
    console.error('Error creating bill:', error);
    res.status(500).json({ message: 'Error processing bill', error: error.message });
  }
});

router.get('/', protect, async (req, res) => {
  try {
    const { page = 1, limit = 50, search, status, startDate, endDate, customerType, retailerId } = req.query;
    const models = getTenantDb(req.customerCode);

    const query = {};
    if (customerType === 'RETAILER') {
      query.customerType = 'RETAILER';
      if (retailerId) {
        query['retailer.retailerId'] = retailerId;
      }
    } else if (customerType !== 'ALL') {
      // Keep regular billing history strictly separate from retailer billing history
      query.customerType = { $ne: 'RETAILER' };
    }

    if (status && status !== 'All') {
      query.status = status;
    }

    if (search) {
      query.$or = [
        { billNo: new RegExp(search, 'i') },
        { 'customer.name': new RegExp(search, 'i') },
        { 'customer.phone': new RegExp(search, 'i') }
      ];
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        query.date.$lte = e;
      }
    }

    const total = await models.Bill.countDocuments(query);
    const bills = await models.Bill.find(query)
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({
      bills,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit)
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching bills', error: error.message });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const bill = await models.Bill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: 'Bill not found' });
    }
    const settings = await models.ShopSetting.findOne();
    res.json({ bill, shop: settings });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching bill', error: error.message });
  }
});

router.post('/:id/cancel', protect, authorize('owner'), async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Cancel reason is mandatory' });
    }

    const models = getTenantDb(req.customerCode);
    const bill = await models.Bill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    if (bill.status === 'Cancelled') {
      return res.status(400).json({ message: 'Bill is already cancelled' });
    }

    for (const item of bill.items) {
      if (item.itemId) {
        await models.Item.findByIdAndUpdate(item.itemId, {
          $inc: { currentStock: item.qty }
        });
      }
    }

    if (bill.customerType === 'RETAILER' && bill.retailer?.retailerId) {
      const retailer = await models.Retailer.findById(bill.retailer.retailerId);
      let reverseDue = 0;

      if (bill.emiPlanId) {
        const plan = await models.RetailerEmiPlan.findById(bill.emiPlanId);
        if (plan && plan.status !== 'Cancelled') {
          reverseDue = Number(plan.remainingAmount || 0);
          plan.remainingAmount = 0;
          plan.nextDueDate = null;
          plan.status = 'Cancelled';
          await plan.save();
        }
      }

      if (retailer && reverseDue > 0) {
        const newBal = Math.max(0, Math.round(((retailer.balanceDue || 0) - reverseDue) * 100) / 100);
        await models.Retailer.findByIdAndUpdate(retailer._id, { balanceDue: newBal });
        await models.RetailerLedger.create({
          retailerId: retailer._id,
          date: new Date(),
          type: 'Return',
          billId: bill._id,
          billNo: bill.billNo,
          emiPlanId: bill.emiPlanId || null,
          particulars: `Cancelled Bill ${bill.billNo}`,
          debit: 0,
          credit: reverseDue,
          balance: newBal,
          mode: 'Reverse',
          collectedBy: req.user?.name || 'Owner',
          status: 'Cancelled',
          note: reason
        });
      }
    } else if (bill.payments?.credit > 0 && bill.customer?.customerId) {
      const cust = await models.Customer.findById(bill.customer.customerId);
      if (cust) {
        const newBal = Math.max(0, (cust.balanceDue || 0) - bill.payments.credit);
        await models.Customer.findByIdAndUpdate(cust._id, { balanceDue: newBal });
        await models.CustomerLedger.create({
          customerId: cust._id,
          date: new Date(),
          type: 'Return',
          billId: bill._id,
          billNo: bill.billNo,
          particulars: `Cancelled Bill ${bill.billNo}`,
          debit: 0,
          credit: bill.payments.credit,
          balance: newBal,
          mode: 'Reverse',
          note: reason
        });
      }
    }

    bill.status = 'Cancelled';
    bill.cancelReason = reason;
    bill.cancelledBy = req.user.name;
    bill.cancelledAt = new Date();
    await bill.save();

    res.json({ message: 'Bill cancelled and stock/credit reversed', bill });
  } catch (error) {
    res.status(500).json({ message: 'Error cancelling bill', error: error.message });
  }
});

router.get('/held/all', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const held = await models.HeldBill.find().sort({ heldAt: -1 });
    res.json(held);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching held bills', error: error.message });
  }
});

router.post('/hold', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    const { customerName, customerPhone, items, subTotal, billDiscount, note } = req.body;
    const held = await models.HeldBill.create({
      customerName: customerName || 'Walk-in',
      customerPhone: customerPhone || '',
      items,
      subTotal: subTotal || 0,
      billDiscount: billDiscount || 0,
      note: note || ''
    });
    res.status(201).json(held);
  } catch (error) {
    res.status(500).json({ message: 'Error holding bill', error: error.message });
  }
});

router.delete('/hold/:id', protect, async (req, res) => {
  try {
    const models = getTenantDb(req.customerCode);
    await models.HeldBill.findByIdAndDelete(req.params.id);
    res.json({ message: 'Held bill resumed/cleared' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting held bill', error: error.message });
  }
});

export default router;
