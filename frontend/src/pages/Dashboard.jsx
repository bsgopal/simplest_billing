import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { 
  PlusCircle, 
  Receipt, 
  Package, 
  Users, 
  ShoppingBag, 
  TrendingDown, 
  BarChart3, 
  SunMoon, 
  AlertTriangle, 
  CreditCard, 
  Wallet, 
  ArrowUpRight,
  TrendingUp,
  RefreshCw,
  Barcode,
  Bell,
  Settings,
  Store,
  ChevronRight,
  Share2,
  FileText,
  UserPlus,
  ArrowRight
} from 'lucide-react';

export default function Dashboard() {
  const { user, shop } = useAuth();
  const navigate = useNavigate();

  // Mobile Tab toggle: 'transactions' vs 'parties'
  const [mobileTab, setMobileTab] = useState('transactions');

  const [metrics, setMetrics] = useState({
    todaySales: 0,
    billsCount: 0,
    cashInHand: 0,
    upiAndCard: 0,
    creditGiven: 0,
    expensesTotal: 0,
    lowStockItems: [],
    pendingCreditCustomers: [],
    recentBills: []
  });
  const [loading, setLoading] = useState(true);
  const [weeklyRetailerDues, setWeeklyRetailerDues] = useState([]);

  const fetchMetrics = async () => {
    setLoading(true);
    try {
      const [metricsRes, billsRes, customersRes, retailerDueRes] = await Promise.all([
        axios.get('/api/reports/dashboard'),
        axios.get('/api/bills?limit=10'),
        axios.get('/api/customers?dueOnly=true'),
        axios.get('/api/retailers/due-this-week').catch(() => ({ data: { dues: [] } }))
      ]);
      setWeeklyRetailerDues(retailerDueRes.data?.dues || []);

      const rawPending = customersRes.data?.customers 
        || (Array.isArray(customersRes.data) ? customersRes.data : null) 
        || metricsRes.data?.pendingCreditCustomers 
        || [];
      const pendingList = Array.isArray(rawPending) ? rawPending : [];
      const totalUdharVal = customersRes.data?.totalPending !== undefined 
        ? Number(customersRes.data.totalPending) 
        : pendingList.reduce((sum, c) => sum + (Number(c.balanceDue || c.currentBalance) || 0), 0);

      setMetrics({
        ...metricsRes.data,
        recentBills: Array.isArray(billsRes.data?.bills) ? billsRes.data.bills : (Array.isArray(billsRes.data) ? billsRes.data : []),
        pendingCreditCustomers: pendingList,
        totalUdhar: totalUdharVal
      });
    } catch (err) {
      console.error('Error fetching dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  const storeName = shop?.shopName || 'GOPALAKRISHNAN Arul';

  const sendWhatsAppReminder = (cust) => {
    const phone = cust.phone?.replace(/[^0-9]/g, '');
    const amount = cust.balanceDue || cust.currentBalance || 0;
    const msg = `Dear ${cust.name}, this is a gentle reminder from ${storeName}. Your pending balance is ₹${Number(amount).toFixed(2)}. Please make the payment at your earliest convenience. Thank you! 🙏`;
    const url = phone ? `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const pendingList = Array.isArray(metrics.pendingCreditCustomers) ? metrics.pendingCreditCustomers : [];
  const totalUdhar = metrics.totalUdhar !== undefined
    ? Number(metrics.totalUdhar)
    : pendingList.reduce((sum, c) => sum + (Number(c.balanceDue || c.currentBalance) || 0), 0);

  return (
    <div className="w-full space-y-4 pb-16 md:pb-4 select-none">
      
      {/* 1. TOP HEADER & QUICK ACTION BAR */}
      <div className="bg-white p-4 rounded-xl border border-[#EAECEF] flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Store Info */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center border border-[#E0E7FF] shrink-0">
            <Store className="w-5 h-5 text-[#5B5CE6]" strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="text-[15px] sm:text-[16px] font-semibold text-[#111827] tracking-tight leading-tight">
              {storeName}
            </h1>
            <p className="text-[12px] text-[#6B7280] font-normal flex items-center gap-1.5 mt-0.5">
              <span>{user?.name || 'Owner'}</span>
              <span className="text-[#D1D5DB]">•</span>
              <span className="inline-flex items-center gap-1 text-[#059669] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                POS Ready
              </span>
            </p>
          </div>
        </div>

        {/* Compact Quick Actions */}
        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => navigate('/billing')}
            className="btn-primary cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Bill</span>
          </button>

          <button
            onClick={() => navigate('/stock')}
            className="btn-secondary cursor-pointer"
          >
            <Barcode className="w-4 h-4 text-[#6B7280]" strokeWidth={1.75} />
            <span>Stock Inward</span>
          </button>

          <button
            onClick={() => navigate('/items')}
            className="btn-secondary cursor-pointer"
          >
            <Package className="w-4 h-4 text-[#6B7280]" strokeWidth={1.75} />
            <span>Products</span>
          </button>

          <button
            onClick={() => navigate('/customers')}
            className="btn-secondary cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#6B7280]" strokeWidth={1.75} />
            <span>Parties</span>
          </button>

          <button
            onClick={() => navigate('/retailers')}
            className="btn-secondary cursor-pointer"
          >
            <Store className="w-4 h-4 text-[#5B5CE6]" strokeWidth={1.75} />
            <span>Retailers</span>
          </button>

          <div className="flex items-center gap-1 ml-auto md:ml-1 border-l border-[#EAECEF] pl-2">
            <button
              onClick={() => navigate('/settings')}
              className="p-1.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] rounded-lg transition cursor-pointer"
              title="Shop Settings"
            >
              <Settings className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              onClick={fetchMetrics}
              className="p-1.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] rounded-lg transition cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* OWNER WEEKLY RETAILER EMI DUE ALERT */}
      {weeklyRetailerDues.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="p-2 rounded-lg bg-white border border-[#FDE68A] text-[#D97706] shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[13px] font-semibold text-[#92400E]">
                Retailer EMI Due This Week ({weeklyRetailerDues.length})
              </p>
              <p className="text-[12px] text-[#B45309] tabular-nums">
                {weeklyRetailerDues.slice(0, 3).map((d) => `${d.retailerName}: ₹${Number(d.installmentAmount || 0).toFixed(2)} (${new Date(d.nextDueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})`).join('  •  ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/retailer-ledger')}
            className="btn-secondary !h-[30px] !text-[12px] shrink-0 self-start sm:self-auto"
          >
            <span>View Retailer Ledger</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. KEY METRICS STRIP (Bento 4-Column Grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#6B7280]">Today's Sales</span>
            <span className="pill-neutral tabular-nums">
              {metrics.billsCount || 0} bills
            </span>
          </div>
          <div className="text-[22px] font-semibold text-[#111827] tabular-nums mt-1.5 tracking-tight">
            ₹{Number(metrics.todaySales || 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#6B7280]">Cash Collected</span>
            <Wallet className="w-4 h-4 text-[#059669]" strokeWidth={1.75} />
          </div>
          <div className="text-[22px] font-semibold text-[#059669] tabular-nums mt-1.5 tracking-tight">
            ₹{Number(metrics.cashInHand || 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#6B7280]">UPI &amp; Online</span>
            <CreditCard className="w-4 h-4 text-[#2563EB]" strokeWidth={1.75} />
          </div>
          <div className="text-[22px] font-semibold text-[#2563EB] tabular-nums mt-1.5 tracking-tight">
            ₹{Number(metrics.upiAndCard || 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#EAECEF]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#6B7280]">Customer Udhar</span>
            <span className="pill-rose tabular-nums">
              {metrics.pendingCreditCustomers?.length || 0} pending
            </span>
          </div>
          <div className="text-[22px] font-semibold text-[#DC2626] tabular-nums mt-1.5 tracking-tight">
            ₹{totalUdhar > 0 ? totalUdhar.toFixed(2) : Number(metrics.creditGiven || 0).toFixed(2)}
          </div>
        </div>
      </div>

      {/* MOBILE-ONLY SEGMENTED TAB TOGGLE */}
      <div className="lg:hidden flex items-center gap-1 bg-[#F4F5F7] p-1 rounded-lg">
        <button
          type="button"
          onClick={() => setMobileTab('transactions')}
          className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition ${
            mobileTab === 'transactions'
              ? 'bg-white text-[#111827] shadow-2xs font-semibold'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          Recent Invoices ({metrics.recentBills?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('parties')}
          className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition ${
            mobileTab === 'parties'
              ? 'bg-white text-[#DC2626] shadow-2xs font-semibold'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          Customer Udhar ({metrics.pendingCreditCustomers?.length || 0})
        </button>
      </div>

      {/* 3. MAIN DASHBOARD SPLIT: INVOICES (8 Cols) + PARTIES/SHORTCUTS (4 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* LEFT COLUMN: Recent Sales Invoices (lg:col-span-8) */}
        <div className={`lg:col-span-8 space-y-3 ${mobileTab === 'parties' ? 'hidden lg:block' : 'block'}`}>
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#EAECEF] space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F1F4]">
              <h2 className="text-[14px] font-semibold text-[#111827] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#5B5CE6]" strokeWidth={1.75} />
                Recent Sales Invoices
              </h2>
              <button
                onClick={() => navigate('/bills')}
                className="text-[12px] font-medium text-[#5B5CE6] hover:text-[#4F46E5] flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#F3F4F6]">
              {metrics.recentBills?.length === 0 ? (
                <div className="py-10 text-center text-[#9CA3AF] space-y-1.5">
                  <Receipt className="w-8 h-8 mx-auto text-[#D1D5DB] stroke-1" />
                  <p className="text-[13px] font-medium text-[#4B5563]">No sales bills created today yet.</p>
                  <p className="text-[12px] text-[#9CA3AF]">Click "New Bill" above to start selling.</p>
                </div>
              ) : (
                metrics.recentBills.map((bill) => (
                  <div
                    key={bill._id}
                    onClick={() => navigate('/bills')}
                    className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-[#FAFAFC] flex items-center justify-between cursor-pointer transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#F4F5F7] text-[#374151] border border-[#EAECEF] flex items-center justify-center font-mono font-medium text-[11px] tabular-nums shrink-0">
                        #{bill.billNo}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-[13px] font-medium text-[#111827] truncate">
                          {bill.customer?.name || 'Walk-in Customer'}
                        </h4>
                        <p className="text-[11px] text-[#6B7280] tabular-nums">
                          {new Date(bill.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {bill.items?.length || 0} items
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex items-center gap-2.5">
                      <span className={`${
                        bill.payments?.credit > 0
                          ? 'pill-rose'
                          : bill.payments?.upi > 0
                          ? 'pill-sky'
                          : 'pill-green'
                      }`}>
                        {bill.payments?.credit > 0 ? 'Udhar' : bill.payments?.upi > 0 ? 'UPI' : 'Cash'}
                      </span>
                      <div className="text-[13px] font-semibold text-[#111827] tabular-nums min-w-[72px]">
                        ₹{Number(bill.grandTotal || 0).toFixed(2)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Customer Udhar & Fast Navigation (lg:col-span-4) */}
        <div className={`lg:col-span-4 space-y-4 ${mobileTab === 'transactions' ? 'hidden lg:block' : 'block'}`}>
          {/* Customer Udhar Card */}
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#EAECEF] space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F1F4]">
              <h2 className="text-[14px] font-semibold text-[#111827] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#DC2626]" strokeWidth={1.75} />
                Customer Udhar
                <span className="pill-rose tabular-nums">{metrics.pendingCreditCustomers?.length || 0}</span>
              </h2>
              <button
                onClick={() => navigate('/customers')}
                className="text-[12px] font-medium text-[#5B5CE6] hover:text-[#4F46E5] flex items-center gap-1 cursor-pointer"
              >
                <span>All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#F3F4F6]">
              {metrics.pendingCreditCustomers?.length === 0 ? (
                <div className="py-8 text-center text-[#9CA3AF]">
                  <Users className="w-7 h-7 mx-auto mb-1 text-[#D1D5DB] stroke-1" />
                  <p className="text-[13px] font-medium text-[#4B5563]">All balances cleared</p>
                  <p className="text-[11px] text-[#9CA3AF]">No pending customer credit.</p>
                </div>
              ) : (
                metrics.pendingCreditCustomers.slice(0, 5).map((cust) => (
                  <div
                    key={cust._id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <h4 className="text-[13px] font-medium text-[#111827] truncate">{cust.name}</h4>
                      <p className="text-[11px] text-[#6B7280] truncate tabular-nums">{cust.phone || 'No phone'}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <span className="text-[13px] font-semibold tabular-nums text-[#DC2626] block">
                          ₹{Number(cust.balanceDue || cust.currentBalance || 0).toFixed(2)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => sendWhatsAppReminder(cust)}
                        className="p-1.5 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] rounded-lg transition"
                        title="Send WhatsApp payment reminder"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Quick Management Shortcuts */}
          <div className="bg-white p-4 rounded-xl border border-[#EAECEF] space-y-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] block">
              Shortcuts
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => navigate('/day-close')}
                className="p-2.5 bg-[#FAFAFC] hover:bg-[#F5F6F8] text-[#111827] font-medium rounded-lg border border-[#EAECEF] flex items-center gap-2 transition text-left cursor-pointer"
              >
                <SunMoon className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={1.75} />
                <span>Day Close</span>
              </button>

              <button
                onClick={() => navigate('/reports')}
                className="p-2.5 bg-[#FAFAFC] hover:bg-[#F5F6F8] text-[#111827] font-medium rounded-lg border border-[#EAECEF] flex items-center gap-2 transition text-left cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-[#5B5CE6] shrink-0" strokeWidth={1.75} />
                <span>Reports</span>
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* MOBILE-ONLY FLOATING BUTTON */}
      <div className="md:hidden fixed bottom-16 left-0 right-0 flex justify-center z-30 pointer-events-none">
        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="pointer-events-auto px-5 py-2.5 rounded-full bg-[#5B5CE6] hover:bg-[#4F46E5] text-white font-semibold text-xs shadow-lg flex items-center gap-2 active:scale-95 transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Create Bill / POS</span>
        </button>
      </div>

    </div>
  );
}
