import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { motion, MotionConfig } from 'motion/react';
import {
  Package,
  Plus,
  Search,
  Edit3,
  AlertTriangle,
  X,
  Star,
  Barcode,
  Layers,
  Globe,
  Trash2,
  Printer,
  MoreVertical,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import TransliterateInput from '../components/TransliterateInput';
import BarcodeStockModal from '../components/BarcodeStockModal';
import BarcodeCheatSheetModal from '../components/BarcodeCheatSheetModal';

function formatInr(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(val || 0));
}

const PAGE_SIZE = 25;

export default function Items() {
  const { currentLang, transliterateWord } = useLanguage();
  const { toast, confirm } = useToast();

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Toolbar filters, sort & pagination (preserved across edits)
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'low' | 'out'
  const [sortBy, setSortBy] = useState('name'); // 'name' | 'price' | 'stock'
  const [sortDir, setSortDir] = useState('asc'); // 'asc' | 'desc'
  const [page, setPage] = useState(1);

  // Row menus & tablet expandable rows
  const [openMenuId, setOpenMenuId] = useState(null);
  const [expandedRowId, setExpandedRowId] = useState(null);

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingItem, setSavingItem] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [showTranslations, setShowTranslations] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    translations: { ta: '', hi: '', te: '', kn: '', ml: '' },
    code: '',
    barcode: '',
    category: '',
    unit: 'pcs',
    purchasePrice: 0,
    mrp: 0,
    sellingPrice: '',
    allowRateChange: false,
    hsn: '',
    gstPercent: 0,
    openingStock: 0,
    lowStockLevel: 5,
    isQuickItem: false
  });

  const languageTabs = [
    { code: 'en', label: 'English', native: 'English' },
    { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
    { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
    { code: 'te', label: 'Telugu', native: 'తెలుగు' },
    { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
    { code: 'ml', label: 'Malayalam', native: 'മലയാളം' }
  ];

  const getItemDisplayName = (it, lang = currentLang) => {
    if (!it) return '';
    if (lang !== 'en' && it.translations && it.translations[lang]) {
      return it.translations[lang];
    }
    return it.name;
  };

  // Stock Adjustment modal
  const [adjustItem, setAdjustItem] = useState(null);
  const [adjustType, setAdjustType] = useState('Reduce');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('Damaged / Spoiled');
  const [adjustNote, setAdjustNote] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  const [barcodeStockModalOpen, setBarcodeStockModalOpen] = useState(false);
  const [cheatSheetModalOpen, setCheatSheetModalOpen] = useState(false);
  const abortRef = useRef(null);
  const searchInputRef = useRef(null);

  const fetchItems = async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setFetchError('');
    try {
      const [itemsRes, metaRes] = await Promise.all([
        axios.get('/api/items?active=true', { signal: controller.signal, timeout: 12000 }),
        axios.get('/api/items/categories-units', { signal: controller.signal, timeout: 12000 })
      ]);
      setItems(Array.isArray(itemsRes.data) ? itemsRes.data : []);
      setCategories(metaRes.data?.categories || []);
      setUnits(metaRes.data?.units || []);
    } catch (err) {
      if (axios.isCancel?.(err) || err.name === 'CanceledError') return;
      setFetchError(err.response?.data?.message || 'Unable to load products. Please check your connection and retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  // Show low-stock filter and badges only if any product has a configured stock limit > 0
  const hasStockLimits = useMemo(
    () => items.some((it) => Number(it.lowStockLevel) > 0),
    [items]
  );

  // Filtered + sorted list across ALL products
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (selectedCat !== 'All' && it.category !== selectedCat) return false;

      if (stockFilter === 'out' && (Number(it.currentStock) || 0) > 0) return false;
      if (stockFilter === 'low') {
        const limit = Number(it.lowStockLevel) || 0;
        const stock = Number(it.currentStock) || 0;
        if (!(limit > 0 && stock <= limit)) return false;
      }

      if (!q) return true;
      const matchName = (it.name || '').toLowerCase().includes(q);
      const matchCode = (it.code || '').toLowerCase().includes(q);
      const matchBarcode = (it.barcode || '').toLowerCase().includes(q);
      const matchBarcodes = Array.isArray(it.barcodes) && it.barcodes.some((b) => String(b).toLowerCase().includes(q));
      const matchTrans = it.translations && Object.values(it.translations).some((t) => t && String(t).toLowerCase().includes(q));
      return matchName || matchCode || matchBarcode || matchBarcodes || matchTrans;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = getItemDisplayName(a).localeCompare(getItemDisplayName(b));
      } else if (sortBy === 'price') {
        cmp = (Number(a.sellingPrice) || 0) - (Number(b.sellingPrice) || 0);
      } else if (sortBy === 'stock') {
        cmp = (Number(a.currentStock) || 0) - (Number(b.currentStock) || 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [items, search, selectedCat, stockFilter, sortBy, sortDir, currentLang]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const updateFormField = (patch) => {
    setFormData((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
    setFormErrors((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setShowTranslations(false);
    setIsDirty(false);
    setFormErrors({});
    setFormData({
      name: '',
      translations: { ta: '', hi: '', te: '', kn: '', ml: '' },
      code: '',
      barcode: '',
      category: categories[0] || '',
      unit: units.length > 0 ? (typeof units[0] === 'string' ? units[0] : units[0].name) : 'pcs',
      purchasePrice: 0,
      mrp: 0,
      sellingPrice: '',
      allowRateChange: false,
      hsn: '',
      gstPercent: 0,
      openingStock: 0,
      lowStockLevel: 5,
      isQuickItem: false
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (it) => {
    setOpenMenuId(null);
    setEditingItem(it);
    setIsDirty(false);
    setFormErrors({});
    const hasAnyTranslation = it.translations && Object.values(it.translations).some(Boolean);
    setShowTranslations(Boolean(hasAnyTranslation));
    setFormData({
      name: it.name,
      translations: {
        ta: it.translations?.ta || '',
        hi: it.translations?.hi || '',
        te: it.translations?.te || '',
        kn: it.translations?.kn || '',
        ml: it.translations?.ml || ''
      },
      code: it.code || '',
      barcode: it.barcode || '',
      category: it.category || '',
      unit: it.unit || 'pcs',
      purchasePrice: it.purchasePrice || 0,
      mrp: it.mrp || 0,
      sellingPrice: it.sellingPrice ?? '',
      allowRateChange: Boolean(it.allowRateChange),
      hsn: it.hsn || '',
      gstPercent: it.gstPercent || 0,
      openingStock: it.currentStock || 0,
      lowStockLevel: it.lowStockLevel ?? 5,
      isQuickItem: Boolean(it.isQuickItem)
    });
    setModalOpen(true);
  };

  const handleCloseModal = async () => {
    if (isDirty && !savingItem) {
      const ok = await confirm({
        title: 'Discard unsaved changes?',
        message: 'You have unsaved changes to this product.',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
        type: 'warning'
      });
      if (!ok) return;
    }
    setModalOpen(false);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!formData.name?.trim()) errs.name = 'Product name is required';
    if (!formData.category?.trim() || formData.category === 'All') errs.category = 'Category is required';
    if (!formData.unit?.trim()) errs.unit = 'Unit is required';
    if (formData.sellingPrice === undefined || formData.sellingPrice === '' || Number(formData.sellingPrice) < 0) {
      errs.sellingPrice = 'Valid selling price is required';
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSavingItem(true);
    try {
      let cleanName = formData.name.trim();
      if (currentLang !== 'en' && /[a-zA-Z]/.test(cleanName)) {
        const converted = await transliterateWord(cleanName, currentLang);
        if (converted) cleanName = converted;
      }

      const payload = {
        ...formData,
        name: cleanName,
        language: currentLang,
        translations: {
          ...(formData.translations || {}),
          ...(currentLang !== 'en' ? { [currentLang]: cleanName } : {})
        }
      };
      if (editingItem) {
        await axios.put(`/api/items/${editingItem._id}`, payload);
        toast.success(`Product "${payload.name}" updated`);
      } else {
        await axios.post('/api/items', payload);
        toast.success(`Product "${payload.name}" created`);
      }
      setIsDirty(false);
      setModalOpen(false);
      await fetchItems(); // preserves search, selectedCat, stockFilter, sortBy, sortDir, page
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error saving product');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (it) => {
    setOpenMenuId(null);
    const ok = await confirm({
      title: `Delete "${it.name}"?`,
      message: `Are you sure you want to permanently delete "${it.name}"?`,
      description: 'This will remove the product from inventory and catalog.',
      confirmText: `Delete "${it.name}"`,
      cancelText: 'Cancel',
      type: 'danger'
    });
    if (!ok) return;

    try {
      await axios.delete(`/api/items/${it._id}`);
      toast.success(`"${it.name}" deleted`);
      await fetchItems();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete product');
    }
  };

  const handleResetStock = async (it) => {
    setOpenMenuId(null);
    const ok = await confirm({
      title: 'Reset Stock to 0',
      message: `Reset stock for "${it.name}" to 0?`,
      description: 'All linked individual barcodes will also be cleared.',
      confirmText: 'Zero Stock',
      cancelText: 'Cancel',
      type: 'warning'
    });
    if (!ok) return;

    try {
      await axios.delete(`/api/items/${it._id}/stock`);
      toast.success(`Stock for "${it.name}" reset to 0`);
      await fetchItems();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reset stock');
    }
  };

  const handleStockAdjust = async (e) => {
    e.preventDefault();
    if (!adjustQty || parseFloat(adjustQty) <= 0) return;
    setSavingAdjust(true);
    try {
      await axios.post('/api/items/stock-adjust', {
        itemId: adjustItem._id,
        type: adjustType,
        quantity: parseFloat(adjustQty),
        reason: adjustReason,
        note: adjustNote
      });
      setAdjustItem(null);
      setAdjustQty('');
      setAdjustNote('');
      toast.success('Stock adjusted');
      await fetchItems();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error adjusting stock');
    } finally {
      setSavingAdjust(false);
    }
  };

  const sellingBelowCost =
    formData.sellingPrice !== '' &&
    Number(formData.purchasePrice) > 0 &&
    Number(formData.sellingPrice) < Number(formData.purchasePrice);

  const hasActiveFilters = search.trim() !== '' || selectedCat !== 'All' || stockFilter !== 'all';

  const SortIcon = ({ col }) => {
    if (sortBy !== col) return <ArrowUpDown className="w-3 h-3 opacity-50" />;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3 text-[#2454D6] dark:text-[#60A5FA]" /> : <ArrowDown className="w-3 h-3 text-[#2454D6] dark:text-[#60A5FA]" />;
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="dash-shell w-full max-w-[1600px] mx-auto p-4 sm:p-[20px] pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-[20px] flex flex-col gap-4 [@media(min-width:1280px)_and_(min-height:700px)]:h-full [@media(min-width:1280px)_and_(min-height:700px)]:min-h-0 [@media(min-width:1280px)_and_(min-height:700px)]:overflow-hidden"
      >
        {/* Title Row (No Card) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] font-bold dash-text-primary tracking-tight">
              Products and stock
            </h1>
            <span className="px-2 py-0.5 rounded-[6px] text-[12px] font-semibold bg-white dark:bg-[#131C31] border border-[#E2E6ED] dark:border-[#25324D] dash-text-secondary tabular-nums">
              {loading ? '—' : filteredItems.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/stock"
              className="dash-btn-flat inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium transition active:scale-[0.98]"
            >
              <Barcode className="w-4 h-4 dash-text-secondary" />
              <span>Stock inward</span>
            </Link>

            <button
              type="button"
              onClick={() => setCheatSheetModalOpen(true)}
              className="dash-btn-flat inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium transition active:scale-[0.98]"
            >
              <Printer className="w-4 h-4 dash-text-secondary" />
              <span>Cheat sheet</span>
            </button>

            <Link
              to="/categories"
              className="dash-btn-flat inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium transition active:scale-[0.98]"
            >
              <Layers className="w-4 h-4 dash-text-secondary" />
              <span>Categories</span>
            </Link>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="dash-btn-flat hidden md:inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold transition active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span>Add new product</span>
            </button>
          </div>
        </div>

        {/* Error Banner */}
        {fetchError && (
          <div className="dash-card rounded-[8px] border border-[#FECACA] dark:border-red-900/60 bg-[#FEF2F2] dark:bg-red-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-[13px] shrink-0">
            <div className="flex items-center gap-2 text-[#C42B2B] dark:text-[#F87171] font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={fetchItems}
              className="dash-btn-flat px-3 py-1 rounded-[6px] border border-[#FCA5A5] dark:border-red-800 text-[12px] font-semibold text-[#C42B2B] dark:text-[#F87171] hover:bg-white/60 transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* Unified Toolbar + Table / Mobile Cards Container */}
        <div className="dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Compact Joined Toolbar */}
          <div className="p-3 border-b border-[#E2E6ED] dark:border-[#25324D] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 dash-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search by product name, regional name, code, or scan barcode..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearch('');
                    setPage(1);
                  }
                }}
                className="w-full h-[36px] pl-9 pr-8 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary placeholder:text-[#5B6474] dark:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2454D6]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="dash-btn-flat absolute right-2 top-1/2 -translate-y-1/2 p-1 dash-text-secondary hover:dash-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={selectedCat}
                onChange={(e) => {
                  setSelectedCat(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by category"
                className="h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] font-medium dash-text-primary focus:outline-none focus:border-[#2454D6]"
              >
                <option value="All">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                value={stockFilter}
                onChange={(e) => {
                  setStockFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by stock status"
                className="h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] font-medium dash-text-primary focus:outline-none focus:border-[#2454D6]"
              >
                <option value="all">All stock</option>
                {hasStockLimits && <option value="low">Low stock</option>}
                <option value="out">Out of stock</option>
              </select>

              {(search || selectedCat !== 'All' || stockFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCat('All');
                    setStockFilter('all');
                    setPage(1);
                  }}
                  className="h-[36px] px-2.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F8FAFC] text-[12px] font-medium dash-text-secondary"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>

          {/* Mobile Cards (< 768px) */}
          <div className="md:hidden flex-1 overflow-y-auto p-3 space-y-2.5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-24 rounded-[8px] bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse" />
              ))
            ) : paginatedItems.length === 0 ? (
              <div className="py-12 text-center px-4">
                <Package className="w-8 h-8 mx-auto mb-2 dash-text-secondary opacity-60" />
                <p className="text-[14px] font-medium dash-text-primary">
                  {items.length === 0 ? 'No products in catalog yet' : 'No products match your search'}
                </p>
                <p className="text-[12px] dash-text-secondary mt-1 mb-3">
                  {items.length === 0 ? 'Add your first product to start billing.' : 'Try clearing your search or filters.'}
                </p>
                {items.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenAdd}
                    className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] bg-[#F2A900] text-[#14213D] text-[13px] font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add new product</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setSearch(''); setSelectedCat('All'); setStockFilter('all'); setPage(1); }}
                    className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[13px] font-medium dash-text-primary"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear filters</span>
                  </button>
                )}
              </div>
            ) : (
              paginatedItems.map((it) => {
                const limit = Number(it.lowStockLevel) || 0;
                const stock = Number(it.currentStock) || 0;
                const isOut = stock <= 0;
                const isLow = limit > 0 && stock > 0 && stock <= limit;
                return (
                  <div
                    key={it._id}
                    className="p-3 rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold dash-text-primary truncate">
                          {getItemDisplayName(it)}
                        </div>
                        {currentLang !== 'en' && it.translations?.[currentLang] && it.name !== getItemDisplayName(it) && (
                          <div className="text-[12px] dash-text-secondary truncate">{it.name}</div>
                        )}
                        <div className="text-[11px] dash-text-secondary font-mono truncate mt-0.5">
                          {it.category}
                          {it.barcode ? ` • ${it.barcode}` : it.code ? ` • #${it.code}` : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[15px] font-bold dash-text-primary">
                          {formatInr(it.sellingPrice)}
                        </div>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold ${
                          isOut
                            ? 'bg-[#FEF2F2] text-[#C42B2B] dark:bg-red-950/40 dark:text-[#F87171]'
                            : isLow
                            ? 'bg-[#FFFBEB] text-[#B45309] dark:bg-amber-950/40 dark:text-[#FBBF24]'
                            : 'bg-[#ECFDF5] text-[#0F7B4F] dark:bg-emerald-950/40 dark:text-[#34D399]'
                        }`}>
                          {stock} {it.unit}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E6ED] dark:border-[#25324D]">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(it)}
                        className="dash-btn-flat flex-1 min-h-[38px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[13px] font-medium dash-text-primary flex items-center justify-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdjustItem(it)}
                        className="dash-btn-flat flex-1 min-h-[38px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[13px] font-medium dash-text-primary flex items-center justify-center gap-1.5"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Adjust</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(it)}
                        aria-label={`Delete ${it.name}`}
                        className="dash-btn-flat min-w-[38px] min-h-[38px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[#C42B2B] dark:text-[#F87171] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop & Tablet Table (md+) */}
          <div className="hidden md:block flex-1 min-h-0 overflow-y-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-[#1A2540] border-b border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-semibold dash-text-secondary">
                <tr>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="dash-btn-flat inline-flex items-center gap-1 hover:dash-text-primary"
                    >
                      <span>Product</span>
                      <SortIcon col="name" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 hidden lg:table-cell">Unit</th>
                  <th className="py-2.5 px-3 text-right hidden lg:table-cell">Cost price</th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('price')}
                      className="dash-btn-flat inline-flex items-center gap-1 hover:dash-text-primary ml-auto"
                    >
                      <span>Selling price</span>
                      <SortIcon col="price" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('stock')}
                      className="dash-btn-flat inline-flex items-center gap-1 hover:dash-text-primary ml-auto"
                    >
                      <span>In stock</span>
                      <SortIcon col="stock" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-center hidden lg:table-cell">POS quick bar</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                {loading ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={8} className="py-3 px-4">
                        <div className="h-5 rounded bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center px-4">
                      <Package className="w-8 h-8 mx-auto mb-2 dash-text-secondary opacity-60" />
                      <p className="text-[14px] font-medium dash-text-primary">
                        {items.length === 0 ? 'No products in catalog yet' : 'No products match your search or filters'}
                      </p>
                      <p className="text-[12px] dash-text-secondary mt-1 mb-3">
                        {items.length === 0
                          ? 'Create your first product to start billing.'
                          : 'Try adjusting your search query, category, or stock filter.'}
                      </p>
                      {items.length === 0 ? (
                        <button
                          type="button"
                          onClick={handleOpenAdd}
                          className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add new product</span>
                        </button>
                      ) : hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={() => { setSearch(''); setSelectedCat('All'); setStockFilter('all'); setPage(1); }}
                          className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Clear filters</span>
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((it) => {
                    const limit = Number(it.lowStockLevel) || 0;
                    const stock = Number(it.currentStock) || 0;
                    const isOut = stock <= 0;
                    const isLow = limit > 0 && stock > 0 && stock <= limit;
                    const isExpanded = expandedRowId === it._id;

                    return (
                      <React.Fragment key={it._id}>
                        <tr className="hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="flex items-start gap-2">
                              {/* Tablet Expandable Row Toggle */}
                              <button
                                type="button"
                                onClick={() => setExpandedRowId(isExpanded ? null : it._id)}
                                aria-label="Toggle product details"
                                className="lg:hidden mt-0.5 p-0.5 rounded dash-text-secondary hover:dash-text-primary"
                              >
                                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                              </button>
                              <div className="min-w-0">
                                <div className="font-semibold dash-text-primary">
                                  {getItemDisplayName(it)}
                                </div>
                                {currentLang !== 'en' && it.translations?.[currentLang] && it.name?.trim().toLowerCase() !== getItemDisplayName(it)?.trim().toLowerCase() && (
                                  <div className="text-[12px] dash-text-secondary">{it.name}</div>
                                )}
                                <div className="text-[11px] dash-text-secondary font-mono mt-0.5">
                                  {it.code ? `#${it.code}` : 'No code'}
                                  {it.barcodes?.length > 1
                                    ? ` • ${it.barcodes.length} barcodes`
                                    : it.barcode
                                    ? ` • ${it.barcode}`
                                    : ''}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 dash-text-secondary font-medium">{it.category}</td>
                          <td className="py-2.5 px-3 dash-text-secondary uppercase text-[11px] font-semibold hidden lg:table-cell">
                            {it.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums dash-text-secondary hidden lg:table-cell">
                            {formatInr(it.purchasePrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            <div className="font-semibold dash-text-primary">{formatInr(it.sellingPrice)}</div>
                            {it.gstPercent > 0 && (
                              <div className="text-[10px] text-[#2454D6] dark:text-[#60A5FA] font-medium">
                                {it.gstPercent}% GST{it.hsn ? ` • ${it.hsn}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-semibold ${
                              isOut
                                ? 'bg-[#FEF2F2] text-[#C42B2B] dark:bg-red-950/40 dark:text-[#F87171]'
                                : isLow
                                ? 'bg-[#FFFBEB] text-[#B45309] dark:bg-amber-950/40 dark:text-[#FBBF24]'
                                : 'bg-[#ECFDF5] text-[#0F7B4F] dark:bg-emerald-950/40 dark:text-[#34D399]'
                            }`}>
                              {stock} {it.unit}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center hidden lg:table-cell">
                            {it.isQuickItem ? (
                              <Star className="w-4 h-4 text-[#F2A900] fill-[#F2A900] mx-auto" title="Shown on POS quick bar" />
                            ) : (
                              <span className="dash-text-secondary">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1 relative">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(it)}
                                className="dash-btn-flat inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[12px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2454D6]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setOpenMenuId(openMenuId === it._id ? null : it._id)}
                                aria-label={`More actions for ${it.name}`}
                                className="dash-btn-flat inline-flex items-center justify-center w-[30px] h-[30px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-secondary hover:dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>

                              {openMenuId === it._id && (
                                <>
                                  <div className="fixed inset-0 z-30" onClick={() => setOpenMenuId(null)} />
                                  <div className="dash-dropdown absolute right-0 top-9 w-44 rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1 z-40 text-left text-[12px]">
                                    <button
                                      type="button"
                                      onClick={() => { setOpenMenuId(null); setAdjustItem(it); }}
                                      className="w-full px-2.5 py-1.5 rounded-[6px] dash-text-primary hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] flex items-center gap-2"
                                    >
                                      <SlidersHorizontal className="w-3.5 h-3.5 dash-text-secondary" />
                                      <span>Adjust stock</span>
                                    </button>
                                    {it.currentStock > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => handleResetStock(it)}
                                        className="w-full px-2.5 py-1.5 rounded-[6px] dash-text-primary hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] flex items-center gap-2"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" />
                                        <span>Zero stock</span>
                                      </button>
                                    )}
                                    <div className="my-1 border-t border-[#E2E6ED] dark:border-[#25324D]" />
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteItem(it)}
                                      className="w-full px-2.5 py-1.5 rounded-[6px] text-[#C42B2B] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 flex items-center gap-2 font-medium"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Tablet Expanded Secondary Row */}
                        {isExpanded && (
                          <tr className="lg:hidden bg-[#F8FAFC] dark:bg-[#1A2540]">
                            <td colSpan={8} className="px-4 py-2.5 text-[12px]">
                              <div className="flex flex-wrap items-center gap-4 dash-text-secondary">
                                <span>Unit: <strong className="dash-text-primary uppercase">{it.unit}</strong></span>
                                <span>Cost price: <strong className="dash-text-primary tabular-nums">{formatInr(it.purchasePrice)}</strong></span>
                                <span>POS quick bar: <strong className="dash-text-primary">{it.isQuickItem ? 'Yes' : 'No'}</strong></span>
                                {it.gstPercent > 0 && (
                                  <span>GST: <strong className="dash-text-primary">{it.gstPercent}%</strong></span>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {!loading && filteredItems.length > PAGE_SIZE && (
            <div className="px-4 py-2.5 border-t border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between text-[12px] dash-text-secondary shrink-0">
              <span className="tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredItems.length)} of {filteredItems.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="dash-btn-flat inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2 tabular-nums font-medium dash-text-primary">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="dash-btn-flat inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Mobile Fixed Bottom Add New Product Bar (< 768px) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-sm border-t border-[#E2E6ED] dark:border-[#25324D] px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={handleOpenAdd}
          className="dash-btn-flat w-full min-h-[44px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 stroke-[2.25]" />
          <span>Add new product</span>
        </button>
      </div>

      {/* Add / Edit Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveItem}
            noValidate
            className="dash-dropdown bg-white dark:bg-[#131C31] rounded-[8px] max-w-lg w-full p-5 border border-[#E2E6ED] dark:border-[#25324D] my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E6ED] dark:border-[#25324D] mb-4">
              <h3 className="font-semibold dash-text-primary text-[16px]">
                {editingItem ? 'Edit product' : 'Add new product'}
              </h3>
              <button type="button" onClick={handleCloseModal} className="dash-text-secondary hover:dash-text-primary p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
              {/* Group 1: Basic Details */}
              <div className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider dash-text-secondary">
                  Basic details
                </div>

                <div>
                  <label className="text-[12px] font-medium dash-text-primary block mb-1">Product name *</label>
                  <TransliterateInput
                    required
                    placeholder="Enter product name..."
                    value={formData.name}
                    onChange={(e) => updateFormField({ name: e.target.value })}
                    className={`w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6] ${
                      formErrors.name ? 'border-[#C42B2B]' : 'border-[#E2E6ED] dark:border-[#25324D]'
                    }`}
                  />
                  {formErrors.name && (
                    <p className="text-[11px] text-[#C42B2B] dark:text-[#F87171] mt-1">{formErrors.name}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Category *</label>
                    <select
                      value={formData.category}
                      onChange={(e) => updateFormField({ category: e.target.value })}
                      className={`w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6] ${
                        formErrors.category ? 'border-[#C42B2B]' : 'border-[#E2E6ED] dark:border-[#25324D]'
                      }`}
                    >
                      <option value="">-- Select category --</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    {formErrors.category && (
                      <p className="text-[11px] text-[#C42B2B] dark:text-[#F87171] mt-1">{formErrors.category}</p>
                    )}
                  </div>

                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Unit *</label>
                    <select
                      value={formData.unit}
                      onChange={(e) => updateFormField({ unit: e.target.value })}
                      className={`w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6] ${
                        formErrors.unit ? 'border-[#C42B2B]' : 'border-[#E2E6ED] dark:border-[#25324D]'
                      }`}
                    >
                      {units.map((u) => {
                        const uName = typeof u === 'string' ? u : u.name;
                        return <option key={uName} value={uName}>{uName}</option>;
                      })}
                    </select>
                    {formErrors.unit && (
                      <p className="text-[11px] text-[#C42B2B] dark:text-[#F87171] mt-1">{formErrors.unit}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Short code</label>
                    <input
                      type="text"
                      placeholder="Auto-generated if empty"
                      value={formData.code}
                      onChange={(e) => updateFormField({ code: e.target.value })}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] font-mono dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Barcode</label>
                    <input
                      type="text"
                      placeholder="Scan or enter barcode"
                      value={formData.barcode}
                      onChange={(e) => updateFormField({ barcode: e.target.value })}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] font-mono dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    />
                  </div>
                </div>

                {/* Regional Translations Collapsible */}
                <div className="border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowTranslations(!showTranslations)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] dark:bg-[#1A2540] flex items-center justify-between text-[12px] font-medium dash-text-primary"
                  >
                    <span className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 dash-text-secondary" />
                      <span>Regional language names</span>
                    </span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${showTranslations ? 'rotate-180' : ''}`} />
                  </button>
                  {showTranslations && (
                    <div className="p-3 space-y-2 border-t border-[#E2E6ED] dark:border-[#25324D]">
                      {languageTabs.filter((l) => l.code !== 'en').map((lang) => (
                        <div key={lang.code} className="flex items-center gap-2">
                          <span className="w-20 text-[11px] font-medium dash-text-secondary shrink-0">{lang.native}</span>
                          <TransliterateInput
                            targetLang={lang.code}
                            value={formData.translations?.[lang.code] || ''}
                            onChange={(e) => updateFormField({
                              translations: { ...(formData.translations || {}), [lang.code]: e.target.value }
                            })}
                            placeholder={`${lang.label} name`}
                            className="w-full h-[32px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[12px] dash-text-primary"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Group 2: Pricing & Tax */}
              <div className="space-y-3 pt-3 border-t border-[#E2E6ED] dark:border-[#25324D]">
                <div className="text-[11px] font-semibold uppercase tracking-wider dash-text-secondary">
                  Pricing &amp; tax
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Cost price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.purchasePrice}
                      onChange={(e) => updateFormField({ purchasePrice: e.target.value })}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Selling price (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.sellingPrice}
                      onChange={(e) => updateFormField({ sellingPrice: e.target.value })}
                      className={`w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border rounded-[6px] text-[13px] font-semibold tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6] ${
                        formErrors.sellingPrice ? 'border-[#C42B2B]' : 'border-[#E2E6ED] dark:border-[#25324D]'
                      }`}
                    />
                    {formErrors.sellingPrice && (
                      <p className="text-[11px] text-[#C42B2B] dark:text-[#F87171] mt-1">{formErrors.sellingPrice}</p>
                    )}
                  </div>
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">GST %</label>
                    <select
                      value={formData.gstPercent}
                      onChange={(e) => updateFormField({ gstPercent: Number(e.target.value) })}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    >
                      {[0, 5, 12, 18, 28].map((g) => (
                        <option key={g} value={g}>{g}%</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Non-blocking warning if selling price < cost price */}
                {sellingBelowCost && (
                  <div className="p-2.5 rounded-[6px] bg-[#FFFBEB] dark:bg-amber-950/40 border border-[#FDE68A] dark:border-amber-800 text-[#B45309] dark:text-[#FBBF24] text-[12px] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Selling price is lower than cost price. You can still save if intentional.</span>
                  </div>
                )}
              </div>

              {/* Group 3: Stock & POS */}
              <div className="space-y-3 pt-3 border-t border-[#E2E6ED] dark:border-[#25324D]">
                <div className="text-[11px] font-semibold uppercase tracking-wider dash-text-secondary">
                  Stock &amp; POS
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">
                      {editingItem ? 'Current stock' : 'Opening stock'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formData.openingStock}
                      onChange={(e) => updateFormField({ openingStock: e.target.value })}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium dash-text-primary block mb-1">Low stock alert limit</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={formData.lowStockLevel}
                      onChange={(e) => updateFormField({ lowStockLevel: e.target.value })}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[13px] font-medium dash-text-primary cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={formData.isQuickItem}
                    onChange={(e) => updateFormField({ isQuickItem: e.target.checked })}
                    className="w-4 h-4 accent-[#2454D6] rounded"
                  />
                  <span>Show in POS quick bar</span>
                </label>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E2E6ED] dark:border-[#25324D] flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px] font-medium hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold disabled:opacity-50"
              >
                {savingItem ? 'Saving...' : 'Save product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleStockAdjust} className="dash-dropdown bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 border border-[#E2E6ED] dark:border-[#25324D] space-y-3">
            <h3 className="font-semibold dash-text-primary text-[15px]">Adjust stock: {adjustItem.name}</h3>
            <p className="text-[12px] dash-text-secondary">
              Current stock: <strong className="dash-text-primary tabular-nums">{adjustItem.currentStock} {adjustItem.unit}</strong>
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustType('Add')}
                className={`dash-btn-flat py-2 rounded-[6px] text-[12px] font-semibold transition ${
                  adjustType === 'Add'
                    ? 'bg-[#0F7B4F] text-white'
                    : 'bg-[#F3F5F8] dark:bg-[#1A2540] dash-text-primary'
                }`}
              >
                + Add stock
              </button>
              <button
                type="button"
                onClick={() => setAdjustType('Reduce')}
                className={`dash-btn-flat py-2 rounded-[6px] text-[12px] font-semibold transition ${
                  adjustType === 'Reduce'
                    ? 'bg-[#C42B2B] text-white'
                    : 'bg-[#F3F5F8] dark:bg-[#1A2540] dash-text-primary'
                }`}
              >
                − Reduce stock
              </button>
            </div>

            <div>
              <label className="text-[12px] font-medium dash-text-primary block mb-1">Quantity ({adjustItem.unit}) *</label>
              <input
                type="number"
                step="any"
                min="0.001"
                required
                placeholder="Quantity"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                autoFocus
              />
            </div>

            <div>
              <label className="text-[12px] font-medium dash-text-primary block mb-1">Reason *</label>
              <select
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6]"
              >
                <option value="Damaged / Spoiled">Damaged / Spoiled</option>
                <option value="Expired">Expired</option>
                <option value="Counting correction">Counting correction</option>
                <option value="Own use">Own use</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAdjust}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold disabled:opacity-50"
              >
                {savingAdjust ? 'Saving...' : 'Save adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Barcode Fast Stock Management Modal */}
      <BarcodeStockModal
        isOpen={barcodeStockModalOpen}
        onClose={() => setBarcodeStockModalOpen(false)}
        onItemSaved={fetchItems}
        categories={categories}
      />

      {/* Barcode Cheat Sheet Generator Modal */}
      <BarcodeCheatSheetModal
        isOpen={cheatSheetModalOpen}
        onClose={() => setCheatSheetModalOpen(false)}
        items={items}
        categories={categories}
      />
    </MotionConfig>
  );
}
