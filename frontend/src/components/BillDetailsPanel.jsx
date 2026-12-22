import React from 'react';
import { Printer, XCircle } from 'lucide-react';
import AppDialog from './AppDialog';
import { formatIstDateTime } from '../utils/istDate';

function formatInr(val) {
  return `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getPaymentSummary(bill) {
  if (!bill?.payments) return '—';
  const parts = [];
  if (bill.payments.cash > 0) parts.push(`Cash ${formatInr(bill.payments.cash)}`);
  if (bill.payments.upi > 0) parts.push(`UPI ${formatInr(bill.payments.upi)}`);
  if (bill.payments.card > 0) parts.push(`Card ${formatInr(bill.payments.card)}`);
  if (bill.payments.credit > 0) parts.push(`Credit ${formatInr(bill.payments.credit)}`);
  return parts.length ? parts.join(' • ') : 'Paid';
}

export default function BillDetailsPanel({
  bill,
  onClose,
  onReprint,
  onRequestCancel,
  canCancel = false
}) {
  return (
    <AppDialog
      isOpen={Boolean(bill)}
      onClose={onClose}
      size="side"
      title={bill?.billNo || 'Bill Details'}
      subtitle={bill?.date ? formatIstDateTime(bill.date) : ''}
      footer={
        bill ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onReprint && onReprint(bill)}
              className="flex-1 h-[40px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Reprint Receipt</span>
            </button>
            {canCancel && bill.status !== 'Cancelled' && onRequestCancel && (
              <button
                type="button"
                onClick={() => onRequestCancel(bill)}
                className="h-[40px] px-4 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#C42B2B] text-[13px] font-semibold inline-flex items-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                <span>Cancel Bill</span>
              </button>
            )}
          </div>
        ) : null
      }
    >
      {bill && (
        <div className="space-y-4 text-[13px]">
          <div className="flex items-center justify-between p-3.5 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
            <div className="min-w-0">
              <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8]">Customer</div>
              <div className="font-semibold truncate">
                {bill.retailerName || bill.customer?.name || 'Walk-in Customer'}
              </div>
              {bill.customer?.phone && (
                <div className="text-[12px] text-[#5B6474] tabular-nums">{bill.customer.phone}</div>
              )}
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                bill.status === 'Paid'
                  ? 'bg-[#ECFDF5] text-[#0F7B4F]'
                  : bill.status === 'Credit' || bill.status === 'EMI'
                  ? 'bg-[#FEF3C7] text-[#92400E]'
                  : 'bg-[#FEF2F2] text-[#C42B2B]'
              }`}
            >
              {bill.status}
            </span>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6474] mb-2">
              Items ({bill.items?.length || 0})
            </h3>
            <div className="border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
              {(bill.items || []).map((it, idx) => (
                <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{it.name}</div>
                    <div className="text-[11px] text-[#5B6474] tabular-nums">
                      {it.qty} {it.unit} × {formatInr(it.rate)}
                    </div>
                  </div>
                  <div className="font-semibold tabular-nums shrink-0">{formatInr(it.amount)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] space-y-1.5 text-[12px]">
            <div className="flex justify-between">
              <span className="text-[#5B6474]">Subtotal</span>
              <span className="font-medium tabular-nums">{formatInr(bill.subTotal)}</span>
            </div>
            {(bill.billDiscount || 0) > 0 && (
              <div className="flex justify-between text-[#C42B2B]">
                <span>Discount</span>
                <span className="font-medium tabular-nums">-{formatInr(bill.billDiscount)}</span>
              </div>
            )}
            {(bill.taxAmount || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-[#5B6474]">Tax (GST)</span>
                <span className="font-medium tabular-nums">{formatInr(bill.taxAmount)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#25324D] flex justify-between text-[14px] font-bold">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatInr(bill.grandTotal)}</span>
            </div>
            <div className="pt-1 text-[11px] text-[#5B6474]">
              Payment: <span className="font-medium text-[#18202F] dark:text-[#F1F5F9]">{getPaymentSummary(bill)}</span>
            </div>
          </div>
        </div>
      )}
    </AppDialog>
  );
}
