import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useBilling } from '../context/BillingContext';
import { useLanguage } from '../context/LanguageContext';
import WeightCalcModal from '../components/WeightCalcModal';
import PaymentModal from './PaymentModal';
import ThermalReceiptModal from '../components/ThermalReceiptModal';
import { 
  Search, 
  Barcode, 
  Trash2, 
  Plus, 
  Minus, 
  PauseCircle, 
  RotateCcw, 
  UserPlus, 
  CreditCard, 
  Scale, 
  Percent, 
  CheckCircle2,
  Tag,
  FileText,
  Receipt,
  Camera,
  Globe,
  AlertCircle,
  AlertTriangle,
  X,
  Sparkles,
  Zap,
  Save,
  Check,
  ChevronDown,
  ChevronRight,
  Package,
  Lock,
  Unlock,
  KeyRound,
  Shield,
  HelpCircle,
  RefreshCw,
  ShoppingCart,
  ArrowLeft,
  LayoutGrid,
  List
} from 'lucide-react';
import CameraBarcodeScanner from '../components/CameraBarcodeScanner';
import BarcodeCheatSheetModal from '../components/BarcodeCheatSheetModal';

export default function NewBill() {
  const { shop } = useAuth();
  const {
    cartItems,
    addItem,
    updateQty,
    updateRate,
    updateLineDiscount,
    removeItem,
    clearCart,
    customerType,
    setCustomerType,
    customer,
    setCustomer,
    retailer,
    setRetailer,
    billDiscount,
    billDiscountInput,
    setBillDiscount,
    billDiscountType,
    setBillDiscountType,
    notes,
    setNotes,
    calculations,
    holdCurrentBill,
    heldBills,
    resumeHeldBill,
    isWithoutGstMode,
    toggleWithoutGstMode
  } = useBilling();

  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [catalogView, setCatalogView] = useState(() => {
    const saved = localStorage.getItem('simple_billing_catalog_view');
    return saved === 'grid' ? 'grid' : 'table';
  });
  const [showShortcutsPopover, setShowShortcutsPopover] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [allItems, setAllItems] = useState([]);
  const [quickItems, setQuickItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [customersList, setCustomersList] = useState([]);
  const [retailersList, setRetailersList] = useState([]);
  const [billLoading, setBillLoading] = useState(true);
  const [billLoadError, setBillLoadError] = useState('');
  const { currentLang } = useLanguage();

  const getItemDisplayName = (it, lang = currentLang) => {
    if (!it) return '';
    if (lang !== 'en' && it.translations && it.translations[lang]) {
      return it.translations[lang];
    }
    return it.name;
  };
  
  // Modals
  const [weightModalItem, setWeightModalItem] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [completedBill, setCompletedBill] = useState(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [retailerModalOpen, setRetailerModalOpen] = useState(false);
  const [newRetName, setNewRetName] = useState('');
  const [newRetBusiness, setNewRetBusiness] = useState('');
  const [newRetPhone, setNewRetPhone] = useState('');
  const [newRetGstin, setNewRetGstin] = useState('');
  const [newRetAddress, setNewRetAddress] = useState('');
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [quickRateModalOpen, setQuickRateModalOpen] = useState(false);
  const [quickRateCategory, setQuickRateCategory] = useState('All');
  const [quickRateEdits, setQuickRateEdits] = useState({});
  const [savingQuickRates, setSavingQuickRates] = useState(false);

  // Loose Item Barcodes & Without-GST Mode
  const [looseBarcodesModalOpen, setLooseBarcodesModalOpen] = useState(false);
  const [showWithoutGstPrompt, setShowWithoutGstPrompt] = useState(false);
  const [withoutGstPasswordInput, setWithoutGstPasswordInput] = useState('');
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [withoutGstError, setWithoutGstError] = useState('');

  const searchInputRef = useRef(null);
  const barcodeBufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);

  // Toast notifications for scanner errors and alerts
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = 'error', duration = 3500) => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  };

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Sound feedback on scan add
  const playScanBeep = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(950, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {}
  };

  // Warning buzz when barcode is not found or out of stock
  const playWarningBeep = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.setValueAtTime(200, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } catch {}
  };

  // Password verification for secret Without-GST mode
  const handleVerifyWithoutGstPassword = async (e) => {
    if (e) e.preventDefault();
    if (!withoutGstPasswordInput.trim()) {
      setWithoutGstError('Please enter secret password');
      return;
    }
    try {
      setVerifyingPassword(true);
      setWithoutGstError('');
      const res = await axios.post('/api/settings/verify-without-gst-password', {
        password: withoutGstPasswordInput.trim()
      });
      if (res.data?.verified) {
        toggleWithoutGstMode(true);
        setShowWithoutGstPrompt(false);
        setWithoutGstPasswordInput('');
        playScanBeep();
        showToast('Without-GST (Estimate / Cash Memo) Activated!', 'success');
      } else {
        playWarningBeep();
        setWithoutGstError('Incorrect secret password');
      }
    } catch (err) {
      playWarningBeep();
      setWithoutGstError(err.response?.data?.message || 'Incorrect secret password');
    } finally {
      setVerifyingPassword(false);
    }
  };

  // Global USB Barcode Scanner & Hotkey Interceptor
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      // Secret Without-GST Hotkey check (Fn+F5 / F5 / Fn+F7 / F7 / Ctrl+F5)
      const targetHotkey = String(shop?.withoutGstHotkey || 'F5').toUpperCase();
      const isF5 = e.key === 'F5' || e.code === 'F5';
      const isF7 = e.key === 'F7' || e.code === 'F7';
      const isCtrlF5 = (e.ctrlKey || e.metaKey) && isF5;
      const isAltF5 = e.altKey && isF5;
      const isF9 = e.key === 'F9' || e.code === 'F9';
      const isCtrlB = (e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B');

      const matchesHotkey = 
        (targetHotkey === 'F5' && isF5 && !e.ctrlKey && !e.altKey) ||
        (targetHotkey === 'F7' && isF7 && !e.ctrlKey && !e.altKey) ||
        (targetHotkey === 'BOTH' && (isF5 || isF7) && !e.ctrlKey && !e.altKey) ||
        (targetHotkey === 'CTRL+F5' && isCtrlF5) ||
        (targetHotkey === 'ALT+F5' && isAltF5) ||
        (targetHotkey === 'F9' && isF9) ||
        (targetHotkey === 'CTRL+B' && isCtrlB) ||
        (isF5) || // Intercept F5 (Fn+F5) to prevent browser reload and trigger mode
        (isF7);   // Intercept F7 (Fn+F7) to prevent browser caret browsing and trigger mode

      if (matchesHotkey) {
        e.preventDefault();
        e.stopPropagation();
        if (isWithoutGstMode) {
          toggleWithoutGstMode(false);
          showToast('Switched to GST Tax Invoice Mode (Standard)', 'success');
        } else {
          setWithoutGstPasswordInput('');
          setWithoutGstError('');
          setShowWithoutGstPrompt(true);
        }
        return;
      }

      // Shortcut Keys
      if (e.key === 'F10') {
        e.preventDefault();
        if (cartItems.length > 0) setPaymentModalOpen(true);
        return;
      } else if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (cartItems.length > 0) holdCurrentBill();
        return;
      }

      // Detect hardware barcode gun (scanners output characters < 90ms apart)
      const now = Date.now();
      const isFastTyping = (now - lastKeyTimeRef.current) < 90;
      lastKeyTimeRef.current = now;

      const activeEl = document.activeElement;
      const isSearchInput = activeEl === searchInputRef.current;
      const isOtherInput = activeEl && activeEl !== searchInputRef.current && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName);

      if (e.key === 'Enter') {
        const buffered = barcodeBufferRef.current.trim();
        const inputVal = searchInputRef.current?.value?.trim() || '';
        const codeToMatch = buffered.length >= 3 ? buffered : (isSearchInput && inputVal.length >= 3 ? inputVal : '');

        if (codeToMatch) {
          e.preventDefault();
          barcodeBufferRef.current = '';
          setSearchQuery('');
          handleExactBarcodeMatch(codeToMatch);
        }
      } else if (e.key.length === 1 && !isOtherInput) {
        // Collect characters into scanner buffer whenever not inside a modal input
        barcodeBufferRef.current += e.key;
        setTimeout(() => {
          if (Date.now() - lastKeyTimeRef.current > 450) {
            barcodeBufferRef.current = '';
          }
        }, 500);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [cartItems.length, allItems, isWithoutGstMode, shop?.withoutGstHotkey]);

  // Keep search input focused for instant barcode scanning
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!paymentModalOpen && !customerModalOpen && !cameraScanOpen) {
        searchInputRef.current?.focus();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [cartItems.length, paymentModalOpen, customerModalOpen, cameraScanOpen]);

  // Load items, categories & customers
  const reloadBillData = useCallback(async () => {
    setBillLoading(true);
    setBillLoadError('');
    try {
      const results = await Promise.allSettled([
        axios.get('/api/items?active=true'),
        axios.get('/api/items/quick'),
        axios.get('/api/customers'),
        axios.get('/api/retailers'),
        axios.get('/api/items/categories-units')
      ]);

      const [itemsRes, quickRes, custRes, retRes, catsRes] = results;

      if (itemsRes.status === 'fulfilled') {
        setAllItems(itemsRes.value.data || []);
      }
      if (quickRes.status === 'fulfilled') {
        setQuickItems(quickRes.value.data || []);
      }
      if (custRes.status === 'fulfilled') {
        setCustomersList(custRes.value.data?.customers || []);
      }
      if (retRes.status === 'fulfilled') {
        setRetailersList(retRes.value.data?.retailers || []);
      }
      if (catsRes.status === 'fulfilled') {
        setCategories(catsRes.value.data?.categories || []);
      }

      if (itemsRes.status === 'rejected') {
        const msg = itemsRes.reason?.response?.data?.message || itemsRes.reason?.message || 'Failed to load products';
        setBillLoadError(msg);
      }
    } catch (err) {
      console.error('Error loading bill data:', err);
      setBillLoadError(err?.response?.data?.message || 'Failed to load billing data');
    } finally {
      setBillLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadBillData();
  }, [reloadBillData]);

  const reloadItems = async () => {
    try {
      const res = await axios.get('/api/items?active=true');
      setAllItems(res.data || []);
    } catch (e) {
      console.error('Error reloading items:', e);
    }
  };

  const handleSaveQuickRates = async () => {
    const itemIds = Object.keys(quickRateEdits);
    const updates = [];
    for (const id of itemIds) {
      const newSell = quickRateEdits[id];
      if (newSell !== undefined && newSell !== '') {
        updates.push({
          itemId: id,
          sellingPrice: parseFloat(newSell) || 0
        });
      }
    }

    if (updates.length === 0) {
      setQuickRateModalOpen(false);
      return;
    }

    setSavingQuickRates(true);
    try {
      await axios.post('/api/items/daily-rate-sheet', { updates });
      showToast(`Updated rates for ${updates.length} items!`, 'success');
      await reloadItems();
      setQuickRateEdits({});
      setQuickRateModalOpen(false);
    } catch (err) {
      console.error('Error saving quick rates:', err);
      showToast(err.response?.data?.message || 'Failed to update rates', 'error');
    } finally {
      setSavingQuickRates(false);
    }
  };


  // Filter items
  const filteredCatalog = allItems.filter(item => {
    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesCat;
    const matchName = item.name.toLowerCase().includes(q);
    const matchTrans = item.translations && Object.values(item.translations).some(
      t => t && t.toLowerCase().includes(q)
    );
    const matchesQuery = 
      matchName ||
      matchTrans ||
      (item.code && item.code.toLowerCase().includes(q)) ||
      (item.barcode && item.barcode.toLowerCase().includes(q)) ||
      (item.barcodes && item.barcodes.some(b => b.toLowerCase().includes(q)));
    return matchesCat && matchesQuery;
  });

  const handleExactBarcodeMatch = (rawCode) => {
    const code = (rawCode || '').trim().toLowerCase();
    if (!code) return;

    const matched = allItems.find(i => 
      (i.barcode && i.barcode.toLowerCase() === code) ||
      (i.code && i.code.toLowerCase() === code) ||
      (i.barcodes && i.barcodes.some(b => b.toLowerCase() === code))
    );

    if (matched) {
      if (matched.currentStock <= 0) {
        playWarningBeep();
        showToast(`Stock not available! "${getItemDisplayName(matched)}" has 0 stock.`, 'warning');
      } else {
        playScanBeep();
      }
      handleItemClick(matched);
      setSearchQuery('');
    } else {
      // Dynamic fallback search from server
      axios.get(`/api/items/barcode/${encodeURIComponent(code)}`)
        .then(res => {
          if (res.data) {
            const serverItem = res.data;
            if (serverItem.currentStock <= 0) {
              playWarningBeep();
              showToast(`Stock not available! "${getItemDisplayName(serverItem)}" has 0 stock.`, 'warning');
            } else {
              playScanBeep();
            }
            handleItemClick(serverItem);
            setSearchQuery('');
            setAllItems(prev => [...prev.filter(x => x._id !== serverItem._id), serverItem]);
          } else {
            playWarningBeep();
            showToast(`Item / Stock not exist in database for barcode: "${rawCode}"!`, 'error');
          }
        })
        .catch(() => {
          playWarningBeep();
          showToast(`Item / Stock not exist in database for barcode: "${rawCode}"!`, 'error');
        });
    }
  };

  // Reset highlighted index when search or category changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery, selectedCategory]);

  // Handle Search Input & Barcode / Highlighted Item Enter
  const handleSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredCatalog.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredCatalog.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredCatalog.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filteredCatalog.length) % filteredCatalog.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchQuery.trim();

      if (q) {
        const exactMatch = allItems.find(i => 
          (i.barcode && i.barcode.toLowerCase() === q.toLowerCase()) ||
          (i.code && i.code.toLowerCase() === q.toLowerCase()) ||
          (i.barcodes && i.barcodes.some(b => b.toLowerCase() === q.toLowerCase()))
        );

        if (exactMatch) {
          playScanBeep();
          handleItemClick(exactMatch);
          setSearchQuery('');
          return;
        }
      }

      if (filteredCatalog.length > 0) {
        const target = filteredCatalog[highlightedIndex] || filteredCatalog[0];
        playScanBeep();
        handleItemClick(target);
        setSearchQuery('');
      } else if (q) {
        handleExactBarcodeMatch(q);
      }
    }
  };

  const handleItemClick = (item) => {
    if (item.unit === 'kg' || item.allowDecimals) {
      setWeightModalItem(item);
    } else {
      addItem(item, 1);
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  };

  const handleCameraScan = (barcodeText) => {
    handleExactBarcodeMatch(barcodeText);
  };

  const handleAddNewCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const res = await axios.post('/api/customers', {
        name: newCustName.trim(),
        phone: newCustPhone.trim()
      });
      setCustomer({
        customerId: res.data._id,
        name: res.data.name,
        phone: res.data.phone,
        balanceDue: 0
      });
      setCustomersList(prev => [res.data, ...prev]);
      setCustomerModalOpen(false);
      setNewCustName('');
      setNewCustPhone('');
    } catch (err) {
      showToast('Error creating customer', 'error');
    }
  };

  const handleAddNewRetailer = async (e) => {
    e.preventDefault();
    if (!newRetName.trim() || !newRetBusiness.trim()) return;
    try {
      const res = await axios.post('/api/retailers', {
        name: newRetName.trim(),
        businessName: newRetBusiness.trim(),
        phone: newRetPhone.trim(),
        gstin: newRetGstin.trim().toUpperCase(),
        address: newRetAddress.trim()
      });
      setRetailer({
        retailerId: res.data._id,
        name: res.data.name,
        businessName: res.data.businessName || '',
        phone: res.data.phone || '',
        balanceDue: 0
      });
      setRetailersList(prev => [res.data, ...prev]);
      setRetailerModalOpen(false);
      setNewRetName('');
      setNewRetBusiness('');
      setNewRetPhone('');
      setNewRetGstin('');
      setNewRetAddress('');
      showToast('Retailer customer created', 'success');
    } catch (err) {
      showToast('Error creating retailer', 'error');
    }
  };

  return (
    <div className="flex flex-col relative flex-1 min-h-0 w-full p-3 pb-20 lg:pb-3 lg:h-full lg:overflow-hidden bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9]">

      {/* Toast Notification Container (Fixed Top Right) */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-md w-full pointer-events-none px-3">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start justify-between gap-3 p-3.5 rounded-[8px] shadow-xl border text-xs sm:text-sm font-semibold backdrop-blur-md transition-all transform animate-in slide-in-from-top-3 duration-200 ${
              t.type === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#C42B2B] dark:bg-red-950/90 dark:border-red-800 dark:text-red-200'
                : t.type === 'warning'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E] dark:bg-amber-950/90 dark:border-amber-800 dark:text-amber-200'
                : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F7B4F] dark:bg-emerald-950/90 dark:border-emerald-800 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {t.type === 'error' && <AlertCircle className="w-5 h-5 text-[#C42B2B] dark:text-red-400 shrink-0 mt-0.5" />}
              {t.type === 'warning' && <AlertTriangle className="w-5 h-5 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" />}
              {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-[#0F7B4F] dark:text-emerald-400 shrink-0 mt-0.5" />}
              <span>{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="p-1 hover:bg-black/5 rounded-lg text-[#5B6474] hover:text-[#18202F] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Main 60 / 40 Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">

        {/* LEFT COLUMN (60%): Search/Scan, Tools, Category Chips & Always-Visible Product Grid */}
        <section
          className={`${
            mobileCartOpen ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[60%] min-w-0 flex-col bg-white dark:bg-[#131C31] rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] overflow-hidden min-h-0 flex-1`}
        >
          {/* Top Search & Tool Bar */}
          <div className="p-3 border-b border-[#E5E7EB] dark:border-[#25324D] space-y-2.5 shrink-0 bg-white dark:bg-[#131C31]">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              {/* Search / Barcode Input */}
              <div className="relative flex-1 min-w-[200px] flex items-center bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] focus-within:border-[#2454D6] focus-within:ring-2 focus-within:ring-[#2454D6]/20 transition">
                <Search className="w-4 h-4 text-[#5B6474] dark:text-[#94A3B8] ml-2.5 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search product or scan barcode (F2)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full h-[38px] px-2.5 bg-transparent text-[13px] font-medium text-[#18202F] dark:text-[#F1F5F9] placeholder:text-[#5B6474] dark:placeholder:text-[#94A3B8] focus:outline-none"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="p-1.5 mr-1 text-[#5B6474] hover:text-[#18202F] dark:hover:text-white rounded"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Action Buttons: Barcodes, Camera, Rates, Shortcuts Help */}
              <div className="flex items-center gap-1.5 shrink-0 relative">
                <button
                  type="button"
                  onClick={() => setLooseBarcodesModalOpen(true)}
                  title="Print / View Non-Branded & Loose Items Barcode Sheet"
                  className="dash-btn-flat h-[38px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[#18202F] dark:text-[#F1F5F9] text-[12px] font-medium inline-flex items-center gap-1.5 transition active:scale-[0.98]"
                >
                  <Barcode className="w-4 h-4 text-[#2454D6] dark:text-[#60A5FA]" />
                  <span className="hidden sm:inline">Barcodes</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraScanOpen(true)}
                  title="Scan barcode with camera"
                  className="dash-btn-flat h-[38px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[#18202F] dark:text-[#F1F5F9] text-[12px] font-medium inline-flex items-center gap-1.5 transition active:scale-[0.98]"
                >
                  <Camera className="w-4 h-4 text-[#2454D6] dark:text-[#60A5FA]" />
                  <span className="hidden sm:inline">Camera</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQuickRateCategory(selectedCategory || 'All');
                    setQuickRateEdits({});
                    setQuickRateModalOpen(true);
                  }}
                  title="Update daily rates"
                  className="dash-btn-flat h-[38px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[#18202F] dark:text-[#F1F5F9] text-[12px] font-medium inline-flex items-center gap-1.5 transition active:scale-[0.98]"
                >
                  <Zap className="w-4 h-4 text-[#2454D6] dark:text-[#60A5FA]" />
                  <span className="hidden sm:inline">Rates</span>
                </button>

                {/* Table / Grid View Toggle */}
                <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogView('table');
                      localStorage.setItem('simple_billing_catalog_view', 'table');
                    }}
                    title="Table view"
                    aria-label="Table view"
                    className={`h-[34px] px-2 rounded-[4px] inline-flex items-center justify-center transition ${
                      catalogView === 'table'
                        ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD]'
                        : 'text-[#5B6474] hover:text-[#18202F]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogView('grid');
                      localStorage.setItem('simple_billing_catalog_view', 'grid');
                    }}
                    title="Grid view"
                    aria-label="Grid view"
                    className={`h-[34px] px-2 rounded-[4px] inline-flex items-center justify-center transition ${
                      catalogView === 'grid'
                        ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD]'
                        : 'text-[#5B6474] hover:text-[#18202F]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>

                {/* Keyboard Shortcuts Help Popover */}
                <button
                  type="button"
                  onClick={() => setShowShortcutsPopover((prev) => !prev)}
                  title="Keyboard shortcuts"
                  aria-label="Keyboard shortcuts"
                  className="dash-btn-flat h-[38px] w-[38px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[#5B6474] dark:text-[#94A3B8] inline-flex items-center justify-center transition active:scale-[0.98]"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>

                {showShortcutsPopover && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowShortcutsPopover(false)} />
                    <div className="dash-dropdown absolute right-0 top-[44px] w-64 rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-3 z-50 text-[12px] space-y-2 shadow-lg">
                      <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#25324D] pb-1.5">
                        <span className="font-semibold text-[#18202F] dark:text-[#F1F5F9]">POS Shortcuts</span>
                        <button type="button" onClick={() => setShowShortcutsPopover(false)} className="text-[#5B6474] hover:text-[#18202F]">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-1.5 text-[#5B6474] dark:text-[#94A3B8]">
                        <div className="flex items-center justify-between">
                          <span>Focus search</span>
                          <kbd className="px-1.5 py-0.5 bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded font-mono text-[11px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">F2</kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Add highlighted item</span>
                          <kbd className="px-1.5 py-0.5 bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded font-mono text-[11px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">Enter</kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Hold bill</span>
                          <kbd className="px-1.5 py-0.5 bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded font-mono text-[11px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">F8</kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Checkout / Pay</span>
                          <kbd className="px-1.5 py-0.5 bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded font-mono text-[11px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">F10</kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Barcode gun</span>
                          <span className="text-[11px] font-medium text-[#18202F] dark:text-[#F1F5F9]">Auto-scans</span>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Category Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`shrink-0 px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition ${
                  selectedCategory === 'All'
                    ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                    : 'bg-[#F7F8FA] dark:bg-[#0F1626] text-[#5B6474] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742]'
                }`}
              >
                All ({allItems.length})
              </button>
              {categories.map((c) => {
                const count = allItems.filter((i) => i.category === c).length;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedCategory(c)}
                    className={`shrink-0 px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition ${
                      selectedCategory === c
                        ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                        : 'bg-[#F7F8FA] dark:bg-[#0F1626] text-[#5B6474] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742]'
                    }`}
                  >
                    {c} ({count})
                  </button>
                );
              })}
            </div>

            {/* Quick Items Strip */}
            {quickItems.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar pt-1 border-t border-[#E5E7EB] dark:border-[#25324D]">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6474] dark:text-[#94A3B8] shrink-0">
                  Quick:
                </span>
                {quickItems.map((qItem) => (
                  <button
                    key={qItem._id}
                    type="button"
                    onClick={() => handleItemClick(qItem)}
                    className="shrink-0 px-2.5 py-1 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#0F1626] hover:bg-[#EEF3FF] dark:hover:bg-[#1E2B48] text-[12px] font-medium text-[#18202F] dark:text-[#F1F5F9] transition flex items-center gap-1.5"
                  >
                    <span>{getItemDisplayName(qItem)}</span>
                    <span className="text-[#2454D6] dark:text-[#60A5FA] font-semibold tabular-nums">
                      ₹{Number(qItem.sellingPrice || 0).toLocaleString('en-IN')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Always-Visible Scrollable Product Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar p-3 bg-[#F7F8FA]/60 dark:bg-[#0B111E]/50">
            {billLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-[92px] rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-3 animate-pulse flex flex-col justify-between"
                  >
                    <div className="h-3.5 w-3/4 rounded bg-[#E5E7EB] dark:bg-[#25324D]" />
                    <div className="flex items-center justify-between">
                      <div className="h-4 w-16 rounded bg-[#E5E7EB] dark:bg-[#25324D]" />
                      <div className="h-3 w-12 rounded bg-[#E5E7EB] dark:bg-[#25324D]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : billLoadError ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
                <AlertCircle className="w-8 h-8 text-[#C42B2B] dark:text-[#F87171] mb-2" />
                <p className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">
                  Unable to load products
                </p>
                <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] mt-1 mb-3 max-w-sm">
                  {billLoadError}
                </p>
                <button
                  type="button"
                  onClick={reloadBillData}
                  className="dash-btn-flat h-[36px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : allItems.length === 0 ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
                <Package className="w-9 h-9 text-[#5B6474] dark:text-[#94A3B8] mb-2 stroke-[1.5]" />
                <p className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">
                  No products available
                </p>
                <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] mt-1">
                  Add products in Products Master to start billing.
                </p>
              </div>
            ) : filteredCatalog.length === 0 ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
                <Search className="w-8 h-8 text-[#5B6474] dark:text-[#94A3B8] mb-2 stroke-[1.5]" />
                <p className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">
                  No matching products
                </p>
                <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] mt-1 mb-3">
                  No items matched &ldquo;{searchQuery}&rdquo; in {selectedCategory}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                    searchInputRef.current?.focus();
                  }}
                  className="dash-btn-flat h-[34px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[12px] font-medium text-[#18202F] dark:text-[#F1F5F9] hover:bg-[#F3F4F6]"
                >
                  Clear filters
                </button>
              </div>
            ) : catalogView === 'table' ? (
              <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] overflow-hidden">
                <table className="w-full text-[13px] text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] dark:border-[#25324D] text-[11px] font-semibold uppercase tracking-wide text-[#5B6474] dark:text-[#94A3B8]">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2 hidden sm:table-cell">Category</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-3 py-2 text-right">Stock</th>
                      <th className="px-3 py-2 text-right hidden sm:table-cell">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                    {filteredCatalog.map((item, idx) => {
                      const isHighlighted = idx === highlightedIndex;
                      const lowStock = item.currentStock <= (item.lowStockLevel ?? 0);
                      const outOfStock = item.currentStock <= 0;
                      return (
                        <tr
                          key={item._id}
                          onClick={() => handleItemClick(item)}
                          className={`cursor-pointer transition ${
                            isHighlighted
                              ? 'bg-[#EEF3FF] dark:bg-[#1E2B48]'
                              : 'hover:bg-[#F7F8FA] dark:hover:bg-[#1B2742]'
                          }`}
                        >
                          <td className="px-3 py-2 font-medium text-[#18202F] dark:text-[#F1F5F9]">
                            {getItemDisplayName(item)}
                          </td>
                          <td className="px-3 py-2 text-[12px] text-[#5B6474] dark:text-[#94A3B8] hidden sm:table-cell">
                            {item.category || '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#2454D6] dark:text-[#60A5FA] tabular-nums">
                            ₹{Number(item.sellingPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-medium tabular-nums ${
                              outOfStock || lowStock
                                ? 'text-[#C42B2B] dark:text-[#F87171]'
                                : 'text-[#0F7B4F] dark:text-[#34D399]'
                            }`}
                          >
                            {item.currentStock}
                          </td>
                          <td className="px-3 py-2 text-right text-[12px] text-[#5B6474] dark:text-[#94A3B8] hidden sm:table-cell">
                            {item.unit}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {filteredCatalog.map((item, idx) => {
                  const isHighlighted = idx === highlightedIndex;
                  const lowStock = item.currentStock <= (item.lowStockLevel ?? 0);
                  const outOfStock = item.currentStock <= 0;
                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className={`text-left rounded-[8px] border p-3 bg-white dark:bg-[#131C31] transition active:scale-[0.98] flex flex-col justify-between gap-2 min-h-[92px] ${
                        isHighlighted
                          ? 'border-[#2454D6] ring-2 ring-[#2454D6]/25 bg-[#EEF3FF]/40 dark:bg-[#1E2B48]/50'
                          : 'border-[#E5E7EB] dark:border-[#25324D] hover:border-[#2454D6]/60 hover:shadow-sm'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#18202F] dark:text-[#F1F5F9] line-clamp-2 leading-snug">
                          {getItemDisplayName(item)}
                        </div>
                        {item.category && (
                          <div className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] truncate mt-0.5">
                            {item.category}
                          </div>
                        )}
                      </div>

                      <div className="flex items-end justify-between gap-2 pt-1 border-t border-[#E5E7EB]/60 dark:border-[#25324D]">
                        <div className="text-[14px] font-bold text-[#2454D6] dark:text-[#60A5FA] tabular-nums">
                          ₹{Number(item.sellingPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <span
                          className={`text-[11px] font-medium tabular-nums shrink-0 ${
                            outOfStock || lowStock
                              ? 'text-[#C42B2B] dark:text-[#F87171]'
                              : 'text-[#0F7B4F] dark:text-[#34D399]'
                          }`}
                        >
                          {item.currentStock} {item.unit}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN (40%, min 420px on desktop): Customer, Cart, Discount, Totals & Pay */}
        <section
          className={`${
            mobileCartOpen ? 'flex' : 'hidden lg:flex'
          } w-full lg:w-[40%] lg:min-w-[420px] flex-col bg-white dark:bg-[#131C31] rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] overflow-hidden min-h-0 flex-1 lg:flex-none`}
        >
          {/* Mobile Back to Products Header (< 1024px) */}
          <div className="lg:hidden px-3 py-2 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between bg-[#F7F8FA] dark:bg-[#0F1626] shrink-0">
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2454D6] dark:text-[#60A5FA]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to products</span>
            </button>
            <span className="text-[12px] font-medium text-[#5B6474] dark:text-[#94A3B8]">
              {calculations.totalItems} items
            </span>
          </div>

          {/* Without-GST Mode Banner */}
          {isWithoutGstMode && (
            <div className="px-3 py-1.5 flex items-center justify-between text-xs font-semibold bg-[#FEF3C7] text-[#92400E] border-b border-[#FDE68A] shrink-0">
              <span>Estimate Mode Active (Zero Tax)</span>
              <button
                type="button"
                onClick={() => {
                  toggleWithoutGstMode(false);
                  showToast('Switched back to standard billing', 'success');
                }}
                className="px-2 py-0.5 rounded bg-[#18202F] text-white text-[11px] font-medium"
              >
                Switch to Standard
              </button>
            </div>
          )}

          {/* Customer / Retailer Selection Bar */}
          <div className="p-3 border-b border-[#E5E7EB] dark:border-[#25324D] space-y-2 shrink-0 bg-white dark:bg-[#131C31]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-wider text-[#5B6474] dark:text-[#94A3B8] font-semibold">
                {customerType === 'RETAILER' ? 'Retailer Customer' : 'Customer'}
              </span>
              <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setCustomerType('REGULAR')}
                  className={`px-2.5 py-0.5 rounded-[4px] transition ${
                    customerType === 'REGULAR'
                      ? 'bg-[#2454D6] text-white font-semibold'
                      : 'text-[#5B6474] dark:text-[#94A3B8] hover:text-[#18202F] dark:hover:text-white'
                  }`}
                >
                  Regular
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerType('RETAILER')}
                  className={`px-2.5 py-0.5 rounded-[4px] transition ${
                    customerType === 'RETAILER'
                      ? 'bg-[#2454D6] text-white font-semibold'
                      : 'text-[#5B6474] dark:text-[#94A3B8] hover:text-[#18202F] dark:hover:text-white'
                  }`}
                >
                  Retailer
                </button>
              </div>
            </div>

            {customerType === 'REGULAR' ? (
              <div className="flex items-center gap-2">
                <select
                  value={customer?.customerId || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setCustomer({ name: 'Walk-in Customer', phone: '', balanceDue: 0 });
                    } else {
                      const c = customersList.find((x) => x._id === val);
                      if (c) {
                        setCustomer({
                          customerId: c._id,
                          name: c.name,
                          phone: c.phone,
                          balanceDue: c.balanceDue || 0
                        });
                      }
                    }
                  }}
                  className="flex-1 min-w-0 h-[36px] bg-white dark:bg-[#0F1626] text-[#18202F] dark:text-[#F1F5F9] font-medium text-[13px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#334155] focus:outline-none focus:border-[#2454D6]"
                >
                  <option value="">Walk-in Customer</option>
                  {customersList
                    .filter((c) => (c.name || '').trim().toLowerCase() !== 'walk-in customer')
                    .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''} {c.balanceDue > 0 ? `• Due: ₹${c.balanceDue}` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setCustomerModalOpen(true)}
                  className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[#18202F] dark:text-[#F1F5F9] text-[12px] font-semibold shrink-0 inline-flex items-center gap-1 transition"
                  title="Add new customer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <select
                  value={retailer?.retailerId || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setRetailer({ retailerId: null, name: '', businessName: '', phone: '', balanceDue: 0 });
                    } else {
                      const r = retailersList.find((x) => x._id === val);
                      if (r) {
                        setRetailer({
                          retailerId: r._id,
                          name: r.name,
                          businessName: r.businessName || '',
                          phone: r.phone || '',
                          balanceDue: r.balanceDue || 0
                        });
                      }
                    }
                  }}
                  className="flex-1 min-w-0 h-[36px] bg-white dark:bg-[#0F1626] text-[#18202F] dark:text-[#F1F5F9] font-medium text-[13px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#334155] focus:outline-none focus:border-[#2454D6]"
                >
                  <option value="">-- Select Retailer Customer --</option>
                  {retailersList.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name}{r.businessName ? ` (${r.businessName})` : ''} {r.phone ? `• ${r.phone}` : ''} {r.balanceDue > 0 ? `• EMI Due: ₹${r.balanceDue}` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRetailerModalOpen(true)}
                  className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] text-[#18202F] dark:text-[#F1F5F9] text-[12px] font-semibold shrink-0 inline-flex items-center gap-1 transition"
                  title="Add new retailer customer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            )}
          </div>

          {/* Scrollable Cart Items List */}
          <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar p-3 divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
            {cartItems.length === 0 ? (
              <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center text-[#5B6474] dark:text-[#94A3B8] py-8">
                <Receipt className="w-9 h-9 text-[#5B6474]/50 dark:text-[#94A3B8]/50 mb-2 stroke-[1.5]" />
                <p className="text-[13px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">Bill cart is empty</p>
                <p className="text-[12px] mt-0.5">Select any product from the catalog or press Enter to add</p>
              </div>
            ) : (
              cartItems.map((line, idx) => (
                <div key={idx} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-[13px]">
                  {/* Name and Price */}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[#18202F] dark:text-[#F1F5F9] truncate">
                      {getItemDisplayName(line)}
                    </p>
                    <p className="text-[11px] text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
                      ₹{Number(line.rate || 0).toLocaleString('en-IN')} / {line.unit}
                    </p>
                  </div>

                  {/* Qty Stepper */}
                  <div className="flex items-center gap-0.5 bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQty(idx, line.qty - (line.allowDecimals ? 0.25 : 1))}
                      disabled={line.qty <= (line.allowDecimals ? 0.25 : 1)}
                      aria-label="Decrease quantity"
                      className="p-1.5 text-[#5B6474] hover:text-[#18202F] dark:hover:text-white disabled:opacity-30 rounded transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      step={line.allowDecimals ? '0.05' : '1'}
                      value={line.qty}
                      onChange={(e) => updateQty(idx, e.target.value)}
                      className="w-11 text-center text-[12px] font-semibold bg-transparent text-[#18202F] dark:text-[#F1F5F9] focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => updateQty(idx, line.qty + (line.allowDecimals ? 0.25 : 1))}
                      aria-label="Increase quantity"
                      className="p-1.5 text-[#5B6474] hover:text-[#18202F] dark:hover:text-white rounded transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Amount */}
                  <div className="text-right min-w-[72px] shrink-0">
                    <span className="font-semibold text-[#18202F] dark:text-[#F1F5F9] text-[13px] tabular-nums">
                      ₹{Number(line.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* Remove */}
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="p-1.5 text-[#5B6474] hover:text-[#C42B2B] dark:hover:text-[#F87171] rounded transition shrink-0"
                    title="Remove item"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Sticky Totals & Payment Actions */}
          <div className="p-3 bg-[#F7F8FA] dark:bg-[#0F1626] border-t border-[#E5E7EB] dark:border-[#25324D] space-y-2 text-[12px] shrink-0">
            <div className="flex justify-between text-[#5B6474] dark:text-[#94A3B8] font-medium tabular-nums">
              <span>Items: {calculations.totalItems} ({calculations.totalQty.toFixed(2)} qty)</span>
              <span>Sub Total: ₹{calculations.subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>

            {/* Bill Discount Input with ₹ / % Toggle */}
            <div className="flex items-center justify-between gap-2 text-[#18202F] dark:text-[#F1F5F9]">
              <div className="flex items-center gap-1.5">
                <span className="font-medium">Bill Discount:</span>
                <div className="inline-flex bg-white dark:bg-[#131C31] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setBillDiscountType('AMOUNT')}
                    className={`px-2 py-0.5 rounded-[4px] transition ${
                      billDiscountType === 'AMOUNT' ? 'bg-[#2454D6] text-white' : 'text-[#5B6474] dark:text-[#94A3B8]'
                    }`}
                  >
                    ₹
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillDiscountType('PERCENT')}
                    className={`px-2 py-0.5 rounded-[4px] transition ${
                      billDiscountType === 'PERCENT' ? 'bg-[#2454D6] text-white' : 'text-[#5B6474] dark:text-[#94A3B8]'
                    }`}
                  >
                    %
                  </button>
                </div>
                {billDiscountType === 'PERCENT' && calculations.billDiscount > 0 && (
                  <span className="text-[11px] font-semibold text-[#C42B2B] dark:text-[#F87171] tabular-nums">
                    (-₹{calculations.billDiscount.toFixed(2)})
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max={billDiscountType === 'PERCENT' ? 100 : undefined}
                  step="any"
                  value={billDiscountInput || ''}
                  onChange={(e) => setBillDiscount(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-20 pl-2 pr-5 py-1 text-right font-semibold bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[12px] text-[#C42B2B] dark:text-[#F87171] focus:outline-none focus:border-[#2454D6] tabular-nums"
                />
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#5B6474]">
                  {billDiscountType === 'PERCENT' ? '%' : '₹'}
                </span>
              </div>
            </div>

            {shop?.chargeGst && calculations.taxAmount > 0 && (
              <div className="flex justify-between items-center bg-[#ECFDF5] dark:bg-emerald-950/30 px-2.5 py-1.5 rounded-[6px] border border-[#A7F3D0] dark:border-emerald-900/50 text-[#0F7B4F] dark:text-[#34D399]">
                <div>
                  <span className="font-semibold text-[12px]">GST Tax: </span>
                  <span className="text-[11px]">
                    (CGST ₹{calculations.cgstAmount.toFixed(2)} + SGST ₹{calculations.sgstAmount.toFixed(2)})
                  </span>
                </div>
                <span className="font-semibold text-[12px] tabular-nums">
                  {shop?.priceIncludesGst ? '(Incl.) ' : '+ '}₹{calculations.taxAmount.toFixed(2)}
                </span>
              </div>
            )}

            {calculations.roundOff !== 0 && (
              <div className="flex justify-between text-[#5B6474] dark:text-[#94A3B8] text-[11px] tabular-nums">
                <span>Round Off:</span>
                <span>{calculations.roundOff > 0 ? `+₹${calculations.roundOff.toFixed(2)}` : `-₹${Math.abs(calculations.roundOff).toFixed(2)}`}</span>
              </div>
            )}

            {/* Grand Total */}
            <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#25324D] flex items-baseline justify-between">
              <span className="text-[12px] font-semibold uppercase text-[#5B6474] dark:text-[#94A3B8]">Grand Total</span>
              <span className="text-[24px] font-bold text-[#18202F] dark:text-[#F1F5F9] tracking-tight tabular-nums">
                ₹{calculations.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            {/* Bottom Actions: Clear, Hold, Pay */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={clearCart}
                disabled={cartItems.length === 0}
                className="dash-btn-flat h-[40px] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] border border-[#E5E7EB] dark:border-[#25324D] disabled:opacity-40 text-[#18202F] dark:text-[#F1F5F9] font-semibold rounded-[6px] text-[13px] flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>

              <button
                type="button"
                onClick={() => holdCurrentBill()}
                disabled={cartItems.length === 0}
                className="dash-btn-flat h-[40px] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] border border-[#E5E7EB] dark:border-[#25324D] disabled:opacity-40 text-[#18202F] dark:text-[#F1F5F9] font-semibold rounded-[6px] text-[13px] flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Hold</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                disabled={cartItems.length === 0}
                className="dash-btn-flat h-[40px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-40 text-white font-semibold rounded-[6px] text-[13px] flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
              >
                <CreditCard className="w-4 h-4" />
                <span>Pay (F10)</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Below 1024px: Bottom "View bill" Bar */}
      {!mobileCartOpen && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-sm border-t border-[#E5E7EB] dark:border-[#25324D] px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#5B6474] dark:text-[#94A3B8] tabular-nums">
              {calculations.totalItems} {calculations.totalItems === 1 ? 'item' : 'items'}
            </div>
            <div className="text-[16px] font-bold text-[#18202F] dark:text-[#F1F5F9] tabular-nums">
              ₹{calculations.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="dash-btn-flat h-[44px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[14px] font-semibold inline-flex items-center gap-2 transition active:scale-[0.98] shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>View bill</span>
          </button>
        </div>
      )}

      {/* Weight & Price Calculator Modal */}
      {weightModalItem && (
        <WeightCalcModal
          item={weightModalItem}
          onAdd={(it, qty) => {
            addItem(it, qty);
            setTimeout(() => searchInputRef.current?.focus(), 0);
          }}
          onClose={() => setWeightModalItem(null)}
        />
      )}

      {/* Payment Modal */}
      {paymentModalOpen && (
        <PaymentModal
          onClose={() => setPaymentModalOpen(false)}
          onSuccess={(bill) => {
            setPaymentModalOpen(false);
            setCompletedBill(bill);
            clearCart();
          }}
        />
      )}

      {/* Thermal Receipt Preview Modal */}
      {completedBill && (
        <ThermalReceiptModal
          bill={completedBill}
          onClose={() => setCompletedBill(null)}
          onNewBill={() => {
            setCompletedBill(null);
            clearCart();
          }}
        />
      )}

      {/* Quick Add Customer Modal */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleAddNewCustomer} className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200">
            <h3 className="font-extrabold text-slate-900 text-sm mb-3">Add Customer Profile</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ravi, Suresh..."
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-brand-500"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">Mobile (for WhatsApp Bill)</label>
                <input
                  type="tel"
                  maxLength="10"
                  placeholder="10-digit number"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-brand-500"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCustomerModalOpen(false)}
                className="py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="py-2.5 bg-brand-500 text-white font-black rounded-xl text-xs"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Add Retailer Customer Modal (Separate from Regular Customer) */}
      {retailerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleAddNewRetailer} className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-[#EAECEF]">
            <h3 className="font-semibold text-[#111827] text-sm mb-3">Add Retailer Customer</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-[#4B5563] block mb-1">Shop Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sri Murugan Store"
                  value={newRetBusiness}
                  onChange={(e) => setNewRetBusiness(e.target.value)}
                  className="input-saas w-full"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#4B5563] block mb-1">Owner Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Karthik"
                  value={newRetName}
                  onChange={(e) => setNewRetName(e.target.value)}
                  className="input-saas w-full"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[#4B5563] block mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    maxLength="10"
                    placeholder="10-digit number"
                    value={newRetPhone}
                    onChange={(e) => setNewRetPhone(e.target.value)}
                    className="input-saas w-full"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#4B5563] block mb-1">GST Number</label>
                  <input
                    type="text"
                    maxLength="15"
                    placeholder="15-char GSTIN"
                    value={newRetGstin}
                    onChange={(e) => setNewRetGstin(e.target.value.toUpperCase())}
                    className="input-saas w-full font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-[#4B5563] block mb-1">Address</label>
                <textarea
                  rows={2}
                  placeholder="Shop full address"
                  value={newRetAddress}
                  onChange={(e) => setNewRetAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B5CE6]"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRetailerModalOpen(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
              >
                Save Retailer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fast Camera Barcode Scanner for Rapid Billing */}
      <CameraBarcodeScanner
        isOpen={cameraScanOpen}
        onClose={() => setCameraScanOpen(false)}
        onScan={handleCameraScan}
        continuous={true}
        title="Fast Camera Barcode Billing Scanner"
      />

      {/* Quick Daily Rates Modal (Counter-side instant price revision) */}
      {quickRateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-4 sm:p-5 shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-100 rounded-xl text-amber-800">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm sm:text-base">
                    Today's Rate Sheet (Spot Revision)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Instantly update selling rates for vegetables or products right from the counter.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickRateModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Category filter pills in modal */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-2.5 no-scrollbar shrink-0">
              <button
                type="button"
                onClick={() => setQuickRateCategory('All')}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  quickRateCategory === 'All'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setQuickRateCategory(c)}
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    quickRateCategory === c
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Editable items list */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-1">
              {allItems
                .filter(i => quickRateCategory === 'All' || i.category === quickRateCategory)
                .map((it) => {
                  const currentRateVal = quickRateEdits[it._id] !== undefined ? quickRateEdits[it._id] : String(it.sellingPrice);
                  const isModified = quickRateEdits[it._id] !== undefined && parseFloat(quickRateEdits[it._id]) !== it.sellingPrice;

                  return (
                    <div key={it._id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                          {getItemDisplayName(it)}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {it.unit} • Stock: {it.currentStock}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Rate (₹)</span>
                        </div>
                        <div className="relative w-24 sm:w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-amber-700">₹</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={currentRateVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setQuickRateEdits(prev => ({ ...prev, [it._id]: val }));
                            }}
                            className={`w-full pl-6 pr-2 py-1.5 rounded-xl text-xs sm:text-sm font-mono font-black text-center focus:outline-none transition ${
                              isModified
                                ? 'bg-amber-50 border-2 border-amber-500 text-amber-950'
                                : 'bg-slate-50 border border-slate-300 text-slate-900 focus:border-amber-500'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs text-slate-500 font-bold">
                {Object.keys(quickRateEdits).length} item(s) modified
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuickRateModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuickRates}
                  disabled={savingQuickRates}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs shadow-xs flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingQuickRates ? 'Saving...' : 'Apply Rates Now'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Secret Password Modal for Without-GST Mode */}
      {showWithoutGstPrompt && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/50 rounded-3xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-amber-400">
                <div className="p-2 bg-amber-500/20 rounded-xl">
                  <KeyRound className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-white text-base">Secret Without-GST Mode</h3>
                  <p className="text-[11px] text-amber-300/80">Authorized Admin / Owner Only</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowWithoutGstPrompt(false);
                  setWithoutGstPasswordInput('');
                  setWithoutGstError('');
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyWithoutGstPassword} className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                  Enter Authorization Password
                </label>
                <input
                  type="password"
                  autoFocus
                  required
                  value={withoutGstPasswordInput}
                  onChange={(e) => setWithoutGstPasswordInput(e.target.value)}
                  placeholder="Enter secret password..."
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 rounded-xl text-white font-mono tracking-widest text-center text-lg outline-none"
                />
                {withoutGstError && (
                  <p className="text-xs font-bold text-red-400 mt-1.5 text-center">
                    {withoutGstError}
                  </p>
                )}
              </div>

              <div className="text-[11px] text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                💡 <span className="font-semibold text-slate-300">Shortcut:</span> Type password and press <kbd className="px-1 py-0.5 bg-slate-800 rounded font-mono text-[10px] text-amber-300">Enter</kbd> to unlock Estimate mode.
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowWithoutGstPrompt(false);
                    setWithoutGstPasswordInput('');
                  }}
                  className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifyingPassword}
                  className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 transition disabled:opacity-50"
                >
                  {verifyingPassword ? 'Verifying...' : 'Unlock Mode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Loose Item Barcode Cheat Sheet Modal */}
      {looseBarcodesModalOpen && (
        <BarcodeCheatSheetModal
          isOpen={looseBarcodesModalOpen}
          onClose={() => setLooseBarcodesModalOpen(false)}
          items={allItems}
          categories={categories}
        />
      )}
    </div>
  );
}
