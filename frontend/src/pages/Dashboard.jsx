import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { motion, MotionConfig } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import {
  Plus,
  Receipt,
  Package,
  Users,
  RefreshCw,
  Barcode,
  Store,
  Share2,
  ArrowRight,
  Check,
  AlertCircle
} from 'lucide-react';

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(amount || 0));
}

export default function Dashboard() {
  const { shop } = useAuth();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState({
    todaySales: 0,
    billsCount: 0,
    cashInHand: 0,
    upiAndCard: 0,
    creditGiven: 0,
    pendingCreditCustomers: [],
    recentBills: []
  });
  const [loading, setLoading] = useState(true);
  const [refreshStatus, setRefreshStatus] = useState('idle'); // 'idle' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const fetchMetrics = async (isManualRefresh = false) => {
    setLoading(true);
    setErrorMsg('');
    if (isManualRefresh) setRefreshStatus('idle');
    try {
      const [metricsRes, billsRes, customersRes] = await Promise.all([
        axios.get('/api/reports/dashboard'),
        axios.get('/api/bills?limit=15'),
        axios.get('/api/customers?dueOnly=true')
      ]);

      const rawPending =
        customersRes.data?.customers ||
        (Array.isArray(customersRes.data) ? customersRes.data : null) ||
        metricsRes.data?.pendingCreditCustomers ||
        [];
      const pendingList = Array.isArray(rawPending) ? rawPending : [];
      const totalUdharVal =
        customersRes.data?.totalPending !== undefined
          ? Number(customersRes.data.totalPending)
          : pendingList.reduce(
              (sum, c) => sum + (Number(c.balanceDue || c.currentBalance) || 0),
              0
            );

      setMetrics({
        ...metricsRes.data,
        recentBills: Array.isArray(billsRes.data?.bills)
          ? billsRes.data.bills
          : Array.isArray(billsRes.data)
          ? billsRes.data
          : [],
        pendingCreditCustomers: pendingList,
        totalUdhar: totalUdharVal
      });

      if (isManualRefresh) {
        setRefreshStatus('success');
        setTimeout(() => setRefreshStatus('idle'), 1800);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Unable to load dashboard data. Please try again.');
      if (isManualRefresh) {
        setRefreshStatus('error');
        setTimeout(() => setRefreshStatus('idle'), 2500);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics(false);
  }, []);

  const storeName = shop?.shopName || 'Simple Retail';

  const sendWhatsAppReminder = (e, cust) => {
    e.stopPropagation();
    const phone = cust.phone?.replace(/[^0-9]/g, '');
    const amount = cust.balanceDue || cust.currentBalance || 0;
    const msg = `Dear ${cust.name}, this is a gentle reminder from ${storeName}. Your pending balance is ₹${Number(
      amount
    ).toFixed(2)}. Please make the payment at your earliest convenience. Thank you!`;
    const url = phone
      ? `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const pendingList = Array.isArray(metrics.pendingCreditCustomers)
    ? metrics.pendingCreditCustomers
    : [];
  const totalUdhar =
    metrics.totalUdhar !== undefined
      ? Number(metrics.totalUdhar)
      : pendingList.reduce(
          (sum, c) => sum + (Number(c.balanceDue || c.currentBalance) || 0),
          0
        );
  const effectiveUdhar = totalUdhar > 0 ? totalUdhar : Number(metrics.creditGiven || 0);

  const kpiCards = [
    {
      id: 'sales',
      label: "Today's sales",
      value: formatInr(metrics.todaySales),
      helper: `${metrics.billsCount || 0} bills`,
      path: '/bills',
      valueClass: 'dash-text-primary'
    },
    {
      id: 'cash',
      label: 'Cash',
      value: formatInr(metrics.cashInHand),
      helper: 'Counter cash collected',
      path: '/day-close',
      valueClass: 'text-[#0F7B4F] dark:text-[#34D399]'
    },
    {
      id: 'upi',
      label: 'UPI and online',
      value: formatInr(metrics.upiAndCard),
      helper: 'UPI & card payments',
      path: '/reports',
      valueClass: 'dash-text-primary'
    },
    {
      id: 'udhar',
      label: 'Customer udhar',
      value: formatInr(effectiveUdhar),
      helper: `${pendingList.length} pending`,
      path: '/customers',
      valueClass:
        effectiveUdhar > 0
          ? 'text-[#C42B2B] dark:text-[#F87171]'
          : 'dash-text-primary'
    }
  ];

  const secondaryActions = [
    { label: 'Stock inward', icon: Barcode, path: '/stock' },
    { label: 'Products', icon: Package, path: '/items' },
    { label: 'Parties', icon: Users, path: '/customers' },
    { label: 'Retailers', icon: Store, path: '/retailers' }
  ];

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="dash-shell w-full max-w-[1600px] mx-auto p-4 sm:p-[20px] pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-[20px] flex flex-col gap-4 [@media(min-width:1280px)_and_(min-height:700px)]:h-full [@media(min-width:1280px)_and_(min-height:700px)]:min-h-0 [@media(min-width:1280px)_and_(min-height:700px)]:overflow-hidden"
      >
        {/* Row 1: Title + Secondary Actions & Refresh */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[22px] leading-tight font-bold dash-text-primary tracking-tight">
              Dashboard
            </h1>

            {/* Mobile Refresh Button */}
            <button
              type="button"
              onClick={() => fetchMetrics(true)}
              disabled={loading}
              aria-label="Refresh dashboard"
              title="Refresh"
              className="dash-btn-flat md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition active:scale-[0.98] disabled:opacity-50"
            >
              {refreshStatus === 'success' ? (
                <Check className="w-4 h-4 text-[#0F7B4F] dark:text-[#34D399]" />
              ) : refreshStatus === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#C42B2B] dark:text-[#F87171]" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 md:flex md:flex-wrap items-center gap-2">
            {secondaryActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.path}
                  type="button"
                  onClick={() => navigate(act.path)}
                  className="dash-btn-flat inline-flex items-center justify-center md:justify-start gap-1.5 min-h-[44px] md:min-h-[36px] md:h-[36px] px-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
                >
                  <Icon className="w-4 h-4 dash-text-secondary shrink-0" />
                  <span className="truncate">{act.label}</span>
                </button>
              );
            })}

            {/* Desktop/Tablet Refresh Button */}
            <button
              type="button"
              onClick={() => fetchMetrics(true)}
              disabled={loading}
              aria-label="Refresh dashboard"
              title={
                refreshStatus === 'success'
                  ? 'Refreshed'
                  : refreshStatus === 'error'
                  ? 'Refresh failed'
                  : 'Refresh'
              }
              className="dash-btn-flat hidden md:inline-flex items-center justify-center w-[36px] h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition active:scale-[0.98] disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
            >
              {refreshStatus === 'success' ? (
                <Check className="w-4 h-4 text-[#0F7B4F] dark:text-[#34D399]" />
              ) : refreshStatus === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#C42B2B] dark:text-[#F87171]" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              )}
            </button>
          </div>
        </div>

        {/* Error Banner (Only when API fails; no fake data) */}
        {errorMsg && (
          <div className="dash-card rounded-[8px] border border-[#FECACA] dark:border-red-900/60 bg-[#FEF2F2] dark:bg-red-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-[13px] shrink-0">
            <div className="flex items-center gap-2 text-[#C42B2B] dark:text-[#F87171] font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchMetrics(true)}
              className="dash-btn-flat px-2.5 py-1 rounded-[6px] border border-[#FCA5A5] dark:border-red-800 text-[12px] font-semibold text-[#C42B2B] dark:text-[#F87171] hover:bg-white/60 dark:hover:bg-red-950/50 transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* Row 2: 4 Equal KPI Summary Cards (~96px height) */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
          {loading && metrics.recentBills.length === 0 && !errorMsg
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] p-4 min-h-[96px] flex flex-col justify-between animate-pulse"
                >
                  <div className="h-3.5 w-24 rounded bg-[#E2E6ED] dark:bg-[#25324D]" />
                  <div className="h-7 w-32 rounded bg-[#E2E6ED] dark:bg-[#25324D] mt-2" />
                </div>
              ))
            : kpiCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => navigate(card.path)}
                  className="dash-card dash-card-clickable text-left rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] p-4 min-h-[96px] flex flex-col justify-between transition-all duration-150 hover:-translate-y-[2px] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6] min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-[12px] font-semibold dash-text-secondary truncate min-w-0">
                      {card.label}
                    </span>
                    {card.id === 'sales' || card.id === 'udhar' ? (
                      <span className="hidden sm:inline text-[11px] font-medium dash-text-secondary tabular-nums shrink-0">
                        {card.helper}
                      </span>
                    ) : (
                      <span className="hidden 2xl:inline text-[11px] font-medium dash-text-secondary truncate">
                        {card.helper}
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[22px] sm:text-[26px] xl:text-[28px] leading-tight font-bold tabular-nums tracking-tight truncate w-full ${card.valueClass}`}
                    title={card.value}
                  >
                    {card.value}
                  </div>
                </button>
              ))}
        </div>

        {/* Row 3: Recent Invoices (2/3) + Customer Udhar List (1/3) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-0">
          {/* Recent Invoices Panel (2/3 = 8 cols) */}
          <section className="dash-card xl:col-span-8 rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] flex flex-col min-h-[280px] xl:min-h-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between gap-2 shrink-0">
              <h2 className="text-[16px] font-semibold dash-text-primary flex items-center gap-2">
                <Receipt className="w-4 h-4 dash-text-secondary" />
                <span>Recent invoices</span>
              </h2>
              <button
                type="button"
                onClick={() => navigate('/bills')}
                className="dash-btn-flat inline-flex items-center gap-1 text-[13px] font-medium text-[#2454D6] dark:text-[#60A5FA] hover:underline"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
              {loading && metrics.recentBills.length === 0 ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-[6px] bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse"
                    />
                  ))}
                </div>
              ) : metrics.recentBills.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4">
                  <p className="text-[14px] dash-text-secondary mb-3">
                    No invoices have been created yet today.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/billing')}
                    className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold transition active:scale-[0.98]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Bill</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                  {metrics.recentBills.map((bill) => {
                    const payMode =
                      bill.payments?.credit > 0
                        ? 'Udhar'
                        : bill.payments?.upi > 0
                        ? 'UPI'
                        : 'Cash';
                    const badgeClasses =
                      bill.payments?.credit > 0
                        ? 'bg-[#FEF2F2] text-[#C42B2B] dark:bg-red-950/40 dark:text-[#F87171]'
                        : bill.payments?.upi > 0
                        ? 'bg-[#EEF2FF] text-[#2454D6] dark:bg-blue-950/40 dark:text-[#60A5FA]'
                        : 'bg-[#ECFDF5] text-[#0F7B4F] dark:bg-emerald-950/40 dark:text-[#34D399]';

                    return (
                      <div
                        key={bill._id}
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate('/bills')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') navigate('/bills');
                        }}
                        className="py-2.5 px-2 -mx-2 rounded-[6px] hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2 py-1 rounded-[6px] bg-[#F3F5F8] dark:bg-[#1A2540] border border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-semibold tabular-nums dash-text-primary shrink-0">
                            #{bill.billNo}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-medium dash-text-primary truncate">
                              {bill.customer?.name || 'Walk-in Customer'}
                            </div>
                            <div className="text-[12px] dash-text-secondary tabular-nums">
                              {new Date(bill.date).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}{' '}
                              • {bill.items?.length || 0} items
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pl-1 md:pl-0">
                          <span
                            className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold ${badgeClasses}`}
                          >
                            {payMode}
                          </span>
                          <span className="text-[14px] font-semibold dash-text-primary tabular-nums min-w-[90px] text-right">
                            {formatInr(bill.grandTotal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Customer Udhar List Panel (1/3 = 4 cols) */}
          <section className="dash-card xl:col-span-4 rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] flex flex-col min-h-[240px] xl:min-h-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between gap-2 shrink-0">
              <h2 className="text-[16px] font-semibold dash-text-primary flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 dash-text-secondary shrink-0" />
                <span className="truncate">Customer udhar list</span>
                {pendingList.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#FEF2F2] text-[#C42B2B] dark:bg-red-950/40 dark:text-[#F87171] tabular-nums shrink-0">
                    {pendingList.length}
                  </span>
                )}
              </h2>
              <button
                type="button"
                onClick={() => navigate('/customers')}
                className="dash-btn-flat inline-flex items-center gap-1 text-[13px] font-medium text-[#2454D6] dark:text-[#60A5FA] hover:underline shrink-0"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
              {loading && pendingList.length === 0 ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-[6px] bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse"
                    />
                  ))}
                </div>
              ) : pendingList.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4">
                  <p className="text-[14px] dash-text-secondary mb-3">
                    No customers have pending udhar balances.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/customers')}
                    className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium transition active:scale-[0.98]"
                  >
                    <span>View customers</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                  {pendingList.map((cust) => {
                    const due = Number(cust.balanceDue || cust.currentBalance || 0);
                    return (
                      <div
                        key={cust._id}
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate('/customers')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') navigate('/customers');
                        }}
                        className="py-2.5 px-2 -mx-2 rounded-[6px] hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition cursor-pointer flex items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium dash-text-primary truncate">
                            {cust.name}
                          </div>
                          <div className="text-[12px] dash-text-secondary tabular-nums truncate">
                            {cust.phone || 'No phone'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[14px] font-semibold text-[#C42B2B] dark:text-[#F87171] tabular-nums">
                            {formatInr(due)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => sendWhatsAppReminder(e, cust)}
                            aria-label={`Send WhatsApp reminder to ${cust.name}`}
                            title="Send WhatsApp reminder"
                            className="dash-btn-flat inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-[6px] bg-[#ECFDF5] hover:bg-[#D1FAE5] dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-[#0F7B4F] dark:text-[#34D399] transition active:scale-[0.98]"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </motion.div>

      {/* Mobile Fixed Bottom New Bill Bar (< 768px) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-sm border-t border-[#E2E6ED] dark:border-[#25324D] px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="dash-btn-flat w-full min-h-[44px] rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 stroke-[2.25]" />
          <span>New Bill</span>
        </button>
      </div>
    </MotionConfig>
  );
}
