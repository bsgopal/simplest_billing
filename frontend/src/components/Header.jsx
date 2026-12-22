import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBilling } from '../context/BillingContext';
import logoImg from '../assets/logo.png';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { 
  Store, 
  LogOut, 
  PauseCircle, 
  PlusCircle, 
  Calendar,
  UserCheck,
  Maximize2,
  Minimize2,
  Globe,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bell,
  Sun,
  Moon
} from 'lucide-react';

const ROUTE_LABELS = {
  '/': 'Dashboard',
  '/billing': 'New Bill (POS)',
  '/bills': 'Bills History',
  '/items': 'Products Master',
  '/categories': 'Categories & Units',
  '/stock': 'Stock Inward',
  '/customers': 'Customers & Ledger',
  '/retailers': 'Retailers',
  '/retailer-ledger': 'Retailer Payment Ledger',
  '/suppliers': 'Suppliers & Vendors',
  '/purchases': 'Purchases Inward',
  '/purchases/new': 'Purchases Inward',
  '/expenses': 'Daily Expenses',
  '/day-close': 'Day Close Tally',
  '/reports': 'Sales & Tax Reports',
  '/settings': 'Settings'
};

export default function Header() {
  const { user, shop, logout, token } = useAuth();
  const { heldBills, resumeHeldBill } = useBilling();
  const { currentLang, selectLanguage, languageList, getLanguageInfo } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [showLangDropdown, setShowLangDropdown] = useState(false);
  const [showDueDropdown, setShowDueDropdown] = useState(false);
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

        // Push browser notification to owner for this week's retailer EMI dues (once per session)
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
      setCurrentDate(now.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }));
    };
    updateTime();
    const interval = setInterval(updateTime, 60000);
    return () => clearInterval(interval);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  return (
    <>
      <header className="h-[54px] bg-white text-[#090D16] border-b border-[#D8DEE9] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.08)] sticky top-0 z-40 px-3 sm:px-5 flex items-center justify-between">
        {/* Left: Brand, History Chevrons & Breadcrumb */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2 cursor-pointer shrink-0" onClick={() => navigate('/')}>
            <img 
              src={logoImg} 
              alt="Logo" 
              className="h-7 sm:h-8 w-auto object-contain rounded-lg border border-[#EAECEF]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-[13px] sm:text-[14px] font-semibold tracking-tight text-[#111827] truncate">
                  {shop?.shopName || 'Simple Retail'}
                </h1>
                <span className="hidden sm:inline-flex px-1.5 py-0.5 text-[10px] font-medium rounded-md uppercase bg-[#EEF2FF] text-[#4F46E5]">
                  {shop?.shopType || 'Retail'}
                </span>
              </div>
              <p className="hidden sm:flex text-[11px] text-[#6B7280] items-center gap-1.5 font-normal">
                <Calendar className="w-3 h-3 text-[#9CA3AF] shrink-0" />
                <span className="tabular-nums">{currentDate}</span>
                <span className="text-[#D1D5DB]">•</span>
                <UserCheck className="w-3 h-3 text-[#9CA3AF] shrink-0" />
                <span className="capitalize">{user?.name} ({user?.role})</span>
              </p>
            </div>
          </div>

          {/* History & Breadcrumb (Desktop) */}
          <div className="hidden lg:flex items-center gap-1.5 pl-3 ml-1 border-l border-[#EAECEF]">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-1 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] transition-colors"
              title="Back"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="p-1 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] transition-colors"
              title="Forward"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-[12px] text-[#9CA3AF] ml-1">/</span>
            <span className="text-[13px] font-medium text-[#111827]">
              {ROUTE_LABELS[location.pathname] || (location.pathname.startsWith('/retailer-ledger') ? 'Retailer Payment Ledger' : 'Overview')}
            </span>
          </div>
        </div>

        {/* Center/Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Held Bills Tray */}
          {heldBills.length > 0 && (
            <button
              onClick={() => setShowHeldModal(true)}
              className="flex items-center gap-1 sm:gap-1.5 h-[32px] px-2.5 bg-[#FFFBEB] text-[#D97706] hover:bg-[#FEF3C7] border border-[#FDE68A] rounded-lg text-[12px] font-medium transition animate-pulse"
              title="Resume held bills"
            >
              <PauseCircle className="w-3.5 h-3.5 text-[#D97706]" />
              <span className="tabular-nums">Held ({heldBills.length})</span>
            </button>
          )}

          {/* Quick New Bill Button */}
          {location.pathname !== '/billing' && (
            <button
              onClick={() => navigate('/billing')}
              className="hidden sm:inline-flex items-center gap-1.5 h-[32px] px-3 bg-[#0891B2] hover:bg-[#0E7490] text-white font-semibold rounded-lg text-[13px] shadow-[0_2px_6px_rgba(8,145,178,0.3)] transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New Bill</span>
            </button>
          )}

          {/* 1-Click Aqua / Dark Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 h-[32px] px-2.5 bg-[#F4FCFD] hover:bg-[#E1F5F8] text-[#071921] rounded-lg text-[12px] font-semibold transition border border-[#99D6E0]"
            title={isDark ? 'Switch to Light Aqua Mode' : 'Switch to Dark Mode'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5 text-[#0891B2]" />}
            <span className="hidden sm:inline">{isDark ? 'Aqua' : 'Dark'}</span>
          </button>

          {/* Owner Weekly Retailer EMI Due Notification Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDueDropdown(!showDueDropdown)}
              className={`relative flex items-center justify-center w-[32px] h-[32px] rounded-lg border transition ${
                weeklyDues.length > 0
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#D97706] hover:bg-[#FEF3C7]'
                  : 'bg-white border-[#E5E7EB] text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#111827]'
              }`}
              title="Retailer EMI Dues This Week"
            >
              <Bell className="w-4 h-4" />
              {weeklyDues.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
                  {weeklyDues.length}
                </span>
              )}
            </button>

            {showDueDropdown && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowDueDropdown(false)} />
                <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-xl shadow-xl border border-[#EAECEF] p-2 z-50 text-xs">
                  <div className="px-2 py-1.5 border-b border-[#F0F1F4] flex items-center justify-between">
                    <span className="font-semibold text-[#111827]">Retailer EMI Due This Week</span>
                    <button
                      type="button"
                      onClick={() => { setShowDueDropdown(false); navigate('/retailer-ledger'); }}
                      className="text-[11px] font-medium text-[#5B5CE6] hover:underline"
                    >
                      Open Ledger
                    </button>
                  </div>
                  {weeklyDues.length === 0 ? (
                    <div className="py-6 text-center text-[#9CA3AF]">
                      No retailer EMIs due this week
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-[#F3F4F6] mt-1">
                      {weeklyDues.map((d) => (
                        <button
                          key={d.planId}
                          type="button"
                          onClick={() => { setShowDueDropdown(false); navigate(`/retailer-ledger/${d.retailerId}`); }}
                          className="w-full py-2 px-2 text-left hover:bg-[#FAFAFC] rounded-lg flex items-center justify-between gap-2 transition"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#111827] truncate">{d.retailerName}</div>
                            <div className="text-[11px] text-[#6B7280] tabular-nums">
                              {d.billNo} • Due {new Date(d.nextDueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-semibold text-[#111827] tabular-nums">
                              ₹{Number(d.installmentAmount || 0).toFixed(2)}
                            </div>
                            <span className={d.urgency === 'overdue' ? 'pill-rose' : 'pill-amber'}>
                              {d.urgency === 'overdue' ? 'Overdue' : 'This Week'}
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

          {/* Quick Language Selector */}
          <div className="relative">
            <button
              onClick={() => setShowLangDropdown(!showLangDropdown)}
              className="flex items-center gap-1 sm:gap-1.5 h-[32px] px-2 sm:px-2.5 bg-white hover:bg-[#F5F6F8] text-[#111827] rounded-lg text-[12px] font-medium transition border border-[#E5E7EB] select-none"
              title="Store Language & Script"
            >
              <Globe className="w-3.5 h-3.5 text-[#5B5CE6] shrink-0" />
              <span className="max-w-[48px] sm:max-w-none truncate">{activeLangInfo?.native || 'தமிழ்'}</span>
              <ChevronDown className="w-3 h-3 text-[#9CA3AF] shrink-0" />
            </button>

            {showLangDropdown && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setShowLangDropdown(false)} 
                />
                <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl shadow-lg border border-[#EAECEF] p-1 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                  <div className="px-2.5 py-1 text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider">
                    Store Language
                  </div>
                  {languageList.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => {
                        selectLanguage(lang.code);
                        setShowLangDropdown(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left font-medium transition ${
                        currentLang === lang.code
                          ? 'bg-[#EEF2FF] text-[#4F46E5] font-semibold'
                          : 'text-[#374151] hover:bg-[#F5F6F8]'
                      }`}
                    >
                      <span>{lang.native} ({lang.label})</span>
                      {currentLang === lang.code && <Check className="w-3.5 h-3.5 text-[#5B5CE6]" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            className="hidden sm:inline-flex items-center justify-center w-[32px] h-[32px] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] border border-transparent hover:border-[#EAECEF] rounded-lg transition"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Logout Button */}
          <button
            onClick={logout}
            className="flex items-center gap-1.5 h-[32px] px-2 sm:px-2.5 bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg text-[12px] font-medium transition shrink-0"
            title="Lock screen / Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock</span>
          </button>
        </div>
      </header>

      {/* Held Bills Modal */}
      {showHeldModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-[#EAECEF] text-[#111827]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F1F4]">
              <h3 className="font-semibold text-[#111827] text-sm flex items-center gap-2">
                <PauseCircle className="w-4 h-4 text-[#D97706]" />
                Held Bills ({heldBills.length})
              </h3>
              <button 
                onClick={() => setShowHeldModal(false)}
                className="text-[#9CA3AF] hover:text-[#111827] font-medium text-base p-1"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
              {heldBills.map((b) => (
                <div 
                  key={b._id}
                  className="p-3 bg-[#FAFAFC] hover:bg-[#F5F6F8] border border-[#EAECEF] hover:border-[#5B5CE6]/40 rounded-lg flex items-center justify-between transition cursor-pointer"
                  onClick={() => {
                    resumeHeldBill(b);
                    setShowHeldModal(false);
                    navigate('/billing');
                  }}
                >
                  <div>
                    <p className="font-medium text-[#111827] text-[13px]">{b.customerName || 'Walk-in'}</p>
                    <p className="text-xs text-[#6B7280] tabular-nums">
                      {b.items?.length || 0} items • {new Date(b.heldAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-[#5B5CE6] text-[13px] tabular-nums">₹{(b.subTotal || 0).toFixed(2)}</p>
                    <span className="text-[11px] font-medium text-[#4F46E5] hover:underline">Resume</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-[#F0F1F4] flex justify-end">
              <button
                onClick={() => setShowHeldModal(false)}
                className="btn-secondary"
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
