import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBilling } from '../context/BillingContext';
import logoImg from '../assets/logo.png';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  LogOut,
  PauseCircle,
  Plus,
  Maximize2,
  Minimize2,
  Globe,
  Check,
  ChevronDown,
  Bell,
  Sun,
  Moon,
  Settings as SettingsIcon,
  Menu,
  X,
  Package,
  Users,
  CalendarClock,
  RefreshCw,
  AlertCircle
} from 'lucide-react';

function getIstDateKey(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(d));
}

export default function Header({ sidebarCollapsed = false, onOpenMobileDrawer }) {
  const { user, shop, logout, token } = useAuth();
  const { heldBills, resumeHeldBill } = useBilling();
  const { currentLang, selectLanguage, languageList, getLanguageInfo, t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [notifTab, setNotifTab] = useState('ALL'); // 'ALL' | 'UNREAD'
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState('');

  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showLangSubmenu, setShowLangSubmenu] = useState(false);
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [weeklyDues, setWeeklyDues] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [pendingCustomers, setPendingCustomers] = useState([]);

  const readStorageKey = `simple_billing_notif_read_${shop?._id || 'default'}_${user?._id || user?.id || 'user'}`;
  const [readIds, setReadIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(readStorageKey) || '[]'));
    } catch {
      return new Set();
    }
  });

  const pushedNotifRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentDate, setCurrentDate] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const activeLangInfo = getLanguageInfo();

  useEffect(() => {
    try {
      setReadIds(new Set(JSON.parse(localStorage.getItem(readStorageKey) || '[]')));
    } catch {
      setReadIds(new Set());
    }
  }, [readStorageKey]);

  const fetchNotificationsData = useCallback(async () => {
    if (!token && !localStorage.getItem('simple_billing_token')) return;
    setNotifLoading(true);
    setNotifError('');
    try {
      const [duesRes, dashRes] = await Promise.allSettled([
        axios.get('/api/retailers/due-this-week'),
        axios.get('/api/reports/dashboard')
      ]);

      if (duesRes.status === 'fulfilled') {
        const dues = duesRes.value.data?.dues || [];
        setWeeklyDues(dues);
        if (
          dues.length > 0 &&
          !pushedNotifRef.current &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          (user?.role === 'owner' || user?.role === 'admin')
        ) {
          pushedNotifRef.current = true;
          const notifyOwner = () => {
            const first = dues[0];
            new window.Notification('Retailer EMI Due This Week', {
              body: `${dues.length} retailer due(s) coming this week. ${first.retailerName}: ₹${Number(first.installmentAmount || 0).toFixed(2)} (${first.billNo})`
            });
          };
          if (window.Notification.permission === 'granted') {
            notifyOwner();
          } else if (window.Notification.permission === 'default') {
            window.Notification.requestPermission().then((perm) => {
              if (perm === 'granted') notifyOwner();
            }).catch(() => {});
          }
        }
      }

      if (dashRes.status === 'fulfilled') {
        setLowStockItems(dashRes.value.data?.lowStockItems || []);
        setPendingCustomers(dashRes.value.data?.pendingCreditCustomers || []);
      }

      if (duesRes.status === 'rejected' && dashRes.status === 'rejected') {
        setNotifError('Unable to load notifications');
      }
    } catch {
      setNotifError('Unable to load notifications');
    } finally {
      setNotifLoading(false);
    }
  }, [token, user?.role]);

  useEffect(() => {
    fetchNotificationsData();
    const handleRefreshDues = () => fetchNotificationsData();
    window.addEventListener('retailer-dues-updated', handleRefreshDues);
    return () => window.removeEventListener('retailer-dues-updated', handleRefreshDues);
  }, [fetchNotificationsData]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentDate(
        now.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!showUserDropdown && !showNotifDropdown) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setShowUserDropdown(false);
        setShowNotifDropdown(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showUserDropdown, showNotifDropdown]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Build unified notifications list from existing API data
  const allNotifications = useMemo(() => {
    const items = [];
    const nowIso = new Date().toISOString();

    heldBills.forEach((b) => {
      items.push({
        id: `held-${b._id}`,
        type: 'held',
        title: `Held Bill: ${b.customerName || 'Walk-in'}`,
        detail: `${b.items?.length || 0} items • ₹${Number(b.subTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        date: b.heldAt || nowIso,
        onOpen: () => setShowHeldModal(true)
      });
    });

    weeklyDues.forEach((d) => {
      items.push({
        id: `emi-${d.planId}`,
        type: 'emi',
        title: `${d.retailerName} (${d.urgency === 'overdue' ? 'Overdue EMI' : 'EMI Due'})`,
        detail: `${d.billNo} • ₹${Number(d.installmentAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} due ${new Date(d.nextDueDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' })}`,
        date: d.nextDueDate || nowIso,
        onOpen: () => navigate(`/retailer-ledger/${d.retailerId}`)
      });
    });

    lowStockItems.forEach((it) => {
      items.push({
        id: `stock-${it._id}`,
        type: 'stock',
        title: `Low Stock: ${it.name}`,
        detail: `${it.currentStock} ${it.unit || 'pcs'} remaining`,
        date: it.updatedAt || nowIso,
        onOpen: () => navigate('/items')
      });
    });

    pendingCustomers.forEach((c) => {
      items.push({
        id: `udhar-${c._id}`,
        type: 'udhar',
        title: `Udhar Due: ${c.name}`,
        detail: `Outstanding ₹${Number(c.balanceDue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        date: c.updatedAt || nowIso,
        onOpen: () => navigate('/customers')
      });
    });

    return items.map((n) => ({ ...n, unread: !readIds.has(n.id) }));
  }, [heldBills, weeklyDues, lowStockItems, pendingCustomers, readIds, navigate]);

  const unreadCount = useMemo(() => allNotifications.filter((n) => n.unread).length, [allNotifications]);

  const markAsRead = (id) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(readStorageKey, JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const markAllAsRead = () => {
    const next = new Set(allNotifications.map((n) => n.id));
    setReadIds(next);
    try {
      localStorage.setItem(readStorageKey, JSON.stringify(Array.from(next)));
    } catch {}
  };

  // Group notifications by Today / Yesterday / Earlier using IST
  const groupedNotifications = useMemo(() => {
    const list = notifTab === 'UNREAD' ? allNotifications.filter((n) => n.unread) : allNotifications;
    const todayKey = getIstDateKey(new Date());
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yesterdayKey = getIstDateKey(yDate);

    const groups = { Today: [], Yesterday: [], Earlier: [] };
    list.forEach((n) => {
      const k = getIstDateKey(n.date);
      if (k === todayKey) groups.Today.push(n);
      else if (k === yesterdayKey) groups.Yesterday.push(n);
      else groups.Earlier.push(n);
    });
    return groups;
  }, [allNotifications, notifTab]);

  const shopName = shop?.shopName || 'Simple Retail';
  const shopType = shop?.shopType || 'PETTI';
  const displayUser = user?.name || 'Shop Owner';
  const userInitials = displayUser
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'SO';

  return (
    <>
      <header className="dash-header dash-shell h-[56px] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] border-b border-[#E5E7EB] dark:border-[#25324D] sticky top-0 z-40 flex items-center justify-between shrink-0">
        {/* Left Brand Block */}
        <div className="flex items-center h-full min-w-0">
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            aria-label="Open navigation menu"
            title="Menu"
            className="dash-btn-flat md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] ml-1 text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] rounded-[6px] transition"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div
            onClick={() => navigate('/')}
            title={`${shopName} (${shopType})`}
            className={`flex items-center h-full cursor-pointer transition-[width] duration-200 min-w-0 ${
              sidebarCollapsed
                ? 'md:w-[64px] md:justify-center md:px-0 md:border-r md:border-[#E5E7EB] dark:md:border-[#25324D]'
                : 'md:w-[240px] md:px-3 md:border-r md:border-[#E5E7EB] dark:md:border-[#25324D]'
            } px-2 gap-2.5`}
          >
            {/* 40px Logo in soft blue rounded tile */}
            <div className="w-10 h-10 rounded-[8px] bg-[#EEF3FF] dark:bg-[#1E2B48] p-1 flex items-center justify-center shrink-0">
              <img src={logoImg} alt="Simple Billing" className="w-full h-full object-contain" />
            </div>

            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[16px] font-bold text-[#18202F] dark:text-[#F1F5F9] leading-tight truncate">
                    Simple Billing
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-[4px] bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] shrink-0">
                    {shopType}
                  </span>
                </div>
                <div
                  title={shopName}
                  className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] truncate leading-tight"
                >
                  {shopName}
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center pl-4 text-[12px] font-medium text-[#5B6474] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
            {currentDate}
          </div>
        </div>

        {/* Right Side Controls */}
        <div className="flex items-center gap-2 pr-2 sm:pr-5 shrink-0">
          {location.pathname !== '/billing' && (
            <button
              type="button"
              onClick={() => navigate('/billing')}
              className="dash-btn-flat hidden md:inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold transition active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span>New Bill</span>
            </button>
          )}

          {/* Notifications Bell with 99+ Max Badge */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifDropdown((prev) => !prev);
                setShowUserDropdown(false);
              }}
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
              title={t('notifications', 'Notifications')}
              className="dash-btn-flat relative inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[36px] md:min-h-[36px] md:w-[36px] md:h-[36px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C42B2B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifDropdown && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowNotifDropdown(false)} />
                <div className="dash-dropdown fixed inset-0 md:inset-auto md:absolute md:right-0 md:mt-2 md:w-[360px] md:max-h-[520px] md:rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] z-50 flex flex-col shadow-xl">
                  {/* Fixed Header */}
                  <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-[#25324D] shrink-0 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold">{t('notifications', 'Notifications')}</span>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllAsRead}
                            className="text-[12px] font-medium text-[#2454D6] hover:underline"
                          >
                            {t('markAllAsRead', 'Mark all as read')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotifDropdown(false)}
                          className="md:hidden p-1 text-[#5B6474]"
                          aria-label="Close notifications"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[12px]">
                      <button
                        type="button"
                        onClick={() => setNotifTab('ALL')}
                        className={`px-3 py-1 rounded-[4px] font-medium ${notifTab === 'ALL' ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold' : 'text-[#5B6474]'}`}
                      >
                        {t('all', 'All')} ({allNotifications.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotifTab('UNREAD')}
                        className={`px-3 py-1 rounded-[4px] font-medium ${notifTab === 'UNREAD' ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold' : 'text-[#5B6474]'}`}
                      >
                        {t('unread', 'Unread')} ({unreadCount})
                      </button>
                    </div>
                  </div>

                  {/* Scrolling List */}
                  <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar p-2 space-y-3">
                    {notifLoading ? (
                      <div className="p-2 space-y-2 animate-pulse">
                        {Array.from({ length: 4 }).map((_, i) => (
                          <div key={i} className="h-12 bg-[#F3F4F6] dark:bg-[#1B2742] rounded-[6px]" />
                        ))}
                      </div>
                    ) : notifError ? (
                      <div className="py-10 px-4 text-center space-y-2">
                        <AlertCircle className="w-7 h-7 text-[#C42B2B] mx-auto" />
                        <p className="text-[13px] text-[#C42B2B]">{notifError}</p>
                        <button
                          type="button"
                          onClick={fetchNotificationsData}
                          className="h-[32px] px-3 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{t('retry', 'Retry')}</span>
                        </button>
                      </div>
                    ) : Object.values(groupedNotifications).every((arr) => arr.length === 0) ? (
                      <div className="py-12 text-center text-[13px] text-[#5B6474]">
                        {t('noNotifications', 'No notifications')}
                      </div>
                    ) : (
                      ['Today', 'Yesterday', 'Earlier'].map((groupKey) => {
                        const groupItems = groupedNotifications[groupKey];
                        if (!groupItems || groupItems.length === 0) return null;
                        return (
                          <div key={groupKey} className="space-y-1">
                            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#5B6474]">
                              {groupKey === 'Today' ? t('today', 'Today') : groupKey === 'Yesterday' ? t('yesterday', 'Yesterday') : t('earlier', 'Earlier')}
                            </div>
                            {groupItems.map((n) => {
                              const TypeIcon =
                                n.type === 'emi' ? CalendarClock : n.type === 'stock' ? Package : n.type === 'udhar' ? Users : PauseCircle;
                              return (
                                <button
                                  key={n.id}
                                  type="button"
                                  onClick={() => {
                                    markAsRead(n.id);
                                    setShowNotifDropdown(false);
                                    n.onOpen();
                                  }}
                                  className="w-full p-2.5 rounded-[6px] text-left hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742] flex items-start gap-2.5 transition"
                                >
                                  <div className="w-8 h-8 rounded-[6px] bg-[#EEF3FF] dark:bg-[#1E2B48] text-[#2454D6] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                                    <TypeIcon className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[13px] font-semibold truncate">{n.title}</span>
                                      {n.unread && <span className="w-2 h-2 rounded-full bg-[#2454D6] shrink-0" />}
                                    </div>
                                    <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] line-clamp-2">{n.detail}</p>
                                    <span className="text-[11px] text-[#5B6474] tabular-nums">
                                      {new Date(n.date).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="dash-btn-flat hidden md:inline-flex items-center justify-center w-[36px] h-[36px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* User Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowUserDropdown((prev) => !prev);
                setShowNotifDropdown(false);
                setShowLangSubmenu(false);
              }}
              aria-label="User menu"
              aria-expanded={showUserDropdown}
              className="dash-btn-flat inline-flex items-center gap-2 min-h-[44px] md:min-h-[36px] md:h-[36px] px-2 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition"
            >
              <span className="w-6 h-6 rounded-full bg-[#2454D6] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                {userInitials}
              </span>
              <span className="hidden sm:inline text-[13px] font-medium max-w-[110px] truncate">{displayUser}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#5B6474] shrink-0" />
            </button>

            {showUserDropdown && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowUserDropdown(false)} />
                <div className="dash-dropdown absolute right-0 mt-2 w-[230px] max-w-[calc(100vw-16px)] rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1.5 z-50 text-[13px] shadow-lg">
                  <div className="px-2.5 py-2 border-b border-[#E5E7EB] dark:border-[#25324D] mb-1">
                    <div className="font-semibold truncate">{displayUser}</div>
                    <div className="text-[11px] text-[#5B6474] capitalize">{user?.role || 'Owner'}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowLangSubmenu((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742]"
                  >
                    <span className="flex items-center gap-2"><Globe className="w-4 h-4 text-[#5B6474]" /><span>Language</span></span>
                    <span className="text-[11px] font-medium text-[#5B6474]">{activeLangInfo?.native || 'English'}</span>
                  </button>

                  {showLangSubmenu && (
                    <div className="my-1 ml-2 pl-2 border-l border-[#E5E7EB] space-y-0.5 max-h-44 overflow-y-auto">
                      {languageList.map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            selectLanguage(lang.code);
                            setShowLangSubmenu(false);
                          }}
                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-[6px] text-[12px] text-left ${
                            currentLang === lang.code ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold' : 'hover:bg-[#F3F5F8]'
                          }`}
                        >
                          <span>{lang.native} ({lang.label})</span>
                          {currentLang === lang.code && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742]"
                  >
                    <span className="flex items-center gap-2">
                      {isDark ? <Sun className="w-4 h-4 text-[#F2A900]" /> : <Moon className="w-4 h-4 text-[#5B6474]" />}
                      <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      navigate('/settings');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742]"
                  >
                    <SettingsIcon className="w-4 h-4 text-[#5B6474]" />
                    <span>Settings</span>
                  </button>

                  <div className="my-1 border-t border-[#E5E7EB] dark:border-[#25324D]" />

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:text-[#C42B2B] hover:bg-[#FEF2F2] font-medium"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Lock</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Held Bills Modal */}
      {showHeldModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="dash-dropdown bg-white dark:bg-[#131C31] rounded-[8px] max-w-md w-full p-5 border border-[#E5E7EB] dark:border-[#25324D]">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <PauseCircle className="w-4 h-4 text-[#2454D6]" />
                Held Bills ({heldBills.length})
              </h3>
              <button type="button" onClick={() => setShowHeldModal(false)} className="text-[#5B6474] p-1">✕</button>
            </div>
            <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
              {heldBills.map((b) => (
                <div
                  key={b._id}
                  onClick={() => {
                    resumeHeldBill(b);
                    setShowHeldModal(false);
                    navigate('/billing');
                  }}
                  className="p-3 bg-[#F7F8FA] hover:bg-[#EEF3FF] border border-[#E5E7EB] rounded-[6px] flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <p className="font-medium text-[13px]">{b.customerName || 'Walk-in'}</p>
                    <p className="text-xs text-[#5B6474] tabular-nums">
                      {b.items?.length || 0} items • {new Date(b.heldAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-[#2454D6] text-[13px] tabular-nums">₹{(b.subTotal || 0).toFixed(2)}</p>
                    <span className="text-[11px] font-medium text-[#2454D6]">Resume</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
