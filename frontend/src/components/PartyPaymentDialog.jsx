import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { AlertCircle, CheckCircle2, Calendar, Wallet } from 'lucide-react';
import AppDialog from './AppDialog';
import { useToast } from '../context/ToastContext';
import { generateIdempotencyKey } from '../utils/idempotency';
import { getIstDateTimeLocalString, formatIstDate } from '../utils/istDate';

function formatInr(val) {
  return `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export default function PartyPaymentDialog({
  isOpen,
  onClose,
  type = 'customer', // 'emi' | 'customer' | 'supplier'
  party, // { _id, name, shopName, ownerName, phone, mobile, balanceDue }
  emiPlans = [], // for type === 'emi': pending plans
  initialPlanId = '',
  onSuccess
}) {
  const { showToast } = useToast();
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState(type === 'supplier' ? 'CASH' : 'Cash');
  const [paidAt, setPaidAt] = useState(getIstDateTimeLocalString());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const pendingPlans = useMemo(() => {
    const list = (emiPlans || []).filter(
      (p) => p.status !== 'Completed' && p.status !== 'Cancelled' && (p.remainingAmount || 0) > 0.01
    );
    return [...list].sort((a, b) => new Date(a.createdAt || a.startDate || 0) - new Date(b.createdAt || b.startDate || 0));
  }, [emiPlans]);

  const activePlan = useMemo(() => {
    if (type !== 'emi') return null;
    return pendingPlans.find((p) => p._id === selectedPlanId) || pendingPlans[0] || null;
  }, [type, pendingPlans, selectedPlanId]);

  const outstanding = useMemo(() => {
    if (type === 'emi') return Math.max(0, Number(activePlan?.remainingAmount) || 0);
    return Math.max(0, Number(party?.balanceDue) || 0);
  }, [type, activePlan, party]);

  const nextInstallmentAmount = useMemo(() => {
    if (type !== 'emi' || !activePlan) return 0;
    const nextInst = (activePlan.installments || []).find((i) => i.status !== 'Paid');
    if (nextInst) {
      return Math.max(0, Math.round(((nextInst.amount || 0) - (nextInst.paidAmount || 0)) * 100) / 100);
    }
    return Math.min(outstanding, Number(activePlan.installmentAmount) || outstanding);
  }, [type, activePlan, outstanding]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setNote('');
    setPaidAt(getIstDateTimeLocalString());
    setMode(type === 'supplier' ? 'CASH' : 'Cash');
    setIdempotencyKey(generateIdempotencyKey(`pay_${type}`));

    if (type === 'emi') {
      const defaultPlan =
        (initialPlanId && pendingPlans.find((p) => p._id === initialPlanId)) ||
        pendingPlans[0] ||
        null;
      setSelectedPlanId(defaultPlan?._id || '');
      if (defaultPlan) {
        const nextInst = (defaultPlan.installments || []).find((i) => i.status !== 'Paid');
        const instAmt = nextInst
          ? Math.max(0, Math.round(((nextInst.amount || 0) - (nextInst.paidAmount || 0)) * 100) / 100)
          : Math.min(defaultPlan.remainingAmount || 0, defaultPlan.installmentAmount || defaultPlan.remainingAmount || 0);
        setAmount(instAmt > 0 ? String(instAmt) : '');
      } else {
        setAmount('');
      }
    } else {
      const bal = Math.max(0, Number(party?.balanceDue) || 0);
      setAmount(bal > 0 ? String(bal) : '');
    }
  }, [isOpen, type, party, initialPlanId, pendingPlans]);

  const handlePlanChange = (newId) => {
    setSelectedPlanId(newId);
    setErrorMsg('');
    setIdempotencyKey(generateIdempotencyKey(`pay_${type}`));
    const plan = pendingPlans.find((p) => p._id === newId);
    if (plan) {
      const nextInst = (plan.installments || []).find((i) => i.status !== 'Paid');
      const instAmt = nextInst
        ? Math.max(0, Math.round(((nextInst.amount || 0) - (nextInst.paidAmount || 0)) * 100) / 100)
        : Math.min(plan.remainingAmount || 0, plan.installmentAmount || plan.remainingAmount || 0);
      setAmount(instAmt > 0 ? String(instAmt) : '');
    }
  };

  const numAmount = parseFloat(amount) || 0;
  const newBalance = Math.max(0, Math.round((outstanding - numAmount) * 100) / 100);
  const maxNowStr = getIstDateTimeLocalString();

  const activePreset = useMemo(() => {
    if (type !== 'emi') return null;
    if (outstanding > 0 && Math.abs(numAmount - outstanding) < 0.01) return 'full';
    if (nextInstallmentAmount > 0 && Math.abs(numAmount - nextInstallmentAmount) < 0.01) return 'installment';
    return 'other';
  }, [type, numAmount, outstanding, nextInstallmentAmount]);

  const modeOptions = type === 'supplier'
    ? ['CASH', 'UPI']
    : ['Cash', 'UPI', 'Card'];

  const partyTitle = type === 'emi'
    ? (party?.shopName || party?.businessName || party?.name || 'Retailer')
    : (party?.name || 'Party');
  const partyPhone = party?.phone || party?.mobile || '';

  const dialogTitle = type === 'emi'
    ? 'Record EMI Payment'
    : type === 'supplier'
    ? 'Pay Supplier'
    : 'Receive Customer Payment';

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (!numAmount || numAmount <= 0) {
      setErrorMsg('Enter an amount greater than ₹0.');
      return;
    }
    if (numAmount > outstanding + 0.01) {
      setErrorMsg(`Amount cannot exceed outstanding balance (${formatInr(outstanding)}).`);
      return;
    }
    if (type === 'emi') {
      if (!activePlan) {
        setErrorMsg('Select a pending bill / EMI plan.');
        return;
      }
      if (paidAt && paidAt > getIstDateTimeLocalString()) {
        setErrorMsg('Payment date & time cannot be in the future.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const headers = { 'X-Idempotency-Key': idempotencyKey };
      if (type === 'emi') {
        await axios.post(
          `/api/retailers/emi/${activePlan._id}/pay`,
          { amount: numAmount, mode, paidAt, note: note.trim() },
          { headers }
        );
      } else if (type === 'customer') {
        await axios.post(
          `/api/customers/${party._id}/receive-payment`,
          { amount: numAmount, mode, note: note.trim() },
          { headers }
        );
      } else {
        await axios.post(
          `/api/suppliers/${party._id}/pay`,
          { amount: numAmount, paymentMode: mode, notes: note.trim() },
          { headers }
        );
      }
      showToast(
        `${type === 'supplier' ? 'Paid' : 'Received'} ${formatInr(numAmount)} successfully`,
        'success'
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save payment. You can safely retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const isDirty = Boolean(note.trim() || (amount && parseFloat(amount) > 0));
  const actionVerb = type === 'supplier' ? 'Pay' : 'Receive';

  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={dialogTitle}
      subtitle={`${partyTitle}${partyPhone ? ` • ${partyPhone}` : ''}`}
      isDirty={isDirty && !submitting}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-[40px] px-4 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-medium text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="party-payment-form"
            disabled={submitting || outstanding <= 0 || numAmount <= 0 || numAmount > outstanding + 0.01}
            className="h-[40px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition"
          >
            <Wallet className="w-4 h-4" />
            <span>
              {submitting ? 'Saving...' : `${actionVerb} ${formatInr(numAmount)}`}
            </span>
          </button>
        </div>
      }
    >
      <form id="party-payment-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Party Summary Banner */}
        <div className="p-3.5 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Party</div>
            <div className="text-[13px] font-semibold truncate">{partyTitle}</div>
            {type === 'emi' && party?.ownerName && (
              <div className="text-[11px] text-[#5B6474] truncate">Owner: {party.ownerName}</div>
            )}
          </div>
          <div>
            <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Phone</div>
            <div className="text-[13px] font-medium tabular-nums">{partyPhone || '—'}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Outstanding</div>
            <div className="text-[16px] font-bold text-[#C42B2B] dark:text-[#F87171] tabular-nums">
              {formatInr(outstanding)}
            </div>
          </div>
        </div>

        {/* Bill / Plan Selector for EMI */}
        {type === 'emi' && (
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Pending Bill / EMI Plan *
            </label>
            <select
              value={activePlan?._id || ''}
              onChange={(e) => handlePlanChange(e.target.value)}
              className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
            >
              {pendingPlans.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.billNo || 'Bill'} — Due {formatInr(p.remainingAmount)}
                  {p.nextDueDate ? ` (Next: ${formatIstDate(p.nextDueDate)})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Quick EMI Presets */}
        {type === 'emi' && activePlan && (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setAmount(String(nextInstallmentAmount))}
              className={`h-[36px] px-2 rounded-[6px] border text-[12px] font-semibold transition ${
                activePreset === 'installment'
                  ? 'bg-[#EEF3FF] border-[#2454D6] text-[#2454D6]'
                  : 'border-[#E5E7EB] dark:border-[#25324D] hover:bg-[#F7F8FA]'
              }`}
            >
              Pay installment
            </button>
            <button
              type="button"
              onClick={() => setAmount(String(outstanding))}
              className={`h-[36px] px-2 rounded-[6px] border text-[12px] font-semibold transition ${
                activePreset === 'full'
                  ? 'bg-[#EEF3FF] border-[#2454D6] text-[#2454D6]'
                  : 'border-[#E5E7EB] dark:border-[#25324D] hover:bg-[#F7F8FA]'
              }`}
            >
              Pay full balance
            </button>
            <button
              type="button"
              onClick={() => {
                setAmount('');
                document.getElementById('party-pay-amount-input')?.focus();
              }}
              className={`h-[36px] px-2 rounded-[6px] border text-[12px] font-semibold transition ${
                activePreset === 'other'
                  ? 'bg-[#EEF3FF] border-[#2454D6] text-[#2454D6]'
                  : 'border-[#E5E7EB] dark:border-[#25324D] hover:bg-[#F7F8FA]'
              }`}
            >
              Other amount
            </button>
          </div>
        )}

        {/* Amount & Mode Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="party-pay-amount-input" className="block text-[12px] font-semibold mb-1">
              Amount (₹) *
            </label>
            <input
              id="party-pay-amount-input"
              type="number"
              min="0.01"
              max={outstanding}
              step="0.01"
              required
              autoFocus
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setErrorMsg('');
              }}
              placeholder="0.00"
              className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[15px] font-semibold tabular-nums focus:outline-none focus:border-[#2454D6]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Payment Mode *</label>
            <div className={`grid gap-2 ${modeOptions.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {modeOptions.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`h-[40px] rounded-[6px] border text-[12px] font-semibold transition ${
                    mode === m
                      ? 'bg-[#2454D6] border-[#2454D6] text-white'
                      : 'bg-white dark:bg-[#0F1626] border-[#E5E7EB] dark:border-[#25324D] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F7F8FA]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Date/Time for EMI */}
        {type === 'emi' && (
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Payment Date &amp; Time (IST) *
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#5B6474] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="datetime-local"
                max={maxNowStr}
                value={paidAt}
                onChange={(e) => {
                  setPaidAt(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full h-[40px] pl-9 pr-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
              />
            </div>
          </div>
        )}

        {/* Note */}
        <div>
          <label className="block text-[12px] font-semibold mb-1">Note</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional reference, UPI ID, or remarks..."
            className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] focus:outline-none focus:border-[#2454D6]"
          />
        </div>

        {/* Balance Preview */}
        <div className="p-3 rounded-[8px] bg-[#EEF3FF] dark:bg-[#1B2742] border border-[#C7D7FE] dark:border-[#25324D] flex items-center justify-between text-[13px]">
          <span className="font-medium text-[#18202F] dark:text-[#F1F5F9] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#2454D6]" />
            New Balance After Payment
          </span>
          <span className="font-bold tabular-nums text-[#2454D6] dark:text-[#93C5FD]">
            {formatInr(newBalance)}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#C42B2B] text-[12px] font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </form>
    </AppDialog>
  );
}
