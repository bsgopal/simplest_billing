import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import FilterBar from '../components/FilterBar';
import {
  CalendarClock,
  History,
  X,
  IndianRupee,
  UserCheck,
  Clock,
  ArrowLeft,
  RefreshCw
} from 'lucide-react';

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function RetailerLedger() {
  const { id: paramRetailerId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [ledgerData, setLedgerData] = useState({ ledger: [], emiPlans: [], bills: [] });
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [ledgerTab, setLedgerTab] = useState('LEDGER'); // 'LEDGER' | 'BILLS' | 'EMI'
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Update EMI Payment Modal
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

  const fetchLedger = async () => {
    setLoadingLedger(true);
    try {
      const endpoint = paramRetailerId
        ? `/api/retailers/${paramRetailerId}/ledger`
        : '/api/retailers/ledger/all';
      const res = await axios.get(endpoint);
      setLedgerData({
        ledger: res.data?.ledger || [],
        emiPlans: res.data?.emiPlans || [],
        bills: res.data?.bills || []
      });
    } catch {
      showToast('Error loading payment ledger', 'error');
    } finally {
      setLoadingLedger(false);
    }
  };

  useEffect(() => {
    fetchLedger();
  }, [paramRetailerId]);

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
    if (!payingPlan || savingPayment) return;
    const amt = parseFloat(payForm.amount);
    if (!amt || amt <= 0) {
      showToast('Enter a valid payment amount greater than 0', 'warning');
      return;
    }
    if (amt > (payingPlan.remainingAmount || 0) + 0.01) {
      showToast(`Amount cannot exceed remaining balance (₹${Number(payingPlan.remainingAmount || 0).toFixed(2)})`, 'warning');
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
      await fetchLedger();
      window.dispatchEvent(new Event('retailer-dues-updated'));
    } catch (err) {
      showToast(err.response?.data?.message || 'Error updating EMI payment', 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  // Compute chronological running balances on full ledger history before filtering
  const ledgerWithBalances = useMemo(() => {
    const asc = [...(ledgerData.ledger || [])].sort((a, b) => new Date(a.date) - new Date(b.date));
    let running = 0;
    return asc.map((entry) => {
      running = Math.round((running + Number(entry.debit || 0) - Number(entry.credit || 0)) * 100) / 100;
      return { ...entry, computedBalance: entry.balance !== undefined ? Number(entry.balance) : running };
    });
  }, [ledgerData.ledger]);

  const filteredLedgerSummary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const startTs = startDate ? new Date(`${startDate}T00:00:00.000+05:30`).getTime() : null;
    const endTs = endDate ? new Date(`${endDate}T23:59:59.999+05:30`).getTime() : null;

    let openingBalance = 0;
    const entries = [];
    for (const e of ledgerWithBalances) {
      const ts = new Date(e.date).getTime();
      if (startTs && ts < startTs) {
        openingBalance = e.computedBalance;
        continue;
      }
      if (endTs && ts > endTs) continue;
      if (statusFilter !== 'ALL' && (e.status || '').toLowerCase() !== statusFilter.toLowerCase()) continue;
      if (q) {
        const match =
          (e.billNo || '').toLowerCase().includes(q) ||
          (e.particulars || '').toLowerCase().includes(q) ||
          (e.collectedBy || '').toLowerCase().includes(q);
        if (!match) continue;
      }
      entries.push(e);
    }
    const closingBalance =
      entries.length > 0
        ? entries[entries.length - 1].computedBalance
        : openingBalance;
    return { entries: entries.reverse(), openingBalance, closingBalance };
  }, [ledgerWithBalances, searchQuery, statusFilter, startDate, endDate]);

  const activePlans = [...(ledgerData.emiPlans || [])]
    .filter((p) => (p.remainingAmount || 0) > 0 && p.status !== 'Completed' && p.status !== 'Cancelled')
    .sort((a, b) => new Date(a.createdAt || a.startDate) - new Date(b.createdAt || b.startDate));

  const previewRemaining = payingPlan
    ? Math.max(0, Math.round((payingPlan.remainingAmount - (parseFloat(payForm.amount) || 0)) * 100) / 100)
    : 0;

  return (
    <div className="space-y-4 pb-16 md:pb-6">
      {/* Header Bar (No Retailer Name Displayed) */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#EAECEF] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/retailers')}
            className="p-2 rounded-lg border border-[#EAECEF] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] transition shrink-0"
            title="Back to Retailers List"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-[16px] sm:text-[18px] font-semibold text-[#111827] flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-[#5B5CE6]" strokeWidth={1.75} />
              Payment &amp; EMI Ledger
            </h1>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Billing history, EMI installment schedules, and payment update logs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activePlans.length > 0 && (
            <button
              type="button"
              onClick={() => openPayModal(activePlans[0])}
              className="btn-primary"
            >
              <IndianRupee className="w-4 h-4" />
              <span>Record Payment</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchLedger}
            className="btn-secondary !px-2.5"
            title="Refresh Ledger"
          >
            <RefreshCw className={`w-4 h-4 ${loadingLedger ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Ledger & EMI History Card */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col gap-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex bg-[#F7F8FA] p-1 rounded-lg border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setLedgerTab('LEDGER')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                ledgerTab === 'LEDGER' ? 'bg-[#EEF3FF] text-[#2454D6]' : 'text-[#5B6474]'
              }`}
            >
              Ledger History ({filteredLedgerSummary.entries.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('BILLS')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                ledgerTab === 'BILLS' ? 'bg-[#EEF3FF] text-[#2454D6]' : 'text-[#5B6474]'
              }`}
            >
              Retailer Bills ({ledgerData.bills?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('EMI')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                ledgerTab === 'EMI' ? 'bg-[#EEF3FF] text-[#2454D6]' : 'text-[#5B6474]'
              }`}
            >
              EMI Plans &amp; Payment History ({ledgerData.emiPlans?.length || 0})
            </button>
          </div>

          {ledgerTab === 'LEDGER' && (startDate || endDate) && (
            <div className="flex items-center gap-4 text-xs font-medium tabular-nums">
              <span>Opening: <strong>₹{filteredLedgerSummary.openingBalance.toFixed(2)}</strong></span>
              <span>Closing: <strong>₹{filteredLedgerSummary.closingBalance.toFixed(2)}</strong></span>
            </div>
          )}
        </div>

        {ledgerTab === 'LEDGER' && (
          <FilterBar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search bill no, particulars, collector..."
            activeFilters={[
              ...(statusFilter !== 'ALL' ? [{ key: 'status', label: `Status: ${statusFilter}`, onRemove: () => setStatusFilter('ALL') }] : []),
              ...(startDate || endDate ? [{ key: 'dates', label: `${startDate || 'Start'} to ${endDate || 'Today'}`, onRemove: () => { setStartDate(''); setEndDate(''); } }] : [])
            ]}
            onClearAll={() => {
              setSearchQuery('');
              setStatusFilter('ALL');
              setStartDate('');
              setEndDate('');
            }}
          >
            <input type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} className="h-[36px] px-2 bg-white border border-[#E5E7EB] rounded-[6px] text-xs" />
            <span className="text-xs text-[#5B6474]">to</span>
            <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} className="h-[36px] px-2 bg-white border border-[#E5E7EB] rounded-[6px] text-xs" />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-[36px] px-2.5 bg-white border border-[#E5E7EB] rounded-[6px] text-xs">
              <option value="ALL">All statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Overdue">Overdue</option>
              <option value="Completed">Completed</option>
            </select>
          </FilterBar>
        )}

        {loadingLedger ? (
          <div className="py-12 text-center text-sm text-[#6B7280]">Loading payment ledger...</div>
        ) : ledgerTab === 'LEDGER' ? (
          <div className="flex-1 min-h-0 border border-[#EAECEF] rounded-xl overflow-auto thin-scrollbar">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="sticky top-0 z-10 bg-[#FAFAFC]">
                <tr className="border-b border-[#F0F1F4] text-[#6B7280] font-semibold">
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Particulars</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Debit</th>
                  <th className="py-2.5 px-3 text-right">Credit</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                {filteredLedgerSummary.entries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#9CA3AF]">
                      No matching ledger entries.
                    </td>
                  </tr>
                ) : (
                  filteredLedgerSummary.entries.map((e) => (
                    <tr key={e._id} className="hover:bg-[#FAFAFC]">
                      <td className="py-2.5 px-3 text-[#6B7280]">
                        {new Date(e.date).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#111827]">{e.particulars}</td>
                      <td className="py-2.5 px-3 text-[#4B5563]">{e.collectedBy || '—'}</td>
                      <td className="py-2.5 px-3">
                        {e.status ? (
                          <span className={
                            e.status === 'Completed' || e.status === 'Paid'
                              ? 'pill-green'
                              : e.status === 'Overdue'
                              ? 'pill-rose'
                              : 'pill-indigo'
                          }>
                            {e.status}
                          </span>
                        ) : '—'}
                      </td>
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
        ) : ledgerTab === 'BILLS' ? (
          <div className="border border-[#EAECEF] rounded-xl overflow-hidden overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#FAFAFC] border-b border-[#F0F1F4] text-[#6B7280] font-semibold">
                  <th className="py-2.5 px-3">Bill No</th>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Items</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3 text-right">Discount</th>
                  <th className="py-2.5 px-3 text-right">Grand Total</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                {ledgerData.bills?.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#9CA3AF]">
                      No retailer bills recorded yet.
                    </td>
                  </tr>
                ) : (
                  ledgerData.bills.map((b) => (
                    <tr key={b._id} className="hover:bg-[#FAFAFC]">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#111827]">{b.billNo}</td>
                      <td className="py-2.5 px-3 text-[#6B7280]">
                        {new Date(b.date).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-2.5 px-3 text-[#374151]">{b.items?.length || 0} items</td>
                      <td className="py-2.5 px-3">
                        <span className={b.paymentFormat === 'EMI' ? 'pill-indigo' : 'pill-green'}>
                          {b.paymentFormat === 'EMI' ? 'EMI' : 'Full Pay'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#059669]">
                        {b.billDiscount > 0 ? `-₹${Number(b.billDiscount).toFixed(2)}` : '—'}
                        {b.retailerDiscountPercent > 0 ? ` (${b.retailerDiscountPercent}%)` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#111827]">
                        ₹{Number(b.grandTotal || 0).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className={b.status === 'EMI' ? 'pill-amber' : 'pill-green'}>
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : ledgerData.emiPlans?.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#9CA3AF]">
            No EMI plans recorded after billing yet.
          </div>
        ) : (
          <div className="space-y-4">
            {ledgerData.emiPlans.map((plan) => (
              <div key={plan._id} className="border border-[#EAECEF] rounded-xl p-4 space-y-3 bg-[#FAFAFC]/50">
                {/* Plan Summary Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F0F1F4]">
                  <div>
                    <div className="flex items-center flex-wrap gap-2">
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
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                      {plan.installments.map((inst) => (
                        <div
                          key={inst.installmentNo}
                          className={`p-2 rounded-lg border text-[11px] tabular-nums ${
                            inst.status === 'Paid'
                              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                              : inst.status === 'Partial'
                              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                              : 'bg-white border-[#EAECEF] text-[#374151]'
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

                {/* Exact Payment History */}
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] mb-1.5 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Payment Update History
                  </div>
                  {(!plan.paymentHistory || plan.paymentHistory.length === 0) ? (
                    <p className="text-xs text-[#9CA3AF] py-2">No EMI payments recorded yet.</p>
                  ) : (
                    <div className="bg-white border border-[#EAECEF] rounded-lg overflow-hidden overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[12px]">
                        <thead>
                          <tr className="bg-[#FAFAFC] border-b border-[#F0F1F4] text-[#6B7280] font-semibold">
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
            ))}
          </div>
        )}
      </div>

      {/* Update EMI Payment Modal */}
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
              {activePlans.length > 1 && (
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Apply Payment To Bill / Plan</label>
                  <select
                    value={payingPlan._id}
                    onChange={(e) => {
                      const nextPlan = activePlans.find((p) => p._id === e.target.value);
                      if (nextPlan) openPayModal(nextPlan);
                    }}
                    className="input-saas w-full text-xs font-semibold"
                  >
                    {activePlans.map((p, i) => (
                      <option key={p._id} value={p._id}>
                        {p.billNo} — Remaining ₹{Number(p.remainingAmount || 0).toFixed(2)} {i === 0 ? '(Oldest)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const instAmt = Math.min(payingPlan.remainingAmount, payingPlan.installmentAmount || payingPlan.remainingAmount);
                    setPayForm((f) => ({
                      ...f,
                      amount: String(instAmt),
                      status: instAmt >= payingPlan.remainingAmount ? 'Completed' : 'Paid'
                    }));
                  }}
                  className="px-2 py-1.5 rounded-md border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-[#EEF3FF] text-[11px] font-semibold text-[#18202F]"
                >
                  Pay installment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayForm((f) => ({
                      ...f,
                      amount: String(payingPlan.remainingAmount),
                      status: 'Completed'
                    }));
                  }}
                  className="px-2 py-1.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11px] font-semibold text-[#0F7B4F]"
                >
                  Pay full balance
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayForm((f) => ({
                      ...f,
                      amount: '',
                      status: 'Partial'
                    }));
                  }}
                  className="px-2 py-1.5 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[11px] font-semibold text-[#5B6474]"
                >
                  Other amount
                </button>
              </div>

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
