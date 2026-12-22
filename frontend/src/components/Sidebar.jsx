import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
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
  ChevronRight,
  Folder,
  FolderOpen
} from 'lucide-react';

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  // Menu structure organized in hierarchical tree format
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
      label: 'Products & Inventory',
      icon: Package,
      badge: 'Catalog',
      children: [
        { label: 'Products Master', icon: Package, path: '/items', isBranch: true },
        { label: 'Categories & Units', icon: Layers, path: '/categories', isBranch: true },
        { label: 'Stock Inward (Scan)', icon: Barcode, path: '/stock', badge: 'Live', isLast: true }
      ]
    },
    {
      id: 'billing',
      label: 'Sales & Invoices',
      icon: Receipt,
      badge: 'POS',
      children: [
        { label: 'New Bill (Easy POS)', icon: Receipt, path: '/billing', badge: 'Fast', isBranch: true },
        { label: 'Bills History', icon: History, path: '/bills', isBranch: true },
        { label: 'Day Close Tally', icon: SunMoon, path: '/day-close', isLast: true }
      ]
    },
    {
      id: 'parties',
      label: 'Parties & Ledger',
      icon: Users,
      children: [
        { label: 'Customers & Ledger', icon: Users, path: '/customers', isBranch: true },
        { label: 'Retailers', icon: Store, path: '/retailers', isBranch: true },
        { label: 'Retailer Payment Ledger', icon: CalendarClock, path: '/retailer-ledger', badge: 'EMI', isBranch: true },
        { label: 'Suppliers & Vendors', icon: Truck, path: '/suppliers', isBranch: true },
        { label: 'Purchases Inward', icon: ShoppingBag, path: '/purchases', isLast: true }
      ]
    },
    {
      id: 'reports',
      label: 'Accounts & Reports',
      icon: BarChart3,
      children: [
        { label: 'Sales & Tax Reports', icon: BarChart3, path: '/reports', isBranch: true },
        { label: 'Daily Expenses', icon: TrendingDown, path: '/expenses', isLast: true }
      ]
    },
    {
      id: 'settings',
      isSingle: true,
      label: 'Settings & Language',
      icon: Settings,
      path: '/settings'
    }
  ];

  // Default open state based on active path
  const [openGroups, setOpenGroups] = useState(() => {
    const initial = { inventory: true, billing: true };
    return initial;
  });

  // Auto-expand group if child path is active
  useEffect(() => {
    menuGroups.forEach(group => {
      if (group.children && group.children.some(c => c.path === location.pathname)) {
        setOpenGroups(prev => ({ ...prev, [group.id]: true }));
      }
    });
  }, [location.pathname]);

  const toggleGroup = (groupId) => {
    setOpenGroups(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  return (
    <aside className="hidden md:flex flex-col w-[228px] lg:w-[240px] bg-[#DCF1F5] border-r border-[#A8DCE6] shadow-[3px_0_14px_-3px_rgba(8,145,178,0.12)] h-[calc(100vh-54px)] sticky top-[54px] px-2.5 py-3 select-none shrink-0">
      <div className="space-y-2 flex-1 overflow-y-auto pr-0.5">
        {menuGroups.map((group) => {
          if (group.isSingle) {
            const Icon = group.icon;
            const isActive = location.pathname === group.path;
            return (
              <button
                key={group.path}
                onClick={() => navigate(group.path)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-all ${
                  isActive
                    ? 'bg-[#F7FDFE] text-[#071921] font-semibold border border-[#7AC7D4] shadow-[0_2px_8px_rgba(8,145,178,0.15)]'
                    : 'text-[#0F3642] hover:text-[#071921] hover:bg-[#F7FDFE]/80 hover:shadow-xs font-medium border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#5B5CE6]' : 'text-[#9CA3AF]'}`} strokeWidth={1.75} />
                  <span>{group.label}</span>
                </div>
              </button>
            );
          }

          const isOpen = openGroups[group.id];
          const hasActiveChild = group.children.some(c => c.path === location.pathname);
          const GroupIcon = group.icon;

          return (
            <div key={group.id} className="pt-1">
              {/* Section Header */}
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#9CA3AF] hover:text-[#6B7280] transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <GroupIcon className={`w-3.5 h-3.5 ${hasActiveChild ? 'text-[#5B5CE6]' : 'text-[#9CA3AF]'}`} strokeWidth={1.75} />
                  <span>{group.label}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {group.badge && (
                    <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-md font-medium bg-[#EAECEF] text-[#6B7280]">
                      {group.badge}
                    </span>
                  )}
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3 text-[#9CA3AF]" />
                  ) : (
                    <ChevronRight className="w-3 h-3 text-[#9CA3AF]" />
                  )}
                </div>
              </button>

              {/* Children */}
              {isOpen && (
                <div className="mt-0.5 space-y-0.5">
                  {group.children.map((child) => {
                    const ChildIcon = child.icon;
                    const isChildActive = location.pathname === child.path;

                    return (
                      <button
                        key={child.path}
                        onClick={() => navigate(child.path)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-all ${
                          isChildActive
                            ? 'bg-[#F7FDFE] text-[#071921] font-semibold border border-[#7AC7D4] shadow-[0_2px_8px_rgba(8,145,178,0.15)]'
                            : 'text-[#0F3642] hover:text-[#071921] hover:bg-[#F7FDFE]/80 hover:shadow-xs font-medium border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ChildIcon className={`w-4 h-4 shrink-0 ${isChildActive ? 'text-[#5B5CE6]' : 'text-[#9CA3AF]'}`} strokeWidth={1.75} />
                          <span className="truncate">{child.label}</span>
                        </div>

                        {child.badge && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
                            isChildActive ? 'bg-[#EEF2FF] text-[#4F46E5]' : 'bg-[#ECFDF5] text-[#059669]'
                          }`}>
                            {child.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="pt-2.5 border-t border-[#EAECEF] text-[11px] text-[#6B7280] flex items-center justify-between px-2">
        <span className="font-medium">Simple Billing</span>
        <span className="text-[#059669] font-medium flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" />
          Online
        </span>
      </div>
    </aside>
  );
}
