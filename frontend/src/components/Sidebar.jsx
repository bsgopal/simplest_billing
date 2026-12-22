import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, MotionConfig } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import {
  LayoutDashboard,
  Receipt,
  History,
  Package,
  Barcode,
  Layers,
  Users,
  Truck,
  ShoppingBag,
  TrendingDown,
  BarChart3,
  SunMoon,
  Settings,
  Store,
  CalendarClock,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  X
} from 'lucide-react';

export default function Sidebar({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentLang } = useLanguage();
  const isIndianLang = currentLang && currentLang !== 'en';

  const menuGroups = [
    {
      id: 'main',
      isSingle: true,
      label: 'Dashboard',
      icon: LayoutDashboard,
      path: '/'
    },
    {
      id: 'inventory',
      label: 'Products & inventory',
      icon: Package,
      children: [
        { label: 'Products master', icon: Package, path: '/items' },
        { label: 'Categories & units', icon: Layers, path: '/categories' },
        { label: 'Stock inward', icon: Barcode, path: '/stock', badge: 'Live' }
      ]
    },
    {
      id: 'billing',
      label: 'Sales & invoices',
      icon: Receipt,
      children: [
        { label: 'New bill', icon: Receipt, path: '/billing', badge: 'POS' },
        { label: 'Bills history', icon: History, path: '/bills' },
        { label: 'Day close tally', icon: SunMoon, path: '/day-close' }
      ]
    },
    {
      id: 'parties',
      label: 'Parties & ledger',
      icon: Users,
      children: [
        { label: 'Customers & ledger', icon: Users, path: '/customers' },
        { label: 'Retailers', icon: Store, path: '/retailers' },
        { label: 'Retailer ledger', icon: CalendarClock, path: '/retailer-ledger', badge: 'EMI' },
        { label: 'Suppliers & vendors', icon: Truck, path: '/suppliers' },
        { label: 'Purchases inward', icon: ShoppingBag, path: '/purchases' }
      ]
    },
    {
      id: 'reports',
      label: 'Accounts & reports',
      icon: BarChart3,
      children: [
        { label: 'Sales & tax reports', icon: BarChart3, path: '/reports' },
        { label: 'Daily expenses', icon: TrendingDown, path: '/expenses' }
      ]
    },
    {
      id: 'settings',
      isSingle: true,
      label: 'Settings & language',
      icon: Settings,
      path: '/settings'
    }
  ];

  const [openGroups, setOpenGroups] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('simple_billing_sidebar_groups') || 'null');
      if (saved && typeof saved === 'object') return saved;
    } catch {}
    return { inventory: true, billing: true, parties: true, reports: true };
  });

  // Auto-expand group containing active route and keep active item visible
  useEffect(() => {
    menuGroups.forEach((group) => {
      if (group.children && group.children.some((c) => location.pathname === c.path || (c.path === '/retailer-ledger' && location.pathname.startsWith('/retailer-ledger')))) {
        setOpenGroups((prev) => {
          const next = { ...prev, [group.id]: true };
          try {
            localStorage.setItem('simple_billing_sidebar_groups', JSON.stringify(next));
          } catch {}
          return next;
        });
      }
    });
    const timer = setTimeout(() => {
      const activeEl = document.querySelector('aside.dash-sidebar button[data-active="true"]');
      activeEl?.scrollIntoView({ block: 'nearest' });
    }, 60);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  // Close mobile drawer on Escape & lock background scroll while open
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onCloseMobile) {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  const toggleGroup = (groupId) => {
    if (collapsed && onToggleCollapse) {
      onToggleCollapse();
      setOpenGroups((prev) => {
        const next = { ...prev, [groupId]: true };
        try { localStorage.setItem('simple_billing_sidebar_groups', JSON.stringify(next)); } catch {}
        return next;
      });
      return;
    }
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try { localStorage.setItem('simple_billing_sidebar_groups', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const handleNavigate = (path) => {
    navigate(path);
    if (onCloseMobile) onCloseMobile();
  };

  const isPathActive = (path) => {
    if (path === '/retailer-ledger') {
      return location.pathname.startsWith('/retailer-ledger');
    }
    return location.pathname === path;
  };

  const renderNavContent = (isCollapsedMode, isMobileDrawer = false) => (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col h-full">
        {isMobileDrawer && (
          <div className="h-[56px] px-4 border-b border-[#E5E7EB] dark:border-white/10 flex items-center justify-between shrink-0">
            <span className="text-[14px] font-semibold text-[#18202F] dark:text-white">Navigation</span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="dash-btn-flat min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[6px] text-[#5B6474] dark:text-white/80 hover:text-[#18202F] dark:hover:text-white hover:bg-[#F3F4F6] dark:hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto thin-scrollbar px-2 py-3 space-y-1">
          {menuGroups.map((group) => {
            if (group.isSingle) {
              const Icon = group.icon;
              const active = isPathActive(group.path);
              return (
                <button
                  key={group.path}
                  type="button"
                  data-active={active}
                  onClick={() => handleNavigate(group.path)}
                  title={isCollapsedMode ? group.label : undefined}
                  aria-label={group.label}
                  className={`dash-btn-flat relative w-full flex items-center ${
                    isCollapsedMode ? 'justify-center px-0' : 'px-3 gap-2.5'
                  } min-h-[44px] md:min-h-[38px] rounded-[6px] text-[14px] transition-colors active:scale-[0.98] ${
                    active
                      ? 'text-[#2454D6] dark:text-[#93C5FD] font-semibold border-l-[3px] border-[#2454D6]'
                      : 'text-[#1E293B] dark:text-white/80 hover:bg-[#F3F4F6] dark:hover:bg-white/10 font-medium border-l-[3px] border-transparent'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={isMobileDrawer ? 'mobile-sidebar-active' : 'desktop-sidebar-active'}
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute inset-0 rounded-[6px] bg-[#EEF3FF] dark:bg-[#1E2B48] z-0"
                    />
                  )}
                  <Icon className={`w-4 h-4 shrink-0 relative z-10 ${active ? 'text-[#2454D6] dark:text-[#93C5FD]' : 'text-[#5B6474] dark:text-white/75'}`} strokeWidth={1.85} />
                  {!isCollapsedMode && (
                    <span className="truncate relative z-10">{group.label}</span>
                  )}
                </button>
              );
            }

            const isOpen = !!openGroups[group.id];
            const hasActiveChild = group.children.some((c) => isPathActive(c.path));
            const GroupIcon = group.icon;

            if (isCollapsedMode) {
              return (
                <div key={group.id} className="pt-1 space-y-1 border-t border-[#E5E7EB] dark:border-white/10">
                  {group.children.map((child) => {
                    const ChildIcon = child.icon;
                    const active = isPathActive(child.path);
                    return (
                      <button
                        key={child.path}
                        type="button"
                        onClick={() => handleNavigate(child.path)}
                        title={child.label}
                        aria-label={child.label}
                        className={`dash-btn-flat relative w-full flex items-center justify-center min-h-[38px] rounded-[6px] transition-colors active:scale-[0.98] ${
                          active
                            ? 'text-[#2454D6] dark:text-[#93C5FD]'
                            : 'text-[#5B6474] dark:text-white/75 hover:text-[#18202F] dark:hover:text-white hover:bg-[#F3F4F6] dark:hover:bg-white/10'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={isMobileDrawer ? 'mobile-sidebar-active' : 'desktop-sidebar-active'}
                            transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                            className="absolute inset-0 rounded-[6px] bg-[#EEF3FF] dark:bg-[#1E2B48] z-0"
                          />
                        )}
                        <ChildIcon className="w-4 h-4 shrink-0 relative z-10" strokeWidth={1.85} />
                      </button>
                    );
                  })}
                </div>
              );
            }

            return (
              <div key={group.id} className="pt-2 mt-1 border-t border-[#E5E7EB] dark:border-white/10">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`dash-btn-flat w-full flex items-center justify-between px-3 py-1.5 font-bold rounded-[6px] transition-colors ${
                    isIndianLang ? 'text-[13px]' : 'text-[12px] uppercase tracking-wide'
                  } ${
                    hasActiveChild ? 'text-[#2454D6] dark:text-[#93C5FD]' : 'text-[#475569] dark:text-white/70 hover:text-[#1E293B]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <GroupIcon className={`w-3.5 h-3.5 shrink-0 ${hasActiveChild ? 'text-[#2454D6]' : 'text-[#475569]'}`} strokeWidth={1.75} />
                    <span className="truncate whitespace-nowrap">{group.label}</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {/* Smooth 200ms CSS Grid Accordion */}
                <div
                  className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                    isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="mt-0.5 space-y-0.5 pl-3">
                      {group.children.map((child) => {
                        const ChildIcon = child.icon;
                        const active = isPathActive(child.path);
                        return (
                          <button
                            key={child.path}
                            type="button"
                            data-active={active}
                            onClick={() => handleNavigate(child.path)}
                            className={`dash-btn-flat relative w-full flex items-center justify-between px-2.5 min-h-[44px] md:min-h-[36px] rounded-[6px] text-[14px] transition-colors active:scale-[0.98] ${
                              active
                                ? 'text-[#2454D6] dark:text-[#93C5FD] font-semibold border-l-[3px] border-[#2454D6]'
                                : 'text-[#1E293B] dark:text-white/80 hover:bg-[#F3F4F6] dark:hover:bg-white/10 font-normal border-l-[3px] border-transparent'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId={isMobileDrawer ? 'mobile-sidebar-active' : 'desktop-sidebar-active'}
                                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                                className="absolute inset-0 rounded-[6px] bg-[#EEF3FF] dark:bg-[#1E2B48] z-0"
                              />
                            )}
                            <span className="flex items-center gap-2.5 min-w-0 relative z-10">
                              <ChildIcon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2454D6] dark:text-[#93C5FD]' : 'text-[#5B6474] dark:text-white/70'}`} strokeWidth={1.75} />
                              <span className="truncate">{child.label}</span>
                            </span>
                            {child.badge && (
                              <span
                                className={`relative z-10 text-[10px] px-1.5 py-0.5 rounded-[4px] font-semibold shrink-0 ${
                                  active
                                    ? 'bg-[#2454D6]/10 text-[#2454D6] dark:bg-[#93C5FD]/15 dark:text-[#93C5FD]'
                                    : 'bg-[#F3F4F6] text-[#5B6474] dark:bg-white/10 dark:text-white/90'
                                }`}
                              >
                                {child.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Footer: Online status + Collapse toggle */}
        <div className={`px-3 py-2.5 border-t border-[#E5E7EB] dark:border-white/10 flex items-center ${isCollapsedMode ? 'justify-center flex-col gap-2' : 'justify-between'} shrink-0`}>
          <div className="flex items-center gap-2 text-[12px] font-medium text-[#18202F] dark:text-white/85" title="Online">
            <span className="w-2 h-2 rounded-full bg-[#0F7B4F] dark:bg-[#10B981] shrink-0" />
            {!isCollapsedMode && <span>Online</span>}
          </div>

          {!isMobileDrawer && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsedMode ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsedMode ? 'Expand sidebar' : 'Collapse sidebar'}
              className="dash-btn-flat p-1.5 rounded-[6px] text-[#5B6474] dark:text-white/70 hover:text-[#18202F] dark:hover:text-white hover:bg-[#F3F4F6] dark:hover:bg-white/10 transition"
            >
              {isCollapsedMode ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </MotionConfig>
  );

  return (
    <>
      {/* Desktop / Tablet Sidebar (md+) */}
      <aside
        className={`dash-sidebar dash-shell hidden md:flex flex-col bg-white dark:bg-[#0D1528] text-[#18202F] dark:text-white border-r border-[#E5E7EB] dark:border-[#25324D] h-[calc(100dvh-56px)] sticky top-[56px] shrink-0 transition-[width] duration-200 select-none ${
          collapsed ? 'w-[64px]' : 'w-[240px]'
        }`}
      >
        {renderNavContent(collapsed, false)}
      </aside>

      {/* Mobile Drawer (< 768px) */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] animate-in fade-in duration-150"
            onClick={onCloseMobile}
          />
          {/* Drawer Panel */}
          <aside className="dash-sidebar dash-shell relative z-10 w-[264px] max-w-[85vw] h-[100dvh] bg-white dark:bg-[#0D1528] text-[#18202F] dark:text-white shadow-2xl flex flex-col animate-in slide-in-from-left duration-200">
            {renderNavContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
