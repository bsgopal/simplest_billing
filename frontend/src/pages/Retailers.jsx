import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  Store,
  Plus,
  Search,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  History,
  X,
  Phone,
  MapPin,
  FileText,
  IndianRupee,
  UserCheck,
  Clock
} from 'lucide-react';

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function Retailers() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [retailers, setRetailers] = useState([]);
  const [totalPending, setTotalPending] = useState(0);
  const [weeklyDues, setWeeklyDues] = useState([]);
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  // Create / Edit Retailer Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRetailer, setEditingRetailer] = useState(null);
  const [form, setForm] = useState({
    name: '',
    businessName: '',
    phone: '',
    address: '',
    gstin: '',
    notes: ''
  });
  const [savingRetailer, setSavingRetailer] = useState(false);

  // Retailer Ledger & EMI Drawer/Modal
  const [selectedRetailer, setSelectedRetailer] = useState(null);
  const [ledgerData, setLedgerData] = useState({ retailer: null, ledger: [], emiPlans: [] });
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [ledgerTab, setLedgerTab] = useState('EMI'); // 'EMI' | 'LEDGER'

  // Record / Update EMI Payment Modal
  const [payingPlan, setPayingPlan] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    collectedBy: user?.name || 'Owner',
    paidAt: toLocalDateTimeInput(),
    mode: 'Cash',
    status: 'Paid',
    note: ''
  });
  const [savingPayment, setSavingPayment] = useState(false);

  const fetchRetailers = async () => {
    setLoading(true);
    try {
      const [retRes, dueRes] = await Promise.all([
        axios.get(`/api/retailers?search=${encodeURIComponent(search)}&dueOnly=${dueOnly}`),
        axios.get('/api/retailers/due-this-week')
      ]);
      setRetailers(retRes.data?.retailers || []);
      setTotalPending(retRes.data?.totalPending || 0);
      setWeeklyDues(dueRes.data?.dues || []);
    } catch (err) {
      showToast('Error loading retailers', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRetailers();
  }, [search, dueOnly]);

  const openCreateModal = (retailer = null) => {
    if (retailer) {
      setEditingRetailer(retailer);
      setForm({
        name: retailer.name || '',
        businessName: retailer.businessName || '',
        phone: retailer.phone || '',
        address: retailer.address || '',
        gstin: retailer.gstin || '',
        notes: retailer.notes || ''
      });
    } else {
      setEditingRetailer(null);
      setForm({ name: '', businessName: '', phone: '', address: '', gstin: '', notes: '' });
    }
    setShowCreateModal(true);
  };

  const handleSaveRetailer = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSavingRetailer(true);
    try {
      await axios.post('/api/retailers', {
        id: editingRetailer?._id,
        ...form
      });
      showToast(editingRetailer ? 'Retailer updated' : 'Retailer customer created', 'success');
      setShowCreateModal(false);
      fetchRetailers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error saving retailer', 'error');
    } finally {
      setSavingRetailer(false);
    }
  };

  const openLedger = async (retailerId) => {
    setSelectedRetailer(retailerId);
    setLoadingLedger(true);
    setLedgerTab('EMI');
    try {
      const res = await axios.get(`/api/retailers/${retailerId}/ledger`);
      setLedgerData(res.data || { retailer: null, ledger: [], emiPlans: [] });
    } catch (err) {
      showToast('Error loading retailer ledger', 'error');
    } finally {
      setLoadingLedger(false);
    }
  };

  const openPayModal = (plan) => {
    const suggested = Math.min(plan.remainingAmount, plan.installmentAmount || plan.remainingAmount);
    setPayingPlan(plan);
    setPayForm({
      amount: String(suggested),
      collectedBy: user?.name || 'Owner',
      paidAt: toLocalDateTimeInput(),
      mode: 'Cash',
      status: suggested >= plan.remainingAmount ? 'Completed' : 'Paid',
      note: ''
    });
  };

  const handleRecordEmiPayment = async (e) => {
    e.preventDefault();
    if (!payingPlan) return;
    const amt = parseFloat(payForm.amount);
    if (!amt || amt <= 0) {
      showToast('Enter a valid payment amount', 'warning');
      return;
    }
    if (!payForm.collectedBy.trim()) {
      showToast('Collector / User name is required', 'warning');
      return;
    }

    setSavingPayment(true);
    try {
      await axios.post(`/api/retailers/emi/${payingPlan._id}/pay`, {
        amount: amt,
        collectedBy: payForm.collectedBy.trim(),
        paidAt: payForm.paidAt ? new Date(payForm.paidAt).toISOString() : new Date().toISOString(),
        mode: payForm.mode,
        status: payForm.status,
        note: payForm.note
      });
      showToast(`EMI payment of ₹${amt.toFixed(2)} recorded`, 'success');
      setPayingPlan(null);
      await openLedger(selectedRetailer);
      fetchRetailers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error updating EMI payment', 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const previewRemaining = payingPlan
    ? Math.max(0, Math.round((payingPlan.remainingAmount - (parseFloat(payForm.amount) || 0)) * 100) / 100)
    : 0;

  return (
    <div className="space-y-4 pb-16 md:pb-6">
      {/* Header Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#EAECEF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[16px] sm:text-[18px] font-semibold text-[#111827] flex items-center gap-2">
            <Store className="w-5 h-5 text-[#5B5CE6]" strokeWidth={1.75} />
            Retailer Customers &amp; EMI Ledger
          </h1>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            Dedicated retailer accounts, EMI installment schedules, weekly due alerts &amp; payment history
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Retailer Customer</span>
        </button>
      </div>

      {/* KPI Bento Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <span className="text-[12px] font-medium text-[#6B7280]">Total Retailers</span>
          <div className="text-[22px] font-semibold text-[#111827] tabular-nums mt-1">
            {retailers.length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <span className="text-[12px] font-medium text-[#6B7280]">Total EMI Receivable</span>
          <div className="text-[22px] font-semibold text-[#5B5CE6] tabular-nums mt-1">
            ₹{totalPending.toFixed(2)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <span className="text-[12px] font-medium text-[#6B7280]">Due This Week</span>
          <div className="text-[22px] font-semibold text-[#D97706] tabular-nums mt-1">
            {weeklyDues.filter((d) => d.urgency === 'due_this_week').length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <span className="text-[12px] font-medium text-[#6B7280]">Overdue EMIs</span>
          <div className="text-[22px] font-semibold text-[#DC2626] tabular-nums mt-1">
            {weeklyDues.filter((d) => d.urgency === 'overdue').length}
          </div>
        </div>
      </div>

      {/* Weekly Due Alert Banner */}
      {weeklyDues.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-[#92400E] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
              Owner Alert: {weeklyDues.length} Retailer EMI Due{weeklyDues.length > 1 ? 's' : ''} This Week / Overdue
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {weeklyDues.map((due) => (
              <button
                key={due.planId}
                type="button"
                onClick={() => openLedger(due.retailerId)}
                className="p-2.5 bg-white hover:bg-[#FAFAFC] border border-[#FDE68A] rounded-lg text-left flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#111827] truncate">
                    {due.retailerName}
                  </div>
                  <div className="text-[11px] text-[#6B7280] tabular-nums">
                    {due.billNo} • Due {new Date(due.nextDueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[13px] font-semibold text-[#111827] tabular-nums">
                    ₹{Number(due.installmentAmount || 0).toFixed(2)}
                  </div>
                  <span className={due.urgency === 'overdue' ? 'pill-rose' : 'pill-amber'}>
                    {due.urgency === 'overdue' ? 'Overdue' : 'Due Soon'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-[#EAECEF] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search retailer name, shop or phone..."
            className="input-saas w-full pl-9"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#374151] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={dueOnly}
            onChange={(e) => setDueOnly(e.target.checked)}
            className="w-4 h-4 accent-[#5B5CE6] rounded"
          />
          <span>Show EMI Due Only</span>
        </label>
      </div>

      {/* Retailers Table */}
      <div className="bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F0F1F4] text-[12px] font-medium text-[#6B7280] bg-[#FAFAFC]">
                <th className="py-3 px-4">Retailer</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">GSTIN</th>
                <th className="py-3 px-4 text-right">EMI Balance Due</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-[13px]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#6B7280]">Loading retailers...</td>
                </tr>
              ) : retailers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#9CA3AF]">
                    No retailer customers found. Click "Add Retailer Customer" to create one.
                  </td>
                </tr>
              ) : (
                retailers.map((r) => (
                  <tr key={r._id} className="hover:bg-[#FAFAFC] transition">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#111827]">{r.businessName || r.name}</div>
                      <div className="text-[11px] text-[#6B7280]">
                        {r.businessName ? `Owner: ${r.name}` : 'Retailer'}
                        {r.address ? ` • ${r.address}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#4B5563] tabular-nums">{r.phone || '—'}</td>
                    <td className="py-3 px-4 text-[#4B5563] font-mono text-xs">{r.gstin || '—'}</td>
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
                          onClick={() => openLedger(r._id)}
                          className="btn-secondary !h-[30px] !px-2.5 !text-[12px]"
                        >
                          <CalendarClock className="w-3.5 h-3.5 text-[#5B5CE6]" />
                          <span>EMI &amp; Ledger</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openCreateModal(r)}
                          className="btn-secondary !h-[30px] !px-2.5 !text-[12px]"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Retailer Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleSaveRetailer} className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-[#EAECEF] space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F0F1F4]">
              <h3 className="font-semibold text-[#111827] text-sm">
                {editingRetailer ? 'Edit Retailer Customer' : 'New Retailer Customer'}
              </h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-[#9CA3AF] hover:text-[#111827]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Shop Name *</label>
                <input
                  type="text"
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  placeholder="e.g. Sri Murugan Traders"
                  className="input-saas w-full"
                  autoFocus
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
              <div className="grid grid-cols-2 gap-3">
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
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop address"
                  className="input-saas w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Notes</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional notes"
                  className="input-saas w-full"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreateModal(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={savingRetailer} className="btn-primary">
                {savingRetailer ? 'Saving...' : 'Save Retailer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Retailer Ledger & EMI Tracker Modal */}
      {selectedRetailer && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#EAECEF] overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#F0F1F4] flex items-center justify-between gap-3 bg-[#FAFAFC]">
              <div>
                <h3 className="font-semibold text-[#111827] text-base flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#5B5CE6]" />
                  {ledgerData.retailer?.name || 'Retailer Ledger'}
                  {ledgerData.retailer?.businessName && (
                    <span className="pill-indigo">{ledgerData.retailer.businessName}</span>
                  )}
                </h3>
                <div className="text-xs text-[#6B7280] flex items-center gap-3 mt-1">
                  {ledgerData.retailer?.phone && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <Phone className="w-3 h-3" /> {ledgerData.retailer.phone}
                    </span>
                  )}
                  <span className="font-semibold text-[#DC2626] tabular-nums">
                    Total Balance Due: ₹{Number(ledgerData.retailer?.balanceDue || 0).toFixed(2)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRetailer(null)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-white border border-transparent hover:border-[#EAECEF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Tabs */}
            <div className="px-4 sm:px-5 pt-3 border-b border-[#F0F1F4] flex items-center justify-between gap-2">
              <div className="inline-flex bg-[#F4F5F7] p-1 rounded-lg mb-3">
                <button
                  type="button"
                  onClick={() => setLedgerTab('EMI')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                    ledgerTab === 'EMI' ? 'bg-white text-[#111827] shadow-2xs font-semibold' : 'text-[#6B7280]'
                  }`}
                >
                  EMI Plans &amp; Payment History ({ledgerData.emiPlans?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerTab('LEDGER')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                    ledgerTab === 'LEDGER' ? 'bg-white text-[#111827] shadow-2xs font-semibold' : 'text-[#6B7280]'
                  }`}
                >
                  Account Ledger ({ledgerData.ledger?.length || 0})
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {loadingLedger ? (
                <div className="py-12 text-center text-sm text-[#6B7280]">Loading ledger...</div>
              ) : ledgerTab === 'EMI' ? (
                ledgerData.emiPlans?.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[#9CA3AF]">
                    No EMI plans recorded for this retailer yet.
                  </div>
                ) : (
                  ledgerData.emiPlans.map((plan) => (
                    <div key={plan._id} className="border border-[#EAECEF] rounded-xl p-4 space-y-3 bg-white">
                      {/* Plan Summary Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F0F1F4]">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[14px] text-[#111827] tabular-nums">
                              Bill {plan.billNo}
                            </span>
                            <span className={
                              plan.status === 'Completed'
                                ? 'pill-green'
                                : plan.status === 'Overdue'
                                ? 'pill-rose'
                                : 'pill-indigo'
                            }>
                              {plan.status}
                            </span>
                            <span className="pill-neutral capitalize">{plan.frequency}</span>
                          </div>
                          <p className="text-[11px] text-[#6B7280] mt-1 tabular-nums">
                            Total Bill: ₹{plan.totalBillAmount.toFixed(2)} • Down Pay: ₹{plan.downPayment.toFixed(2)} • EMI Principal: ₹{plan.emiPrincipal.toFixed(2)}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right tabular-nums">
                            <div className="text-[11px] text-[#6B7280]">Remaining EMI</div>
                            <div className="text-[16px] font-semibold text-[#DC2626]">
                              ₹{Number(plan.remainingAmount || 0).toFixed(2)}
                            </div>
                          </div>
                          {plan.remainingAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => openPayModal(plan)}
                              className="btn-primary !h-[32px]"
                            >
                              <IndianRupee className="w-3.5 h-3.5" />
                              <span>Update Payment</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Installment Schedule Chips */}
                      {plan.installments?.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] mb-1.5">
                            Installment Schedule ({plan.paidInstallments}/{plan.installmentCount} Paid)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {plan.installments.map((inst) => (
                              <div
                                key={inst.installmentNo}
                                className={`p-2 rounded-lg border text-[11px] tabular-nums ${
                                  inst.status === 'Paid'
                                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                                    : inst.status === 'Partial'
                                    ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                    : 'bg-[#FAFAFC] border-[#EAECEF] text-[#374151]'
                                }`}
                              >
                                <div className="flex items-center justify-between font-semibold">
                                  <span>#{inst.installmentNo}</span>
                                  <span>{inst.status}</span>
                                </div>
                                <div className="mt-0.5">₹{inst.amount.toFixed(2)}</div>
                                <div className="text-[10px] opacity-80">
                                  Due {new Date(inst.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Exact Payment History (User Name, Date Time, Remaining Amount, Status) */}
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] mb-1.5 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5" />
                          Payment Update History
                        </div>
                        {(!plan.paymentHistory || plan.paymentHistory.length === 0) ? (
                          <p className="text-xs text-[#9CA3AF] py-2">No EMI payments recorded yet.</p>
                        ) : (
                          <div className="border border-[#EAECEF] rounded-lg overflow-hidden">
                            <table className="w-full text-left border-collapse text-[12px]">
                              <thead>
                                <tr className="bg-[#FAFAFC] border-b border-[#F0F1F4] text-[#6B7280] font-medium">
                                  <th className="py-2 px-3">Date &amp; Time</th>
                                  <th className="py-2 px-3">Collected By (User)</th>
                                  <th className="py-2 px-3">Mode</th>
                                  <th className="py-2 px-3 text-right">Paid</th>
                                  <th className="py-2 px-3 text-right">Remaining</th>
                                  <th className="py-2 px-3 text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                                {[...plan.paymentHistory].reverse().map((h, i) => (
                                  <tr key={h._id || i}>
                                    <td className="py-2 px-3 text-[#374151]">
                                      {new Date(h.paidAt).toLocaleString('en-IN', {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                      })}
                                    </td>
                                    <td className="py-2 px-3 font-medium text-[#111827]">{h.collectedBy}</td>
                                    <td className="py-2 px-3 text-[#6B7280]">{h.mode}</td>
                                    <td className="py-2 px-3 text-right font-semibold text-[#059669]">
                                      ₹{Number(h.amount || 0).toFixed(2)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-semibold text-[#111827]">
                                      ₹{Number(h.remainingAmount || 0).toFixed(2)}
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      <span className={
                                        h.status === 'Completed' || h.status === 'Paid'
                                          ? 'pill-green'
                                          : h.status === 'Overdue'
                                          ? 'pill-rose'
                                          : 'pill-indigo'
                                      }>
                                        {h.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )
              ) : (
                <div className="border border-[#EAECEF] rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#FAFAFC] border-b border-[#F0F1F4] text-[#6B7280] font-medium">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Particulars</th>
                        <th className="py-2.5 px-3">User</th>
                        <th className="py-2.5 px-3 text-right">Debit</th>
                        <th className="py-2.5 px-3 text-right">Credit</th>
                        <th className="py-2.5 px-3 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                      {ledgerData.ledger?.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-[#9CA3AF]">No ledger entries yet.</td>
                        </tr>
                      ) : (
                        ledgerData.ledger.map((e) => (
                          <tr key={e._id}>
                            <td className="py-2.5 px-3 text-[#6B7280]">
                              {new Date(e.date).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[#111827]">{e.particulars}</td>
                            <td className="py-2.5 px-3 text-[#4B5563]">{e.collectedBy || '—'}</td>
                            <td className="py-2.5 px-3 text-right text-[#DC2626]">
                              {e.debit > 0 ? `₹${e.debit.toFixed(2)}` : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[#059669]">
                              {e.credit > 0 ? `₹${e.credit.toFixed(2)}` : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-[#111827]">
                              ₹{Number(e.balance || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Update EMI Payment Modal (Collects User Name, Date Time, Remaining Amount & Status) */}
      {payingPlan && (
        <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleRecordEmiPayment} className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-[#EAECEF] space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F0F1F4]">
              <div>
                <h3 className="font-semibold text-[#111827] text-sm">Update EMI Payment — {payingPlan.billNo}</h3>
                <p className="text-[11px] text-[#6B7280] tabular-nums">
                  Current Remaining: ₹{Number(payingPlan.remainingAmount || 0).toFixed(2)}
                </p>
              </div>
              <button type="button" onClick={() => setPayingPlan(null)} className="text-[#9CA3AF] hover:text-[#111827]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Payment Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={payingPlan.remainingAmount}
                    required
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    className="input-saas w-full font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Payment Mode</label>
                  <select
                    value={payForm.mode}
                    onChange={(e) => setPayForm({ ...payForm, mode: e.target.value })}
                    className="input-saas w-full"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI / QR</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-[#5B5CE6]" />
                  <span>Collected By (User Name) *</span>
                </label>
                <input
                  type="text"
                  required
                  value={payForm.collectedBy}
                  onChange={(e) => setPayForm({ ...payForm, collectedBy: e.target.value })}
                  placeholder="Enter staff / owner name"
                  className="input-saas w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#5B5CE6]" />
                    <span>Date &amp; Time *</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={payForm.paidAt}
                    onChange={(e) => setPayForm({ ...payForm, paidAt: e.target.value })}
                    className="input-saas w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Related Status</label>
                  <select
                    value={payForm.status}
                    onChange={(e) => setPayForm({ ...payForm, status: e.target.value })}
                    className="input-saas w-full"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Partial">Partial</option>
                    <option value="Completed">Completed</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#F5F6F8] border border-[#EAECEF] flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#6B7280] font-medium">Remaining Amount After Update:</span>
                <span className="font-semibold text-[#111827]">₹{previewRemaining.toFixed(2)}</span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Note (Optional)</label>
                <input
                  type="text"
                  value={payForm.note}
                  onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                  placeholder="Reference / remarks"
                  className="input-saas w-full"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setPayingPlan(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={savingPayment} className="btn-primary">
                {savingPayment ? 'Updating...' : 'Save Payment History'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
