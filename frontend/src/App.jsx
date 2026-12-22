import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BillingProvider } from './context/BillingContext';
import { LanguageProvider } from './context/LanguageContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';

// Components
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import BottomNav from './components/BottomNav';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import NewBill from './pages/NewBill';
import BillsList from './pages/BillsList';
import Items from './pages/Items';
import Categories from './pages/Categories';
import StockInward from './pages/StockInward';
import Customers from './pages/Customers';
import Retailers from './pages/Retailers';
import RetailerLedger from './pages/RetailerLedger';
import Suppliers from './pages/Suppliers';
import PurchaseEntry from './pages/PurchaseEntry';
import Expenses from './pages/Expenses';
import DayClose from './pages/DayClose';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

function ProtectedLayout() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  const isDashboard = location.pathname === '/';
  const isBilling = location.pathname === '/billing';
  const isBills = location.pathname === '/bills';
  const isDayClose = location.pathname === '/day-close';
  const isCustomers = location.pathname === '/customers';
  const isRetailers = location.pathname === '/retailers';
  const isRetailerLedger = location.pathname.startsWith('/retailer-ledger');
  const isSuppliers = location.pathname === '/suppliers';
  const isPurchases = location.pathname === '/purchases' || location.pathname === '/purchases/new';
  const isReports = location.pathname === '/reports';
  const isExpenses = location.pathname === '/expenses';
  const isSettings = location.pathname === '/settings';
  const isProducts = location.pathname === '/items';
  const isCategories = location.pathname === '/categories';
  const isStock = location.pathname === '/stock';
  const isFullHeightWorkspace = isStock || isBilling || isBills || isCustomers || isRetailers || isRetailerLedger || isSuppliers || isPurchases || isReports || isExpenses;
  const useDashShell = isDashboard || isProducts || isCategories || isStock || isBilling || isBills || isDayClose || isCustomers || isRetailers || isRetailerLedger || isSuppliers || isPurchases || isReports || isExpenses || isSettings;

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.innerWidth < 1024) return true;
    return localStorage.getItem('simple_billing_sidebar_collapsed') === 'true';
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Expanded (240px) by default on >= 1024px (remembers user collapse), rail below 1024px
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setSidebarCollapsed(true);
      } else {
        setSidebarCollapsed(localStorage.getItem('simple_billing_sidebar_collapsed') === 'true');
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
        localStorage.setItem('simple_billing_sidebar_collapsed', String(next));
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#F3F5F8] dark:bg-[#0B111E] flex items-center justify-center text-[#18202F] dark:text-[#F1F5F9] font-semibold text-sm dash-shell">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-[3px] border-[#2454D6] border-t-transparent rounded-full animate-spin" />
          <span className="text-[#5B6474] dark:text-[#94A3B8] font-medium">Loading Simple Billing...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const search = location.search || window.location.search || '';
    return <Navigate to={`/login${search}`} replace />;
  }

  return (
    <div
      className={`min-h-[100dvh] flex flex-col ${
        isFullHeightWorkspace
          ? 'dash-page-bg dash-shell lg:h-[100dvh] lg:overflow-hidden'
          : useDashShell
          ? 'dash-page-bg dash-shell [@media(min-width:1280px)_and_(min-height:700px)]:h-[100dvh] [@media(min-width:1280px)_and_(min-height:700px)]:overflow-hidden'
          : 'dash-page-bg dash-shell bg-[#F7F8FA] text-[#18202F]'
      }`}
    >
      <Header
        sidebarCollapsed={sidebarCollapsed}
        onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
      />
      <div className="flex flex-1 min-h-0">
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
          mobileOpen={mobileDrawerOpen}
          onCloseMobile={() => setMobileDrawerOpen(false)}
        />
        <main
          className={
            isFullHeightWorkspace
              ? 'flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden'
              : useDashShell
              ? 'flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto [@media(min-width:1280px)_and_(min-height:700px)]:overflow-hidden'
              : 'flex-1 p-3 sm:p-5 lg:p-6 pb-16 md:pb-6 overflow-y-auto max-w-7xl mx-auto w-full'
          }
        >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/billing" element={<NewBill />} />
            <Route path="/bills" element={<BillsList />} />
            <Route path="/items" element={<Items />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/stock" element={<StockInward />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/retailers" element={<Retailers />} />
            <Route path="/retailer-ledger" element={<RetailerLedger />} />
            <Route path="/retailer-ledger/:id" element={<RetailerLedger />} />
            <Route path="/suppliers" element={<Suppliers />} />
            <Route path="/purchases" element={<PurchaseEntry />} />
            <Route path="/purchases/new" element={<PurchaseEntry />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/day-close" element={<DayClose />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      {!useDashShell && <BottomNav />}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <LanguageProvider>
            <BillingProvider>
              <ToastProvider>
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route path="/*" element={<ProtectedLayout />} />
                </Routes>
              </ToastProvider>
            </BillingProvider>
          </LanguageProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
