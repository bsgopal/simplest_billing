import React, { useState, useMemo } from 'react';
import axios from 'axios';
import { useBilling } from '../context/BillingContext';
import { 
  CreditCard, 
  IndianRupee, 
  QrCode, 
  Coins, 
  Users, 
  Printer, 
  Save, 
  X,
  AlertCircle,
  Percent,
  CalendarClock
} from 'lucide-react';

function defaultFirstDueDate(freq) {
  const d = new Date();
  if (freq === 'daily') d.setDate(d.getDate() + 1);
  else if (freq === 'weekly') d.setDate(d.getDate() + 7);
  else if (freq === 'biweekly') d.setDate(d.getDate() + 14);
  else {
    const origDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(origDay, lastDay));
  }
  return d.toISOString().split('T')[0];
}

function addEmiInterval(startDateStr, freq, step) {
  const base = startDateStr ? new Date(`${startDateStr}T00:00:00`) : new Date();
  const d = new Date(base);
  if (freq === 'daily') {
    d.setDate(d.getDate() + step);
  } else if (freq === 'weekly') {
    d.setDate(d.getDate() + step * 7);
  } else if (freq === 'biweekly') {
    d.setDate(d.getDate() + step * 14);
  } else {
    const origDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + step);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(origDay, lastDay));
  }
  return d;
}

export default function PaymentModal({ onClose, onSuccess }) {
  const { cartItems, customerType, customer, retailer, billDiscount, notes, calculations } = useBilling();

  const isRetailerSale = customerType === 'RETAILER';
  const baseGrandTotal = calculations.grandTotal;

  // Retailer Payment Format: 'FULL_DISCOUNT' | 'EMI'
  const [retailerPayFormat, setRetailerPayFormat] = useState('FULL_DISCOUNT');
  const [retailerDiscountPct, setRetailerDiscountPct] = useState('');
  const [emiInstallments, setEmiInstallments] = useState('4');
  const [emiFrequency, setEmiFrequency] = useState('weekly');
  const [emiStartDate, setEmiStartDate] = useState(() => defaultFirstDueDate('weekly'));

  const pctValue = (isRetailerSale && retailerPayFormat === 'FULL_DISCOUNT')
    ? Math.min(100, Math.max(0, parseFloat(retailerDiscountPct) || 0))
    : 0;
  const retailerDiscountAmount = Math.round(((baseGrandTotal * pctValue) / 100) * 100) / 100;
  const grandTotal = Math.max(0, Math.round((baseGrandTotal - retailerDiscountAmount) * 100) / 100);

  // Payment Mode inputs - keep every field empty by default
  const [cashAmount, setCashAmount] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [cardAmount, setCardAmount] = useState('');
  const [creditAmount, setCreditAmount] = useState('');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick cash buttons helper
  const handleQuickCash = (amt) => {
    setCashAmount(amt);
    setUpiAmount('');
    setCardAmount('');
    setCreditAmount('');
  };

  const nonCreditPaid = (parseFloat(cashAmount) || 0) + (parseFloat(upiAmount) || 0) + (parseFloat(cardAmount) || 0);
  const emiRemainingPrincipal = (isRetailerSale && retailerPayFormat === 'EMI')
    ? Math.max(0, Math.round((grandTotal - nonCreditPaid) * 100) / 100)
    : 0;
  const parsedInstCount = Math.max(1, parseInt(emiInstallments, 10) || 1);
  const baseInstallment = Math.floor((emiRemainingPrincipal / parsedInstCount) * 100) / 100;

  const emiSchedulePreview = useMemo(() => {
    if (!isRetailerSale || retailerPayFormat !== 'EMI' || emiRemainingPrincipal <= 0) return [];
    const rows = [];
    let allocated = 0;
    let remaining = emiRemainingPrincipal;
    for (let i = 0; i < parsedInstCount; i += 1) {
      const isLast = i === parsedInstCount - 1;
      const amt = isLast
        ? Math.round((emiRemainingPrincipal - allocated) * 100) / 100
        : baseInstallment;
      allocated += amt;
      remaining = Math.max(0, Math.round((remaining - amt) * 100) / 100);
      rows.push({
        no: i + 1,
        dueDate: addEmiInterval(emiStartDate, emiFrequency, i),
        amount: amt,
        remaining
      });
    }
    return rows;
  }, [isRetailerSale, retailerPayFormat, emiRemainingPrincipal, parsedInstCount, baseInstallment, emiStartDate, emiFrequency]);

  const totalPaid = (isRetailerSale && retailerPayFormat === 'EMI')
    ? grandTotal
    : (nonCreditPaid + (parseFloat(creditAmount) || 0));
  const changeToReturn = (isRetailerSale && retailerPayFormat === 'EMI')
    ? Math.max(0, nonCreditPaid - grandTotal)
    : Math.max(0, nonCreditPaid - (grandTotal - (parseFloat(creditAmount) || 0)));

  const handleFullCredit = () => {
    if (!customer?.customerId && (!customer?.name || customer.name === 'Walk-in Customer')) {
      setError('Please select or add a named customer to record Credit (Udhar).');
      return;
    }
    setCreditAmount(grandTotal);
    setCashAmount('');
    setUpiAmount('');
    setCardAmount('');
    setError('');
  };

  const handleSubmit = async (shouldPrint = true, sendWhatsApp = false) => {
    setError('');

    if (isRetailerSale) {
      if (!retailer?.retailerId) {
        setError('Please select a Retailer Customer before completing payment.');
        return;
      }
      if (retailerPayFormat === 'EMI') {
        if (emiRemainingPrincipal <= 0) {
          setError('Down payment covers the full amount. Switch to Full Payment or reduce down payment.');
          return;
        }
      } else if (nonCreditPaid < grandTotal - 0.5) {
        setError(`Full payment received (₹${nonCreditPaid.toFixed(2)}) is less than Total Due (₹${grandTotal.toFixed(2)})`);
        return;
      }
    } else {
      if (totalPaid < grandTotal - 0.5) {
        setError(`Payment received (₹${totalPaid.toFixed(2)}) is less than Grand Total (₹${grandTotal.toFixed(2)})`);
        return;
      }

      if (creditAmount > 0) {
        if (!customer?.customerId && (!customer?.name || customer.name === 'Walk-in Customer')) {
          setError('Credit (Udhar) sale requires a named customer (not Walk-in).');
          return;
        }
      }
    }

    setSaving(true);
    try {
      const effectiveBillDiscount = (parseFloat(billDiscount) || 0) + retailerDiscountAmount;
      const res = await axios.post('/api/bills', {
        items: cartItems,
        customerType: isRetailerSale ? 'RETAILER' : 'REGULAR',
        customer: isRetailerSale ? null : customer,
        retailer: isRetailerSale ? retailer : null,
        retailerDiscountPercent: pctValue,
        paymentFormat: isRetailerSale ? retailerPayFormat : 'STANDARD',
        emiConfig: (isRetailerSale && retailerPayFormat === 'EMI')
          ? {
              downPayment: nonCreditPaid,
              installmentCount: parsedInstCount,
              frequency: emiFrequency,
              startDate: emiStartDate
            }
          : null,
        billDiscount: effectiveBillDiscount,
        payments: {
          cash: parseFloat(cashAmount) || 0,
          upi: parseFloat(upiAmount) || 0,
          card: parseFloat(cardAmount) || 0,
          credit: (isRetailerSale && retailerPayFormat === 'EMI')
            ? emiRemainingPrincipal
            : (parseFloat(creditAmount) || 0)
        },
        notes,
        isWithoutGst: Boolean(calculations?.isWithoutGst),
        billType: calculations?.isWithoutGst ? 'NON_GST' : 'GST'
      });

      const bill = res.data.bill;
      if (isRetailerSale && retailerPayFormat === 'EMI') {
        window.dispatchEvent(new Event('retailer-dues-updated'));
      }

      if (sendWhatsApp) {
        const phone = (bill.customer?.phone || customer?.phone || '').replace(/[^0-9]/g, '');
        let msg = `*${bill.shopName || 'Shop Receipt'}*\n`;
        msg += `Bill No: #${bill.billNo}\n`;
        msg += `Date: ${new Date(bill.date).toLocaleString()}\n`;
        msg += `Customer: ${bill.customer?.name || 'Customer'}\n\n`;
        msg += `*Items:*\n`;
        bill.items.forEach((it, idx) => {
          msg += `${idx + 1}. ${it.name} - ${it.qty} ${it.unit} @ ₹${it.rate} = ₹${it.amount.toFixed(2)}\n`;
        });
        msg += `\n*Grand Total: ₹${bill.grandTotal.toFixed(2)}*\n`;
        if (bill.payments?.credit > 0) {
          msg += `Payment: Credit (Udhar) ₹${bill.payments.credit.toFixed(2)}\n`;
        } else {
          msg += `Paid via: ${bill.payments?.cash > 0 ? 'Cash ' : ''}${bill.payments?.upi > 0 ? 'UPI ' : ''}${bill.payments?.card > 0 ? 'Card ' : ''}\n`;
        }
        msg += `\nThank you for shopping with us! Visit again!`;

        const waUrl = phone ? `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(waUrl, '_blank');
      }

      onSuccess(bill);
    } catch (err) {
      setError(err.response?.data?.message || 'Error completing payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-brand-600" />
              Complete Sale &amp; Payment
            </h3>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              {isRetailerSale ? (
                <>
                  Retailer:{' '}
                  <strong className="text-[#5B5CE6]">
                    {retailer?.name || 'Not Selected'}
                    {retailer?.businessName ? ` (${retailer.businessName})` : ''}
                  </strong>
                </>
              ) : (
                <>
                  Customer: <strong className="text-slate-800">{customer?.name || 'Walk-in'}</strong>
                </>
              )}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Big Grand Total Display */}
        <div className="my-3 p-3.5 bg-slate-900 text-white rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Total Due:</span>
            <span className="text-2xl sm:text-3xl font-black text-brand-400">
              ₹{grandTotal.toFixed(2)}
            </span>
          </div>
          {(calculations.taxAmount > 0 || billDiscount > 0) && (
            <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
              <span>Subtotal: ₹{calculations.subTotal.toFixed(2)}</span>
              {calculations.taxAmount > 0 && (
                <span className="text-[#A5B4FC]">
                  GST: ₹{calculations.taxAmount.toFixed(2)} (CGST ₹{calculations.cgstAmount.toFixed(2)} + SGST ₹{calculations.sgstAmount.toFixed(2)})
                </span>
              )}
              {billDiscount > 0 && (
                <span className="text-red-400">Disc: -₹{billDiscount.toFixed(2)}</span>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-600 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Retailer Payment Format Selector (Full Payment % Discount vs EMI) */}
        {isRetailerSale && (
          <div className="mb-3 space-y-2.5">
            <div className="grid grid-cols-2 p-1 bg-[#F4F5F7] rounded-lg border border-[#EAECEF]">
              <button
                type="button"
                onClick={() => { setRetailerPayFormat('FULL_DISCOUNT'); setError(''); }}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                  retailerPayFormat === 'FULL_DISCOUNT'
                    ? 'bg-white text-[#111827] shadow-2xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Percent className="w-3.5 h-3.5 text-[#059669]" />
                <span>Full Pay (% Disc)</span>
              </button>
              <button
                type="button"
                onClick={() => { setRetailerPayFormat('EMI'); setRetailerDiscountPct(''); setError(''); }}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                  retailerPayFormat === 'EMI'
                    ? 'bg-white text-[#5B5CE6] shadow-2xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5 text-[#5B5CE6]" />
                <span>EMI Format</span>
              </button>
            </div>

            {retailerPayFormat === 'FULL_DISCOUNT' ? (
              <div className="p-2.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#065F46] block">Full Payment Discount (%)</span>
                  {retailerDiscountAmount > 0 && (
                    <span className="text-[11px] font-medium text-[#059669] tabular-nums">
                      -{pctValue}% = -₹{retailerDiscountAmount.toFixed(2)} reduced
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {[2, 5].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setRetailerDiscountPct(String(p))}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition ${
                        String(retailerDiscountPct) === String(p)
                          ? 'bg-[#059669] text-white border-[#059669]'
                          : 'bg-white text-[#065F46] border-[#A7F3D0] hover:bg-[#D1FAE5]'
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      placeholder="0"
                      value={retailerDiscountPct}
                      onChange={(e) => setRetailerDiscountPct(e.target.value)}
                      className="w-16 pl-2 pr-5 py-1 text-right font-semibold text-xs text-[#111827] bg-white border border-[#A7F3D0] rounded-md focus:outline-none focus:border-[#059669]"
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-[#059669] font-semibold">%</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[#EEF2FF]/70 border border-[#C7D2FE] rounded-xl space-y-2.5 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-[#4F46E5] uppercase block mb-1">Installments</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={emiInstallments}
                      onChange={(e) => setEmiInstallments(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-[#C7D2FE] rounded-lg text-xs font-semibold text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#4F46E5] uppercase block mb-1">Frequency</label>
                    <select
                      value={emiFrequency}
                      onChange={(e) => {
                        const f = e.target.value;
                        setEmiFrequency(f);
                        setEmiStartDate(defaultFirstDueDate(f));
                      }}
                      className="w-full px-2 py-1.5 bg-white border border-[#C7D2FE] rounded-lg text-xs font-semibold text-[#111827]"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="biweekly">Bi-Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#4F46E5] uppercase block mb-1">1st Due Date</label>
                    <input
                      type="date"
                      value={emiStartDate}
                      onChange={(e) => setEmiStartDate(e.target.value)}
                      className="w-full px-1.5 py-1.5 bg-white border border-[#C7D2FE] rounded-lg text-[11px] font-semibold text-[#111827]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-[#C7D2FE]/60 text-[11px] font-semibold text-[#3730A3] tabular-nums">
                  <div>Bill: ₹{grandTotal.toFixed(2)}</div>
                  <div>Paid Now: ₹{nonCreditPaid.toFixed(2)}</div>
                  <div className="text-right">Balance: ₹{emiRemainingPrincipal.toFixed(2)}</div>
                </div>
                {emiSchedulePreview.length > 0 && (
                  <div className="max-h-28 overflow-y-auto rounded-lg border border-[#C7D2FE] bg-white">
                    <table className="w-full text-[10px] text-left">
                      <thead className="bg-[#EEF2FF] text-[#3730A3] font-semibold sticky top-0">
                        <tr>
                          <th className="px-2 py-1">#</th>
                          <th className="px-2 py-1">Due Date</th>
                          <th className="px-2 py-1 text-right">Amount</th>
                          <th className="px-2 py-1 text-right">Remaining</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2FF] tabular-nums">
                        {emiSchedulePreview.map((row) => (
                          <tr key={row.no}>
                            <td className="px-2 py-1 font-semibold">{row.no}</td>
                            <td className="px-2 py-1">{row.dueDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                            <td className="px-2 py-1 text-right font-semibold">₹{row.amount.toFixed(2)}</td>
                            <td className="px-2 py-1 text-right text-slate-500">₹{row.remaining.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="text-[10px] text-[#4F46E5]">
                  No interest or late fee. Enter down payment below or leave empty for 100% EMI.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Payment Modes Inputs Grid */}
        <div className="space-y-2.5">
          {/* Cash Input */}
          <div className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
              <Coins className="w-4 h-4 text-emerald-600" />
              <span>Cash:</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => { setCashAmount(grandTotal); setUpiAmount(''); setCardAmount(''); setCreditAmount(''); }}
                className="px-2 py-1 text-[10px] font-black uppercase tracking-wider bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-md transition"
              >
                Full
              </button>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder=""
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  className="w-24 pl-6 pr-2 py-1.5 text-right font-black text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-brand-500"
                />
              </div>
            </div>
          </div>

          {/* UPI Input */}
          <div className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
              <QrCode className="w-4 h-4 text-blue-600" />
              <span>UPI / QR:</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => { setUpiAmount(grandTotal); setCashAmount(''); setCardAmount(''); setCreditAmount(''); }}
                className="px-2 py-1 text-[10px] font-black uppercase tracking-wider bg-blue-100 hover:bg-blue-200 text-blue-900 rounded-md transition"
              >
                Full
              </button>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder=""
                  value={upiAmount}
                  onChange={(e) => setUpiAmount(e.target.value)}
                  className="w-24 pl-6 pr-2 py-1.5 text-right font-black text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-brand-500"
                />
              </div>
            </div>
          </div>

          {/* Card Input */}
          <div className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
              <CreditCard className="w-4 h-4 text-purple-600" />
              <span>Card / POS:</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => { setCardAmount(grandTotal); setCashAmount(''); setUpiAmount(''); setCreditAmount(''); }}
                className="px-2 py-1 text-[10px] font-black uppercase tracking-wider bg-purple-100 hover:bg-purple-200 text-purple-900 rounded-md transition"
              >
                Full
              </button>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder=""
                  value={cardAmount}
                  onChange={(e) => setCardAmount(e.target.value)}
                  className="w-24 pl-6 pr-2 py-1.5 text-right font-black text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-brand-500"
                />
              </div>
            </div>
          </div>

          {/* Credit (Udhar) Input - Only for Regular Customer */}
          {!isRetailerSale && (
            <div className="flex items-center justify-between p-2 bg-amber-50/60 border border-amber-200 rounded-xl">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                <Users className="w-4 h-4 text-amber-700" />
                <span>Credit (Udhar):</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleFullCredit}
                  className="px-2 py-1 text-[10px] font-black uppercase tracking-wider bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-md transition"
                >
                  Full Due
                </button>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder=""
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(e.target.value)}
                    className="w-24 pl-6 pr-2 py-1.5 text-right font-black text-sm text-amber-950 bg-white border border-amber-300 rounded-lg focus:outline-hidden"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Quick Cash Buttons */}
        <div className="mt-3 pt-2 border-t border-slate-100">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1.5">
            Quick Cash Received:
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {[grandTotal, 50, 100, 200, 500].map((amt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleQuickCash(amt)}
                className="py-1.5 bg-slate-100 hover:bg-brand-100 active:scale-95 text-slate-900 rounded-lg text-xs font-bold transition border border-slate-200"
              >
                {idx === 0 ? 'Exact' : `₹${amt}`}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Indicators */}
        <div className="mt-3 p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
          <div className="flex justify-between font-bold text-slate-600">
            <span>Total Received:</span>
            <span>₹{totalPaid.toFixed(2)}</span>
          </div>
          {changeToReturn > 0 && (
            <div className="flex justify-between font-black text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
              <span>Change to Return:</span>
              <span>₹{changeToReturn.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleSubmit(false, false)}
            disabled={saving}
            className="py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Save className="w-4 h-4" />
            <span>Save Bill</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(true, false)}
            disabled={saving}
            className="py-3 bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm active:scale-98"
          >
            <Printer className="w-4 h-4" />
            <span>Save &amp; Print</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(false, true)}
            disabled={saving}
            className="py-3 bg-[#0F7B4F] hover:bg-[#0B613E] disabled:opacity-50 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm active:scale-98"
          >
            <span className="text-sm">📲</span>
            <span>Save &amp; WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
}
