import React from 'react';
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFC] flex items-center justify-center text-[#111827] font-semibold text-sm">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-[3px] border-[#5B5CE6] border-t-transparent rounded-full animate-spin" />
          <span className="text-[#6B7280] font-medium">Loading Simple Billing...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const search = location.search || window.location.search || '';
    return <Navigate to={`/login${search}`} replace />;
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#090D16] flex flex-col font-sans">
      <Header />
      <div className="flex flex-1">
        <Sidebar />
        <main className="flex-1 p-3 sm:p-5 lg:p-6 pb-16 md:pb-6 overflow-y-auto max-w-7xl mx-auto w-full">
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
      <BottomNav />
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
