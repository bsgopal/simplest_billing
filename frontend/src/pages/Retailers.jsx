import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  Plus,
  Search,
  CalendarClock,
  RefreshCw,
  Edit3,
  X,
  Download,
  FileSpreadsheet,
  FileText,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Share2,
  AlertCircle,
  AlertTriangle,
  Store
} from 'lucide-react';

const PAGE_SIZE = 25;
const MOBILE_REGEX = /^[6-9]\d{9}$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getInitials(name) {
  return (name || 'R')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'R';
}

export default function Retailers() {
  const navigate = useNavigate();
  const { shop } = useAuth();
  const { showToast } = useToast();

  const [retailers, setRetailers] = useState([]);
  const [emiMetadataByRetailer, setEmiMetadataByRetailer] = useState({});
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Search, Tabs, Sort & Pagination
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all'); // 'all' | 'due' | 'overdue'
  const [sortBy, setSortBy] = useState('due'); // 'due' | 'name'
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [highlightedId, setHighlightedId] = useState(null);

  // Create / Edit Retailer Dialog
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRetailer, setEditingRetailer] = useState(null);
  const [initialFormJson, setInitialFormJson] = useState('');
  const [form, setForm] = useState({
    businessName: '',
    name: '',
    phone: '',
    gstin: '',
    address: '',
    notes: ''
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [savingRetailer, setSavingRetailer] = useState(false);

  // Export
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState('');

  const fetchRetailers = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const [retRes, duesRes, ledgerRes] = await Promise.allSettled([
        axios.get('/api/retailers'),
        axios.get('/api/retailers/due-this-week'),
        axios.get('/api/retailers/ledger/all')
      ]);

      if (retRes.status === 'rejected') {
        throw retRes.reason;
      }

      const list = retRes.value.data?.retailers || [];
      setRetailers(list);

      const meta = {};
      if (duesRes.status === 'fulfilled') {
        (duesRes.value.data?.dues || []).forEach((d) => {
          const rid = String(d.retailerId);
          if (!meta[rid]) meta[rid] = {};
          if (d.urgency === 'overdue') meta[rid].isOverdue = true;
          if (!meta[rid].nextEmiDate || new Date(d.nextDueDate) < new Date(meta[rid].nextEmiDate)) {
            meta[rid].nextEmiDate = d.nextDueDate;
          }
        });
      }

      if (ledgerRes.status === 'fulfilled') {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        (ledgerRes.value.data?.emiPlans || []).forEach((plan) => {
          if ((plan.remainingAmount || 0) > 0 && plan.nextDueDate) {
            const rid = String(plan.retailerId);
            if (!meta[rid]) meta[rid] = {};
            const d = new Date(plan.nextDueDate);
            if (d < startOfToday) meta[rid].isOverdue = true;
            if (!meta[rid].nextEmiDate || d < new Date(meta[rid].nextEmiDate)) {
              meta[rid].nextEmiDate = plan.nextDueDate;
            }
          }
        });

        (ledgerRes.value.data?.ledger || []).forEach((entry) => {
          if (entry.type === 'Payment' || entry.type === 'DownPayment') {
            const rid = String(entry.retailerId);
            if (!meta[rid]) meta[rid] = {};
            if (!meta[rid].lastPaymentDate || new Date(entry.date) > new Date(meta[rid].lastPaymentDate)) {
              meta[rid].lastPaymentDate = entry.date;
              meta[rid].lastPaymentAmount = entry.credit || 0;
            }
          }
        });
      }

      setEmiMetadataByRetailer(meta);
    } catch (err) {
      console.error('Error loading retailers:', err);
      setFetchError(err?.response?.data?.message || 'Failed to load retailers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRetailers();
  }, [fetchRetailers]);

  // Esc closes dialog with unsaved changes check
  const handleCloseModal = useCallback(() => {
    if (!showCreateModal) return;
    if (JSON.stringify(form) !== initialFormJson) {
      if (!window.confirm('Discard unsaved retailer changes?')) return;
    }
    setShowCreateModal(false);
  }, [showCreateModal, form, initialFormJson]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showCreateModal) handleCloseModal();
        else if (exportMenuOpen) setExportMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal, handleCloseModal, exportMenuOpen]);

  const summary = useMemo(() => {
    return retailers.reduce(
      (acc, r) => {
        const due = Number(r.balanceDue || 0);
        acc.total += 1;
        acc.totalDue += due;
        if (due > 0) acc.withDue += 1;
        if (emiMetadataByRetailer[String(r._id)]?.isOverdue) acc.overdue += 1;
        return acc;
      },
      { total: 0, withDue: 0, overdue: 0, totalDue: 0 }
    );
  }, [retailers, emiMetadataByRetailer]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = retailers.filter((r) => {
      const rid = String(r._id);
      const isOverdue = Boolean(emiMetadataByRetailer[rid]?.isOverdue);
      if (tab === 'due' && !(r.balanceDue > 0)) return false;
      if (tab === 'overdue' && !isOverdue) return false;
      if (q) {
        const match =
          (r.businessName || '').toLowerCase().includes(q) ||
          (r.name || '').toLowerCase().includes(q) ||
          (r.phone || '').toLowerCase().includes(q) ||
          (r.gstin || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') {
        const cmp = (a.businessName || a.name || '').localeCompare(b.businessName || b.name || '');
        return sortOrder === 'asc' ? cmp : -cmp;
      }
      const diff = (a.balanceDue || 0) - (b.balanceDue || 0);
      if (diff !== 0) return sortOrder === 'asc' ? diff : -diff;
      return (a.businessName || a.name || '').localeCompare(b.businessName || b.name || '');
    });
  }, [retailers, emiMetadataByRetailer, tab, search, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRetailers = useMemo(() => {
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(startIdx, startIdx + PAGE_SIZE);
  }, [filteredAndSorted, safePage]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder(col === 'name' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  const openCreateModal = (retailer = null) => {
    const nextForm = retailer
      ? {
          businessName: retailer.businessName || '',
          name: retailer.name || '',
          phone: retailer.phone || '',
          gstin: retailer.gstin || '',
          address: retailer.address || '',
          notes: retailer.notes || ''
        }
      : {
          businessName: '',
          name: '',
          phone: '',
          gstin: '',
          address: '',
          notes: ''
        };
    setEditingRetailer(retailer);
    setForm(nextForm);
    setInitialFormJson(JSON.stringify(nextForm));
    setFieldErrors({});
    setShowCreateModal(true);
  };

  // Duplicate mobile or GSTIN warning
  const duplicateWarning = useMemo(() => {
    if (!showCreateModal) return '';
    const phoneDigits = form.phone.replace(/\D/g, '');
    const cleanGst = form.gstin.trim().toUpperCase();
    const dup = retailers.find((r) => {
      if (editingRetailer && r._id === editingRetailer._id) return false;
      if (phoneDigits && r.phone && r.phone.replace(/\D/g, '') === phoneDigits) return true;
      if (cleanGst && r.gstin && r.gstin.trim().toUpperCase() === cleanGst) return true;
      return false;
    });
    if (!dup) return '';
    return `Duplicate mobile or GSTIN found on ${dup.businessName || dup.name}`;
  }, [showCreateModal, form.phone, form.gstin, retailers, editingRetailer]);

  const handleSaveRetailer = async (e) => {
    e.preventDefault();
    if (savingRetailer) return;

    const errs = {};
    if (!form.businessName.trim()) errs.businessName = 'Shop name is required';
    if (!form.name.trim()) errs.name = 'Owner name is required';

    const phoneDigits = form.phone.trim().replace(/\D/g, '');
    if (form.phone.trim() && !MOBILE_REGEX.test(phoneDigits)) {
      errs.phone = 'Enter a valid 10-digit mobile number';
    }

    const cleanGst = form.gstin.trim().toUpperCase();
    const wasInvalidLegacyGst =
      editingRetailer && editingRetailer.gstin && !GSTIN_REGEX.test(editingRetailer.gstin.trim().toUpperCase()) && cleanGst === editingRetailer.gstin.trim().toUpperCase();

    if (cleanGst && !GSTIN_REGEX.test(cleanGst) && !wasInvalidLegacyGst) {
      errs.gstin = 'GSTIN must be 15 characters (e.g. 29ABCDE1234F1Z5)';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSavingRetailer(true);
    try {
      const res = await axios.post('/api/retailers', {
        id: editingRetailer?._id,
        businessName: form.businessName.trim(),
        name: form.name.trim(),
        phone: phoneDigits || '',
        gstin: cleanGst,
        address: form.address.trim(),
        notes: form.notes.trim()
      });
      const savedId = res.data?._id || editingRetailer?._id;
      showToast(editingRetailer ? 'Retailer updated' : 'Retailer customer created', 'success');
      setShowCreateModal(false);
      await fetchRetailers();
      if (savedId) {
        setHighlightedId(savedId);
        setTimeout(() => setHighlightedId(null), 3000);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Error saving retailer', 'error');
    } finally {
      setSavingRetailer(false);
    }
  };

  const handleWhatsApp = (r) => {
    const digits = String(r.phone || '').replace(/\D/g, '');
    if (!(r.balanceDue > 0) || !MOBILE_REGEX.test(digits)) return;
    const shopName = shop?.shopName || 'our shop';
    const msg = `Dear ${r.businessName || r.name}, your pending EMI balance at ${shopName} is ${formatInr(r.balanceDue)}. Please clear it at your earliest convenience. Thank you!`;
    window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleExport = async (type) => {
    setExportMenuOpen(false);
    if (filteredAndSorted.length === 0) {
      showToast('No retailers to export', 'warning');
      return;
    }
    setExportingType(type);
    try {
      const { exportToExcel, exportToPdf } = await import('../utils/exportUtils');
      const shopName = shop?.shopName || 'Simple Billing';
      const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const metaLines = [
        `Tab: ${tab.toUpperCase()} | Search: ${search.trim() || 'None'}`,
        `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Count: ${filteredAndSorted.length}`
      ];
      const columns = [
        { header: 'Shop Name', key: 'shop', width: 24, accessor: (r) => r.businessName || r.name },
        { header: 'Owner', key: 'owner', width: 18, accessor: (r) => r.name },
        { header: 'Mobile', key: 'phone', width: 15, accessor: (r) => r.phone || '—' },
        { header: 'GSTIN', key: 'gstin', width: 18, accessor: (r) => r.gstin || '—' },
        { header: 'Address', key: 'address', width: 28, accessor: (r) => r.address || '—' },
        {
          header: 'EMI Due',
          key: 'due',
          type: 'currency',
          width: 15,
          accessor: (r) => Number(r.balanceDue || 0),
          pdfValue: (r) => formatInr(r.balanceDue)
        },
        {
          header: 'Next EMI',
          key: 'nextEmi',
          width: 14,
          accessor: (r) => {
            const d = emiMetadataByRetailer[String(r._id)]?.nextEmiDate;
            return d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';
          }
        }
      ];
      const totalDue = filteredAndSorted.reduce((s, r) => s + Number(r.balanceDue || 0), 0);
      const totalsRow = {
        shop: 'TOTAL',
        owner: `${filteredAndSorted.length} retailers`,
        phone: '',
        gstin: '',
        address: '',
        due: totalDue,
        due_pdf: formatInr(totalDue),
        nextEmi: ''
      };

      if (type === 'xlsx') {
        await exportToExcel({
          filename: `retailers-${todayStr}`,
          sheetName: 'Retailers',
          shopName,
          title: 'Retailers Directory & EMI Report',
          metaLines,
          columns,
          rows: filteredAndSorted,
          totalsRow
        });
        showToast('Exported retailers to Excel', 'success');
      } else {
        await exportToPdf({
          filename: `retailers-${todayStr}`,
          orientation: 'landscape',
          shopName,
          title: 'Retailers Directory & EMI Report',
          metaLines,
          columns,
          rows: filteredAndSorted,
          totalsRow
        });
        showToast('Exported retailers to PDF', 'success');
      }
    } catch (err) {
      showToast(err?.message || 'Failed to export retailers', 'error');
    } finally {
      setExportingType('');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full p-3 gap-3 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[20px] font-semibold tracking-tight">Retailers</h1>
          <span className="text-[13px] font-medium text-[#5B6474] tabular-nums">({retailers.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchRetailers}
            disabled={loading}
            title="Refresh retailers"
            aria-label="Refresh retailers"
            className="dash-btn-flat h-[36px] w-[36px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] inline-flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 text-[#5B6474] ${loading ? 'animate-spin' : ''}`} />
          </button>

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
                    <span>PDF</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/retailer-ledger')}
            className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[13px] font-medium inline-flex items-center gap-1.5"
          >
            <CalendarClock className="w-4 h-4 text-[#2454D6]" />
            <span>Payment Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="dash-btn-flat h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Create Retailer</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2 shrink-0">
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Total retailers</div>
          <div className="text-[15px] font-bold tabular-nums mt-0.5">{summary.total.toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Retailers with EMI due</div>
          <div className="text-[15px] font-bold tabular-nums mt-0.5">{summary.withDue.toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Total EMI due</div>
          <div className={`text-[15px] font-bold tabular-nums mt-0.5 ${summary.totalDue > 0 ? 'text-[#C42B2B] dark:text-[#F87171]' : ''}`}>
            {formatInr(summary.totalDue)}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#5B6474] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search shop, owner, phone, or GSTIN..."
            className="w-full h-[36px] pl-8 pr-7 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] font-medium focus:outline-none focus:border-[#2454D6]"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCurrentPage(1);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5B6474]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
          {[
            { id: 'all', label: `All (${summary.total})` },
            { id: 'due', label: `EMI due (${summary.withDue})` },
            { id: 'overdue', label: `Overdue (${summary.overdue})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setCurrentPage(1);
              }}
              className={`px-3 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
                tab === t.id
                  ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                  : 'text-[#5B6474] hover:text-[#18202F]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[#C42B2B] text-[13px] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={fetchRetailers}
            className="h-[32px] px-3 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Table + Mobile Cards */}
      <div className="flex-1 min-h-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col overflow-hidden">
        <div className="hidden md:block flex-1 min-h-0 overflow-auto thin-scrollbar">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-semibold text-[#5B6474] dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[#18202F]"
                  >
                    <span>Shop &amp; owner</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Mobile</th>
                <th className="px-4 py-2.5">GSTIN</th>
                <th className="px-4 py-2.5">Address</th>
                <th className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('due')}
                    className="inline-flex items-center gap-1 hover:text-[#18202F] ml-auto"
                  >
                    <span>EMI due</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Next EMI</th>
                <th className="px-4 py-2.5">Last payment</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
              {loading ? (
                Array.from({ length: 7 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-4 py-3"><div className="h-4 w-40 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-24 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-28 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-32 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 bg-[#E5E7EB] rounded ml-auto" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-24 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-7 w-28 bg-[#E5E7EB] rounded ml-auto" /></td>
                  </tr>
                ))
              ) : paginatedRetailers.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-14 text-center">
                    <Store className="w-9 h-9 mx-auto mb-2 text-[#5B6474] stroke-[1.5]" />
                    <p className="text-[14px] font-semibold">
                      {retailers.length === 0 ? 'No retailers yet' : 'No matching retailers'}
                    </p>
                    <p className="text-[12px] text-[#5B6474] mt-1 mb-4">
                      {retailers.length === 0
                        ? 'Create your first retailer profile to track EMI sales and payments.'
                        : 'Try clearing your search or switching tabs.'}
                    </p>
                    {retailers.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openCreateModal()}
                        className="h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Retailer</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setTab('all');
                        }}
                        className="h-[36px] px-3.5 rounded-[6px] border border-[#E5E7EB] bg-white text-[13px] font-medium"
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedRetailers.map((r) => {
                  const meta = emiMetadataByRetailer[String(r._id)] || {};
                  const hasDue = (r.balanceDue || 0) > 0;
                  const canWhatsApp = hasDue && MOBILE_REGEX.test(String(r.phone || '').replace(/\D/g, ''));
                  const isHighlighted = highlightedId === r._id;

                  return (
                    <tr
                      key={r._id}
                      onClick={() => navigate(`/retailer-ledger/${r._id}`)}
                      className={`cursor-pointer transition ${
                        isHighlighted
                          ? 'bg-[#EEF3FF] dark:bg-[#1E2B48]'
                          : 'hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]'
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-full bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] text-[11px] font-semibold flex items-center justify-center shrink-0">
                            {getInitials(r.businessName || r.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{r.businessName || r.name}</div>
                            <div className="text-[11px] text-[#5B6474] truncate">Owner: {r.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[#5B6474] tabular-nums">{r.phone || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-[#5B6474]">{r.gstin || '—'}</td>
                      <td className="px-4 py-2.5 text-[#5B6474] text-[12px] max-w-[180px] truncate" title={r.address || ''}>
                        {r.address || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {hasDue ? (
                          <div className="inline-flex flex-col items-end">
                            <span className={`font-semibold ${meta.isOverdue ? 'text-[#C42B2B]' : 'text-[#B45309]'}`}>
                              {formatInr(r.balanceDue)}
                            </span>
                            {meta.isOverdue && (
                              <span className="text-[10px] font-semibold text-[#C42B2B]">Overdue</span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F7B4F] text-[11px] font-semibold">
                            Cleared
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-[#5B6474] tabular-nums whitespace-nowrap">
                        {meta.nextEmiDate
                          ? new Date(meta.nextEmiDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' })
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-[#5B6474] tabular-nums whitespace-nowrap">
                        {meta.lastPaymentDate
                          ? `${formatInr(meta.lastPaymentAmount)} • ${new Date(meta.lastPaymentDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' })}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/retailer-ledger/${r._id}`)}
                            className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[12px] font-medium"
                          >
                            Ledger
                          </button>
                          <button
                            type="button"
                            onClick={() => openCreateModal(r)}
                            title="Edit retailer"
                            aria-label="Edit retailer"
                            className="h-[30px] w-[30px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[#5B6474] inline-flex items-center justify-center"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canWhatsApp && (
                            <button
                              type="button"
                              onClick={() => handleWhatsApp(r)}
                              title="Send WhatsApp reminder"
                              aria-label="Send WhatsApp reminder"
                              className="h-[30px] w-[30px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#ECFDF5] text-[#0F7B4F] inline-flex items-center justify-center"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (< 768px) */}
        <div className="md:hidden divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
          {loading ? (
            Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="p-3 space-y-2 animate-pulse">
                <div className="h-4 w-40 bg-[#E5E7EB] rounded" />
                <div className="h-3.5 w-24 bg-[#E5E7EB] rounded" />
              </div>
            ))
          ) : paginatedRetailers.length === 0 ? (
            <div className="py-12 px-4 text-center text-[13px] text-[#5B6474]">
              {retailers.length === 0 ? 'No retailers yet' : 'No matching retailers'}
            </div>
          ) : (
            paginatedRetailers.map((r) => {
              const hasDue = (r.balanceDue || 0) > 0;
              return (
                <div
                  key={r._id}
                  onClick={() => navigate(`/retailer-ledger/${r._id}`)}
                  className="p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[14px] truncate">{r.businessName || r.name}</div>
                    <div className="text-[12px] text-[#5B6474] truncate">
                      {r.name} {r.phone ? `• ${r.phone}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2">
                    <span className={`text-[13px] font-semibold tabular-nums ${hasDue ? 'text-[#B45309]' : 'text-[#0F7B4F]'}`}>
                      {hasDue ? formatInr(r.balanceDue) : 'Cleared'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCreateModal(r);
                      }}
                      className="min-w-[40px] min-h-[40px] rounded-[6px] border border-[#E5E7EB] inline-flex items-center justify-center"
                      aria-label="Edit retailer"
                    >
                      <Edit3 className="w-4 h-4 text-[#5B6474]" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        {!loading && filteredAndSorted.length > 0 && (
          <div className="px-3.5 py-2 border-t border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#0F1626] flex items-center justify-between text-[12px] text-[#5B6474] shrink-0">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredAndSorted.length)} of {filteredAndSorted.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white dark:bg-[#131C31] disabled:opacity-40 inline-flex items-center gap-1"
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
                className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white dark:bg-[#131C31] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CREATE / EDIT RETAILER DIALOG (~640px wide, full-screen on mobile) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center md:p-4">
          <form
            onSubmit={handleSaveRetailer}
            noValidate
            className="bg-white dark:bg-[#131C31] w-full h-[100dvh] md:h-auto md:max-h-[90dvh] md:max-w-[640px] md:rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] shadow-2xl flex flex-col"
          >
            {/* Fixed Header */}
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between shrink-0">
              <h3 className="text-[15px] font-semibold">
                {editingRetailer ? 'Edit Retailer' : 'Create Retailer'}
              </h3>
              <button type="button" onClick={handleCloseModal} className="p-1.5 text-[#5B6474] hover:text-[#18202F]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-4">
              {duplicateWarning && (
                <div className="p-2.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{duplicateWarning}</span>
                </div>
              )}

              {/* Business Section */}
              <div className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6474]">Business</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-semibold mb-1">Shop Name *</label>
                    <input
                      type="text"
                      value={form.businessName}
                      onChange={(e) => {
                        setForm({ ...form, businessName: e.target.value });
                        setFieldErrors((p) => ({ ...p, businessName: '' }));
                      }}
                      placeholder="e.g. Sri Murugan Traders"
                      className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
                      autoFocus
                    />
                    {fieldErrors.businessName && <p className="text-[11px] text-[#C42B2B] mt-1">{fieldErrors.businessName}</p>}
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold mb-1">Owner Name *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => {
                        setForm({ ...form, name: e.target.value });
                        setFieldErrors((p) => ({ ...p, name: '' }));
                      }}
                      placeholder="e.g. Karthik"
                      className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
                    />
                    {fieldErrors.name && <p className="text-[11px] text-[#C42B2B] mt-1">{fieldErrors.name}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold mb-1">GSTIN (Optional, 15 characters)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={form.gstin}
                    onChange={(e) => {
                      setForm({ ...form, gstin: e.target.value.toUpperCase() });
                      setFieldErrors((p) => ({ ...p, gstin: '' }));
                    }}
                    placeholder="e.g. 29ABCDE1234F1Z5"
                    className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] font-mono uppercase"
                  />
                  {fieldErrors.gstin && <p className="text-[11px] text-[#C42B2B] mt-1">{fieldErrors.gstin}</p>}
                </div>
              </div>

              {/* Contact Section */}
              <div className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#25324D]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6474]">Contact</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-semibold mb-1">Mobile (Optional, 10 digits)</label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={form.phone}
                      onChange={(e) => {
                        setForm({ ...form, phone: e.target.value });
                        setFieldErrors((p) => ({ ...p, phone: '' }));
                      }}
                      placeholder="10-digit mobile"
                      className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] tabular-nums"
                    />
                    {fieldErrors.phone && <p className="text-[11px] text-[#C42B2B] mt-1">{fieldErrors.phone}</p>}
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold mb-1">Address</label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Full shop address"
                      className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
                    />
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#25324D]">
                <label className="block text-[12px] font-semibold mb-1">Notes</label>
                <textarea
                  rows="2"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional retailer notes..."
                  className="w-full px-3 py-2 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
                />
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="px-5 py-3 border-t border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCloseModal}
                className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRetailer}
                className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
              >
                {savingRetailer ? 'Saving...' : 'Save Retailer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
