import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ThermalReceiptModal from '../components/ThermalReceiptModal';
import {
  Search,
  Printer,
  XCircle,
  Receipt,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  RefreshCw
} from 'lucide-react';

const PAGE_SIZE = 25;

// India timezone (Asia/Kolkata) YYYY-MM-DD helper
function getIstDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

function getIstPresetRange(preset) {
  const now = new Date();
  const todayStr = getIstDateString(now);
  const [y, m, d] = todayStr.split('-').map(Number);
  const baseUtc = new Date(Date.UTC(y, m - 1, d));

  if (preset === 'today') {
    return { start: todayStr, end: todayStr };
  }
  if (preset === 'yesterday') {
    const prev = new Date(baseUtc);
    prev.setUTCDate(prev.getUTCDate() - 1);
    const s = prev.toISOString().slice(0, 10);
    return { start: s, end: s };
  }
  if (preset === '7days') {
    const prev = new Date(baseUtc);
    prev.setUTCDate(prev.getUTCDate() - 6);
    return { start: prev.toISOString().slice(0, 10), end: todayStr };
  }
  if (preset === 'month') {
    const first = `${y}-${String(m).padStart(2, '0')}-01`;
    return { start: first, end: todayStr };
  }
  return { start: todayStr, end: todayStr };
}

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getPaymentModesText(b) {
  const modes = [];
  if (b.payments?.cash > 0) modes.push('Cash');
  if (b.payments?.upi > 0) modes.push('UPI');
  if (b.payments?.card > 0) modes.push('Card');
  if (b.payments?.credit > 0) modes.push('Credit');
  return modes.length > 0 ? modes.join(' + ') : '—';
}

export default function BillsList() {
  const navigate = useNavigate();
  const { user, shop } = useAuth();
  const { toast } = useToast();

  const initialRange = useMemo(() => getIstPresetRange('today'), []);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState('today');
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [dateError, setDateError] = useState('');
  const [status, setStatus] = useState('All');
  const [paymentMode, setPaymentMode] = useState('All');

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);

  // Panels & Modals
  const [detailBill, setDetailBill] = useState(null);
  const [reprintBill, setReprintBill] = useState(null);
  const [cancelModalBill, setCancelModalBill] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Export state
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState('');

  const fetchBills = useCallback(async () => {
    if (startDate && endDate && startDate > endDate) {
      setDateError('Start date cannot be after end date');
      return;
    }
    setDateError('');
    setLoading(true);
    setFetchError('');
    try {
      const firstRes = await axios.get('/api/bills', {
        params: { status, search: search.trim(), startDate, endDate, page: 1, limit: 500 }
      });
      let all = firstRes.data?.bills || [];
      const totalPages = firstRes.data?.pages || 1;

      if (totalPages > 1) {
        const restPromises = [];
        for (let p = 2; p <= totalPages; p += 1) {
          restPromises.push(
            axios.get('/api/bills', {
              params: { status, search: search.trim(), startDate, endDate, page: p, limit: 500 }
            })
          );
        }
        const restResults = await Promise.all(restPromises);
        restResults.forEach((r) => {
          all = all.concat(r.data?.bills || []);
        });
      }

      setBills(all);
      setCurrentPage(1);
    } catch (err) {
      console.error('Error fetching bills:', err);
      setFetchError(err?.response?.data?.message || 'Unable to load bills history');
    } finally {
      setLoading(false);
    }
  }, [status, search, startDate, endDate]);

  useEffect(() => {
    fetchBills();
  }, [status, startDate, endDate]);

  // Esc closes side panel or cancel modal
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (cancelModalBill) setCancelModalBill(null);
        else if (detailBill) setDetailBill(null);
        else if (exportMenuOpen) setExportMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelModalBill, detailBill, exportMenuOpen]);

  const applyPreset = (preset) => {
    setDatePreset(preset);
    if (preset === 'custom') return;
    const range = getIstPresetRange(preset);
    setStartDate(range.start);
    setEndDate(range.end);
    setDateError('');
  };

  const handleStartDateChange = (val) => {
    setDatePreset('custom');
    setStartDate(val);
    if (val && endDate && val > endDate) {
      setDateError('Start date cannot be after end date');
    } else {
      setDateError('');
    }
  };

  const handleEndDateChange = (val) => {
    setDatePreset('custom');
    setEndDate(val);
    if (startDate && val && startDate > val) {
      setDateError('Start date cannot be after end date');
    } else {
      setDateError('');
    }
  };

  const clearAllFilters = () => {
    const today = getIstPresetRange('today');
    setSearch('');
    setDatePreset('today');
    setStartDate(today.start);
    setEndDate(today.end);
    setDateError('');
    setStatus('All');
    setPaymentMode('All');
    setSortBy('date');
    setSortOrder('desc');
    setCurrentPage(1);
  };

  // Client-side filter for payment mode + search + sorting across all fetched bills
  const filteredAndSortedBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = bills.filter((b) => {
      if (paymentMode === 'Cash' && !(b.payments?.cash > 0)) return false;
      if (paymentMode === 'UPI' && !(b.payments?.upi > 0)) return false;
      if (paymentMode === 'Card' && !(b.payments?.card > 0)) return false;
      if (paymentMode === 'Credit' && !(b.payments?.credit > 0)) return false;

      if (q) {
        const matchBill = (b.billNo || '').toLowerCase().includes(q);
        const matchName = (b.customer?.name || '').toLowerCase().includes(q);
        const matchPhone = (b.customer?.phone || '').toLowerCase().includes(q);
        if (!matchBill && !matchName && !matchPhone) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'amount') {
        const diff = (a.grandTotal || 0) - (b.grandTotal || 0);
        return sortOrder === 'asc' ? diff : -diff;
      }
      const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortOrder === 'asc' ? diff : -diff;
    });

    return sorted;
  }, [bills, paymentMode, search, sortBy, sortOrder]);

  // Summary totals across all filtered bills (excluding Cancelled)
  const summary = useMemo(() => {
    return filteredAndSortedBills.reduce(
      (acc, b) => {
        if (b.status === 'Cancelled') return acc;
        acc.count += 1;
        acc.sales += Number(b.grandTotal || 0);
        acc.cash += Number(b.payments?.cash || 0);
        acc.upi += Number(b.payments?.upi || 0);
        acc.udhar += Number(b.payments?.credit || 0);
        acc.subTotal += Number(b.subTotal || 0);
        acc.discount += Number(b.billDiscount || 0);
        acc.tax += Number(b.taxAmount || 0);
        return acc;
      },
      { count: 0, sales: 0, cash: 0, upi: 0, udhar: 0, subTotal: 0, discount: 0, tax: 0 }
    );
  }, [filteredAndSortedBills]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedBills.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBills = useMemo(() => {
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return filteredAndSortedBills.slice(startIdx, startIdx + PAGE_SIZE);
  }, [filteredAndSortedBills, safePage]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  const handleCancelBill = async () => {
    if (!cancelReason.trim()) {
      toast.warning('Cancel reason is mandatory');
      return;
    }
    setCancelling(true);
    try {
      await axios.post(`/api/bills/${cancelModalBill._id}/cancel`, {
        reason: cancelReason.trim()
      });
      toast.success('Bill cancelled successfully');
      const cancelledId = cancelModalBill._id;
      setCancelModalBill(null);
      setCancelReason('');
      if (detailBill?._id === cancelledId) {
        setDetailBill((prev) => (prev ? { ...prev, status: 'Cancelled' } : null));
      }
      fetchBills();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error cancelling bill');
    } finally {
      setCancelling(false);
    }
  };

  const handleExport = async (type) => {
    setExportMenuOpen(false);
    if (filteredAndSortedBills.length === 0) {
      toast.warning('No bills to export for the current filters');
      return;
    }
    setExportingType(type);
    try {
      const { exportToExcel, exportToPdf } = await import('../utils/exportUtils');
      const shopName = shop?.shopName || 'Simple Billing';
      const fileBase = `bills-${startDate}-to-${endDate}`;
      const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

      const metaLines = [
        `Date Range: ${startDate} to ${endDate} (IST) | Status: ${status} | Mode: ${paymentMode}`,
        `Generated: ${generatedAt} | Active Bills: ${summary.count} | Total Sales: ${formatInr(summary.sales)} (Excludes Cancelled)`
      ];

      const columns = [
        { header: 'Bill No', key: 'billNo', width: 16, accessor: (b) => b.billNo },
        {
          header: 'Date & Time',
          key: 'date',
          type: 'date',
          width: 20,
          accessor: (b) => b.date,
          pdfValue: (b) =>
            new Date(b.date).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })
        },
        {
          header: 'Customer',
          key: 'customer',
          width: 22,
          accessor: (b) => b.customer?.name || 'Walk-in'
        },
        {
          header: 'Payment Mode',
          key: 'mode',
          width: 16,
          accessor: (b) => getPaymentModesText(b)
        },
        {
          header: 'Subtotal',
          key: 'subTotal',
          type: 'currency',
          width: 14,
          accessor: (b) => Number(b.subTotal || 0),
          pdfValue: (b) => formatInr(b.subTotal)
        },
        {
          header: 'Discount',
          key: 'discount',
          type: 'currency',
          width: 13,
          accessor: (b) => Number(b.billDiscount || 0),
          pdfValue: (b) => formatInr(b.billDiscount)
        },
        {
          header: 'Tax',
          key: 'tax',
          type: 'currency',
          width: 13,
          accessor: (b) => Number(b.taxAmount || 0),
          pdfValue: (b) => formatInr(b.taxAmount)
        },
        {
          header: 'Total',
          key: 'total',
          type: 'currency',
          width: 15,
          accessor: (b) => Number(b.grandTotal || 0),
          pdfValue: (b) => formatInr(b.grandTotal)
        },
        {
          header: 'Status',
          key: 'status',
          width: 13,
          accessor: (b) => b.status
        }
      ];

      const totalsRow = {
        billNo: 'TOTAL (Active)',
        date: `${summary.count} bills`,
        customer: '',
        mode: '',
        subTotal: summary.subTotal,
        subTotal_pdf: formatInr(summary.subTotal),
        discount: summary.discount,
        discount_pdf: formatInr(summary.discount),
        tax: summary.tax,
        tax_pdf: formatInr(summary.tax),
        total: summary.sales,
        total_pdf: formatInr(summary.sales),
        status: ''
      };

      if (type === 'xlsx') {
        await exportToExcel({
          filename: fileBase,
          sheetName: 'Bills History',
          shopName,
          title: 'Bills History Report',
          metaLines,
          columns,
          rows: filteredAndSortedBills,
          totalsRow
        });
        toast.success(`Exported ${filteredAndSortedBills.length} bills to Excel`);
      } else {
        await exportToPdf({
          filename: fileBase,
          orientation: 'landscape',
          shopName,
          title: 'Bills History Report',
          metaLines,
          columns,
          rows: filteredAndSortedBills,
          totalsRow
        });
        toast.success(`Exported ${filteredAndSortedBills.length} bills to PDF`);
      }
    } catch (err) {
      console.error('Export failed:', err);
      toast.error(err?.message || 'Failed to export bills');
    } finally {
      setExportingType('');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full p-3 gap-3 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden">
      {/* Header Row (No large card) */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <h1 className="text-[20px] font-semibold tracking-tight text-[#18202F] dark:text-[#F1F5F9]">
          Bills history
        </h1>

        <div className="relative">
          <button
            type="button"
            disabled={!!exportingType || loading}
            onClick={() => setExportMenuOpen((prev) => !prev)}
            className="dash-btn-flat h-[36px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[13px] font-semibold text-[#18202F] dark:text-[#F1F5F9] inline-flex items-center gap-1.5 disabled:opacity-50 transition"
          >
            <Download className="w-4 h-4 text-[#2454D6] dark:text-[#60A5FA]" />
            <span>{exportingType ? `Exporting ${exportingType.toUpperCase()}...` : 'Export'}</span>
          </button>

          {exportMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
              <div className="dash-dropdown absolute right-0 mt-1.5 w-48 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1 z-50 text-[13px] shadow-lg">
                <button
                  type="button"
                  onClick={() => handleExport('xlsx')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-left font-medium"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#0F7B4F]" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-left font-medium"
                >
                  <FileText className="w-4 h-4 text-[#C42B2B]" />
                  <span>PDF (A4 Landscape)</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-2.5 space-y-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchBills();
            }}
            className="relative flex-1 min-w-[200px]"
          >
            <Search className="w-4 h-4 text-[#5B6474] dark:text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search bill no, phone, customer..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-[36px] pl-8 pr-7 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] font-medium text-[#18202F] dark:text-[#F1F5F9] placeholder:text-[#5B6474] focus:outline-none focus:border-[#2454D6]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5B6474] hover:text-[#18202F]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {/* Date Presets */}
          <div className="flex flex-wrap items-center gap-1 bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: '7days', label: '7 days' },
              { id: 'month', label: 'This month' },
              { id: 'custom', label: 'Custom' }
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-2.5 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
                  datePreset === p.id
                    ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                    : 'text-[#5B6474] dark:text-[#94A3B8] hover:text-[#18202F] dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Custom Date Inputs */}
          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[12px] font-medium"
              />
              <span className="text-[12px] text-[#5B6474]">to</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className="h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[12px] font-medium"
              />
            </div>
          )}

          {/* Status Filter */}
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Status filter"
            className="h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[12px] font-medium"
          >
            <option value="All">All statuses</option>
            <option value="Paid">Paid</option>
            <option value="Credit">Credit (Udhar)</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {/* Payment Mode Filter */}
          <select
            value={paymentMode}
            onChange={(e) => {
              setPaymentMode(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Payment mode filter"
            className="h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[12px] font-medium"
          >
            <option value="All">All modes</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Card">Card</option>
            <option value="Credit">Udhar</option>
          </select>

          {/* Clear Filters */}
          <button
            type="button"
            onClick={clearAllFilters}
            className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[12px] font-medium text-[#5B6474] dark:text-[#94A3B8] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear filters</span>
          </button>
        </div>

        {dateError && (
          <div className="text-[12px] font-medium text-[#C42B2B] dark:text-[#F87171] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{dateError}</span>
          </div>
        )}
      </div>

      {/* Summary Strip (Excludes Cancelled) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 shrink-0">
        {[
          { label: 'Bills', value: summary.count.toLocaleString('en-IN') },
          { label: 'Sales', value: formatInr(summary.sales) },
          { label: 'Cash', value: formatInr(summary.cash) },
          { label: 'UPI', value: formatInr(summary.upi) },
          { label: 'Udhar', value: formatInr(summary.udhar), warn: summary.udhar > 0 }
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2"
          >
            <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">
              {item.label}
            </div>
            <div
              className={`text-[15px] font-bold tabular-nums mt-0.5 ${
                item.warn
                  ? 'text-[#C42B2B] dark:text-[#F87171]'
                  : 'text-[#18202F] dark:text-[#F1F5F9]'
              }`}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="bg-[#FEF2F2] dark:bg-red-950/30 border border-[#FECACA] dark:border-red-900/60 rounded-[8px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-[13px] shrink-0">
          <div className="flex items-center gap-2 text-[#C42B2B] dark:text-[#F87171] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={fetchBills}
            className="h-[32px] px-3 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Table (Desktop/Tablet) + Mobile Cards */}
      <div className="flex-1 min-h-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col overflow-hidden">
        {/* Desktop Table */}
        <div className="hidden md:block flex-1 min-h-0 overflow-auto thin-scrollbar">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-semibold text-[#5B6474] dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-2.5">Bill no</th>
                <th className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-[#18202F] dark:hover:text-white"
                  >
                    <span>Date &amp; time</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Payment mode</th>
                <th className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center gap-1 hover:text-[#18202F] dark:hover:text-white ml-auto"
                  >
                    <span>Amount</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-center">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
              {loading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] dark:bg-[#25324D] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-28 bg-[#E5E7EB] dark:bg-[#25324D] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-32 bg-[#E5E7EB] dark:bg-[#25324D] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-16 bg-[#E5E7EB] dark:bg-[#25324D] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] dark:bg-[#25324D] rounded ml-auto" /></td>
                    <td className="px-4 py-3"><div className="h-5 w-16 bg-[#E5E7EB] dark:bg-[#25324D] rounded-full mx-auto" /></td>
                    <td className="px-4 py-3"><div className="h-7 w-20 bg-[#E5E7EB] dark:bg-[#25324D] rounded ml-auto" /></td>
                  </tr>
                ))
              ) : paginatedBills.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-14 text-center">
                    <Receipt className="w-9 h-9 mx-auto mb-2 text-[#5B6474] dark:text-[#94A3B8] stroke-[1.5]" />
                    <p className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">
                      No bills found for the selected filters
                    </p>
                    <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] mt-1 mb-4">
                      Try expanding the date range or create a new bill.
                    </p>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => applyPreset('7days')}
                        className="h-[36px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[13px] font-medium"
                      >
                        Show last 7 days
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/billing')}
                        className="h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>New bill</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedBills.map((b) => (
                  <tr
                    key={b._id}
                    onClick={() => setDetailBill(b)}
                    className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742] cursor-pointer transition"
                  >
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#18202F] dark:text-[#F1F5F9]">
                      {b.billNo}
                    </td>
                    <td className="px-4 py-2.5 text-[#5B6474] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {new Date(b.date).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#18202F] dark:text-[#F1F5F9]">
                        {b.customer?.name || 'Walk-in'}
                      </div>
                      {b.customer?.phone && (
                        <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                          {b.customer.phone}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[#5B6474] dark:text-[#94A3B8]">
                      {getPaymentModesText(b)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-[#18202F] dark:text-[#F1F5F9] tabular-nums">
                      {formatInr(b.grandTotal)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          b.status === 'Paid'
                            ? 'bg-[#ECFDF5] text-[#0F7B4F] dark:bg-emerald-950/50 dark:text-[#34D399]'
                            : b.status === 'Credit'
                            ? 'bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950/50 dark:text-[#FBBF24]'
                            : 'bg-[#FEF2F2] text-[#C42B2B] dark:bg-red-950/50 dark:text-[#F87171]'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td
                      className="px-4 py-2.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setReprintBill(b)}
                        className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[12px] font-medium text-[#18202F] dark:text-[#F1F5F9] inline-flex items-center gap-1"
                        title="Reprint receipt"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#2454D6] dark:text-[#60A5FA]" />
                        <span>Reprint</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (< 768px) */}
        <div className="md:hidden divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
          {loading ? (
            Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="p-3 space-y-2 animate-pulse">
                <div className="flex justify-between">
                  <div className="h-4 w-24 bg-[#E5E7EB] dark:bg-[#25324D] rounded" />
                  <div className="h-4 w-16 bg-[#E5E7EB] dark:bg-[#25324D] rounded" />
                </div>
                <div className="h-3.5 w-40 bg-[#E5E7EB] dark:bg-[#25324D] rounded" />
              </div>
            ))
          ) : paginatedBills.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <Receipt className="w-8 h-8 mx-auto mb-2 text-[#5B6474] stroke-[1.5]" />
              <p className="text-[14px] font-semibold">No bills found</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => applyPreset('7days')}
                  className="h-[40px] px-3.5 rounded-[6px] border border-[#E5E7EB] bg-white text-[13px] font-medium"
                >
                  Show last 7 days
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/billing')}
                  className="h-[40px] px-3.5 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>New bill</span>
                </button>
              </div>
            </div>
          ) : (
            paginatedBills.map((b) => (
              <div
                key={b._id}
                onClick={() => setDetailBill(b)}
                className="p-3 flex items-center justify-between gap-3 active:bg-[#F3F4F6] dark:active:bg-[#1B2742]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[13px]">{b.billNo}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        b.status === 'Paid'
                          ? 'bg-[#ECFDF5] text-[#0F7B4F]'
                          : b.status === 'Credit'
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#FEF2F2] text-[#C42B2B]'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] truncate mt-0.5">
                    {b.customer?.name || 'Walk-in'} • {getPaymentModesText(b)}
                  </div>
                  <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                    {new Date(b.date).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </div>
                </div>
                <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                  <span className="text-[14px] font-bold tabular-nums">{formatInr(b.grandTotal)}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setReprintBill(b);
                    }}
                    className="min-h-[36px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-medium inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#2454D6]" />
                    <span>Reprint</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination Footer */}
        {!loading && filteredAndSortedBills.length > 0 && (
          <div className="px-3.5 py-2 border-t border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#0F1626] flex items-center justify-between text-[12px] text-[#5B6474] dark:text-[#94A3B8] shrink-0">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredAndSortedBills.length)} of {filteredAndSortedBills.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 font-medium tabular-nums text-[#18202F] dark:text-[#F1F5F9]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bill Details Side Panel (Full-screen on mobile) */}
      {detailBill && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/45" onClick={() => setDetailBill(null)} />
          <div className="relative z-10 w-full md:max-w-md h-[100dvh] bg-white dark:bg-[#131C31] border-l border-[#E5E7EB] dark:border-[#25324D] flex flex-col shadow-2xl">
            <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-[15px] font-semibold text-[#18202F] dark:text-[#F1F5F9] font-mono">
                  {detailBill.billNo}
                </h2>
                <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8]">
                  {new Date(detailBill.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailBill(null)}
                className="p-2 rounded-[6px] text-[#5B6474] hover:text-[#18202F] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742]"
                aria-label="Close details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-4 text-[13px]">
              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
                <div>
                  <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8]">Customer</div>
                  <div className="font-semibold">{detailBill.customer?.name || 'Walk-in'}</div>
                  {detailBill.customer?.phone && (
                    <div className="text-[12px] text-[#5B6474]">{detailBill.customer.phone}</div>
                  )}
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    detailBill.status === 'Paid'
                      ? 'bg-[#ECFDF5] text-[#0F7B4F]'
                      : detailBill.status === 'Credit'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#FEF2F2] text-[#C42B2B]'
                  }`}
                >
                  {detailBill.status}
                </span>
              </div>

              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#5B6474] mb-2">
                  Items ({detailBill.items?.length || 0})
                </h3>
                <div className="border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                  {(detailBill.items || []).map((it, idx) => (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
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

              <div className="p-3 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] space-y-1.5 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#5B6474]">Subtotal</span>
                  <span className="font-medium tabular-nums">{formatInr(detailBill.subTotal)}</span>
                </div>
                {detailBill.billDiscount > 0 && (
                  <div className="flex justify-between text-[#C42B2B]">
                    <span>Discount</span>
                    <span className="font-medium tabular-nums">-{formatInr(detailBill.billDiscount)}</span>
                  </div>
                )}
                {detailBill.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#5B6474]">Tax (GST)</span>
                    <span className="font-medium tabular-nums">{formatInr(detailBill.taxAmount)}</span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-[#E5E7EB] dark:border-[#25324D] flex justify-between text-[14px] font-bold">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatInr(detailBill.grandTotal)}</span>
                </div>
                <div className="pt-1 text-[11px] text-[#5B6474]">
                  Payment: <span className="font-medium text-[#18202F] dark:text-[#F1F5F9]">{getPaymentModesText(detailBill)}</span>
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-[#E5E7EB] dark:border-[#25324D] flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setReprintBill(detailBill)}
                className="flex-1 h-[40px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Reprint</span>
              </button>
              {user?.role === 'owner' && detailBill.status !== 'Cancelled' && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelModalBill(detailBill);
                    setCancelReason('');
                  }}
                  className="h-[40px] px-4 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#C42B2B] text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Existing Receipt Modal */}
      {reprintBill && (
        <ThermalReceiptModal bill={reprintBill} onClose={() => setReprintBill(null)} />
      )}

      {/* Cancel Bill Confirmation Modal */}
      {cancelModalBill && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#25324D]">
            <div className="flex items-center gap-2 text-[#C42B2B] dark:text-[#F87171] font-semibold text-[15px] mb-1">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Cancel Bill {cancelModalBill.billNo}?</span>
            </div>
            <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] leading-relaxed">
              Amount: <strong className="text-[#18202F] dark:text-[#F1F5F9] tabular-nums">{formatInr(cancelModalBill.grandTotal)}</strong>. Cancelling will reverse stock units and remove any credit due. This cannot be undone.
            </p>

            <div className="mt-3">
              <label className="text-[12px] font-semibold block mb-1">Cancellation Reason *</label>
              <textarea
                required
                rows="2"
                placeholder="e.g. Customer returned goods, entered wrong items..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] focus:outline-none focus:border-[#C42B2B]"
                autoFocus
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCancelModalBill(null)}
                className="h-[38px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-medium"
              >
                Keep Bill
              </button>
              <button
                type="button"
                onClick={handleCancelBill}
                disabled={cancelling || !cancelReason.trim()}
                className="h-[38px] rounded-[6px] bg-[#C42B2B] hover:bg-[#A62020] disabled:opacity-50 text-white text-[13px] font-semibold"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
