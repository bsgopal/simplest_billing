import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Plus,
  Trash2,
  Search,
  Download,
  FileSpreadsheet,
  FileText,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  X,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  TrendingDown
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import FilterBar from '../components/FilterBar';
import AppDialog from '../components/AppDialog';
import { generateIdempotencyKey } from '../utils/idempotency';

const PAGE_SIZE = 25;

function getIstTodayString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function getIstPreset(preset) {
  const todayStr = getIstTodayString();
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

export default function Expenses() {
  const { shop } = useAuth();
  const { toast, confirm } = useToast();

  const todayStr = useMemo(() => getIstTodayString(), []);
  const [preset, setPreset] = useState('TODAY');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);

  const [expenses, setExpenses] = useState([]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Filters, Sorting & Pagination
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [sortCol, setSortCol] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [highlightedId, setHighlightedId] = useState(null);

  // Add Expense Side Panel
  const [panelOpen, setPanelOpen] = useState(false);
  const [expDate, setExpDate] = useState(todayStr);
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('Cash');
  const [description, setDescription] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Export
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState('');

  const categoryInputRef = useRef(null);

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const [expRes, catRes] = await Promise.all([
        axios.get('/api/expenses', { params: { startDate, endDate } }),
        axios.get('/api/expenses/categories').catch(() => ({ data: [] }))
      ]);
      setExpenses(expRes.data?.expenses || []);
      setCategoriesList(catRes.data || []);
    } catch (err) {
      setFetchError(err?.response?.data?.message || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  useEffect(() => {
    if (panelOpen) {
      setTimeout(() => categoryInputRef.current?.focus(), 40);
    }
  }, [panelOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (panelOpen) setPanelOpen(false);
        else if (exportMenuOpen) setExportMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, exportMenuOpen]);

  const applyPreset = (p) => {
    setPreset(p);
    if (p === 'CUSTOM') return;
    const r = getIstPreset(p);
    setStartDate(r.start);
    setEndDate(r.end);
  };

  // Normalize category matching (trim & case-insensitive)
  const normalizedCategory = useMemo(() => {
    const trimmed = category.trim();
    if (!trimmed) return '';
    const matched = categoriesList.find((c) => c.trim().toLowerCase() === trimmed.toLowerCase());
    return matched || trimmed;
  }, [category, categoriesList]);

  // Duplicate warning (same date, category, amount)
  const duplicateWarning = useMemo(() => {
    if (!panelOpen || !normalizedCategory || !amount) return false;
    const numAmt = parseFloat(amount);
    if (!Number.isFinite(numAmt)) return false;
    return expenses.some((ex) => {
      const exDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(ex.date));
      return (
        exDate === expDate &&
        (ex.category || '').trim().toLowerCase() === normalizedCategory.toLowerCase() &&
        Math.abs(Number(ex.amount) - numAmt) < 0.01
      );
    });
  }, [panelOpen, normalizedCategory, amount, expDate, expenses]);

  const handleSaveExpense = async (e, addAnother = false) => {
    if (e) e.preventDefault();
    if (saving) return;

    const errs = {};
    const numAmt = parseFloat(amount);
    if (!normalizedCategory) errs.category = 'Category is required';
    if (!Number.isFinite(numAmt) || numAmt <= 0) errs.amount = 'Amount must be greater than 0';
    if (expDate > todayStr) errs.date = 'Future dates are not allowed';

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSaving(true);
    try {
      const res = await axios.post('/api/expenses', {
        category: normalizedCategory,
        description: description.trim(),
        amount: numAmt,
        mode,
        date: expDate
      }, {
        headers: { 'X-Idempotency-Key': generateIdempotencyKey('expense') }
      });
      toast.success('Expense added');
      const createdId = res.data?._id;
      await fetchExpenses();
      if (createdId) {
        setHighlightedId(createdId);
        setTimeout(() => setHighlightedId(null), 3000);
      }

      if (addAnother) {
        setAmount('');
        setDescription('');
        setFormErrors({});
        categoryInputRef.current?.focus();
      } else {
        setPanelOpen(false);
        setCategory('');
        setAmount('');
        setDescription('');
        setFormErrors({});
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to add expense');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'Delete Expense',
      message: 'Are you sure you want to delete this expense entry?',
      confirmText: 'Delete',
      type: 'danger'
    });
    if (!ok) return;
    try {
      await axios.delete(`/api/expenses/${id}`);
      toast.success('Expense deleted');
      fetchExpenses();
    } catch {
      toast.error('Error deleting expense');
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = expenses.filter((ex) => {
      if (catFilter !== 'ALL' && (ex.category || '').toLowerCase() !== catFilter.toLowerCase()) return false;
      if (modeFilter !== 'ALL' && ex.mode !== modeFilter) return false;
      if (q) {
        const match =
          (ex.category || '').toLowerCase().includes(q) ||
          (ex.description || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortCol === 'amount') {
        const diff = (a.amount || 0) - (b.amount || 0);
        return sortDir === 'asc' ? diff : -diff;
      }
      const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortDir === 'asc' ? diff : -diff;
    });
  }, [expenses, catFilter, modeFilter, search, sortCol, sortDir]);

  const summary = useMemo(() => {
    const byCat = {};
    const totals = filteredAndSorted.reduce(
      (acc, ex) => {
        const amt = Number(ex.amount || 0);
        acc.total += amt;
        if (ex.mode === 'Cash') acc.cash += amt;
        else if (ex.mode === 'UPI') acc.upi += amt;
        else if (ex.mode === 'Bank') acc.bank += amt;
        const c = ex.category || 'Other';
        byCat[c] = (byCat[c] || 0) + amt;
        return acc;
      },
      { total: 0, cash: 0, upi: 0, bank: 0 }
    );
    return { ...totals, byCategory: Object.entries(byCat).sort((a, b) => b[1] - a[1]) };
  }, [filteredAndSorted]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedExpenses = useMemo(() => {
    const s = (safePage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(s, s + PAGE_SIZE);
  }, [filteredAndSorted, safePage]);

  const toggleSort = (col) => {
    if (sortCol === col) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortCol(col);
      setSortDir('desc');
    }
  };

  const handleExport = async (type) => {
    setExportMenuOpen(false);
    if (filteredAndSorted.length === 0) {
      toast.warning('No expenses to export');
      return;
    }
    setExportingType(type);
    try {
      const { exportToExcel, exportToPdf } = await import('../utils/exportUtils');
      const shopName = shop?.shopName || 'Simple Billing';
      const columns = [
        {
          header: 'Date',
          key: 'date',
          type: 'date',
          width: 16,
          accessor: (e) => e.date,
          pdfValue: (e) => new Date(e.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
        },
        { header: 'Category', key: 'category', width: 20, accessor: (e) => e.category },
        { header: 'Description', key: 'description', width: 28, accessor: (e) => e.description || '—' },
        { header: 'Mode', key: 'mode', width: 12, accessor: (e) => e.mode },
        { header: 'Amount', key: 'amount', type: 'currency', width: 15, accessor: (e) => Number(e.amount || 0), pdfValue: (e) => formatInr(e.amount) }
      ];
      const totalsRow = { date: 'TOTAL', category: `${filteredAndSorted.length} entries`, description: '', mode: '', amount: summary.total, amount_pdf: formatInr(summary.total) };
      const metaLines = [`Period: ${startDate} to ${endDate} (IST)`, `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`];

      if (type === 'xlsx') {
        await exportToExcel({ filename: `expenses-${startDate}-to-${endDate}`, sheetName: 'Expenses', shopName, title: 'Expenses Report', metaLines, columns, rows: filteredAndSorted, totalsRow });
        toast.success('Exported expenses to Excel');
      } else {
        await exportToPdf({ filename: `expenses-${startDate}-to-${endDate}`, orientation: 'portrait', shopName, title: 'Expenses Report', metaLines, columns, rows: filteredAndSorted, totalsRow });
        toast.success('Exported expenses to PDF');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to export expenses');
    } finally {
      setExportingType('');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full p-3 gap-2.5 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <h1 className="text-[20px] font-semibold tracking-tight">Expenses</h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white dark:bg-[#131C31] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
            {[
              { id: 'TODAY', label: 'Today' },
              { id: 'YESTERDAY', label: 'Yesterday' },
              { id: 'THIS_WEEK', label: 'This Week' },
              { id: 'THIS_MONTH', label: 'This Month' },
              { id: 'CUSTOM', label: 'Custom' }
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-2.5 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
                  preset === p.id ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold' : 'text-[#5B6474] hover:text-[#18202F]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {preset === 'CUSTOM' && (
            <div className="flex items-center gap-1.5 text-[12px]">
              <input type="date" value={startDate} max={todayStr} onChange={(e) => setStartDate(e.target.value)} className="h-[34px] px-2 bg-white border border-[#E5E7EB] rounded-[6px]" />
              <span>to</span>
              <input type="date" value={endDate} min={startDate} max={todayStr} onChange={(e) => setEndDate(e.target.value)} className="h-[34px] px-2 bg-white border border-[#E5E7EB] rounded-[6px]" />
            </div>
          )}

          <div className="relative">
            <button type="button" disabled={!!exportingType || loading} onClick={() => setExportMenuOpen((p) => !p)} className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[13px] font-medium inline-flex items-center gap-1.5">
              <Download className="w-4 h-4 text-[#2454D6]" />
              <span>{exportingType ? 'Exporting...' : 'Export'}</span>
            </button>
            {exportMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
                <div className="dash-dropdown absolute right-0 mt-1.5 w-44 rounded-[8px] border border-[#E5E7EB] bg-white p-1 z-50 text-[13px] shadow-lg">
                  <button type="button" onClick={() => handleExport('xlsx')} className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] text-left font-medium">
                    <FileSpreadsheet className="w-4 h-4 text-[#0F7B4F]" />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button type="button" onClick={() => handleExport('pdf')} className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] text-left font-medium">
                    <FileText className="w-4 h-4 text-[#C42B2B]" />
                    <span>PDF</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setExpDate(todayStr);
              setFormErrors({});
              setPanelOpen(true);
            }}
            className="dash-btn-flat h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
        {[
          { label: 'Total', value: formatInr(summary.total) },
          { label: 'Cash', value: formatInr(summary.cash) },
          { label: 'UPI', value: formatInr(summary.upi) },
          { label: 'Bank', value: formatInr(summary.bank) }
        ].map((s) => (
          <div key={s.label} className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
            <div className="text-[11px] font-medium text-[#5B6474]">{s.label}</div>
            <div className="text-[15px] font-bold tabular-nums mt-0.5">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Compact Category Totals Strip */}
      {summary.byCategory.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar shrink-0">
          {summary.byCategory.map(([cat, amt]) => (
            <span key={cat} className="shrink-0 px-2.5 py-1 rounded-[6px] bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-medium tabular-nums">
              {cat}: <strong>{formatInr(amt)}</strong>
            </span>
          ))}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <FilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search category or description..."
        activeFilters={[
          ...(catFilter !== 'ALL' ? [{ key: 'cat', label: `Category: ${catFilter}`, onRemove: () => setCatFilter('ALL') }] : []),
          ...(modeFilter !== 'ALL' ? [{ key: 'mode', label: `Mode: ${modeFilter}`, onRemove: () => setModeFilter('ALL') }] : [])
        ]}
        onClearAll={() => {
          setSearch('');
          setCatFilter('ALL');
          setModeFilter('ALL');
          setPage(1);
        }}
      >
        <select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setPage(1); }} className="h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] rounded-[6px] text-[12px]">
          <option value="ALL">All categories</option>
          {categoriesList.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={modeFilter} onChange={(e) => { setModeFilter(e.target.value); setPage(1); }} className="h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] rounded-[6px] text-[12px]">
          <option value="ALL">All modes</option>
          <option value="Cash">Cash</option>
          <option value="UPI">UPI</option>
          <option value="Bank">Bank</option>
        </select>
      </FilterBar>

      {fetchError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3.5 py-2 flex items-center justify-between shrink-0">
          <span className="text-[13px] text-[#C42B2B] font-medium flex items-center gap-1.5"><AlertCircle className="w-4 h-4" />{fetchError}</span>
          <button type="button" onClick={fetchExpenses} className="h-[30px] px-3 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" />Retry</button>
        </div>
      )}

      {/* Table + Mobile Cards */}
      <div className="flex-1 min-h-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col overflow-hidden">
        <div className="hidden md:block flex-1 min-h-0 overflow-auto thin-scrollbar">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] text-[12px] font-semibold text-[#5B6474]">
              <tr>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1">
                    <span>Date</span><ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Payment mode</th>
                <th className="px-4 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort('amount')} className="inline-flex items-center gap-1 ml-auto">
                    <span>Amount</span><ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-24 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-40 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-14 bg-[#E5E7EB] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] rounded ml-auto" /></td>
                    <td className="px-4 py-3"><div className="h-6 w-8 bg-[#E5E7EB] rounded ml-auto" /></td>
                  </tr>
                ))
              ) : paginatedExpenses.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-12 text-center">
                    <TrendingDown className="w-8 h-8 mx-auto mb-2 text-[#5B6474]" />
                    <p className="text-[14px] font-semibold">No expenses for this period</p>
                    <button type="button" onClick={() => setPanelOpen(true)} className="mt-3 h-[34px] px-3.5 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" />Add Expense
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedExpenses.map((ex) => (
                  <tr key={ex._id} className={highlightedId === ex._id ? 'bg-[#EEF3FF]' : 'hover:bg-[#F7F8FA]'}>
                    <td className="px-4 py-2.5 text-[#5B6474] tabular-nums">{new Date(ex.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                    <td className="px-4 py-2.5 font-medium">{ex.category}</td>
                    <td className="px-4 py-2.5 text-[#5B6474]">{ex.description || '—'}</td>
                    <td className="px-4 py-2.5">{ex.mode}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr(ex.amount)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => handleDelete(ex._id)} className="p-1.5 text-[#C42B2B] hover:bg-[#FEF2F2] rounded-[6px]" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-[#E5E7EB]">
          {loading ? (
            <div className="p-4 text-center text-[13px] text-[#5B6474]">Loading...</div>
          ) : paginatedExpenses.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[13px] text-[#5B6474]">No expenses found</p>
              <button type="button" onClick={() => setPanelOpen(true)} className="mt-2 h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold">Add Expense</button>
            </div>
          ) : (
            paginatedExpenses.map((ex) => (
              <div key={ex._id} className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[13px] truncate">{ex.category}</div>
                  <div className="text-[11px] text-[#5B6474] truncate">{new Date(ex.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} • {ex.mode}{ex.description ? ` • ${ex.description}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-[13px] tabular-nums">{formatInr(ex.amount)}</span>
                  <button type="button" onClick={() => handleDelete(ex._id)} className="p-2 text-[#C42B2B]"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))
          )}
        </div>

        {!loading && filteredAndSorted.length > 0 && (
          <div className="px-3.5 py-2 border-t border-[#E5E7EB] bg-[#F7F8FA] flex items-center justify-between text-[12px] text-[#5B6474] shrink-0">
            <span className="tabular-nums">Total: <strong className="text-[#18202F]">{formatInr(summary.total)}</strong> ({filteredAndSorted.length})</span>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-[30px] px-2 rounded-[6px] border border-[#E5E7EB] bg-white disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" /></button>
              <span className="tabular-nums">{safePage} / {totalPages}</span>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-[30px] px-2 rounded-[6px] border border-[#E5E7EB] bg-white disabled:opacity-40"><ChevronRight className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        )}
      </div>

      {/* Add Expense Side Panel */}
      <AppDialog
        isOpen={panelOpen}
        onClose={() => !saving && setPanelOpen(false)}
        size="md"
        title="Add Expense"
        isDirty={Boolean(category.trim() || amount || description.trim()) && !saving}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              disabled={saving}
              className="h-[38px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={(e) => handleSaveExpense(e, true)}
              disabled={saving}
              className="h-[38px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-semibold"
            >
              Save &amp; add another
            </button>
            <button
              type="submit"
              form="add-expense-form"
              disabled={saving}
              className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        }
      >
        <form id="add-expense-form" onSubmit={(e) => handleSaveExpense(e, false)} noValidate className="space-y-3">
          {expDate !== todayStr && (
            <div className="p-2 rounded-[6px] bg-[#EEF3FF] border border-[#C7D7FE] text-[#2454D6] text-[12px] font-medium">
              Logging expense for {expDate} (not today)
            </div>
          )}

          {duplicateWarning && (
            <div className="p-2 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>An expense with the same date, category, and amount already exists.</span>
            </div>
          )}

          <div>
            <label className="block text-[12px] font-semibold mb-1">Date *</label>
            <input type="date" max={todayStr} value={expDate} onChange={(e) => { setExpDate(e.target.value); setFormErrors((p) => ({ ...p, date: '' })); }} className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[13px]" />
            {formErrors.date && <p className="text-[11px] text-[#C42B2B] mt-1">{formErrors.date}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Category *</label>
            <input ref={categoryInputRef} type="text" list="expense-cats" value={category} onChange={(e) => { setCategory(e.target.value); setFormErrors((p) => ({ ...p, category: '' })); }} placeholder="e.g. Tea, Electricity, Transport" className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[13px]" />
            <datalist id="expense-cats">
              {categoriesList.map((c, idx) => <option key={idx} value={c} />)}
            </datalist>
            {formErrors.category && <p className="text-[11px] text-[#C42B2B] mt-1">{formErrors.category}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Amount (₹) *</label>
            <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => { setAmount(e.target.value); setFormErrors((p) => ({ ...p, amount: '' })); }} placeholder="0.00" className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[14px] font-semibold tabular-nums" />
            {formErrors.amount && <p className="text-[11px] text-[#C42B2B] mt-1">{formErrors.amount}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Payment Mode</label>
            <div className="grid grid-cols-3 gap-2">
              {['Cash', 'UPI', 'Bank'].map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`h-[36px] rounded-[6px] border text-[12px] font-semibold transition ${mode === m ? 'bg-[#2454D6] border-[#2454D6] text-white' : 'bg-white dark:bg-[#0F1626] border-[#E5E7EB] dark:border-[#25324D]'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Description</label>
            <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional notes..." className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[13px]" />
          </div>
        </form>
      </AppDialog>
    </div>
  );
}
