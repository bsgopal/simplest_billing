import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  SunMoon,
  Printer,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  History,
  RefreshCw,
  FileText,
  ChevronDown,
  Lock,
  X,
  PauseCircle,
  Calculator
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBilling } from '../context/BillingContext';
import { useToast } from '../context/ToastContext';

const DENOMINATIONS = [500, 200, 100, 50, 20, 10];

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export default function DayClose() {
  const { user, shop } = useAuth();
  const { heldBills } = useBilling();
  const { toast } = useToast();

  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [actualCash, setActualCash] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Optional Denomination Counter
  const [showDenomCounter, setShowDenomCounter] = useState(false);
  const [denomCounts, setDenomCounts] = useState({
    500: '',
    200: '',
    100: '',
    50: '',
    20: '',
    10: '',
    coins: ''
  });

  // Confirmation & Details Modals + Mobile Keypad
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailClosing, setDetailClosing] = useState(null);
  const [showMobileKeypad, setShowMobileKeypad] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const isOwner = user?.role === 'owner';

  const fetchDayCloseData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [curRes, histRes] = await Promise.all([
        axios.get('/api/dayclose/current'),
        axios.get('/api/dayclose/history')
      ]);
      setData(curRes.data);
      setHistory(histRes.data || []);
    } catch (err) {
      console.error('Error fetching day close data:', err);
      setData(null);
      setLoadError(err?.response?.data?.message || 'Failed to load day close figures');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDayCloseData();
  }, [fetchDayCloseData]);

  // Esc closes modals
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (confirmOpen) setConfirmOpen(false);
        else if (detailClosing) setDetailClosing(null);
        else if (showMobileKeypad) setShowMobileKeypad(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, detailClosing, showMobileKeypad]);

  // Sync optional denomination counter into counted cash
  const handleDenomChange = (key, val) => {
    const next = { ...denomCounts, [key]: val };
    setDenomCounts(next);
    const totalNotes = DENOMINATIONS.reduce(
      (sum, d) => sum + d * (parseInt(next[d], 10) || 0),
      0
    );
    const coins = parseFloat(next.coins) || 0;
    const sum = totalNotes + coins;
    setActualCash(sum > 0 ? String(sum) : '');
  };

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }, []);

  const hasValidData = Boolean(data) && !loadError;
  const isClosedToday = Boolean(data?.alreadyClosed && data?.todayClose);
  const closedRecord = data?.todayClose || null;

  const expected = hasValidData ? Number(data.expectedCash || 0) : 0;
  const hasEnteredCash = actualCash !== '' && !Number.isNaN(parseFloat(actualCash));
  const actual = hasEnteredCash ? parseFloat(actualCash) : null;
  const difference = hasEnteredCash ? actual - expected : null;
  const needsNote = hasEnteredCash && Math.abs(difference) > 0.009;

  const canAttemptClose =
    hasValidData &&
    !isClosedToday &&
    isOwner &&
    !submitting &&
    hasEnteredCash &&
    actual >= 0;

  const handleRequestClose = (e) => {
    e.preventDefault();
    if (!hasValidData) return;
    if (!hasEnteredCash || actual < 0) {
      toast.warning('Enter counted cash');
      return;
    }
    if (needsNote && !note.trim()) {
      toast.warning('Please enter a note explaining the cash difference');
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmClose = async () => {
    if (submitting || !canAttemptClose) return;
    setSubmitting(true);
    try {
      const res = await axios.post('/api/dayclose', {
        actualCashCounted: actual,
        note: note.trim()
      });
      toast.success('Day tally closed successfully!');
      setConfirmOpen(false);
      await fetchDayCloseData();
      if (res.data?.dayClose) {
        setDetailClosing(res.data.dayClose);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Error closing day');
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportClosingPdf = async (record) => {
    if (!record) return;
    setExportingPdf(true);
    try {
      const { exportToPdf } = await import('../utils/exportUtils');
      const dateStr = new Date(record.date).toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
      const isoDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(record.date));
      await exportToPdf({
        filename: `day-close-${isoDate}.pdf`,
        orientation: 'portrait',
        shopName: shop?.shopName || 'Simple Billing',
        title: `Day Close Report (${dateStr})`,
        metaLines: [
          `Closed By: ${record.closedBy || 'Owner'} | Closed At: ${new Date(record.closedAt || record.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
          `Total Bills: ${record.totalBills || 0}${record.note ? ` | Note: ${record.note}` : ''}`
        ],
        columns: [
          { header: 'Particulars', key: 'label', width: 90 },
          { header: 'Amount', key: 'amount', type: 'currency', width: 60 }
        ],
        rows: [
          { label: 'Opening Cash', amount: formatInr(record.openingCash) },
          { label: 'Cash Sales', amount: formatInr(record.cashSales) },
          { label: 'Credit Udhar Cash Received', amount: formatInr(record.creditPaymentsReceived) },
          { label: 'Cash Expenses', amount: `-${formatInr(record.cashExpenses)}` },
          { label: 'Expected Cash in Drawer', amount: formatInr(record.expectedCash) },
          { label: 'Actual Cash Counted', amount: formatInr(record.actualCashCounted) },
          { label: 'Difference', amount: formatInr(record.difference) },
          { label: 'UPI Collections', amount: formatInr(record.upiSales) },
          { label: 'Card Collections', amount: formatInr(record.cardSales) },
          { label: 'Credit Given (Udhar)', amount: formatInr(record.creditSales) }
        ]
      });
      toast.success('Day close PDF downloaded');
    } catch (err) {
      toast.error(err?.message || 'Failed to export PDF');
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintClosing = (record) => {
    if (!record) return;
    const win = window.open('', '_blank', 'width=420,height=640');
    if (!win) {
      toast.warning('Allow popups to print day close slip');
      return;
    }
    const dateStr = new Date(record.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
    win.document.write(`
      <html>
        <head>
          <title>Day Close - ${dateStr}</title>
          <style>
            body { font-family: "Noto Sans", sans-serif; padding: 16px; color: #18202F; font-size: 12px; }
            h2 { margin: 0 0 4px; font-size: 16px; }
            .muted { color: #5B6474; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            td { padding: 6px 0; border-bottom: 1px solid #E5E7EB; }
            td:last-child { text-align: right; font-weight: 600; }
            .total td { font-weight: 700; font-size: 13px; border-top: 2px solid #18202F; }
          </style>
        </head>
        <body>
          <h2>${shop?.shopName || 'Simple Billing'} — Day Close</h2>
          <div class="muted">${dateStr} • Closed by ${record.closedBy || 'Owner'} (${record.totalBills || 0} bills)</div>
          <table>
            <tr><td>Opening Cash</td><td>${formatInr(record.openingCash)}</td></tr>
            <tr><td>+ Cash Sales</td><td>${formatInr(record.cashSales)}</td></tr>
            <tr><td>+ Udhar Cash Received</td><td>${formatInr(record.creditPaymentsReceived)}</td></tr>
            <tr><td>− Cash Expenses</td><td>${formatInr(record.cashExpenses)}</td></tr>
            <tr class="total"><td>Expected Cash</td><td>${formatInr(record.expectedCash)}</td></tr>
            <tr class="total"><td>Counted Cash</td><td>${formatInr(record.actualCashCounted)}</td></tr>
            <tr><td>Difference</td><td>${formatInr(record.difference)}</td></tr>
            <tr><td>UPI Sales</td><td>${formatInr(record.upiSales)}</td></tr>
            <tr><td>Card Sales</td><td>${formatInr(record.cardSales)}</td></tr>
            <tr><td>Udhar Given</td><td>${formatInr(record.creditSales)}</td></tr>
          </table>
          ${record.note ? `<p><strong>Note:</strong> ${record.note}</p>` : ''}
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="flex-1 w-full p-3 pb-24 md:pb-4 space-y-3 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9]">
      {/* Header Row (No large header card) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-[20px] font-semibold tracking-tight text-[#18202F] dark:text-[#F1F5F9]">
            Day close
          </h1>
          <span className="text-[13px] font-medium text-[#5B6474] dark:text-[#94A3B8]">
            {todayFormatted}
          </span>
        </div>

        <button
          type="button"
          onClick={fetchDayCloseData}
          disabled={loading}
          className="dash-btn-flat h-[34px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[12px] font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Error State (Never show failed values as ₹0) */}
      {loadError && (
        <div className="bg-[#FEF2F2] dark:bg-red-950/30 border border-[#FECACA] dark:border-red-900/60 rounded-[8px] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#C42B2B] dark:text-[#F87171] text-[13px] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={fetchDayCloseData}
            className="h-[34px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Non-blocking Warnings: Held Bills & Unclosed Earlier Days */}
      {!loading && hasValidData && !isClosedToday && (
        <div className="space-y-2">
          {heldBills && heldBills.length > 0 && (
            <div className="bg-[#FFFBEB] dark:bg-amber-950/30 border border-[#FDE68A] dark:border-amber-900/60 rounded-[8px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2 text-[#92400E] dark:text-[#FBBF24] font-medium">
                <PauseCircle className="w-4 h-4 shrink-0" />
                <span>
                  You have <strong>{heldBills.length}</strong> held {heldBills.length === 1 ? 'bill' : 'bills'} still parked.
                </span>
              </div>
              <Link
                to="/billing"
                className="text-[12px] font-semibold text-[#2454D6] dark:text-[#60A5FA] hover:underline"
              >
                Open New Bill →
              </Link>
            </div>
          )}

          {data?.unclosedPreviousDays?.length > 0 && (
            <div className="bg-[#FFFBEB] dark:bg-amber-950/30 border border-[#FDE68A] dark:border-amber-900/60 rounded-[8px] px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-[#92400E] dark:text-[#FBBF24] font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Earlier {data.unclosedPreviousDays.length === 1 ? 'day' : 'days'} with transactions not closed:{' '}
                <strong className="tabular-nums">{data.unclosedPreviousDays.slice(0, 3).join(', ')}</strong>
                {data.unclosedPreviousDays.length > 3 ? ` (+${data.unclosedPreviousDays.length - 3} more)` : ''}.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main 60 / 40 Grid */}
      <div className="flex flex-col lg:flex-row gap-3 items-start">
        {/* LEFT (60%): Cash Summary, Counted Cash, Difference, Note & Close Day */}
        <section className="w-full lg:w-[60%] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">
              Cash summary
            </h2>
            {isClosedToday && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F7B4F] text-[11px] font-semibold">
                <Lock className="w-3 h-3" />
                Closed today
              </span>
            )}
          </div>

          {loading ? (
            <div className="space-y-2.5 animate-pulse">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-7 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
              ))}
            </div>
          ) : !hasValidData ? (
            <div className="py-8 text-center text-[13px] text-[#5B6474]">
              Unable to show cash figures. Click Retry above.
            </div>
          ) : isClosedToday ? (
            /* Read-only Closed Summary */
            <div className="space-y-3">
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#25324D] text-[13px]">
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">Opening cash</span>
                  <span className="font-semibold tabular-nums">{formatInr(closedRecord.openingCash)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">+ Cash sales ({closedRecord.totalBills} bills)</span>
                  <span className="font-semibold text-[#0F7B4F] dark:text-[#34D399] tabular-nums">+{formatInr(closedRecord.cashSales)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">+ Udhar cash received</span>
                  <span className="font-semibold text-[#0F7B4F] dark:text-[#34D399] tabular-nums">+{formatInr(closedRecord.creditPaymentsReceived)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">− Cash expenses</span>
                  <span className="font-semibold text-[#C42B2B] dark:text-[#F87171] tabular-nums">−{formatInr(closedRecord.cashExpenses)}</span>
                </div>
                <div className="flex justify-between py-2.5 bg-[#F7F8FA] dark:bg-[#0F1626] px-3 rounded-[6px] font-semibold">
                  <span>Expected cash</span>
                  <span className="tabular-nums">{formatInr(closedRecord.expectedCash)}</span>
                </div>
                <div className="flex justify-between py-2.5 px-3 font-bold text-[14px]">
                  <span>Counted cash</span>
                  <span className="tabular-nums">{formatInr(closedRecord.actualCashCounted)}</span>
                </div>
                <div className="flex justify-between py-2 px-3">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">Difference</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      closedRecord.difference === 0
                        ? 'text-[#0F7B4F]'
                        : closedRecord.difference < 0
                        ? 'text-[#C42B2B]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {closedRecord.difference === 0
                      ? 'Matched (₹0.00)'
                      : closedRecord.difference < 0
                      ? `Short ${formatInr(Math.abs(closedRecord.difference))}`
                      : `Extra ${formatInr(closedRecord.difference)}`}
                  </span>
                </div>
              </div>

              {closedRecord.note && (
                <div className="p-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] text-[12px]">
                  <span className="text-[#5B6474]">Note: </span>
                  <span className="font-medium">{closedRecord.note}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handlePrintClosing(closedRecord)}
                  className="h-[36px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-[#2454D6]" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportClosingPdf(closedRecord)}
                  disabled={exportingPdf}
                  className="h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileText className="w-4 h-4" />
                  <span>{exportingPdf ? 'Exporting...' : 'PDF'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Active Day Close Form */
            <>
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#25324D] text-[13px]">
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">Opening cash</span>
                  <span className="font-semibold tabular-nums">{formatInr(data.openingCash)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">+ Cash sales ({data.totalBills || 0} bills)</span>
                  <span className="font-semibold text-[#0F7B4F] dark:text-[#34D399] tabular-nums">+{formatInr(data.cashSales)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">+ Udhar cash received</span>
                  <span className="font-semibold text-[#0F7B4F] dark:text-[#34D399] tabular-nums">+{formatInr(data.creditCashReceived)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#5B6474] dark:text-[#94A3B8]">− Cash expenses</span>
                  <span className="font-semibold text-[#C42B2B] dark:text-[#F87171] tabular-nums">−{formatInr(data.cashExpenses)}</span>
                </div>
                <div className="flex justify-between items-center py-2.5 px-3 mt-1 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
                  <span className="font-semibold text-[#18202F] dark:text-[#F1F5F9]">Expected cash</span>
                  <span className="text-[16px] font-bold text-[#2454D6] dark:text-[#60A5FA] tabular-nums">
                    {formatInr(expected)}
                  </span>
                </div>
              </div>

              <form onSubmit={handleRequestClose} className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#25324D]">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="counted-cash-input" className="text-[12px] font-semibold">
                      Counted cash (₹) *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowDenomCounter((prev) => !prev)}
                      className="text-[12px] font-medium text-[#2454D6] dark:text-[#60A5FA] inline-flex items-center gap-1 hover:underline"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>{showDenomCounter ? 'Hide note counter' : 'Note counter'}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDenomCounter ? 'rotate-180' : ''}`} />
                    </button>
                  </div>

                  {/* Desktop input */}
                  <input
                    id="counted-cash-input"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter counted cash"
                    value={actualCash}
                    onChange={(e) => setActualCash(e.target.value)}
                    className="hidden md:block w-full h-[46px] px-3.5 text-[20px] font-bold bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] focus:outline-none focus:border-[#2454D6] tabular-nums"
                  />

                  {/* Mobile input trigger (opens numeric keypad) */}
                  <button
                    type="button"
                    onClick={() => setShowMobileKeypad(true)}
                    className="md:hidden w-full h-[46px] px-3.5 text-left text-[18px] font-bold bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] tabular-nums flex items-center justify-between"
                  >
                    <span className={actualCash ? 'text-[#18202F] dark:text-[#F1F5F9]' : 'text-[#5B6474] font-normal text-[14px]'}>
                      {actualCash ? `₹${actualCash}` : 'Enter counted cash'}
                    </span>
                    <Calculator className="w-4 h-4 text-[#5B6474]" />
                  </button>
                </div>

                {/* Optional Note Denomination Counter */}
                {showDenomCounter && (
                  <div className="p-3 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                    {DENOMINATIONS.map((d) => (
                      <div key={d} className="flex items-center justify-between gap-1.5 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[6px] px-2 py-1">
                        <span className="font-semibold tabular-nums">₹{d}</span>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={denomCounts[d]}
                          onChange={(e) => handleDenomChange(d, e.target.value)}
                          className="w-14 text-right font-semibold bg-transparent focus:outline-none tabular-nums"
                        />
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-1.5 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[6px] px-2 py-1 col-span-2 sm:col-span-2">
                      <span className="font-semibold">Coins (₹)</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={denomCounts.coins}
                        onChange={(e) => handleDenomChange('coins', e.target.value)}
                        className="w-20 text-right font-semibold bg-transparent focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {/* Difference Status */}
                <div
                  className={`px-3 py-2.5 rounded-[6px] border flex items-center justify-between text-[13px] font-semibold ${
                    !hasEnteredCash
                      ? 'bg-[#F7F8FA] dark:bg-[#0F1626] border-[#E5E7EB] dark:border-[#25324D] text-[#5B6474] dark:text-[#94A3B8]'
                      : Math.abs(difference) < 0.01
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/30 border-[#A7F3D0] dark:border-emerald-900/50 text-[#0F7B4F] dark:text-[#34D399]'
                      : difference < 0
                      ? 'bg-[#FEF2F2] dark:bg-red-950/30 border-[#FECACA] dark:border-red-900/50 text-[#C42B2B] dark:text-[#F87171]'
                      : 'bg-[#FFFBEB] dark:bg-amber-950/30 border-[#FDE68A] dark:border-amber-900/50 text-[#B45309] dark:text-[#FBBF24]'
                  }`}
                >
                  <span>Difference</span>
                  <span className="tabular-nums">
                    {!hasEnteredCash
                      ? 'Enter counted cash'
                      : Math.abs(difference) < 0.01
                      ? 'Matched (₹0.00)'
                      : difference < 0
                      ? `Short ${formatInr(Math.abs(difference))}`
                      : `Extra ${formatInr(difference)}`}
                  </span>
                </div>

                {/* Note (Required when there is a difference) */}
                <div>
                  <label htmlFor="dayclose-note" className="text-[12px] font-semibold block mb-1">
                    Note {needsNote ? '* (Required for difference)' : '(Optional)'}
                  </label>
                  <input
                    id="dayclose-note"
                    type="text"
                    required={needsNote}
                    placeholder={needsNote ? 'Explain cash difference...' : 'Optional closing note...'}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] focus:outline-none focus:border-[#2454D6]"
                  />
                </div>

                {/* Sticky Close Day Button */}
                <div className="sticky bottom-2 pt-1 bg-white dark:bg-[#131C31] hidden md:block">
                  {!isOwner ? (
                    <div className="p-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] text-[12px] text-[#5B6474] text-center">
                      Only Shop Owner can close the day tally.
                    </div>
                  ) : (
                    <button
                      type="submit"
                      disabled={!canAttemptClose}
                      className="w-full h-[40px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-45 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                      <SunMoon className="w-4 h-4" />
                      <span>{submitting ? 'Closing...' : 'Close day'}</span>
                    </button>
                  )}
                </div>
              </form>
            </>
          )}
        </section>

        {/* RIGHT (40%): UPI, Card, Udhar Given & Recent Closings */}
        <section className="w-full lg:w-[40%] space-y-3">
          <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-4 space-y-2.5">
            <h2 className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">
              Other collections today
            </h2>
            {loading ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-10 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
                <div className="h-10 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
                <div className="h-10 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
              </div>
            ) : !hasValidData ? (
              <p className="text-[12px] text-[#5B6474]">Unavailable — retry loading figures.</p>
            ) : (
              <div className="space-y-2 text-[13px]">
                <div className="flex justify-between items-center px-3 py-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
                  <span className="text-[#5B6474] dark:text-[#94A3B8] font-medium">UPI</span>
                  <span className="font-semibold tabular-nums">{formatInr(data.upiSales)}</span>
                </div>
                <div className="flex justify-between items-center px-3 py-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
                  <span className="text-[#5B6474] dark:text-[#94A3B8] font-medium">Card</span>
                  <span className="font-semibold tabular-nums">{formatInr(data.cardSales)}</span>
                </div>
                <div className="flex justify-between items-center px-3 py-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
                  <span className="text-[#5B6474] dark:text-[#94A3B8] font-medium">Udhar given</span>
                  <span className={`font-semibold tabular-nums ${data.creditSales > 0 ? 'text-[#B45309] dark:text-[#FBBF24]' : ''}`}>
                    {formatInr(data.creditSales)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-4 space-y-2.5">
            <h2 className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9] flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#5B6474]" />
              <span>Recent closings</span>
            </h2>

            {loading ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-12 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
                <div className="h-12 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
              </div>
            ) : history.length === 0 ? (
              <p className="text-[12px] text-[#5B6474] py-4 text-center">No past day close records yet</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#25324D] max-h-72 overflow-y-auto thin-scrollbar">
                {history.map((h) => (
                  <button
                    key={h._id}
                    type="button"
                    onClick={() => setDetailClosing(h)}
                    className="w-full py-2.5 px-2 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742] rounded-[6px] flex items-center justify-between gap-2 transition text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#18202F] dark:text-[#F1F5F9]">
                        {new Date(h.date).toLocaleDateString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </div>
                      <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] truncate">
                        {h.totalBills || 0} bills • by {h.closedBy || 'Owner'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold tabular-nums">{formatInr(h.actualCashCounted)}</div>
                      <div
                        className={`text-[11px] font-medium tabular-nums ${
                          h.difference === 0
                            ? 'text-[#0F7B4F]'
                            : h.difference < 0
                            ? 'text-[#C42B2B]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {h.difference === 0
                          ? 'Matched'
                          : h.difference < 0
                          ? `Short ${formatInr(Math.abs(h.difference))}`
                          : `Extra ${formatInr(h.difference)}`}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Mobile Sticky Close Day Bar (< 768px) */}
      {!isClosedToday && isOwner && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-sm border-t border-[#E5E7EB] dark:border-[#25324D] px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={!canAttemptClose}
            onClick={handleRequestClose}
            className="w-full h-[44px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-45 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2"
          >
            <SunMoon className="w-4 h-4" />
            <span>{submitting ? 'Closing...' : 'Close day'}</span>
          </button>
        </div>
      )}

      {/* Confirmation Modal Before Closing */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#25324D] space-y-3">
            <h3 className="text-[15px] font-semibold">Confirm day close</h3>
            <div className="p-3 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] space-y-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#5B6474]">Expected cash</span>
                <span className="font-semibold tabular-nums">{formatInr(expected)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6474]">Counted cash</span>
                <span className="font-semibold tabular-nums">{formatInr(actual)}</span>
              </div>
              <div className="pt-1.5 border-t border-[#E5E7EB] dark:border-[#25324D] flex justify-between font-bold">
                <span>Difference</span>
                <span
                  className={`tabular-nums ${
                    Math.abs(difference) < 0.01
                      ? 'text-[#0F7B4F]'
                      : difference < 0
                      ? 'text-[#C42B2B]'
                      : 'text-[#B45309]'
                  }`}
                >
                  {Math.abs(difference) < 0.01
                    ? 'Matched (₹0.00)'
                    : difference < 0
                    ? `Short ${formatInr(Math.abs(difference))}`
                    : `Extra ${formatInr(difference)}`}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
                className="h-[38px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClose}
                disabled={submitting}
                className="h-[38px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
              >
                {submitting ? 'Closing...' : 'Confirm close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Closing Details Modal */}
      {detailClosing && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-md w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#25324D] space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#25324D] pb-2.5">
              <div>
                <h3 className="text-[15px] font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B4F]" />
                  <span>
                    Day Close —{' '}
                    {new Date(detailClosing.date).toLocaleDateString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                </h3>
                <p className="text-[11px] text-[#5B6474] mt-0.5">
                  {detailClosing.totalBills || 0} bills • Closed by {detailClosing.closedBy || 'Owner'}
                </p>
              </div>
              <button type="button" onClick={() => setDetailClosing(null)} className="p-1 text-[#5B6474] hover:text-[#18202F]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-[#E5E7EB] dark:divide-[#25324D] text-[13px]">
              <div className="flex justify-between py-1.5"><span className="text-[#5B6474]">Opening cash</span><span className="font-semibold tabular-nums">{formatInr(detailClosing.openingCash)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-[#5B6474]">Cash sales</span><span className="font-semibold tabular-nums">{formatInr(detailClosing.cashSales)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-[#5B6474]">Udhar cash received</span><span className="font-semibold tabular-nums">{formatInr(detailClosing.creditPaymentsReceived)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-[#5B6474]">Cash expenses</span><span className="font-semibold tabular-nums">−{formatInr(detailClosing.cashExpenses)}</span></div>
              <div className="flex justify-between py-1.5 font-semibold"><span>Expected cash</span><span className="tabular-nums">{formatInr(detailClosing.expectedCash)}</span></div>
              <div className="flex justify-between py-1.5 font-bold"><span>Counted cash</span><span className="tabular-nums">{formatInr(detailClosing.actualCashCounted)}</span></div>
              <div className="flex justify-between py-1.5 font-semibold"><span>Difference</span><span className="tabular-nums">{formatInr(detailClosing.difference)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-[#5B6474]">UPI / Card / Udhar</span><span className="font-medium tabular-nums">{formatInr(detailClosing.upiSales)} / {formatInr(detailClosing.cardSales)} / {formatInr(detailClosing.creditSales)}</span></div>
            </div>

            {detailClosing.note && (
              <div className="p-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] text-[12px]">
                <span className="text-[#5B6474]">Note: </span>{detailClosing.note}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handlePrintClosing(detailClosing)}
                className="h-[38px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4 text-[#2454D6]" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportClosingPdf(detailClosing)}
                disabled={exportingPdf}
                className="h-[38px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                <span>{exportingPdf ? 'Exporting...' : 'PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Numeric Keypad Sheet (< 768px) */}
      {showMobileKeypad && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/50 flex flex-col justify-end">
          <div className="bg-white dark:bg-[#131C31] rounded-t-2xl p-4 space-y-3 border-t border-[#E5E7EB] dark:border-[#25324D]">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">Enter counted cash</span>
              <button type="button" onClick={() => setShowMobileKeypad(false)} className="p-1 text-[#5B6474]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] text-right font-mono text-[22px] font-bold tabular-nums">
              ₹{actualCash || '0'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setActualCash((prev) => {
                      if (k === '⌫') return prev.slice(0, -1);
                      if (k === '.' && prev.includes('.')) return prev;
                      return prev + k;
                    });
                  }}
                  className="h-[44px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#1A2540] text-[16px] font-semibold"
                >
                  {k}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowMobileKeypad(false)}
              className="w-full h-[44px] rounded-[6px] bg-[#2454D6] text-white text-[14px] font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
