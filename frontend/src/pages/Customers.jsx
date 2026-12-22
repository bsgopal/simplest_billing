import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import {
  Plus,
  Search,
  Share2,
  X,
  CreditCard,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Download,
  FileSpreadsheet,
  FileText,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Users
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import TableWorkspace, { NoMatchingRecords } from '../components/TableWorkspace';
import FilterBar from '../components/FilterBar';

const PAGE_SIZE = 25;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function isWalkInCustomer(cust) {
  if (!cust) return false;
  return cust.name?.trim().toLowerCase() === 'walk-in customer';
}

function isValidPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return INDIAN_MOBILE_REGEX.test(digits);
}

export default function Customers() {
  const { shop } = useAuth();
  const { toast } = useToast();

  const [allCustomers, setAllCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Filters, Sorting & Pagination
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all'); // 'all' | 'dues' | 'overlimit'
  const [sortBy, setSortBy] = useState('balance'); // 'balance' | 'name'
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);

  // Reset filters on shop or user change / logout
  useEffect(() => {
    setSearch('');
    setTab('all');
    setCurrentPage(1);
  }, [shop?._id]);

  // Add/Edit customer modal
  const [customerModal, setCustomerModal] = useState(false);
  const [editingCust, setEditingCust] = useState(null);
  const [initialCustFormJson, setInitialCustFormJson] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    creditLimit: '',
    openingBalance: ''
  });
  const [formErrors, setFormErrors] = useState({});
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Ledger side panel
  const [ledgerCustomer, setLedgerCustomer] = useState(null);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerStart, setLedgerStart] = useState('');
  const [ledgerEnd, setLedgerEnd] = useState('');

  // Receive payment modal
  const [payModalCustomer, setPayModalCustomer] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('Cash');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);

  // Export
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState('');

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const res = await axios.get('/api/customers');
      setAllCustomers(res.data?.customers || []);
    } catch (err) {
      console.error('Error fetching customers:', err);
      setFetchError(err?.response?.data?.message || 'Failed to load customer directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleOpenLedger = useCallback(async (cust) => {
    setLedgerCustomer(cust);
    setLedgerStart('');
    setLedgerEnd('');
    setLedgerLoading(true);
    try {
      const res = await axios.get(`/api/customers/${cust._id}/ledger`);
      setLedgerEntries(res.data?.ledger || []);
      if (res.data?.customer) {
        setLedgerCustomer(res.data.customer);
      }
    } catch (err) {
      toast.error('Error fetching ledger');
    } finally {
      setLedgerLoading(false);
    }
  }, [toast]);

  const handleCloseCustomerModal = useCallback(() => {
    if (!customerModal) return;
    if (JSON.stringify(formData) !== initialCustFormJson) {
      if (!window.confirm('Discard unsaved customer changes?')) return;
    }
    setCustomerModal(false);
  }, [customerModal, formData, initialCustFormJson]);

  // Esc closes modals / side panel
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (payModalCustomer) setPayModalCustomer(null);
        else if (customerModal) handleCloseCustomerModal();
        else if (ledgerCustomer) setLedgerCustomer(null);
        else if (exportMenuOpen) setExportMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payModalCustomer, customerModal, handleCloseCustomerModal, ledgerCustomer, exportMenuOpen]);

  // Summary across ALL customers
  const summary = useMemo(() => {
    return allCustomers.reduce(
      (acc, c) => {
        const bal = Number(c.balanceDue || 0);
        acc.totalCustomers += 1;
        acc.totalUdhar += bal;
        if (bal > 0) acc.withDues += 1;
        if (c.creditLimit > 0 && bal > c.creditLimit) acc.overLimit += 1;
        return acc;
      },
      { totalCustomers: 0, withDues: 0, overLimit: 0, totalUdhar: 0 }
    );
  }, [allCustomers]);

  // Filtered & sorted across FULL list
  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allCustomers.filter((c) => {
      if (tab === 'dues' && !(c.balanceDue > 0)) return false;
      if (tab === 'overlimit' && !(c.creditLimit > 0 && c.balanceDue > c.creditLimit)) return false;
      if (q) {
        const mName = (c.name || '').toLowerCase().includes(q);
        const mPhone = (c.phone || '').toLowerCase().includes(q);
        if (!mName && !mPhone) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') {
        const cmp = (a.name || '').localeCompare(b.name || '');
        return sortOrder === 'asc' ? cmp : -cmp;
      }
      const diff = (a.balanceDue || 0) - (b.balanceDue || 0);
      if (diff !== 0) return sortOrder === 'asc' ? diff : -diff;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [allCustomers, tab, search, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCustomers = useMemo(() => {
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

  // Duplicate check warning
  const duplicateWarning = useMemo(() => {
    if (!customerModal) return '';
    const cleanName = formData.name.trim().toLowerCase();
    const cleanPhone = formData.phone.replace(/\D/g, '');
    const dup = allCustomers.find((c) => {
      if (editingCust && c._id === editingCust._id) return false;
      if (cleanPhone && c.phone && c.phone.replace(/\D/g, '') === cleanPhone) return true;
      if (cleanName && (c.name || '').trim().toLowerCase() === cleanName) return true;
      return false;
    });
    if (!dup) return '';
    return `Possible duplicate: ${dup.name}${dup.phone ? ` (${dup.phone})` : ''}`;
  }, [customerModal, formData.name, formData.phone, allCustomers, editingCust]);

  const openAddModal = () => {
    const next = { name: '', phone: '', address: '', creditLimit: '', openingBalance: '' };
    setEditingCust(null);
    setFormData(next);
    setInitialCustFormJson(JSON.stringify(next));
    setFormErrors({});
    setCustomerModal(true);
  };

  const openEditModal = (cust) => {
    if (isWalkInCustomer(cust)) return;
    const next = {
      name: cust.name || '',
      phone: cust.phone || '',
      address: cust.address || '',
      creditLimit: cust.creditLimit || '',
      openingBalance: cust.openingBalance || ''
    };
    setEditingCust(cust);
    setFormData(next);
    setInitialCustFormJson(JSON.stringify(next));
    setFormErrors({});
    setCustomerModal(true);
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (savingCustomer) return;

    const errs = {};
    if (!formData.name.trim()) {
      errs.name = 'Customer name is required';
    }
    const phoneDigits = formData.phone.trim().replace(/\D/g, '');
    if (formData.phone.trim() && !INDIAN_MOBILE_REGEX.test(phoneDigits)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number';
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSavingCustomer(true);
    try {
      await axios.post('/api/customers', {
        id: editingCust?._id,
        name: formData.name.trim(),
        phone: phoneDigits || '',
        address: formData.address.trim(),
        creditLimit: parseFloat(formData.creditLimit) || 0,
        openingBalance: parseFloat(formData.openingBalance) || 0
      });
      setCustomerModal(false);
      await fetchCustomers();
      toast.success(editingCust ? 'Customer updated!' : 'Customer added!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error saving customer');
    } finally {
      setSavingCustomer(false);
    }
  };

  const parsedPayAmount = parseFloat(payAmount);
  const payAmountValid = Number.isFinite(parsedPayAmount) && parsedPayAmount > 0;
  const previewNewBalance = payModalCustomer
    ? Math.max(0, Number(payModalCustomer.balanceDue || 0) - (payAmountValid ? parsedPayAmount : 0))
    : 0;

  const handleReceivePayment = async (e) => {
    e.preventDefault();
    if (paying || !payAmountValid || !payModalCustomer) return;

    setPaying(true);
    try {
      const res = await axios.post(`/api/customers/${payModalCustomer._id}/receive-payment`, {
        amount: parsedPayAmount,
        mode: payMode,
        note: payNote.trim()
      });
      toast.success(`Payment of ${formatInr(parsedPayAmount)} recorded!`);
      const updatedBal = res.data?.balanceDue ?? previewNewBalance;
      const paidId = payModalCustomer._id;

      setPayModalCustomer(null);
      setPayAmount('');
      setPayNote('');
      await fetchCustomers();

      if (ledgerCustomer && ledgerCustomer._id === paidId) {
        await handleOpenLedger({ ...ledgerCustomer, balanceDue: updatedBal });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error recording payment');
    } finally {
      setPaying(false);
    }
  };

  const handleWhatsAppReminder = async (cust) => {
    if (!(cust.balanceDue > 0) || !isValidPhone(cust.phone)) return;
    try {
      const res = await axios.get(`/api/customers/${cust._id}/reminder-message`);
      if (res.data?.whatsappUrl) {
        window.open(res.data.whatsappUrl, '_blank', 'noopener,noreferrer');
      } else {
        toast.info(res.data?.message || 'No valid phone number');
      }
    } catch (err) {
      toast.error('Error generating reminder');
    }
  };

  // Filtered ledger entries + Opening / Closing balance for selected dates
  const ledgerSummary = useMemo(() => {
    const startTs = ledgerStart ? new Date(`${ledgerStart}T00:00:00.000+05:30`).getTime() : null;
    const endTs = ledgerEnd ? new Date(`${ledgerEnd}T23:59:59.999+05:30`).getTime() : null;

    let openingBal = 0;
    const filtered = [];

    for (const entry of ledgerEntries) {
      const ts = new Date(entry.date).getTime();
      if (startTs && ts < startTs) {
        openingBal = Number(entry.balance || 0);
        continue;
      }
      if (endTs && ts > endTs) {
        continue;
      }
      filtered.push(entry);
    }

    const closingBal =
      filtered.length > 0
        ? Number(filtered[filtered.length - 1].balance || 0)
        : startTs
        ? openingBal
        : Number(ledgerCustomer?.balanceDue || 0);

    return { entries: filtered, openingBal, closingBal };
  }, [ledgerEntries, ledgerStart, ledgerEnd, ledgerCustomer]);

  const handleExportList = async (type) => {
    setExportMenuOpen(false);
    if (filteredAndSorted.length === 0) {
      toast.warning('No customers to export');
      return;
    }
    setExportingType(type);
    try {
      const { exportToExcel, exportToPdf } = await import('../utils/exportUtils');
      const shopName = shop?.shopName || 'Simple Billing';
      const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const metaLines = [
        `Filter: ${tab === 'dues' ? 'With dues' : 'All'} | Search: ${search.trim() || 'None'}`,
        `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Customers: ${filteredAndSorted.length}`
      ];
      const columns = [
        { header: 'Customer Name', key: 'name', width: 26, accessor: (c) => c.name },
        { header: 'Phone', key: 'phone', width: 16, accessor: (c) => c.phone || '—' },
        {
          header: 'Balance Due',
          key: 'balance',
          type: 'currency',
          width: 16,
          accessor: (c) => Number(c.balanceDue || 0),
          pdfValue: (c) => formatInr(c.balanceDue)
        },
        {
          header: 'Credit Limit',
          key: 'limit',
          width: 16,
          accessor: (c) => (c.creditLimit > 0 ? Number(c.creditLimit) : 'No limit'),
          pdfValue: (c) => (c.creditLimit > 0 ? formatInr(c.creditLimit) : 'No limit')
        }
      ];
      const totalDue = filteredAndSorted.reduce((s, c) => s + Number(c.balanceDue || 0), 0);
      const totalsRow = {
        name: 'TOTAL',
        phone: `${filteredAndSorted.length} customers`,
        balance: totalDue,
        balance_pdf: formatInr(totalDue),
        limit: ''
      };

      if (type === 'xlsx') {
        await exportToExcel({
          filename: `customers-${todayStr}`,
          sheetName: 'Customers',
          shopName,
          title: 'Customers & Udhar List',
          metaLines,
          columns,
          rows: filteredAndSorted,
          totalsRow
        });
        toast.success('Exported customers to Excel');
      } else {
        await exportToPdf({
          filename: `customers-${todayStr}`,
          orientation: 'portrait',
          shopName,
          title: 'Customers & Udhar List',
          metaLines,
          columns,
          rows: filteredAndSorted,
          totalsRow
        });
        toast.success('Exported customers to PDF');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to export customers');
    } finally {
      setExportingType('');
    }
  };

  const handleExportStatementPdf = async () => {
    if (!ledgerCustomer) return;
    setExportingType('statement');
    try {
      const { exportToPdf } = await import('../utils/exportUtils');
      const shopName = shop?.shopName || 'Simple Billing';
      const rangeLabel = ledgerStart || ledgerEnd ? `${ledgerStart || 'Start'} to ${ledgerEnd || 'Today'}` : 'All dates';
      await exportToPdf({
        filename: `statement-${(ledgerCustomer.name || 'customer').replace(/\s+/g, '-').toLowerCase()}`,
        orientation: 'portrait',
        shopName,
        title: `Customer Statement — ${ledgerCustomer.name}`,
        metaLines: [
          `Phone: ${ledgerCustomer.phone || '—'} | Period: ${rangeLabel}`,
          `Opening Balance: ${formatInr(ledgerSummary.openingBal)} | Closing Balance: ${formatInr(ledgerSummary.closingBal)}`
        ],
        columns: [
          {
            header: 'Date',
            key: 'date',
            width: 26,
            accessor: (e) => new Date(e.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
          },
          { header: 'Particulars', key: 'particulars', width: 55, accessor: (e) => e.particulars },
          {
            header: 'Debit (+)',
            key: 'debit',
            type: 'currency',
            width: 26,
            accessor: (e) => (e.debit > 0 ? formatInr(e.debit) : '—')
          },
          {
            header: 'Credit (-)',
            key: 'credit',
            type: 'currency',
            width: 26,
            accessor: (e) => (e.credit > 0 ? formatInr(e.credit) : '—')
          },
          {
            header: 'Balance',
            key: 'balance',
            type: 'currency',
            width: 28,
            accessor: (e) => formatInr(e.balance)
          }
        ],
        rows: ledgerSummary.entries
      });
      toast.success('Statement PDF downloaded');
    } catch (err) {
      toast.error(err?.message || 'Failed to export statement');
    } finally {
      setExportingType('');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full p-3 gap-3 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <h1 className="text-[20px] font-semibold tracking-tight text-[#18202F] dark:text-[#F1F5F9]">
          Customers
        </h1>

        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              disabled={!!exportingType || loading}
              onClick={() => setExportMenuOpen((p) => !p)}
              className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#2454D6]" />
              <span>{exportingType === 'xlsx' || exportingType === 'pdf' ? 'Exporting...' : 'Export'}</span>
            </button>
            {exportMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
                <div className="dash-dropdown absolute right-0 mt-1.5 w-44 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1 z-50 text-[13px] shadow-lg">
                  <button
                    type="button"
                    onClick={() => handleExportList('xlsx')}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-left font-medium"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#0F7B4F]" />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportList('pdf')}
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
            onClick={openAddModal}
            className="dash-btn-flat h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Add customer</span>
          </button>
        </div>
      </div>

      {/* Compact Summary Strip (All customers) */}
      <div className="grid grid-cols-3 gap-2 shrink-0">
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Total udhar</div>
          <div className={`text-[15px] font-bold tabular-nums mt-0.5 ${summary.totalUdhar > 0 ? 'text-[#C42B2B] dark:text-[#F87171]' : ''}`}>
            {formatInr(summary.totalUdhar)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Customers with dues</div>
          <div className="text-[15px] font-bold tabular-nums mt-0.5">{summary.withDues.toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
          <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">Total customers</div>
          <div className="text-[15px] font-bold tabular-nums mt-0.5">{summary.totalCustomers.toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Toolbar */}
      <FilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search customers by name or phone..."
        activeFilters={[
          ...(tab !== 'all'
            ? [{ key: 'tab', label: tab === 'dues' ? 'With dues' : 'Over limit', onRemove: () => setTab('all') }]
            : [])
        ]}
        onClearAll={() => {
          setSearch('');
          setTab('all');
          setCurrentPage(1);
        }}
      >
        <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
          <button
            type="button"
            onClick={() => {
              setTab('all');
              setCurrentPage(1);
            }}
            className={`px-3 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
              tab === 'all'
                ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                : 'text-[#5B6474] hover:text-[#18202F]'
            }`}
          >
            All ({summary.totalCustomers})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('dues');
              setCurrentPage(1);
            }}
            className={`px-3 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
              tab === 'dues'
                ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                : 'text-[#5B6474] hover:text-[#18202F]'
            }`}
          >
            With dues ({summary.withDues})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('overlimit');
              setCurrentPage(1);
            }}
            className={`px-3 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
              tab === 'overlimit'
                ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                : 'text-[#5B6474] hover:text-[#18202F]'
            }`}
          >
            Over limit ({summary.overLimit})
          </button>
        </div>
      </FilterBar>

      {/* Error Banner */}
      {fetchError && (
        <div className="bg-[#FEF2F2] dark:bg-red-950/30 border border-[#FECACA] rounded-[8px] px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[#C42B2B] text-[13px] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={fetchCustomers}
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
                    className="inline-flex items-center gap-1 hover:text-[#18202F] dark:hover:text-white"
                  >
                    <span>Customer name</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Phone</th>
                <th className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('balance')}
                    className="inline-flex items-center gap-1 hover:text-[#18202F] dark:hover:text-white ml-auto"
                  >
                    <span>Balance due</span>
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-2.5 text-right">Credit limit</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
              {loading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-4 py-3"><div className="h-3.5 w-36 bg-[#E5E7EB] dark:bg-[#25324D] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-24 bg-[#E5E7EB] dark:bg-[#25324D] rounded" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] dark:bg-[#25324D] rounded ml-auto" /></td>
                    <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] dark:bg-[#25324D] rounded ml-auto" /></td>
                    <td className="px-4 py-3"><div className="h-7 w-28 bg-[#E5E7EB] dark:bg-[#25324D] rounded ml-auto" /></td>
                  </tr>
                ))
              ) : paginatedCustomers.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-14 text-center">
                    <Users className="w-9 h-9 mx-auto mb-2 text-[#5B6474] stroke-[1.5]" />
                    <p className="text-[14px] font-semibold">
                      {allCustomers.length === 0 ? 'No customers yet' : 'No matching customers'}
                    </p>
                    <p className="text-[12px] text-[#5B6474] mt-1 mb-4">
                      {allCustomers.length === 0
                        ? 'Add your first customer to track udhar and payments.'
                        : 'Try clearing your search or switching tabs.'}
                    </p>
                    {allCustomers.length === 0 ? (
                      <button
                        type="button"
                        onClick={openAddModal}
                        className="h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add customer</span>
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
                        Clear search
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedCustomers.map((c) => {
                  const hasDue = (c.balanceDue || 0) > 0;
                  const exceeded = c.creditLimit > 0 && c.balanceDue > c.creditLimit;
                  const walkIn = isWalkInCustomer(c);
                  return (
                    <tr
                      key={c._id}
                      onClick={() => handleOpenLedger(c)}
                      className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742] cursor-pointer transition"
                    >
                      <td className="px-4 py-2.5 font-medium">
                        <div className="flex items-center gap-2">
                          <span>{c.name}</span>
                          {exceeded && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#C42B2B] text-[10px] font-semibold">
                              <AlertTriangle className="w-3 h-3" />
                              Over limit
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                        {c.phone || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {hasDue ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#C42B2B] dark:text-[#F87171]">
                            <span>Due:</span>
                            <span>{formatInr(c.balanceDue)}</span>
                          </span>
                        ) : (
                          <span className="text-[#0F7B4F] dark:text-[#34D399] font-medium">
                            {formatInr(0)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                        {c.creditLimit > 0 ? formatInr(c.creditLimit) : 'No limit'}
                      </td>
                      <td
                        className="px-4 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {hasDue && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModalCustomer(c);
                                setPayAmount(String(c.balanceDue));
                                setPayNote('');
                              }}
                              className="h-[30px] px-2.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[12px] font-semibold"
                            >
                              Receive
                            </button>
                          )}
                          {hasDue && isValidPhone(c.phone) && (
                            <button
                              type="button"
                              onClick={() => handleWhatsAppReminder(c)}
                              title="Send WhatsApp reminder"
                              aria-label="Send WhatsApp reminder"
                              className="h-[30px] w-[30px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#ECFDF5] text-[#0F7B4F] inline-flex items-center justify-center"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {!walkIn && (
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              title="Edit customer"
                              aria-label="Edit customer"
                              className="h-[30px] w-[30px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[#5B6474] inline-flex items-center justify-center"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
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
                <div className="h-4 w-36 bg-[#E5E7EB] rounded" />
                <div className="h-3.5 w-24 bg-[#E5E7EB] rounded" />
              </div>
            ))
          ) : paginatedCustomers.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <p className="text-[14px] font-semibold">
                {allCustomers.length === 0 ? 'No customers yet' : 'No matching customers'}
              </p>
            </div>
          ) : (
            paginatedCustomers.map((c) => {
              const hasDue = (c.balanceDue || 0) > 0;
              return (
                <div
                  key={c._id}
                  onClick={() => handleOpenLedger(c)}
                  className="p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[14px] truncate">{c.name}</div>
                    <div className="text-[12px] text-[#5B6474] tabular-nums">{c.phone || 'No phone'}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-[14px] font-bold tabular-nums ${hasDue ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>
                      {hasDue ? `Due: ${formatInr(c.balanceDue)}` : formatInr(0)}
                    </div>
                    <div className="text-[11px] text-[#5B6474]">
                      {c.creditLimit > 0 ? `Limit ${formatInr(c.creditLimit)}` : 'No limit'}
                    </div>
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

      {/* Ledger Side Panel (Full-screen on mobile) */}
      {ledgerCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/45" onClick={() => setLedgerCustomer(null)} />
          <div className="relative z-10 w-full md:max-w-lg h-[100dvh] bg-white dark:bg-[#131C31] border-l border-[#E5E7EB] dark:border-[#25324D] flex flex-col shadow-2xl">
            <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold truncate">{ledgerCustomer.name}</h2>
                <p className="text-[12px] text-[#5B6474] tabular-nums">
                  Current Due: <strong className={ledgerCustomer.balanceDue > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}>{formatInr(ledgerCustomer.balanceDue)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setLedgerCustomer(null)} className="p-2 rounded-[6px] text-[#5B6474] hover:text-[#18202F]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Date Filter + Opening/Closing Balance */}
            <div className="p-3 border-b border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#0F1626] space-y-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <input
                  type="date"
                  value={ledgerStart}
                  max={ledgerEnd || undefined}
                  onChange={(e) => setLedgerStart(e.target.value)}
                  className="h-[34px] px-2 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px]"
                />
                <span className="text-[#5B6474]">to</span>
                <input
                  type="date"
                  value={ledgerEnd}
                  min={ledgerStart || undefined}
                  onChange={(e) => setLedgerEnd(e.target.value)}
                  className="h-[34px] px-2 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px]"
                />
                {(ledgerStart || ledgerEnd) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerStart('');
                      setLedgerEnd('');
                    }}
                    className="text-[12px] text-[#2454D6] hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex justify-between text-[12px] font-medium tabular-nums">
                <span>Opening: <strong>{formatInr(ledgerSummary.openingBal)}</strong></span>
                <span>Closing: <strong>{formatInr(ledgerSummary.closingBal)}</strong></span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar p-3">
              {ledgerLoading ? (
                <div className="space-y-2 animate-pulse">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-9 bg-[#F3F4F6] rounded" />
                  ))}
                </div>
              ) : ledgerSummary.entries.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#5B6474]">
                  No ledger entries for the selected dates.
                </div>
              ) : (
                <table className="w-full text-[12px] text-left">
                  <thead className="border-b border-[#E5E7EB] text-[#5B6474] font-semibold">
                    <tr>
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2">Particulars</th>
                      <th className="py-2 pr-2 text-right">Debit</th>
                      <th className="py-2 pr-2 text-right">Credit</th>
                      <th className="py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                    {ledgerSummary.entries.map((entry, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-2 text-[#5B6474] tabular-nums whitespace-nowrap">
                          {new Date(entry.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                        </td>
                        <td className="py-2 pr-2 font-medium">{entry.particulars}</td>
                        <td className="py-2 pr-2 text-right text-[#C42B2B] tabular-nums">
                          {entry.debit > 0 ? formatInr(entry.debit) : '—'}
                        </td>
                        <td className="py-2 pr-2 text-right text-[#0F7B4F] tabular-nums">
                          {entry.credit > 0 ? formatInr(entry.credit) : '—'}
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">
                          {formatInr(entry.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-3 border-t border-[#E5E7EB] dark:border-[#25324D] flex flex-wrap items-center gap-2 shrink-0">
              {ledgerCustomer.balanceDue > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPayModalCustomer(ledgerCustomer);
                    setPayAmount(String(ledgerCustomer.balanceDue));
                    setPayNote('');
                  }}
                  className="flex-1 h-[40px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Receive payment</span>
                </button>
              )}
              {ledgerCustomer.balanceDue > 0 && isValidPhone(ledgerCustomer.phone) && (
                <button
                  type="button"
                  onClick={() => handleWhatsAppReminder(ledgerCustomer)}
                  className="h-[40px] px-3 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] text-[#0F7B4F] text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportStatementPdf}
                disabled={exportingType === 'statement'}
                className="h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] bg-white dark:bg-[#131C31] text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4 text-[#C42B2B]" />
                <span>{exportingType === 'statement' ? 'Exporting...' : 'Statement PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receive Payment Modal */}
      {payModalCustomer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleReceivePayment} className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#25324D] space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <h3 className="text-[15px] font-semibold">Receive payment — {payModalCustomer.name}</h3>
              <button type="button" onClick={() => setPayModalCustomer(null)} className="text-[#5B6474]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[12px] flex justify-between p-2.5 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D]">
              <span className="text-[#5B6474]">Current due</span>
              <span className="font-bold text-[#C42B2B] tabular-nums">{formatInr(payModalCustomer.balanceDue)}</span>
            </div>

            <div>
              <label className="text-[12px] font-semibold block mb-1">Amount received (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[14px] font-semibold tabular-nums focus:outline-none focus:border-[#2454D6]"
                autoFocus
              />
            </div>

            <div>
              <label className="text-[12px] font-semibold block mb-1">Payment mode</label>
              <div className="grid grid-cols-3 gap-2">
                {['Cash', 'UPI', 'Card'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMode(m)}
                    className={`h-[34px] rounded-[6px] border text-[12px] font-semibold transition ${
                      payMode === m
                        ? 'bg-[#2454D6] border-[#2454D6] text-white'
                        : 'bg-white dark:bg-[#131C31] border-[#E5E7EB] dark:border-[#25324D]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[12px] font-semibold block mb-1">Note</label>
              <input
                type="text"
                placeholder="Optional note..."
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="w-full h-[36px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
              />
            </div>

            <div className="text-[12px] flex justify-between p-2.5 rounded-[6px] bg-[#ECFDF5] dark:bg-emerald-950/30 border border-[#A7F3D0] text-[#0F7B4F]">
              <span>New balance preview</span>
              <span className="font-bold tabular-nums">{formatInr(previewNewBalance)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPayModalCustomer(null)}
                className="h-[38px] rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paying || !payAmountValid}
                className="h-[38px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
              >
                {paying ? 'Saving...' : 'Save payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {customerModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleSaveCustomer} noValidate className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-md w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#25324D] space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <h3 className="text-[15px] font-semibold">{editingCust ? 'Edit customer' : 'Add customer'}</h3>
              <button type="button" onClick={handleCloseCustomerModal} className="text-[#5B6474]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {duplicateWarning && (
              <div className="p-2.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{duplicateWarning}</span>
              </div>
            )}

            <div>
              <label className="text-[12px] font-semibold block mb-1">Customer name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => {
                  setFormData({ ...formData, name: e.target.value });
                  setFormErrors((prev) => ({ ...prev, name: '' }));
                }}
                className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
                autoFocus
              />
              {formErrors.name && <p className="text-[11px] text-[#C42B2B] mt-1">{formErrors.name}</p>}
            </div>

            <div>
              <label className="text-[12px] font-semibold block mb-1">Phone (10-digit mobile)</label>
              <input
                type="tel"
                maxLength={10}
                value={formData.phone}
                onChange={(e) => {
                  setFormData({ ...formData, phone: e.target.value });
                  setFormErrors((prev) => ({ ...prev, phone: '' }));
                }}
                className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] tabular-nums"
              />
              {formErrors.phone && <p className="text-[11px] text-[#C42B2B] mt-1">{formErrors.phone}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] font-semibold block mb-1">Credit limit (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="0 = No limit"
                  value={formData.creditLimit}
                  onChange={(e) => setFormData({ ...formData, creditLimit: e.target.value })}
                  className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] tabular-nums"
                />
                <p className="text-[11px] text-[#5B6474] mt-0.5">0 means no credit limit</p>
              </div>
              {!editingCust && (
                <div>
                  <label className="text-[12px] font-semibold block mb-1">Opening due (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={formData.openingBalance}
                    onChange={(e) => setFormData({ ...formData, openingBalance: e.target.value })}
                    className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] tabular-nums"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="text-[12px] font-semibold block mb-1">Address</label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full h-[38px] px-3 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCloseCustomerModal}
                className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCustomer}
                className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
              >
                {savingCustomer ? 'Saving...' : 'Save customer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
