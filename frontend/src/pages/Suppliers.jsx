import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Truck, Plus, Phone, Building2, X, Check, ArrowDownLeft, RefreshCw, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import TableWorkspace, { NoMatchingRecords } from '../components/TableWorkspace';
import FilterBar from '../components/FilterBar';

const PAGE_SIZE = 25;

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export default function Suppliers() {
  const { shop } = useAuth();
  const { toast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [withPayableOnly, setWithPayableOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    companyName: '',
    gstin: '',
    address: '',
    openingBalance: 0
  });

  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('CASH');
  const [payNotes, setPayNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSearch('');
    setWithPayableOnly(false);
    setPage(1);
  }, [shop?._id]);

  const fetchSuppliers = async () => {
    try {
      setLoading(true);
      setFetchError('');
      const res = await axios.get('/api/suppliers');
      setSuppliers(res.data?.suppliers || res.data || []);
    } catch (err) {
      setFetchError(err?.response?.data?.message || 'Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await axios.post('/api/suppliers', formData);
      setShowAddModal(false);
      setFormData({ name: '', phone: '', companyName: '', gstin: '', address: '', openingBalance: 0 });
      toast.success('Supplier saved successfully!');
      fetchSuppliers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save supplier');
    } finally {
      setSaving(false);
    }
  };

  const handlePaySupplier = async (e) => {
    e.preventDefault();
    if (saving || !payAmount || Number(payAmount) <= 0) return;
    setSaving(true);
    try {
      await axios.post(`/api/suppliers/${selectedSupplier._id}/payment`, {
        amount: Number(payAmount),
        paymentMode: payMode,
        notes: payNotes
      });
      toast.success(`Payment of ${formatInr(payAmount)} recorded!`);
      setShowPayModal(false);
      setPayAmount('');
      setPayNotes('');
      setSelectedSupplier(null);
      fetchSuppliers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      const bal = Number(s.currentBalance ?? s.balanceDue ?? 0);
      if (withPayableOnly && bal <= 0) return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.companyName || '').toLowerCase().includes(q) ||
        (s.phone || '').includes(q)
      );
    });
  }, [suppliers, search, withPayableOnly]);

  const totalPayableOverall = useMemo(
    () => suppliers.reduce((acc, s) => acc + Number(s.currentBalance ?? s.balanceDue ?? 0), 0),
    [suppliers]
  );
  const filteredPayable = useMemo(
    () => filtered.reduce((acc, s) => acc + Number(s.currentBalance ?? s.balanceDue ?? 0), 0),
    [filtered]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const activeFilters = [
    ...(withPayableOnly ? [{ key: 'payable', label: 'With payable', onRemove: () => setWithPayableOnly(false) }] : [])
  ];

  return (
    <>
      <TableWorkspace
        scrollTrigger={`${search}|${withPayableOnly}|${safePage}`}
        header={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight">Suppliers ({suppliers.length})</h1>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Supplier</span>
            </button>
          </div>
        }
        summary={
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
              <div className="text-[11px] font-medium text-[#5B6474]">Total payable (All suppliers)</div>
              <div className={`text-[15px] font-bold tabular-nums mt-0.5 ${totalPayableOverall > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>
                {formatInr(totalPayableOverall)}
              </div>
            </div>
            <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] px-3 py-2">
              <div className="text-[11px] font-medium text-[#5B6474]">Filtered payable ({filtered.length} suppliers)</div>
              <div className="text-[15px] font-bold tabular-nums mt-0.5">{formatInr(filteredPayable)}</div>
            </div>
          </div>
        }
        filters={
          <FilterBar
            searchValue={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            searchPlaceholder="Search supplier by name, company or phone..."
            activeFilters={activeFilters}
            onClearAll={() => {
              setSearch('');
              setWithPayableOnly(false);
              setPage(1);
            }}
          >
            <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
              <button
                type="button"
                onClick={() => {
                  setWithPayableOnly(false);
                  setPage(1);
                }}
                className={`px-3 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
                  !withPayableOnly ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold' : 'text-[#5B6474]'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => {
                  setWithPayableOnly(true);
                  setPage(1);
                }}
                className={`px-3 h-[30px] rounded-[4px] text-[12px] font-medium transition ${
                  withPayableOnly ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold' : 'text-[#5B6474]'
                }`}
              >
                With payable
              </button>
            </div>
          </FilterBar>
        }
        banner={
          fetchError && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3.5 py-2 flex items-center justify-between">
              <span className="text-[13px] text-[#C42B2B] font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                {fetchError}
              </span>
              <button type="button" onClick={fetchSuppliers} className="h-[30px] px-3 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" />Retry
              </button>
            </div>
          )
        }
        footer={
          !loading && filtered.length > 0 ? (
            <div className="px-3.5 py-2 flex items-center justify-between text-[12px] text-[#5B6474]">
              <span className="tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} • Total: <strong className="text-[#18202F] dark:text-white">{formatInr(filteredPayable)}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white disabled:opacity-40 inline-flex items-center gap-1">
                  <ChevronLeft className="w-3.5 h-3.5" />Prev
                </button>
                <span className="px-2 tabular-nums">{safePage} / {totalPages}</span>
                <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white disabled:opacity-40 inline-flex items-center gap-1">
                  Next<ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : null
        }
      >
        <table className="w-full text-[13px] text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] dark:border-[#25324D] text-[12px] font-semibold text-[#5B6474]">
            <tr>
              <th className="px-4 py-2.5">Supplier</th>
              <th className="px-4 py-2.5 hidden sm:table-cell">Company</th>
              <th className="px-4 py-2.5">Phone</th>
              <th className="px-4 py-2.5 hidden md:table-cell">GSTIN</th>
              <th className="px-4 py-2.5 text-right">Payable</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  <td className="px-4 py-3"><div className="h-3.5 w-32 bg-[#E5E7EB] rounded" /></td>
                  <td className="px-4 py-3 hidden sm:table-cell"><div className="h-3.5 w-28 bg-[#E5E7EB] rounded" /></td>
                  <td className="px-4 py-3"><div className="h-3.5 w-24 bg-[#E5E7EB] rounded" /></td>
                  <td className="px-4 py-3 hidden md:table-cell"><div className="h-3.5 w-24 bg-[#E5E7EB] rounded" /></td>
                  <td className="px-4 py-3"><div className="h-3.5 w-20 bg-[#E5E7EB] rounded ml-auto" /></td>
                  <td className="px-4 py-3"><div className="h-7 w-20 bg-[#E5E7EB] rounded ml-auto" /></td>
                </tr>
              ))
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan="6">
                  <NoMatchingRecords
                    message={suppliers.length === 0 ? 'No suppliers yet' : 'No matching records'}
                    onClearAll={suppliers.length > 0 ? () => { setSearch(''); setWithPayableOnly(false); } : null}
                  />
                </td>
              </tr>
            ) : (
              paginated.map((s) => {
                const bal = Number(s.currentBalance ?? s.balanceDue ?? 0);
                return (
                  <tr key={s._id} className="hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]">
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5 text-[#5B6474] hidden sm:table-cell">{s.companyName || '—'}</td>
                    <td className="px-4 py-2.5 text-[#5B6474] tabular-nums">{s.phone || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-[#5B6474] hidden md:table-cell">{s.gstin || '—'}</td>
                    <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${bal > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>
                      {formatInr(bal)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSupplier(s);
                          setShowPayModal(true);
                        }}
                        className="h-[30px] px-2.5 rounded-[6px] border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[12px] font-medium inline-flex items-center gap-1"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5 text-[#2454D6]" />
                        <span>Pay</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableWorkspace>

      {/* Add Supplier Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleSaveSupplier} className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] rounded-[8px] w-full max-w-md p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center border-b border-[#E5E7EB] pb-2">
              <h3 className="text-[15px] font-semibold flex items-center gap-2"><Truck className="w-4 h-4 text-[#2454D6]" />Add New Supplier</h3>
              <button type="button" onClick={() => setShowAddModal(false)}><X className="w-4 h-4 text-[#5B6474]" /></button>
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Supplier Name *</label>
              <input type="text" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-semibold mb-1">Company</label>
                <input type="text" value={formData.companyName} onChange={(e) => setFormData({ ...formData, companyName: e.target.value })} className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">Phone</label>
                <input type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-semibold mb-1">GSTIN</label>
                <input type="text" value={formData.gstin} onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })} className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono" />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">Opening Payable (₹)</label>
                <input type="number" min="0" value={formData.openingBalance} onChange={(e) => setFormData({ ...formData, openingBalance: e.target.value })} className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] text-[13px]">Cancel</button>
              <button type="submit" disabled={saving} className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold">{saving ? 'Saving...' : 'Save Supplier'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Pay Supplier Modal */}
      {showPayModal && selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handlePaySupplier} className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] rounded-[8px] w-full max-w-sm p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center border-b border-[#E5E7EB] pb-2">
              <h3 className="text-[15px] font-semibold">Pay {selectedSupplier.name}</h3>
              <button type="button" onClick={() => setShowPayModal(false)}><X className="w-4 h-4 text-[#5B6474]" /></button>
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Amount (₹) *</label>
              <input type="number" min="0.01" step="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full h-[38px] px-3 border border-[#E5E7EB] rounded-[6px] text-[14px] font-semibold tabular-nums" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['CASH', 'UPI'].map((m) => (
                <button key={m} type="button" onClick={() => setPayMode(m)} className={`h-[34px] rounded-[6px] border text-[12px] font-semibold ${payMode === m ? 'bg-[#2454D6] border-[#2454D6] text-white' : 'border-[#E5E7EB]'}`}>
                  {m}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Notes</label>
              <input type="text" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowPayModal(false)} className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] text-[13px]">Cancel</button>
              <button type="submit" disabled={saving} className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold inline-flex items-center gap-1"><Check className="w-4 h-4" />{saving ? 'Saving...' : 'Pay'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
