import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import {
  Printer,
  Receipt,
  Package,
  Users,
  TrendingUp,
  Search,
  Percent,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  KeyRound,
  X,
  RefreshCw,
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ThermalReceiptModal from '../components/ThermalReceiptModal';

const PAGE_SIZE = 25;

function getIstDateString(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

function getIstPreset(preset) {
  const todayStr = getIstDateString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));

  if (preset === 'TODAY') return { start: todayStr, end: todayStr };
  if (preset === 'YESTERDAY') {
    const prev = new Date(utc);
    prev.setUTCDate(prev.getUTCDate() - 1);
    const s = prev.toISOString().slice(0, 10);
    return { start: s, end: s };
  }
  if (preset === 'THIS_WEEK') {
    const prev = new Date(utc);
    prev.setUTCDate(prev.getUTCDate() - utc.getUTCDay());
    return { start: prev.toISOString().slice(0, 10), end: todayStr };
  }
  if (preset === 'THIS_MONTH') {
    return { start: `${y}-${String(m).padStart(2, '0')}-01`, end: todayStr };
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

export default function Reports() {
  const { shop } = useAuth();
  const { toast } = useToast();

  const initialDates = useMemo(() => getIstPreset('THIS_MONTH'), []);
  const [activeTab, setActiveTab] = useState('BILLING'); // BILLING | NON_GST | STOCK | CUSTOMERS | OVERVIEW | GST
  const [dateRange, setDateRange] = useState('THIS_MONTH');
  const [startDate, setStartDate] = useState(initialDates.start);
  const [endDate, setEndDate] = useState(initialDates.end);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Data states
  const [summaryData, setSummaryData] = useState({ summary: {}, topItems: [], taxBreakdown: [], expenseCategories: [] });
  const [billsHistory, setBillsHistory] = useState([]);
  const [stockReport, setStockReport] = useState({ summary: {}, items: [], recentMovements: [] });
  const [customerReport, setCustomerReport] = useState({ summary: {}, customers: [], recentLedger: [] });

  // Filters, Sorting & Pagination
  const [billsSearch, setBillsSearch] = useState('');
  const [billsModeFilter, setBillsModeFilter] = useState('ALL');
  const [stockSearch, setStockSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [customerSearch, setCustomerSearch] = useState('');
  const [sortCol, setSortCol] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  // Side Panel & Receipt Modal
  const [detailBill, setDetailBill] = useState(null);
  const [reprintBill, setReprintBill] = useState(null);

  // Secret Non-GST Report States (preserved)
  const [nonGstUnlocked, setNonGstUnlocked] = useState(false);
  const [showWithoutGstPrompt, setShowWithoutGstPrompt] = useState(false);
  const [withoutGstPasswordInput, setWithoutGstPasswordInput] = useState('');
  const [withoutGstError, setWithoutGstError] = useState('');
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [nonGstSearch, setNonGstSearch] = useState('');

  // Export
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState('');

  // Global Secret Hotkey Interceptor (Fn+F5 / F5 / Fn+F7 / F7)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const targetHotkey = String(shop?.withoutGstHotkey || 'F5').toUpperCase();
      const isF5 = e.key === 'F5' || e.code === 'F5';
      const isF7 = e.key === 'F7' || e.code === 'F7';
      const isCtrlF5 = (e.ctrlKey || e.metaKey) && isF5;
      const isAltF5 = e.altKey && isF5;
      const isF9 = e.key === 'F9' || e.code === 'F9';
      const isCtrlB = (e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B');

      const matchesHotkey =
        (targetHotkey === 'F5' && isF5 && !e.ctrlKey && !e.altKey) ||
        (targetHotkey === 'F7' && isF7 && !e.ctrlKey && !e.altKey) ||
        (targetHotkey === 'BOTH' && (isF5 || isF7) && !e.ctrlKey && !e.altKey) ||
        (targetHotkey === 'CTRL+F5' && isCtrlF5) ||
        (targetHotkey === 'ALT+F5' && isAltF5) ||
        (targetHotkey === 'F9' && isF9) ||
        (targetHotkey === 'CTRL+B' && isCtrlB) ||
        isF5 ||
        isF7;

      if (matchesHotkey) {
        e.preventDefault();
        e.stopPropagation();
        if (nonGstUnlocked) {
          setNonGstUnlocked(false);
          setActiveTab((prev) => (prev === 'NON_GST' ? 'BILLING' : prev));
          toast.info('Non-GST Billing Report locked and concealed');
        } else {
          setWithoutGstPasswordInput('');
          setWithoutGstError('');
          setShowWithoutGstPrompt(true);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [shop?.withoutGstHotkey, nonGstUnlocked, toast]);

  const handleVerifyWithoutGstPassword = async (e) => {
    e.preventDefault();
    if (!withoutGstPasswordInput.trim()) {
      setWithoutGstError('Please enter secret password');
      return;
    }
    setVerifyingPassword(true);
    try {
      setWithoutGstError('');
      const res = await axios.post('/api/settings/verify-without-gst-password', {
        password: withoutGstPasswordInput.trim()
      });
      if (res.data?.success) {
        setNonGstUnlocked(true);
        setShowWithoutGstPrompt(false);
        setWithoutGstPasswordInput('');
        setActiveTab('NON_GST');
        toast.success('Non-GST / Estimate Billing Report Unlocked');
      } else {
        setWithoutGstError('Incorrect secret password');
      }
    } catch (err) {
      setWithoutGstError(err.response?.data?.message || 'Incorrect secret password');
    } finally {
      setVerifyingPassword(false);
    }
  };

  const handleDatePreset = (preset) => {
    setDateRange(preset);
    if (preset === 'CUSTOM') return;
    const range = getIstPreset(preset);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const fetchAllReports = useCallback(async () => {
    if (startDate && endDate && startDate > endDate) {
      setFetchError('Start date cannot be after end date');
      return;
    }
    setLoading(true);
    setFetchError('');
    try {
      const [sumRes, billsRes, stockRes, custRes] = await Promise.allSettled([
        axios.get('/api/reports/summary', { params: { startDate, endDate } }),
        axios.get('/api/reports/sales', { params: { startDate, endDate } }),
        axios.get('/api/reports/stock'),
        axios.get('/api/reports/customers')
      ]);

      if (sumRes.status === 'fulfilled') setSummaryData(sumRes.value.data || {});
      if (billsRes.status === 'fulfilled') setBillsHistory(billsRes.value.data?.bills || []);
      if (stockRes.status === 'fulfilled') setStockReport(stockRes.value.data || { summary: {}, items: [], recentMovements: [] });
      if (custRes.status === 'fulfilled') setCustomerReport(custRes.value.data || { summary: {}, customers: [], recentLedger: [] });

      if (sumRes.status === 'rejected' && billsRes.status === 'rejected') {
        throw sumRes.reason;
      }
    } catch (err) {
      console.error('Error fetching reports:', err);
      setFetchError(err?.response?.data?.message || 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchAllReports();
  }, [fetchAllReports]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, billsSearch, billsModeFilter, stockSearch, stockFilter, customerSearch, nonGstSearch]);

  const summary = summaryData.summary || {};
  const stockSummary = stockReport.summary || {};
  const customerSummary = customerReport.summary || {};

  const isBillNonGst = (b) =>
    b.billType === 'NON_GST' || b.isGstBill === false || (b.billNo && b.billNo.toUpperCase().startsWith('EST'));

  const standardBills = useMemo(() => billsHistory.filter((b) => !isBillNonGst(b)), [billsHistory]);
  const nonGstBills = useMemo(() => billsHistory.filter((b) => isBillNonGst(b)), [billsHistory]);

  const filteredBills = useMemo(() => {
    const q = billsSearch.trim().toLowerCase();
    const list = standardBills.filter((b) => {
      if (billsModeFilter === 'CASH' && !(b.payments?.cash > 0)) return false;
      if (billsModeFilter === 'UPI' && !(b.payments?.upi > 0)) return false;
      if (billsModeFilter === 'CARD' && !(b.payments?.card > 0)) return false;
      if (billsModeFilter === 'CREDIT' && !(b.payments?.credit > 0)) return false;
      if (!q) return true;
      return (
        (b.billNo || '').toLowerCase().includes(q) ||
        (b.customer?.name || '').toLowerCase().includes(q) ||
        (b.customer?.phone || '').includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortCol === 'amount') {
        const diff = (a.grandTotal || 0) - (b.grandTotal || 0);
        return sortDir === 'asc' ? diff : -diff;
      }
      const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortDir === 'asc' ? diff : -diff;
    });
  }, [standardBills, billsModeFilter, billsSearch, sortCol, sortDir]);

  const filteredNonGstBills = useMemo(() => {
    const q = nonGstSearch.trim().toLowerCase();
    return nonGstBills.filter(
      (b) =>
        !q ||
        (b.billNo || '').toLowerCase().includes(q) ||
        (b.customer?.name || '').toLowerCase().includes(q)
    );
  }, [nonGstBills, nonGstSearch]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return (stockReport.items || []).filter((it) => {
      const stk = Number(it.currentStock || 0);
      if (stockFilter === 'OUT' && stk > 0) return false;
      if (stockFilter === 'LOW' && (stk <= 0 || stk > Number(it.lowStockLevel || 5))) return false;
      if (!q) return true;
      return (it.name || '').toLowerCase().includes(q) || (it.category || '').toLowerCase().includes(q);
    });
  }, [stockReport.items, stockFilter, stockSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return (customerReport.customers || []).filter(
      (c) => !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q)
    );
  }, [customerReport.customers, customerSearch]);

  const activeRows = useMemo(() => {
    if (activeTab === 'BILLING') return filteredBills;
    if (activeTab === 'NON_GST') return filteredNonGstBills;
    if (activeTab === 'STOCK') return filteredStock;
    if (activeTab === 'CUSTOMERS') return filteredCustomers;
    if (activeTab === 'OVERVIEW') return summaryData.topItems || [];
    return summaryData.taxBreakdown || [];
  }, [activeTab, filteredBills, filteredNonGstBills, filteredStock, filteredCustomers, summaryData]);

  const totalPages = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return activeRows.slice(startIdx, startIdx + PAGE_SIZE);
  }, [activeRows, safePage]);

  const toggleSort = (col) => {
    if (sortCol === col) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortCol(col);
      setSortDir('desc');
    }
  };

  const handleExportActiveTab = async (type) => {
    setExportMenuOpen(false);
    if (activeRows.length === 0) {
      toast.warning('No rows to export in the active tab');
      return;
    }
    setExportingType(type);
    try {
      const { exportToExcel, exportToPdf } = await import('../utils/exportUtils');
      const shopName = shop?.shopName || 'Simple Billing';
      const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      const metaLines = [
        `Date Range: ${startDate} to ${endDate} (IST) | Tab: ${activeTab}`,
        `Generated: ${generatedAt}`
      ];

      let columns = [];
      let rows = activeRows;
      let title = 'Report';
      let filename = `report-${activeTab.toLowerCase()}-${startDate}-to-${endDate}`;

      if (activeTab === 'BILLING' || activeTab === 'NON_GST') {
        title = activeTab === 'NON_GST' ? 'Estimate Bills Report' : 'Billing History Report';
        columns = [
          { header: 'Bill No', key: 'billNo', width: 15, accessor: (b) => b.billNo },
          {
            header: 'Date & Time',
            key: 'date',
            type: 'date',
            width: 20,
            accessor: (b) => b.date,
            pdfValue: (b) => new Date(b.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
          },
          { header: 'Customer', key: 'customer', width: 22, accessor: (b) => b.customer?.name || 'Walk-in' },
          { header: 'Mode', key: 'mode', width: 14, accessor: (b) => getPaymentModesText(b) },
          { header: 'Total', key: 'total', type: 'currency', width: 15, accessor: (b) => Number(b.grandTotal || 0), pdfValue: (b) => formatInr(b.grandTotal) },
          { header: 'Status', key: 'status', width: 12, accessor: (b) => b.status }
        ];
      } else if (activeTab === 'STOCK') {
        title = 'Stock Valuation Report (Current)';
        columns = [
          { header: 'Product', key: 'name', width: 26, accessor: (it) => it.name },
          { header: 'Category', key: 'category', width: 16, accessor: (it) => it.category || '—' },
          { header: 'Stock', key: 'stock', type: 'number', width: 12, accessor: (it) => Number(it.currentStock || 0) },
          { header: 'Unit', key: 'unit', width: 10, accessor: (it) => it.unit || 'pcs' },
          { header: 'Cost Value', key: 'cost', type: 'currency', width: 15, accessor: (it) => Number(it.currentStock || 0) * Number(it.purchasePrice || 0), pdfValue: (it) => formatInr((it.currentStock || 0) * (it.purchasePrice || 0)) },
          { header: 'Retail Value', key: 'retail', type: 'currency', width: 15, accessor: (it) => Number(it.currentStock || 0) * Number(it.sellingPrice || 0), pdfValue: (it) => formatInr((it.currentStock || 0) * (it.sellingPrice || 0)) }
        ];
      } else if (activeTab === 'CUSTOMERS') {
        title = 'Customer Accounts Report (Current)';
        columns = [
          { header: 'Customer', key: 'name', width: 24, accessor: (c) => c.name },
          { header: 'Phone', key: 'phone', width: 16, accessor: (c) => c.phone || '—' },
          { header: 'Balance Due', key: 'due', type: 'currency', width: 16, accessor: (c) => Number(c.balanceDue || 0), pdfValue: (c) => formatInr(c.balanceDue) }
        ];
      } else if (activeTab === 'OVERVIEW') {
        title = 'Top Selling Items Report';
        columns = [
          { header: 'Item Name', key: 'name', width: 28, accessor: (it) => it.name },
          { header: 'Qty Sold', key: 'qty', type: 'number', width: 14, accessor: (it) => Number(it.quantity || 0) },
          { header: 'Revenue', key: 'rev', type: 'currency', width: 16, accessor: (it) => Number(it.totalAmount || 0), pdfValue: (it) => formatInr(it.totalAmount) }
        ];
      } else {
        title = 'GST Tax Breakdown Report';
        columns = [
          { header: 'GST Slab', key: 'slab', width: 14, accessor: (g) => g.slab },
          { header: 'Taxable', key: 'taxable', type: 'currency', width: 16, accessor: (g) => Number(g.taxable || 0), pdfValue: (g) => formatInr(g.taxable) },
          { header: 'CGST', key: 'cgst', type: 'currency', width: 15, accessor: (g) => Number(g.cgst || 0), pdfValue: (g) => formatInr(g.cgst) },
          { header: 'SGST', key: 'sgst', type: 'currency', width: 15, accessor: (g) => Number(g.sgst || 0), pdfValue: (g) => formatInr(g.sgst) },
          { header: 'Total Tax', key: 'total', type: 'currency', width: 16, accessor: (g) => Number(g.total || 0), pdfValue: (g) => formatInr(g.total) }
        ];
      }

      if (type === 'xlsx') {
        await exportToExcel({ filename, sheetName: activeTab, shopName, title, metaLines, columns, rows });
        toast.success('Exported report to Excel');
      } else {
        await exportToPdf({ filename, orientation: 'landscape', shopName, title, metaLines, columns, rows });
        toast.success('Exported report to PDF');
      }
    } catch (err) {
      toast.error(err?.message || 'Export failed');
    } finally {
      setExportingType('');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full p-3 gap-2.5 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
        <h1 className="text-[20px] font-semibold tracking-tight">Reports</h1>

        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              disabled={!!exportingType || loading}
              onClick={() => setExportMenuOpen((p) => !p)}
              className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-[#2454D6]" />
              <span>{exportingType ? 'Exporting...' : 'Export'}</span>
            </button>
            {exportMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
                <div className="dash-dropdown absolute right-0 mt-1.5 w-44 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1 z-50 text-[13px] shadow-lg">
                  <button type="button" onClick={() => handleExportActiveTab('xlsx')} className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] text-left font-medium">
                    <FileSpreadsheet className="w-4 h-4 text-[#0F7B4F]" />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button type="button" onClick={() => handleExportActiveTab('pdf')} className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] text-left font-medium">
                    <FileText className="w-4 h-4 text-[#C42B2B]" />
                    <span>PDF</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="dash-btn-flat h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Single Filter Row */}
      <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-2 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
        <div className="inline-flex flex-wrap items-center gap-1 bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
          {[
            { id: 'TODAY', label: 'Today' },
            { id: 'YESTERDAY', label: 'Yesterday' },
            { id: 'THIS_WEEK', label: 'This week' },
            { id: 'THIS_MONTH', label: 'This month' },
            { id: 'CUSTOM', label: 'Custom' }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleDatePreset(p.id)}
              className={`px-2.5 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
                dateRange === p.id
                  ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                  : 'text-[#5B6474] hover:text-[#18202F]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setDateRange('CUSTOM');
              setStartDate(e.target.value);
            }}
            className="h-[34px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] font-medium"
          />
          <span className="text-[#5B6474]">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setDateRange('CUSTOM');
              setEndDate(e.target.value);
            }}
            className="h-[34px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] font-medium"
          />
        </div>
      </div>

      {/* Compact Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474]">Total sales ({summary.totalBills || 0} bills)</div>
          <div className="text-[16px] font-bold tabular-nums mt-0.5">{formatInr(summary.totalSales)}</div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474]">Cash / UPI</div>
          <div className="text-[14px] font-bold tabular-nums mt-0.5 text-[#0F7B4F]">
            {formatInr(summary.cashSales)} <span className="text-[#5B6474] font-normal">/</span> {formatInr(summary.upiSales)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474]">
            Stock valuation (Current • {stockSummary.totalItems || 0} items)
          </div>
          <div className="text-[16px] font-bold tabular-nums mt-0.5 text-[#2454D6]">
            {formatInr(stockSummary.totalRetailValuation)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474]">
            Customer dues (Current • {customerSummary.customersWithDue || 0})
          </div>
          <div className={`text-[16px] font-bold tabular-nums mt-0.5 ${(customerSummary.totalDue || 0) > 0 ? 'text-[#C42B2B]' : ''}`}>
            {formatInr(customerSummary.totalDue)}
          </div>
        </div>
      </div>

      {/* Underline Tabs */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] dark:border-[#25324D] overflow-x-auto thin-scrollbar shrink-0 no-print">
        <div className="flex items-center gap-1">
          {[
            { id: 'BILLING', label: 'Billing History', icon: Receipt, count: standardBills.length },
            ...(nonGstUnlocked ? [{ id: 'NON_GST', label: 'Estimate Bills', icon: Lock, count: nonGstBills.length }] : []),
            { id: 'STOCK', label: 'Stock History', icon: Package, count: stockReport.items?.length ?? 0 },
            { id: 'CUSTOMERS', label: 'Customer History', icon: Users, count: customerReport.customers?.length ?? 0 },
            { id: 'OVERVIEW', label: 'Sales & Financials', icon: TrendingUp },
            { id: 'GST', label: 'GST Tax Breakdown', icon: Percent }
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-2 text-[13px] font-medium border-b-2 transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'border-[#2454D6] text-[#2454D6] dark:text-[#60A5FA] font-semibold'
                    : 'border-transparent text-[#5B6474] hover:text-[#18202F]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD]'
                        : 'bg-[#F3F4F6] text-[#5B6474] dark:bg-[#1B2742] dark:text-[#94A3B8]'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {nonGstUnlocked && (
          <button
            type="button"
            onClick={() => {
              setNonGstUnlocked(false);
              setActiveTab((p) => (p === 'NON_GST' ? 'BILLING' : p));
            }}
            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] shrink-0"
          >
            Lock Non-GST
          </button>
        )}
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3.5 py-2 flex items-center justify-between gap-2 shrink-0 no-print">
          <div className="flex items-center gap-2 text-[#C42B2B] text-[13px] font-medium">
            <AlertCircle className="w-4 h-4" />
            <span>{fetchError}</span>
          </div>
          <button type="button" onClick={fetchAllReports} className="h-[30px] px-3 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Unified Tab Table Container */}
      <div className="flex-1 min-h-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col overflow-hidden">
        {/* Per-tab Search / Filter Sub-bar */}
        {(activeTab === 'BILLING' || activeTab === 'STOCK' || activeTab === 'CUSTOMERS' || activeTab === 'NON_GST') && (
          <div className="px-3 py-2 border-b border-[#E5E7EB] dark:border-[#25324D] flex flex-wrap items-center gap-2 shrink-0 no-print">
            <div className="relative flex-1 min-w-[180px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#5B6474] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={
                  activeTab === 'BILLING'
                    ? billsSearch
                    : activeTab === 'STOCK'
                    ? stockSearch
                    : activeTab === 'CUSTOMERS'
                    ? customerSearch
                    : nonGstSearch
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (activeTab === 'BILLING') setBillsSearch(v);
                  else if (activeTab === 'STOCK') setStockSearch(v);
                  else if (activeTab === 'CUSTOMERS') setCustomerSearch(v);
                  else setNonGstSearch(v);
                }}
                placeholder="Search..."
                className="w-full h-[32px] pl-8 pr-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[12px]"
              />
            </div>

            {activeTab === 'BILLING' && (
              <select
                value={billsModeFilter}
                onChange={(e) => setBillsModeFilter(e.target.value)}
                className="h-[32px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] rounded-[6px] text-[12px] font-medium"
              >
                <option value="ALL">All payment modes</option>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="CREDIT">Udhar</option>
              </select>
            )}

            {activeTab === 'STOCK' && (
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="h-[32px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] rounded-[6px] text-[12px] font-medium"
              >
                <option value="ALL">All stock</option>
                <option value="LOW">Low stock</option>
                <option value="OUT">Out of stock</option>
              </select>
            )}
          </div>
        )}

        {/* Scrollable Table */}
        <div className="flex-1 min-h-0 overflow-auto thin-scrollbar">
          {loading ? (
            <div className="p-4 space-y-2 animate-pulse">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-9 bg-[#F3F4F6] dark:bg-[#1B2742] rounded" />
              ))}
            </div>
          ) : paginatedRows.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#5B6474]">
              No records found for this filter.
            </div>
          ) : (
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-semibold text-[#5B6474]">
                {(activeTab === 'BILLING' || activeTab === 'NON_GST') && (
                  <tr>
                    <th className="px-4 py-2.5">Bill no</th>
                    <th className="px-4 py-2.5">
                      <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1">
                        <span>Date &amp; time</span>
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Payment mode</th>
                    <th className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => toggleSort('amount')} className="inline-flex items-center gap-1 ml-auto">
                        <span>Total</span>
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                  </tr>
                )}
                {activeTab === 'STOCK' && (
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5 text-right">Stock</th>
                    <th className="px-4 py-2.5 text-right">Cost value</th>
                    <th className="px-4 py-2.5 text-right">Retail value</th>
                  </tr>
                )}
                {activeTab === 'CUSTOMERS' && (
                  <tr>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Phone</th>
                    <th className="px-4 py-2.5 text-right">Balance due</th>
                  </tr>
                )}
                {activeTab === 'OVERVIEW' && (
                  <tr>
                    <th className="px-4 py-2.5">Top selling item</th>
                    <th className="px-4 py-2.5 text-right">Qty sold</th>
                    <th className="px-4 py-2.5 text-right">Revenue</th>
                  </tr>
                )}
                {activeTab === 'GST' && (
                  <tr>
                    <th className="px-4 py-2.5">GST slab</th>
                    <th className="px-4 py-2.5 text-right">Taxable</th>
                    <th className="px-4 py-2.5 text-right">CGST</th>
                    <th className="px-4 py-2.5 text-right">SGST</th>
                    <th className="px-4 py-2.5 text-right">Total tax</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                {(activeTab === 'BILLING' || activeTab === 'NON_GST') &&
                  paginatedRows.map((b) => (
                    <tr
                      key={b._id}
                      onClick={() => setDetailBill(b)}
                      className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold">{b.billNo}</td>
                      <td className="px-4 py-2.5 text-[#5B6474] tabular-nums">
                        {new Date(b.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{b.customer?.name || 'Walk-in'}</td>
                      <td className="px-4 py-2.5 text-[#5B6474]">{getPaymentModesText(b)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr(b.grandTotal)}</td>
                    </tr>
                  ))}
                {activeTab === 'STOCK' &&
                  paginatedRows.map((it) => (
                    <tr key={it._id} className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]">
                      <td className="px-4 py-2.5 font-medium">{it.name}</td>
                      <td className="px-4 py-2.5 text-[#5B6474]">{it.category || '—'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{it.currentStock} {it.unit}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatInr((it.currentStock || 0) * (it.purchasePrice || 0))}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr((it.currentStock || 0) * (it.sellingPrice || 0))}</td>
                    </tr>
                  ))}
                {activeTab === 'CUSTOMERS' &&
                  paginatedRows.map((c) => (
                    <tr key={c._id} className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]">
                      <td className="px-4 py-2.5 font-medium">{c.name}</td>
                      <td className="px-4 py-2.5 text-[#5B6474] tabular-nums">{c.phone || '—'}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${c.balanceDue > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>
                        {formatInr(c.balanceDue)}
                      </td>
                    </tr>
                  ))}
                {activeTab === 'OVERVIEW' &&
                  paginatedRows.map((it, i) => (
                    <tr key={i} className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]">
                      <td className="px-4 py-2.5 font-medium">{it.name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{it.quantity} {it.unit}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr(it.totalAmount)}</td>
                    </tr>
                  ))}
                {activeTab === 'GST' &&
                  paginatedRows.map((g, i) => (
                    <tr key={i} className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]">
                      <td className="px-4 py-2.5 font-semibold">{g.slab}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatInr(g.taxable)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatInr(g.cgst)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatInr(g.sgst)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr(g.total)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {!loading && activeRows.length > 0 && (
          <div className="px-3.5 py-2 border-t border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#0F1626] flex items-center justify-between text-[12px] text-[#5B6474] shrink-0 no-print">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, activeRows.length)} of {activeRows.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white disabled:opacity-40 inline-flex items-center gap-1">
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 font-medium tabular-nums text-[#18202F]">{safePage} / {totalPages}</span>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white disabled:opacity-40 inline-flex items-center gap-1">
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bill Side Panel */}
      {detailBill && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div className="fixed inset-0 bg-black/45" onClick={() => setDetailBill(null)} />
          <div className="relative z-10 w-full md:max-w-md h-[100dvh] bg-white dark:bg-[#131C31] border-l border-[#E5E7EB] flex flex-col shadow-2xl">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold font-mono">{detailBill.billNo}</h2>
                <p className="text-[12px] text-[#5B6474]">{new Date(detailBill.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
              </div>
              <button type="button" onClick={() => setDetailBill(null)} className="p-1.5 text-[#5B6474]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-[13px]">
              <div className="p-3 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] flex justify-between">
                <span className="font-medium">{detailBill.customer?.name || 'Walk-in'}</span>
                <span className="font-bold tabular-nums">{formatInr(detailBill.grandTotal)}</span>
              </div>
              <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-[8px]">
                {(detailBill.items || []).map((it, idx) => (
                  <div key={idx} className="px-3 py-2 flex justify-between">
                    <span>{it.name} ({it.qty} {it.unit})</span>
                    <span className="font-semibold tabular-nums">{formatInr(it.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setReprintBill(detailBill)}
                className="w-full h-[40px] rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Reprint Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {reprintBill && <ThermalReceiptModal bill={reprintBill} onClose={() => setReprintBill(null)} />}

      {/* Secret Non-GST Password Modal */}
      {showWithoutGstPrompt && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print">
          <form onSubmit={handleVerifyWithoutGstPassword} className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 border border-[#E5E7EB] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#2454D6]" />
                <span>Unlock Non-GST Report</span>
              </h3>
              <button type="button" onClick={() => setShowWithoutGstPrompt(false)}><X className="w-4 h-4 text-[#5B6474]" /></button>
            </div>
            <input
              type="password"
              value={withoutGstPasswordInput}
              onChange={(e) => setWithoutGstPasswordInput(e.target.value)}
              placeholder="Enter secret password"
              className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]"
              autoFocus
            />
            {withoutGstError && <p className="text-[12px] text-[#C42B2B]">{withoutGstError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowWithoutGstPrompt(false)} className="h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] text-[13px]">Cancel</button>
              <button type="submit" disabled={verifyingPassword} className="h-[36px] px-4 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold">
                {verifyingPassword ? 'Verifying...' : 'Unlock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
