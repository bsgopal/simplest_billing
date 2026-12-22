import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import axios from 'axios';
import { useBilling } from '../context/BillingContext';
import { useLanguage } from '../context/LanguageContext';
import { generateIdempotencyKey } from '../utils/idempotency';
import {
  CreditCard,
  QrCode,
  Coins,
  Users,
  Printer,
  X,
  AlertCircle,
  Percent,
  CalendarClock,
  CheckCircle2
} from 'lucide-react';

function getLocalTodayString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function defaultFirstDueDate(freq) {
  const todayStr = getLocalTodayString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (freq === 'daily') dt.setUTCDate(dt.getUTCDate() + 1);
  else if (freq === 'weekly') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (freq === 'biweekly') dt.setUTCDate(dt.getUTCDate() + 14);
  else {
    dt.setUTCDate(1);
    dt.setUTCMonth(dt.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(d, lastDay));
  }
  return dt.toISOString().slice(0, 10);
}

function addEmiInterval(startDateStr, freq, step) {
  const baseStr = startDateStr || getLocalTodayString();
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (freq === 'daily') {
    dt.setUTCDate(dt.getUTCDate() + step);
  } else if (freq === 'weekly') {
    dt.setUTCDate(dt.getUTCDate() + step * 7);
  } else if (freq === 'biweekly') {
    dt.setUTCDate(dt.getUTCDate() + step * 14);
  } else {
    dt.setUTCDate(1);
    dt.setUTCMonth(dt.getUTCMonth() + step);
    const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(d, lastDay));
  }
  return dt;
}

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export default function PaymentModal({ onClose, onSuccess }) {
  const { cartItems, customerType, customer, retailer, billDiscount, notes, calculations } = useBilling();
  const { t } = useLanguage();

  const isRetailerSale = customerType === 'RETAILER';
  const baseGrandTotal = Number(calculations?.grandTotal || 0);
  const todayStr = useMemo(() => getLocalTodayString(), []);

  // Retailer Payment Format: 'FULL_DISCOUNT' | 'EMI'
  const [retailerPayFormat, setRetailerPayFormat] = useState('FULL_DISCOUNT');
  const [retailerDiscountPct, setRetailerDiscountPct] = useState('');
  const [emiInstallments, setEmiInstallments] = useState('3');
  const [emiFrequency, setEmiFrequency] = useState('monthly');
  const [emiStartDate, setEmiStartDate] = useState(() => defaultFirstDueDate('monthly'));

  const pctValue =
    isRetailerSale && retailerPayFormat === 'FULL_DISCOUNT'
      ? Math.min(100, Math.max(0, parseFloat(retailerDiscountPct) || 0))
      : 0;
  const retailerDiscountAmount = Math.round(((baseGrandTotal * pctValue) / 100) * 100) / 100;
  const grandTotal = Math.max(0, Math.round((baseGrandTotal - retailerDiscountAmount) * 100) / 100);

  // Full pay opens with Cash prefilled & highlighted
  const [cashAmount, setCashAmount] = useState(() => String(baseGrandTotal));
  const [upiAmount, setUpiAmount] = useState('');
  const [cardAmount, setCardAmount] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [hasEditedAmounts, setHasEditedAmounts] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitLockRef = useRef(false);
  const cashInputRef = useRef(null);
  const upiInputRef = useRef(null);
  const cardInputRef = useRef(null);
  const modalRef = useRef(null);

  // Focus & select Cash input on open
  useEffect(() => {
    const timer = setTimeout(() => {
      if (cashInputRef.current) {
        cashInputRef.current.focus();
        cashInputRef.current.select();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, []);

  // Re-sync default Cash when discount changes in Full Pay if user hasn't manually split
  useEffect(() => {
    if (retailerPayFormat === 'FULL_DISCOUNT' && !hasEditedAmounts) {
      setCashAmount(String(grandTotal));
      setUpiAmount('');
      setCardAmount('');
    }
  }, [grandTotal, retailerPayFormat, hasEditedAmounts]);

  const parsedCash = Math.max(0, parseFloat(cashAmount) || 0);
  const parsedUpi = Math.max(0, parseFloat(upiAmount) || 0);
  const parsedCard = Math.max(0, parseFloat(cardAmount) || 0);
  const parsedCredit = Math.max(0, parseFloat(creditAmount) || 0);

  // Received ALWAYS equals Cash + UPI + Card (never hardcoded to grandTotal)
  const receivedNow = Math.round((parsedCash + parsedUpi + parsedCard) * 100) / 100;
  const upiPlusCard = Math.round((parsedUpi + parsedCard) * 100) / 100;

  const isEmiMode = isRetailerSale && retailerPayFormat === 'EMI';
  const emiRemainingPrincipal = isEmiMode
    ? Math.max(0, Math.round((grandTotal - receivedNow) * 100) / 100)
    : 0;

  const parsedInstCount = Math.max(1, parseInt(emiInstallments, 10) || 1);
  const baseInstallment = Math.floor((emiRemainingPrincipal / parsedInstCount) * 100) / 100;

  const emiSchedulePreview = useMemo(() => {
    if (!isEmiMode || emiRemainingPrincipal <= 0) return [];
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
  }, [isEmiMode, emiRemainingPrincipal, parsedInstCount, baseInstallment, emiStartDate, emiFrequency]);

  const effectiveCredit = isEmiMode ? emiRemainingPrincipal : parsedCredit;
  const balanceDue = Math.max(0, Math.round((grandTotal - receivedNow - (isEmiMode ? 0 : parsedCredit)) * 100) / 100);
  const changeToReturn = Math.max(0, Math.round((receivedNow - Math.max(0, grandTotal - parsedCredit)) * 100) / 100);

  // Validation
  const validationError = useMemo(() => {
    if (
      Number(cashAmount) < 0 ||
      Number(upiAmount) < 0 ||
      Number(cardAmount) < 0 ||
      Number(creditAmount) < 0
    ) {
      return 'Payment amounts cannot be negative.';
    }
    if (upiPlusCard > grandTotal + 0.01) {
      return 'UPI + Card cannot exceed Total Due. Only Cash can give change.';
    }
    if (isRetailerSale) {
      if (!retailer?.retailerId) return 'Please select a Retailer Customer.';
      if (isEmiMode) {
        if (emiStartDate && emiStartDate < todayStr) return 'First due date cannot be in the past.';
        if (emiRemainingPrincipal <= 0) return 'Down payment covers the full amount. Use Full Pay instead.';
      } else if (receivedNow < grandTotal - 0.5) {
        return 'Full payment must cover Total Due.';
      }
    } else {
      if (receivedNow + parsedCredit < grandTotal - 0.5) {
        return 'Payment received plus Credit is less than Total Due.';
      }
      if (parsedCredit > 0 && !customer?.customerId && (!customer?.name || customer.name === 'Walk-in Customer')) {
        return 'Credit (Udhar) requires a named customer.';
      }
    }
    return '';
  }, [
    cashAmount,
    upiAmount,
    cardAmount,
    creditAmount,
    upiPlusCard,
    grandTotal,
    isRetailerSale,
    retailer?.retailerId,
    isEmiMode,
    emiStartDate,
    todayStr,
    emiRemainingPrincipal,
    receivedNow,
    parsedCredit,
    customer
  ]);

  const canConfirm = !saving && !validationError;

  const setSingleModeAmount = (mode) => {
    setHasEditedAmounts(true);
    setError('');
    if (mode === 'CASH') {
      setCashAmount(String(grandTotal));
      setUpiAmount('');
      setCardAmount('');
      setCreditAmount('');
      setTimeout(() => cashInputRef.current?.focus(), 10);
    } else if (mode === 'UPI') {
      setCashAmount('');
      setUpiAmount(String(grandTotal));
      setCardAmount('');
      setCreditAmount('');
      setTimeout(() => upiInputRef.current?.focus(), 10);
    } else if (mode === 'CARD') {
      setCashAmount('');
      setUpiAmount('');
      setCardAmount(String(grandTotal));
      setCreditAmount('');
      setTimeout(() => cardInputRef.current?.focus(), 10);
    } else if (mode === 'CREDIT') {
      setCashAmount('');
      setUpiAmount('');
      setCardAmount('');
      setCreditAmount(String(grandTotal));
    }
  };

  const handleFillBalance = (target) => {
    setHasEditedAmounts(true);
    setError('');
    const currentOther =
      (target === 'CASH' ? 0 : parsedCash) +
      (target === 'UPI' ? 0 : parsedUpi) +
      (target === 'CARD' ? 0 : parsedCard) +
      parsedCredit;
    const rem = Math.max(0, Math.round((grandTotal - currentOther) * 100) / 100);
    if (target === 'CASH') setCashAmount(rem > 0 ? String(rem) : '');
    if (target === 'UPI') setUpiAmount(rem > 0 ? String(rem) : '');
    if (target === 'CARD') setCardAmount(rem > 0 ? String(rem) : '');
  };

  // Quick cash suggestions suited to total
  const quickCashOptions = useMemo(() => {
    const base = Math.ceil(grandTotal);
    const candidates = new Set([grandTotal]);
    const steps = [10, 50, 100, 500, 1000, 2000];
    steps.forEach((step) => {
      const next = Math.ceil(base / step) * step;
      if (next >= base && candidates.size < 4) candidates.add(next);
    });
    return Array.from(candidates).slice(0, 4);
  }, [grandTotal]);

  const handleRequestClose = useCallback(() => {
    if (saving) return;
    if (hasEditedAmounts) {
      if (!window.confirm('Discard entered payment amounts?')) return;
    }
    onClose();
  }, [saving, hasEditedAmounts, onClose]);

  const handleSubmit = useCallback(async () => {
    if (submitLockRef.current || saving) return;
    if (validationError) {
      setError(validationError);
      return;
    }

    submitLockRef.current = true;
    setSaving(true);
    setError('');

    try {
      const effectiveBillDiscount = (parseFloat(billDiscount) || 0) + retailerDiscountAmount;
      const res = await axios.post('/api/bills', {
        items: cartItems,
        customerType: isRetailerSale ? 'RETAILER' : 'REGULAR',
        customer: isRetailerSale ? null : customer,
        retailer: isRetailerSale ? retailer : null,
        retailerDiscountPercent: pctValue,
        paymentFormat: isRetailerSale ? retailerPayFormat : 'STANDARD',
        emiConfig: isEmiMode
          ? {
              downPayment: receivedNow,
              installmentCount: parsedInstCount,
              frequency: emiFrequency,
              startDate: emiStartDate
            }
          : null,
        billDiscount: effectiveBillDiscount,
        payments: {
          cash: parsedCash,
          upi: parsedUpi,
          card: parsedCard,
          credit: effectiveCredit
        },
        notes,
        isWithoutGst: Boolean(calculations?.isWithoutGst),
        billType: calculations?.isWithoutGst ? 'NON_GST' : 'GST'
      }, {
        headers: { 'X-Idempotency-Key': idempotencyKey }
      });

      const bill = res.data.bill;
      if (isEmiMode) {
        window.dispatchEvent(new Event('retailer-dues-updated'));
      }
      onSuccess(bill);
    } catch (err) {
      setError(err?.response?.data?.message || 'Network or server error while saving bill. You can safely retry.');
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  }, [
    saving,
    validationError,
    billDiscount,
    retailerDiscountAmount,
    cartItems,
    isRetailerSale,
    customer,
    retailer,
    pctValue,
    retailerPayFormat,
    isEmiMode,
    receivedNow,
    parsedInstCount,
    emiFrequency,
    emiStartDate,
    parsedCash,
    parsedUpi,
    parsedCard,
    effectiveCredit,
    notes,
    calculations,
    onSuccess
  ]);

  // Keyboard shortcuts & focus trap inside modal
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleRequestClose();
        return;
      }
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        if (canConfirm) handleSubmit();
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setSingleModeAmount('CASH');
      } else if (e.altKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setSingleModeAmount('UPI');
      } else if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setSingleModeAmount('CARD');
      } else if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRequestClose, canConfirm, handleSubmit]);

  const partyName = isRetailerSale
    ? `${retailer?.businessName || retailer?.name || 'Retailer not selected'}`
    : customer?.name || 'Walk-in Customer';

  return (
    <div
      className="fixed inset-0 z-[9000] bg-black/55 backdrop-blur-[2px] flex items-center justify-center min-[900px]:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div
        ref={modalRef}
        className="bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] w-full h-[100dvh] min-[900px]:h-auto min-[900px]:max-h-[90dvh] min-[900px]:max-w-[1100px] min-[900px]:w-[94vw] min-[900px]:rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#131C31]">
          <div className="min-w-0">
            <h2 id="payment-modal-title" className="text-[16px] font-semibold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#2454D6]" />
              <span>{t('completePayment', 'Complete payment')}</span>
            </h2>
            <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] truncate mt-0.5">
              {partyName} • {calculations?.totalItems || cartItems.length} items
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-[11px] font-medium text-[#5B6474] uppercase">Total due</div>
              <div className="text-[22px] font-bold text-[#18202F] dark:text-[#F1F5F9] tabular-nums leading-tight">
                {formatInr(grandTotal)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Close payment popup"
              className="p-2 rounded-[6px] text-[#5B6474] hover:text-[#18202F] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: 2 Columns on >= 900px, Single Column below */}
        <div className="flex-1 min-h-0 overflow-y-auto min-[900px]:overflow-hidden grid grid-cols-1 min-[900px]:grid-cols-12 divide-y min-[900px]:divide-y-0 min-[900px]:divide-x divide-[#E5E7EB] dark:divide-[#25324D]">
          {/* LEFT COLUMN (6 cols): Tabs & Payment Mode Inputs */}
          <div className="min-[900px]:col-span-6 p-4 sm:p-5 space-y-4 min-[900px]:overflow-y-auto thin-scrollbar">
            {/* Retailer Full Pay / EMI Switch */}
            {isRetailerSale && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 p-1 bg-[#F7F8FA] dark:bg-[#0F1626] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
                  <button
                    type="button"
                    onClick={() => {
                      setRetailerPayFormat('FULL_DISCOUNT');
                      setHasEditedAmounts(false);
                      setCashAmount(String(baseGrandTotal));
                      setUpiAmount('');
                      setCardAmount('');
                      setError('');
                    }}
                    className={`h-[34px] rounded-[4px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition ${
                      retailerPayFormat === 'FULL_DISCOUNT'
                        ? 'bg-[#2454D6] text-white'
                        : 'text-[#5B6474] hover:text-[#18202F]'
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5" />
                    <span>{t('fullPay', 'Full pay')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRetailerPayFormat('EMI');
                      setRetailerDiscountPct('');
                      setCashAmount('');
                      setUpiAmount('');
                      setCardAmount('');
                      setHasEditedAmounts(false);
                      setError('');
                    }}
                    className={`h-[34px] rounded-[4px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition ${
                      retailerPayFormat === 'EMI'
                        ? 'bg-[#2454D6] text-white'
                        : 'text-[#5B6474] hover:text-[#18202F]'
                    }`}
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>{t('emiPlan', 'EMI plan')}</span>
                  </button>
                </div>

                {retailerPayFormat === 'FULL_DISCOUNT' && (
                  <div className="p-3 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12px] font-semibold">Full payment discount (%)</div>
                      {retailerDiscountAmount > 0 && (
                        <div className="text-[11px] text-[#0F7B4F] font-medium tabular-nums">
                          -{pctValue}% = -{formatInr(retailerDiscountAmount)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[2, 5].map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setRetailerDiscountPct(String(p))}
                          className={`px-2.5 h-[30px] rounded-[4px] text-[11px] font-semibold border ${
                            String(retailerDiscountPct) === String(p)
                              ? 'bg-[#2454D6] text-white border-[#2454D6]'
                              : 'bg-white dark:bg-[#131C31] border-[#E5E7EB]'
                          }`}
                        >
                          {p}%
                        </button>
                      ))}
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        placeholder="0%"
                        value={retailerDiscountPct}
                        onChange={(e) => setRetailerDiscountPct(e.target.value)}
                        className="w-16 h-[30px] px-2 text-right font-semibold text-[12px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] rounded-[4px] tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* One-Click Mode Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#5B6474] mr-1">Quick select:</span>
              <button type="button" onClick={() => setSingleModeAmount('CASH')} className="h-[30px] px-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EEF3FF] text-[12px] font-semibold">
                Cash (Alt+C)
              </button>
              <button type="button" onClick={() => setSingleModeAmount('UPI')} className="h-[30px] px-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EEF3FF] text-[12px] font-semibold">
                UPI (Alt+U)
              </button>
              <button type="button" onClick={() => setSingleModeAmount('CARD')} className="h-[30px] px-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EEF3FF] text-[12px] font-semibold">
                Card (Alt+R)
              </button>
              {!isRetailerSale && customer?.customerId && !String(customer?.name || '').toLowerCase().includes('walk-in') && (
                <button type="button" onClick={() => setSingleModeAmount('CREDIT')} className="h-[30px] px-2.5 rounded-[4px] border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] text-[12px] font-semibold">
                  Full Udhar
                </button>
              )}
            </div>

            {/* Cash, UPI, Card, Credit Inputs */}
            <div className="space-y-2.5">
              {/* Cash */}
              <div className="p-3 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <Coins className="w-4 h-4 text-[#0F7B4F]" />
                  <span>{isEmiMode ? 'Down payment (Cash)' : 'Cash'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleFillBalance('CASH')}
                    className="h-[30px] px-2 rounded-[4px] bg-[#EEF3FF] text-[#2454D6] text-[11px] font-semibold"
                  >
                    {t('fillBalance', 'Fill balance')}
                  </button>
                  <input
                    ref={cashInputRef}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={cashAmount}
                    onChange={(e) => {
                      setHasEditedAmounts(true);
                      setCashAmount(e.target.value);
                    }}
                    className="w-28 h-[36px] px-2.5 text-right font-bold text-[14px] bg-[#F7F8FA] dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] tabular-nums focus:outline-none focus:border-[#2454D6]"
                  />
                </div>
              </div>

              {/* Quick Cash Denominations */}
              {!isEmiMode && (
                <div className="flex flex-wrap items-center gap-1.5 pl-1">
                  {quickCashOptions.map((amt, i) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSingleModeAmount('CASH') || setCashAmount(String(amt))}
                      className="h-[28px] px-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EEF3FF] text-[11px] font-semibold tabular-nums"
                    >
                      {i === 0 ? `Exact (${formatInr(amt)})` : formatInr(amt)}
                    </button>
                  ))}
                </div>
              )}

              {/* UPI */}
              <div className="p-3 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <QrCode className="w-4 h-4 text-[#2454D6]" />
                  <span>{isEmiMode ? 'Down payment (UPI)' : 'UPI'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleFillBalance('UPI')}
                    className="h-[30px] px-2 rounded-[4px] bg-[#EEF3FF] text-[#2454D6] text-[11px] font-semibold"
                  >
                    {t('fillBalance', 'Fill balance')}
                  </button>
                  <input
                    ref={upiInputRef}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={upiAmount}
                    onChange={(e) => {
                      setHasEditedAmounts(true);
                      setUpiAmount(e.target.value);
                    }}
                    className="w-28 h-[36px] px-2.5 text-right font-bold text-[14px] bg-[#F7F8FA] dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] tabular-nums focus:outline-none focus:border-[#2454D6]"
                  />
                </div>
              </div>

              {/* Card */}
              <div className="p-3 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <CreditCard className="w-4 h-4 text-[#5B6474]" />
                  <span>{isEmiMode ? 'Down payment (Card)' : 'Card'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleFillBalance('CARD')}
                    className="h-[30px] px-2 rounded-[4px] bg-[#EEF3FF] text-[#2454D6] text-[11px] font-semibold"
                  >
                    {t('fillBalance', 'Fill balance')}
                  </button>
                  <input
                    ref={cardInputRef}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={cardAmount}
                    onChange={(e) => {
                      setHasEditedAmounts(true);
                      setCardAmount(e.target.value);
                    }}
                    className="w-28 h-[36px] px-2.5 text-right font-bold text-[14px] bg-[#F7F8FA] dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] tabular-nums focus:outline-none focus:border-[#2454D6]"
                  />
                </div>
              </div>

              {/* Credit (Udhar) for Regular Customers */}
              {!isRetailerSale && (
                <div className="p-3 rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB]/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#92400E]">
                    <Users className="w-4 h-4" />
                    <span>Credit (Udhar)</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={creditAmount}
                    onChange={(e) => {
                      setHasEditedAmounts(true);
                      setCreditAmount(e.target.value);
                    }}
                    className="w-28 h-[36px] px-2.5 text-right font-bold text-[14px] bg-white border border-[#FDE68A] rounded-[6px] text-[#92400E] tabular-nums focus:outline-none focus:border-[#2454D6]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (6 cols): Summary, Change / Balance & EMI Schedule */}
          <div className="min-[900px]:col-span-6 p-4 sm:p-5 flex flex-col gap-3 min-h-0 min-[900px]:overflow-hidden bg-[#F7F8FA]/60 dark:bg-[#0B111E]/50">
            {/* Received / Balance / Change Cards */}
            <div className="grid grid-cols-3 gap-2 shrink-0">
              <div className="p-2.5 rounded-[8px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D]">
                <div className="text-[11px] font-medium text-[#5B6474]">{t('received', 'Received')}</div>
                <div className="text-[15px] font-bold text-[#0F7B4F] tabular-nums mt-0.5">{formatInr(receivedNow)}</div>
              </div>
              <div className="p-2.5 rounded-[8px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D]">
                <div className="text-[11px] font-medium text-[#5B6474]">{t('balance', 'Balance')}</div>
                <div className={`text-[15px] font-bold tabular-nums mt-0.5 ${(isEmiMode ? emiRemainingPrincipal : balanceDue) > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>
                  {formatInr(isEmiMode ? emiRemainingPrincipal : balanceDue)}
                </div>
              </div>
              <div className="p-2.5 rounded-[8px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D]">
                <div className="text-[11px] font-medium text-[#5B6474]">{t('change', 'Change')}</div>
                <div className="text-[15px] font-bold text-[#2454D6] tabular-nums mt-0.5">{formatInr(changeToReturn)}</div>
              </div>
            </div>

            {/* EMI Settings & Scrollable Schedule (at least 5 rows visible on 1920px) */}
            {isEmiMode ? (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                <div className="p-3 rounded-[8px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] space-y-2.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold">Installments</span>
                    <div className="flex items-center gap-1">
                      {[2, 3, 5, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setEmiInstallments(String(n))}
                          className={`px-2.5 h-[28px] rounded-[4px] text-[12px] font-semibold border ${
                            String(emiInstallments) === String(n)
                              ? 'bg-[#2454D6] text-white border-[#2454D6]'
                              : 'bg-[#F7F8FA] border-[#E5E7EB]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={emiInstallments}
                        onChange={(e) => setEmiInstallments(e.target.value)}
                        aria-label="Custom installments"
                        className="w-14 h-[28px] px-1.5 text-center text-[12px] font-semibold border border-[#E5E7EB] rounded-[4px] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">Frequency</label>
                      <select
                        value={emiFrequency}
                        onChange={(e) => {
                          const f = e.target.value;
                          setEmiFrequency(f);
                          setEmiStartDate(defaultFirstDueDate(f));
                        }}
                        className="w-full h-[34px] px-2 border border-[#E5E7EB] rounded-[6px] text-[12px] font-medium bg-white dark:bg-[#0F1626]"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">First due date</label>
                      <input
                        type="date"
                        min={todayStr}
                        value={emiStartDate}
                        onChange={(e) => setEmiStartDate(e.target.value)}
                        className="w-full h-[34px] px-2 border border-[#E5E7EB] rounded-[6px] text-[12px] font-medium bg-white dark:bg-[#0F1626]"
                      />
                    </div>
                  </div>
                </div>

                {/* EMI Schedule Table (5+ rows visible, sticky header) */}
                <div className="flex-1 min-h-[190px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] overflow-auto thin-scrollbar">
                  <table className="w-full text-[12px] text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] text-[11px] font-semibold text-[#5B6474]">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Due date</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2 text-right">Remaining</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D] tabular-nums">
                      {emiSchedulePreview.length === 0 ? (
                        <tr>
                          <td colSpan="4" className="py-8 text-center text-[#5B6474]">
                            Enter a down payment below total to preview EMI schedule.
                          </td>
                        </tr>
                      ) : (
                        emiSchedulePreview.map((row) => (
                          <tr key={row.no}>
                            <td className="px-3 py-2 font-semibold">{row.no}</td>
                            <td className="px-3 py-2">{row.dueDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                            <td className="px-3 py-2 text-right font-semibold">{formatInr(row.amount)}</td>
                            <td className="px-3 py-2 text-right text-[#5B6474]">{formatInr(row.remaining)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-[8px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] space-y-2 text-[13px]">
                <div className="flex items-center gap-2 font-semibold text-[#0F7B4F]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{validationError ? 'Payment incomplete' : 'Ready to confirm'}</span>
                </div>
                <div className="text-[12px] text-[#5B6474] space-y-1">
                  <div className="flex justify-between"><span>Total due</span><span className="font-semibold tabular-nums text-[#18202F] dark:text-white">{formatInr(grandTotal)}</span></div>
                  <div className="flex justify-between"><span>Paid now (Cash + UPI + Card)</span><span className="font-semibold tabular-nums text-[#0F7B4F]">{formatInr(receivedNow)}</span></div>
                  {parsedCredit > 0 && (
                    <div className="flex justify-between"><span>Credit (Udhar)</span><span className="font-semibold tabular-nums text-[#92400E]">{formatInr(parsedCredit)}</span></div>
                  )}
                  {changeToReturn > 0 && (
                    <div className="flex justify-between"><span>Change to return</span><span className="font-semibold tabular-nums text-[#2454D6]">{formatInr(changeToReturn)}</span></div>
                  )}
                </div>
              </div>
            )}

            {(error || validationError) && (
              <div role="alert" className="p-2.5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#C42B2B] text-[12px] font-medium flex items-center gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error || validationError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="px-5 py-3 border-t border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleRequestClose}
            disabled={saving}
            className="h-[42px] px-5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canConfirm}
            className="flex-1 min-[900px]:flex-none min-[900px]:min-w-[300px] h-[42px] px-6 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-45 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
          >
            <Printer className="w-4 h-4" />
            <span>
              {saving
                ? 'Saving...'
                : `${t('confirmSale', 'Confirm')} • Paid ${formatInr(receivedNow)} • Bal ${formatInr(isEmiMode ? emiRemainingPrincipal : balanceDue)}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
