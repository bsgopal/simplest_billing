import React, { useState, useEffect, useRef } from 'react';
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
  Menu
} from 'lucide-react';

export default function Header({ sidebarCollapsed = false, onOpenMobileDrawer }) {
  const { user, shop, logout, token } = useAuth();
  const { heldBills, resumeHeldBill } = useBilling();
  const { currentLang, selectLanguage, languageList, getLanguageInfo } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showLangSubmenu, setShowLangSubmenu] = useState(false);
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [weeklyDues, setWeeklyDues] = useState([]);
  const pushedNotifRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentDate, setCurrentDate] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const activeLangInfo = getLanguageInfo();

  useEffect(() => {
    const fetchWeeklyDues = async () => {
      if (!token && !localStorage.getItem('simple_billing_token')) return;
      try {
        const res = await axios.get('/api/retailers/due-this-week');
        const dues = res.data?.dues || [];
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
      } catch {
        // Ignore silent background poll error
      }
    };

    fetchWeeklyDues();

    const handleRefreshDues = () => fetchWeeklyDues();
    window.addEventListener('retailer-dues-updated', handleRefreshDues);
    return () => window.removeEventListener('retailer-dues-updated', handleRefreshDues);
  }, [token, user?.role]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentDate(
        now.toLocaleDateString('en-IN', {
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

  const shopName = shop?.shopName || 'Simple Retail';
  const shopType = shop?.shopType || 'PETTI';
  const displayUser = user?.name || 'Shop Owner';
  const userInitials = displayUser
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'SO';

  // Existing notification state only: dot shows when there are held bills or weekly EMI dues
  const hasNotifications = heldBills.length > 0 || weeklyDues.length > 0;
  const totalNotifCount = heldBills.length + weeklyDues.length;

  return (
    <>
      <header className="dash-header dash-shell h-[56px] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] border-b border-[#E2E6ED] dark:border-[#25324D] sticky top-0 z-40 flex items-center justify-between shrink-0">
        {/* Left Block: Matches Sidebar Width (240px or 64px) on md+ */}
        <div className="flex items-center h-full min-w-0">
          {/* Mobile Menu Button (< 768px) */}
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            aria-label="Open navigation menu"
            title="Menu"
            className="dash-btn-flat md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] ml-1 text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] rounded-[6px] transition active:scale-[0.98]"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Brand Block */}
          <div
            onClick={() => navigate('/')}
            title={`${shopName} (${shopType})`}
            className={`flex items-center h-full cursor-pointer transition-[width] duration-200 min-w-0 ${
              sidebarCollapsed
                ? 'md:w-[64px] md:justify-center md:px-0 md:border-r md:border-[#E2E6ED] dark:md:border-[#25324D]'
                : 'md:w-[240px] md:px-4 md:border-r md:border-[#E2E6ED] dark:md:border-[#25324D]'
            } px-2 gap-2.5`}
          >
            <img
              src={logoImg}
              alt={shopName}
              className="h-7 w-7 object-contain rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white shrink-0"
            />
            <div className={`min-w-0 flex-1 flex items-center gap-1.5 ${sidebarCollapsed ? 'md:hidden' : ''}`}>
              <span
                title={shopName}
                className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9] truncate max-w-[130px] sm:max-w-none"
              >
                {shopName}
              </span>
              <span className="hidden sm:inline-flex px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-[4px] bg-[#EEF2FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] shrink-0">
                {shopType}
              </span>
            </div>
          </div>

          {/* Today's Date after Left Block */}
          <div className="hidden md:flex items-center pl-4 text-[12px] font-medium text-[#5B6474] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
            {currentDate}
          </div>
        </div>

        {/* Right Side: 8px gaps */}
        <div className="flex items-center gap-2 pr-2 sm:pr-5 shrink-0">
          {/* Primary CTA: New Bill (Desktop/Tablet only; fixed bottom on mobile) */}
          {location.pathname !== '/billing' && (
            <button
              type="button"
              onClick={() => navigate('/billing')}
              className="dash-btn-flat hidden md:inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span>New Bill</span>
            </button>
          )}

          {/* Notifications (36px icon button desktop, 44px mobile) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifDropdown((prev) => !prev);
                setShowUserDropdown(false);
              }}
              aria-label={`Notifications${totalNotifCount > 0 ? ` (${totalNotifCount})` : ''}`}
              title="Notifications"
              className="dash-btn-flat relative inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[36px] md:min-h-[36px] md:w-[36px] md:h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
            >
              <Bell className="w-4 h-4" />
              {hasNotifications && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 md:top-1.5 md:right-1.5 w-2 h-2 rounded-full bg-[#C42B2B] ring-2 ring-white dark:ring-[#131C31]"
                />
              )}
            </button>

            {showNotifDropdown && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowNotifDropdown(false)} />
                <div className="dash-dropdown absolute right-0 mt-2 w-[300px] max-w-[calc(100vw-16px)] rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-2 z-50 text-[12px] origin-top-right animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-2 py-1.5 border-b border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between">
                    <span className="font-semibold text-[#18202F] dark:text-[#F1F5F9]">Notifications</span>
                    {weeklyDues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotifDropdown(false);
                          navigate('/retailer-ledger');
                        }}
                        className="text-[11px] font-medium text-[#2454D6] dark:text-[#60A5FA] hover:underline"
                      >
                        Retailer ledger
                      </button>
                    )}
                  </div>

                  {!hasNotifications ? (
                    <div className="py-6 text-center text-[#5B6474] dark:text-[#94A3B8]">
                      No pending notifications
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E6ED] dark:divide-[#25324D] mt-1">
                      {heldBills.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowNotifDropdown(false);
                            setShowHeldModal(true);
                          }}
                          className="w-full py-2 px-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] rounded-[6px] flex items-center justify-between gap-2 transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PauseCircle className="w-4 h-4 text-[#D97706] shrink-0" />
                            <div className="min-w-0">
                              <div className="font-medium text-[#18202F] dark:text-[#F1F5F9] truncate">
                                Held Bills ({heldBills.length})
                              </div>
                              <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8]">
                                Tap to resume parked bill
                              </div>
                            </div>
                          </div>
                        </button>
                      )}

                      {weeklyDues.map((d) => (
                        <button
                          key={d.planId}
                          type="button"
                          onClick={() => {
                            setShowNotifDropdown(false);
                            navigate(`/retailer-ledger/${d.retailerId}`);
                          }}
                          className="w-full py-2 px-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] rounded-[6px] flex items-center justify-between gap-2 transition"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#18202F] dark:text-[#F1F5F9] truncate">
                              {d.retailerName}
                            </div>
                            <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                              {d.billNo} • Due {new Date(d.nextDueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-semibold text-[#18202F] dark:text-[#F1F5F9] tabular-nums">
                              ₹{Number(d.installmentAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <span className={`text-[10px] font-semibold ${d.urgency === 'overdue' ? 'text-[#C42B2B] dark:text-[#F87171]' : 'text-[#B45309] dark:text-[#FBBF24]'}`}>
                              {d.urgency === 'overdue' ? 'Overdue' : 'Due this week'}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Fullscreen Toggle (Desktop/Tablet) */}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="dash-btn-flat hidden md:inline-flex items-center justify-center w-[36px] h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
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
              className="dash-btn-flat inline-flex items-center gap-2 min-h-[44px] md:min-h-[36px] md:h-[36px] px-2 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
            >
              <span className="w-6 h-6 rounded-full bg-[#14213D] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                {userInitials}
              </span>
              <span className="hidden sm:inline text-[13px] font-medium max-w-[110px] truncate">
                {displayUser}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#5B6474] dark:text-[#94A3B8] shrink-0" />
            </button>

            {showUserDropdown && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowUserDropdown(false)} />
                <div className="dash-dropdown absolute right-0 mt-2 w-[230px] max-w-[calc(100vw-16px)] rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1.5 z-50 text-[13px] origin-top-right animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-2.5 py-2 border-b border-[#E2E6ED] dark:border-[#25324D] mb-1">
                    <div className="font-semibold text-[#18202F] dark:text-[#F1F5F9] truncate">{displayUser}</div>
                    <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] capitalize">{user?.role || 'Owner'}</div>
                  </div>

                  {/* Language */}
                  <button
                    type="button"
                    onClick={() => setShowLangSubmenu((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-[#5B6474] dark:text-[#94A3B8]" />
                      <span>Language</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8]">
                      {activeLangInfo?.native || 'English'}
                    </span>
                  </button>

                  {showLangSubmenu && (
                    <div className="my-1 ml-2 pl-2 border-l border-[#E2E6ED] dark:border-[#25324D] space-y-0.5 max-h-44 overflow-y-auto">
                      {languageList.map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            selectLanguage(lang.code);
                            setShowLangSubmenu(false);
                          }}
                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-[6px] text-[12px] text-left transition ${
                            currentLang === lang.code
                              ? 'bg-[#EEF2FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                              : 'text-[#18202F] dark:text-[#E2E8F0] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742]'
                          }`}
                        >
                          <span>{lang.native} ({lang.label})</span>
                          {currentLang === lang.code && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Dark Mode */}
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition"
                  >
                    <span className="flex items-center gap-2">
                      {isDark ? (
                        <Sun className="w-4 h-4 text-[#F2A900]" />
                      ) : (
                        <Moon className="w-4 h-4 text-[#5B6474]" />
                      )}
                      <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
                    </span>
                  </button>

                  {/* Settings */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      navigate('/settings');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] transition"
                  >
                    <SettingsIcon className="w-4 h-4 text-[#5B6474] dark:text-[#94A3B8]" />
                    <span>Settings</span>
                  </button>

                  <div className="my-1 border-t border-[#E2E6ED] dark:border-[#25324D]" />

                  {/* Lock: neutral normally, turns red ONLY on hover */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[#18202F] dark:text-[#F1F5F9] hover:text-[#C42B2B] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 transition font-medium"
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
          <div className="dash-dropdown bg-white dark:bg-[#131C31] rounded-[8px] max-w-md w-full p-5 border border-[#E2E6ED] dark:border-[#25324D] text-[#18202F] dark:text-[#F1F5F9]">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E6ED] dark:border-[#25324D]">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <PauseCircle className="w-4 h-4 text-[#D97706]" />
                Held Bills ({heldBills.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHeldModal(false)}
                className="text-[#5B6474] hover:text-[#18202F] dark:hover:text-white font-medium text-base p-1"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
              {heldBills.map((b) => (
                <div
                  key={b._id}
                  className="p-3 bg-[#F8FAFC] dark:bg-[#1A2540] hover:bg-[#F3F5F8] dark:hover:bg-[#223052] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] flex items-center justify-between transition cursor-pointer"
                  onClick={() => {
                    resumeHeldBill(b);
                    setShowHeldModal(false);
                    navigate('/billing');
                  }}
                >
                  <div>
                    <p className="font-medium text-[13px]">{b.customerName || 'Walk-in'}</p>
                    <p className="text-xs text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                      {b.items?.length || 0} items • {new Date(b.heldAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-[#2454D6] dark:text-[#60A5FA] text-[13px] tabular-nums">
                      ₹{(b.subTotal || 0).toFixed(2)}
                    </p>
                    <span className="text-[11px] font-medium text-[#2454D6] dark:text-[#60A5FA] hover:underline">Resume</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-[#E2E6ED] dark:border-[#25324D] flex justify-end">
              <button
                type="button"
                onClick={() => setShowHeldModal(false)}
                className="px-3.5 py-1.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[13px] font-medium hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
