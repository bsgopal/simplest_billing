import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Receipt, 
  History, 
  Package, 
  Users, 
  Menu, 
  X,
  Truck, 
  ShoppingBag,
  TrendingDown, 
  BarChart3, 
  SunMoon, 
  Settings,
  Layers,
  Barcode,
  Store,
  CalendarClock,
  ChevronRight
} from 'lucide-react';

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Clean flat bottom bar navigation matching modern mobile standards
  const navItems = [
    { label: 'Home', icon: LayoutDashboard, path: '/' },
    { label: 'Bills', icon: History, path: '/bills' },
    { label: 'New Bill', icon: Receipt, path: '/billing', isHighlight: true },
    { label: 'Products', icon: Package, path: '/items' },
    { label: 'Customers', icon: Users, path: '/customers' }
  ];

  // Mobile drawer categories matching JSON tree format
  const drawerGroups = [
    {
      title: 'Products & Inventory',
      icon: Package,
      items: [
        { label: 'Products Master', path: '/items', icon: Package },
        { label: 'Categories & Units', path: '/categories', icon: Layers },
        { label: 'Stock Inward (Scan)', path: '/stock', icon: Barcode, badge: 'Live' }
      ]
    },
    {
      title: 'Sales & Billing',
      icon: Receipt,
      items: [
        { label: 'New Bill (Easy POS)', path: '/billing', icon: Receipt, badge: 'Fast' },
        { label: 'Bills History', path: '/bills', icon: History },
        { label: 'Day Close Tally', path: '/day-close', icon: SunMoon }
      ]
    },
    {
      title: 'Parties & Ledger',
      icon: Users,
      items: [
        { label: 'Customers & Ledger', path: '/customers', icon: Users },
        { label: 'Retailers', path: '/retailers', icon: Store },
        { label: 'Retailer Payment Ledger', path: '/retailer-ledger', icon: CalendarClock, badge: 'EMI' },
        { label: 'Suppliers & Vendors', path: '/suppliers', icon: Truck },
        { label: 'Purchases Inward', path: '/purchases', icon: ShoppingBag }
      ]
    },
    {
      title: 'Accounts & Reports',
      icon: BarChart3,
      items: [
        { label: 'Sales & Tax Reports', path: '/reports', icon: BarChart3 },
        { label: 'Daily Expenses', path: '/expenses', icon: TrendingDown }
      ]
    },
    {
      title: 'System & Preferences',
      icon: Settings,
      items: [
        { label: 'Settings & Language', path: '/settings', icon: Settings }
      ]
    }
  ];

  const handleNavClick = (path) => {
    navigate(path);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Mobile Bottom Navigation Bar (md:hidden) - Flat, Non-overlapping, Clean */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-md border-t border-[#E5E7EB] dark:border-[#25324D] shadow-[0_-4px_12px_rgba(15,23,42,0.08)] z-40 px-1.5 py-1 flex items-center justify-between gap-1 safe-area-pb">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          if (item.isHighlight) {
            return (
              <button
                key={item.label}
                onClick={() => handleNavClick(item.path)}
                className="flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-lg bg-[#2454D6] hover:bg-[#1D44B8] text-white font-semibold transition active:scale-95"
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[9px] sm:text-[10px] font-semibold leading-none mt-1 truncate max-w-full">{item.label}</span>
              </button>
            );
          }

          return (
            <button
              key={item.label}
              onClick={() => handleNavClick(item.path)}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-0.5 rounded-lg transition ${
                isActive ? 'text-[#2454D6] font-semibold' : 'text-[#5B6474] hover:text-[#18202F] font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[9px] sm:text-[10px] leading-none mt-1 truncate max-w-full">{item.label}</span>
            </button>
          );
        })}

        {/* More Menu Toggle */}
        <button
          onClick={() => setDrawerOpen(true)}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-0.5 rounded-lg transition ${
            drawerOpen ? 'text-[#2454D6] font-semibold' : 'text-[#5B6474] hover:text-[#18202F] font-medium'
          }`}
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span className="text-[9px] sm:text-[10px] leading-none mt-1 truncate max-w-full">Menu</span>
        </button>
      </nav>

      {/* Mobile Menu Drawer */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex flex-col justify-end">
          <div className="bg-[#FAFAFC] rounded-t-2xl max-h-[85vh] overflow-y-auto p-4 space-y-3 shadow-2xl border-t border-[#EAECEF] animate-in slide-in-from-bottom duration-200 pb-16">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#EAECEF]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] flex items-center gap-2">
                <Menu className="w-4 h-4 text-[#5B5CE6]" />
                Navigation
              </span>
              <button 
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-lg bg-white border border-[#EAECEF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sections */}
            <div className="space-y-3">
              {drawerGroups.map((grp) => {
                const GrpIcon = grp.icon;
                return (
                  <div key={grp.title} className="bg-white rounded-xl p-2.5 border border-[#EAECEF]">
                    <div className="text-[10px] font-semibold uppercase text-[#9CA3AF] tracking-wider mb-1.5 flex items-center gap-1.5 px-1.5">
                      <GrpIcon className="w-3.5 h-3.5 text-[#5B5CE6]" />
                      <span>{grp.title}</span>
                    </div>

                    <div className="space-y-0.5">
                      {grp.items.map((item) => {
                        const ItemIcon = item.icon;
                        const isActive = location.pathname === item.path;

                        return (
                          <button
                            key={item.path}
                            onClick={() => handleNavClick(item.path)}
                            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition ${
                              isActive
                                ? 'bg-[#EEF3FF] text-[#2454D6] font-semibold'
                                : 'text-[#18202F] hover:bg-[#F3F4F6] font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <ItemIcon className={`w-4 h-4 ${isActive ? 'text-[#2454D6]' : 'text-[#5B6474]'}`} />
                              <span>{item.label}</span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {item.badge && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-[#ECFDF5] text-[#059669]">
                                  {item.badge}
                                </span>
                              )}
                              <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
