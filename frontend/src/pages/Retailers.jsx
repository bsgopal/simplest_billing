import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useToast } from '../context/ToastContext';
import {
  Store,
  Plus,
  Search,
  CalendarClock,
  RefreshCw,
  Edit3,
  X
} from 'lucide-react';

export default function Retailers() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [retailers, setRetailers] = useState([]);
  const [totalPending, setTotalPending] = useState(0);
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  // Separate Create / Edit Retailer Section State
  const [editingRetailer, setEditingRetailer] = useState(null);
  const [form, setForm] = useState({
    businessName: '',
    name: '',
    phone: '',
    gstin: '',
    address: '',
    notes: ''
  });
  const [savingRetailer, setSavingRetailer] = useState(false);

  const fetchRetailers = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/retailers');
      setRetailers(res.data?.retailers || []);
      setTotalPending(res.data?.totalPending || 0);
    } catch {
      showToast('Error loading retailers', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Fetch once on mount (no API call per keystroke)
  useEffect(() => {
    fetchRetailers();
  }, []);

  const filteredRetailers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return retailers.filter((r) => {
      if (dueOnly && !(r.balanceDue > 0)) return false;
      if (!q) return true;
      return (
        (r.businessName || '').toLowerCase().includes(q) ||
        (r.name || '').toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q) ||
        (r.gstin || '').toLowerCase().includes(q)
      );
    });
  }, [retailers, search, dueOnly]);

  const resetForm = () => {
    setEditingRetailer(null);
    setForm({
      businessName: '',
      name: '',
      phone: '',
      gstin: '',
      address: '',
      notes: ''
    });
  };

  const handleEditRetailer = (retailer) => {
    setEditingRetailer(retailer);
    setForm({
      businessName: retailer.businessName || '',
      name: retailer.name || '',
      phone: retailer.phone || '',
      gstin: retailer.gstin || '',
      address: retailer.address || '',
      notes: retailer.notes || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveRetailer = async (e) => {
    e.preventDefault();
    if (!form.businessName.trim() || !form.name.trim()) {
      showToast('Shop Name and Owner Name are required', 'warning');
      return;
    }
    setSavingRetailer(true);
    try {
      await axios.post('/api/retailers', {
        id: editingRetailer?._id,
        businessName: form.businessName.trim(),
        name: form.name.trim(),
        phone: form.phone.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        address: form.address.trim(),
        notes: form.notes.trim()
      });
      showToast(editingRetailer ? 'Retailer updated' : 'Retailer customer created', 'success');
      resetForm();
      await fetchRetailers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error saving retailer', 'error');
    } finally {
      setSavingRetailer(false);
    }
  };

  return (
    <div className="space-y-4 pb-16 md:pb-6">
      {/* Page Header */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#EAECEF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[16px] sm:text-[18px] font-semibold text-[#111827] flex items-center gap-2">
            <Store className="w-5 h-5 text-[#5B5CE6]" strokeWidth={1.75} />
            Retailer Customers
          </h1>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            Create retailer profiles and manage your retailer directory separately from regular walk-in/Udhar customers
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/retailer-ledger')}
            className="btn-primary"
          >
            <CalendarClock className="w-4 h-4" />
            <span>Open Payment Ledger</span>
          </button>
          <button
            type="button"
            onClick={fetchRetailers}
            className="btn-secondary !px-2.5"
            title="Refresh Retailers"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* SECTION 1: CREATE / EDIT RETAILER */}
      <section className="bg-white p-4 sm:p-5 rounded-xl border border-[#EAECEF] space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#F0F1F4]">
          <div>
            <h2 className="text-[14px] font-semibold text-[#111827]">
              {editingRetailer ? `Edit Retailer: ${editingRetailer.businessName || editingRetailer.name}` : 'Create Retailer Customer'}
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Enter shop name, owner name, mobile number, GST number, and address
            </p>
          </div>
          {editingRetailer && (
            <button
              type="button"
              onClick={resetForm}
              className="btn-secondary !h-[30px] !text-[12px]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSaveRetailer} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1">Shop Name *</label>
              <input
                type="text"
                required
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="e.g. Sri Murugan Traders"
                className="input-saas w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1">Owner Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Karthik"
                className="input-saas w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1">Mobile Number</label>
              <input
                type="tel"
                maxLength={10}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="10-digit mobile"
                className="input-saas w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1">GST Number</label>
              <input
                type="text"
                maxLength={15}
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="15-char GSTIN"
                className="input-saas w-full font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#374151] mb-1">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Full shop address"
                className="input-saas w-full"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional notes"
                className="input-saas flex-1"
              />
              <button type="submit" disabled={savingRetailer} className="btn-primary shrink-0">
                <Plus className="w-4 h-4" />
                <span>{savingRetailer ? 'Saving...' : editingRetailer ? 'Update Retailer' : 'Create Retailer'}</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* SECTION 2: RETAILERS LIST */}
      <section className="bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
        <div className="p-4 border-b border-[#F0F1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[14px] font-semibold text-[#111827]">
              Retailers List ({filteredRetailers.length})
            </h2>
            <span className="pill-indigo tabular-nums">
              Total EMI Due: ₹{totalPending.toFixed(2)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter shop, owner, phone, GST..."
                className="input-saas w-full pl-9"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#374151] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dueOnly}
                onChange={(e) => setDueOnly(e.target.checked)}
                className="w-4 h-4 accent-[#5B5CE6] rounded"
              />
              <span>EMI Due Only</span>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F0F1F4] text-[12px] font-medium text-[#6B7280] bg-[#FAFAFC]">
                <th className="py-3 px-4">Shop &amp; Owner</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">GST Number</th>
                <th className="py-3 px-4">Address</th>
                <th className="py-3 px-4 text-right">EMI Due</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#6B7280]">Loading retailers...</td>
                </tr>
              ) : filteredRetailers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#9CA3AF]">
                    No retailer customers found. Use the Create Retailer form above to add one.
                  </td>
                </tr>
              ) : (
                filteredRetailers.map((r) => (
                  <tr key={r._id} className="hover:bg-[#FAFAFC] transition">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#111827]">{r.businessName || r.name}</div>
                      <div className="text-[11px] text-[#6B7280]">
                        Owner: {r.name}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#4B5563] tabular-nums">{r.phone || '—'}</td>
                    <td className="py-3 px-4 text-[#4B5563] font-mono text-xs">{r.gstin || '—'}</td>
                    <td className="py-3 px-4 text-[#6B7280] text-xs max-w-[220px] truncate">{r.address || '—'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {r.balanceDue > 0 ? (
                        <span className="pill-rose">₹{Number(r.balanceDue).toFixed(2)}</span>
                      ) : (
                        <span className="pill-green">Cleared</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/retailer-ledger/${r._id}`)}
                          className="btn-primary !h-[30px] !px-2.5 !text-[12px]"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>Payment Ledger</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditRetailer(r)}
                          className="btn-secondary !h-[30px] !px-2.5 !text-[12px]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
