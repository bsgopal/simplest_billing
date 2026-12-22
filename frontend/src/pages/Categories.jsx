import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { motion, MotionConfig } from 'motion/react';
import {
  Layers,
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  AlertCircle,
  RefreshCw,
  Scale,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Globe
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import TransliterateInput from '../components/TransliterateInput';

export default function Categories() {
  const { currentLang, transliterateWord } = useLanguage();
  const { toast, confirm } = useToast();

  const [activeTab, setActiveTab] = useState('categories'); // 'categories' | 'units'
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [highlightedId, setHighlightedId] = useState(null);
  const [reorderingId, setReorderingId] = useState(null);

  // Side Panel State (Category or Unit)
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelMode, setPanelMode] = useState('category'); // 'category' | 'unit'
  const [editingCategory, setEditingCategory] = useState(null);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [manualTrans, setManualTrans] = useState({});

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    translations: { ta: '', hi: '', te: '', kn: '', ml: '' },
    color: '#2454D6',
    displayOrder: 0
  });

  const [unitForm, setUnitForm] = useState({
    name: '',
    allowDecimals: false
  });

  const abortRef = useRef(null);

  const languageTabs = [
    { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
    { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
    { code: 'te', label: 'Telugu', native: 'తెలుగు' },
    { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
    { code: 'ml', label: 'Malayalam', native: 'മലയാളം' }
  ];

  const colorPresets = [
    '#2454D6', '#0F7B4F', '#0891B2', '#6366F1',
    '#D97706', '#C42B2B', '#8B5CF6', '#EC4899'
  ];

  const fetchCategoriesAndUnits = async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setFetchError('');
    try {
      const [catRes, unitsRes] = await Promise.all([
        axios.get('/api/categories', { signal: controller.signal, timeout: 12000 }),
        axios.get('/api/items/categories-units', { signal: controller.signal, timeout: 12000 })
      ]);
      setCategories(Array.isArray(catRes.data) ? catRes.data : []);
      setUnits(unitsRes.data?.units || []);
    } catch (err) {
      if (axios.isCancel?.(err) || err.name === 'CanceledError') return;
      setFetchError(err.response?.data?.message || 'Unable to load categories and units. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategoriesAndUnits();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const getCategoryDisplayName = (cat) => {
    if (currentLang === 'en') return cat.name;
    return cat.translations?.[currentLang] || cat.name;
  };

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((cat) => {
      const matchName = (cat.name || '').toLowerCase().includes(q);
      const matchDesc = (cat.description || '').toLowerCase().includes(q);
      const matchTrans = cat.translations && Object.values(cat.translations).some((t) => t && String(t).toLowerCase().includes(q));
      return matchName || matchDesc || matchTrans;
    });
  }, [categories, search]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return units;
    return units.filter((u) => {
      const uName = typeof u === 'string' ? u : u.name;
      return (uName || '').toLowerCase().includes(q);
    });
  }, [units, search]);

  const triggerHighlight = (id) => {
    setHighlightedId(id);
    setTimeout(() => setHighlightedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleOpenAdd = () => {
    setIsDirty(false);
    setFieldErrors({});
    setManualTrans({});
    if (activeTab === 'units') {
      setPanelMode('unit');
      setEditingCategory(null);
      setUnitForm({ name: '', allowDecimals: false });
    } else {
      setPanelMode('category');
      setEditingCategory(null);
      setFormData({
        name: '',
        description: '',
        translations: { ta: '', hi: '', te: '', kn: '', ml: '' },
        color: '#2454D6',
        displayOrder: categories.length + 1
      });
    }
    setPanelOpen(true);
  };

  const handleOpenEditCategory = (cat) => {
    setPanelMode('category');
    setEditingCategory(cat);
    setIsDirty(false);
    setFieldErrors({});
    const existingManual = {};
    languageTabs.forEach((l) => {
      if (cat.translations?.[l.code]) existingManual[l.code] = true;
    });
    setManualTrans(existingManual);
    setFormData({
      name: cat.name,
      description: cat.description || '',
      translations: {
        ta: cat.translations?.ta || '',
        hi: cat.translations?.hi || '',
        te: cat.translations?.te || '',
        kn: cat.translations?.kn || '',
        ml: cat.translations?.ml || ''
      },
      color: cat.color || '#2454D6',
      displayOrder: cat.displayOrder || 0
    });
    setPanelOpen(true);
  };

  const handleClosePanel = async () => {
    if (isDirty && !saving) {
      const ok = await confirm({
        title: 'Discard unsaved changes?',
        message: 'You have unsaved changes in this form.',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
        type: 'warning'
      });
      if (!ok) return;
    }
    setPanelOpen(false);
  };

  // Escape closes side panel
  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') handleClosePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, isDirty, saving]);

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    const cleanName = formData.name.trim();
    if (!cleanName) {
      setFieldErrors({ name: 'Category name is required' });
      return;
    }

    const isDuplicate = categories.some(
      (c) =>
        c.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        (!editingCategory || c._id !== editingCategory._id)
    );
    if (isDuplicate) {
      setFieldErrors({ name: `Category "${cleanName}" already exists` });
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      let finalName = cleanName;
      const nextTranslations = { ...(formData.translations || {}) };

      if (currentLang !== 'en' && /[a-zA-Z]/.test(cleanName)) {
        const converted = await transliterateWord(cleanName, currentLang);
        if (converted) {
          finalName = converted;
          if (!manualTrans[currentLang]) {
            nextTranslations[currentLang] = converted;
          }
        }
      }

      const payload = {
        ...formData,
        name: finalName,
        language: currentLang,
        translations: nextTranslations
      };

      let savedId = editingCategory?._id;
      if (editingCategory) {
        const res = await axios.put(`/api/categories/${editingCategory._id}`, payload);
        savedId = res.data?._id || editingCategory._id;
        toast.success(`Category "${finalName}" updated`);
      } else {
        const res = await axios.post('/api/categories', payload);
        savedId = res.data?._id;
        toast.success(`Category "${finalName}" created`);
      }
      setIsDirty(false);
      setPanelOpen(false);
      await fetchCategoriesAndUnits();
      if (savedId) triggerHighlight(savedId);
    } catch (err) {
      const msg = err.response?.data?.message || 'Error saving category';
      setFieldErrors({ name: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    const cleanName = unitForm.name.trim().toLowerCase();
    if (!cleanName) {
      setFieldErrors({ unitName: 'Unit name is required' });
      return;
    }
    const isDuplicate = units.some(
      (u) => (typeof u === 'string' ? u : u.name).trim().toLowerCase() === cleanName
    );
    if (isDuplicate) {
      setFieldErrors({ unitName: `Unit "${cleanName}" already exists` });
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      await axios.post('/api/items/units', {
        name: cleanName,
        allowDecimals: Boolean(unitForm.allowDecimals)
      });
      toast.success(`Unit "${cleanName}" added`);
      setIsDirty(false);
      setPanelOpen(false);
      await fetchCategoriesAndUnits();
      triggerHighlight(cleanName);
    } catch (err) {
      const msg = err.response?.data?.message || 'Error saving unit';
      setFieldErrors({ unitName: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleMoveOrder = async (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= filteredCategories.length) return;
    const current = filteredCategories[idx];
    const swapWith = filteredCategories[targetIdx];

    const currentOrder = current.displayOrder ?? idx + 1;
    const swapOrder = swapWith.displayOrder ?? targetIdx + 1;
    const newCurrentOrder = currentOrder === swapOrder ? targetIdx + 1 : swapOrder;
    const newSwapOrder = currentOrder === swapOrder ? idx + 1 : currentOrder;

    setReorderingId(current._id);
    try {
      await Promise.all([
        axios.put(`/api/categories/${current._id}`, { displayOrder: newCurrentOrder }),
        axios.put(`/api/categories/${swapWith._id}`, { displayOrder: newSwapOrder })
      ]);
      await fetchCategoriesAndUnits();
      triggerHighlight(current._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error updating display order');
    } finally {
      setReorderingId(null);
    }
  };

  const handleDeleteCategory = async (cat) => {
    const linked = cat.itemCount || 0;
    const ok = await confirm({
      title: `Delete "${cat.name}"?`,
      message: `Are you sure you want to delete category "${cat.name}"? (${linked} linked product${linked === 1 ? '' : 's'})`,
      description: linked > 0
        ? `Its ${linked} linked product${linked === 1 ? '' : 's'} will be reassigned to "General".`
        : 'No products are currently linked to this category.',
      confirmText: 'Delete category',
      cancelText: 'Cancel',
      type: 'danger'
    });
    if (!ok) return;

    try {
      await axios.delete(`/api/categories/${cat._id}`);
      toast.success(`Category "${cat.name}" deleted`);
      await fetchCategoriesAndUnits();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete category');
    }
  };

  const handleDeleteUnit = async (unitName) => {
    const ok = await confirm({
      title: `Delete unit "${unitName}"?`,
      message: `Are you sure you want to delete unit "${unitName}"?`,
      confirmText: 'Delete unit',
      cancelText: 'Cancel',
      type: 'danger'
    });
    if (!ok) return;

    try {
      await axios.delete(`/api/items/units/${encodeURIComponent(unitName)}`);
      toast.success(`Unit "${unitName}" removed`);
      await fetchCategoriesAndUnits();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error deleting unit');
    }
  };

  const mainAddLabel = activeTab === 'units' ? 'Add unit' : 'Add category';

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="dash-shell w-full max-w-[1600px] mx-auto p-4 sm:p-[20px] pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-[20px] flex flex-col gap-4 [@media(min-width:1280px)_and_(min-height:700px)]:h-full [@media(min-width:1280px)_and_(min-height:700px)]:min-h-0 [@media(min-width:1280px)_and_(min-height:700px)]:overflow-hidden"
      >
        {/* Title Row (No Card) + Tabs + Single Add Button */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[22px] font-bold dash-text-primary tracking-tight">
              Categories and units
            </h1>

            {/* Two Tabs with Counts (hide 0 while loading) */}
            <div className="inline-flex p-1 rounded-[6px] bg-white dark:bg-[#131C31] border border-[#E2E6ED] dark:border-[#25324D]">
              <button
                type="button"
                onClick={() => setActiveTab('categories')}
                className={`dash-btn-flat px-3 py-1 rounded-[4px] text-[13px] font-medium transition ${
                  activeTab === 'categories'
                    ? 'bg-[#14213D] text-white dark:bg-[#2454D6]'
                    : 'dash-text-secondary hover:dash-text-primary'
                }`}
              >
                Categories ({loading ? '—' : categories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('units')}
                className={`dash-btn-flat px-3 py-1 rounded-[4px] text-[13px] font-medium transition ${
                  activeTab === 'units'
                    ? 'bg-[#14213D] text-white dark:bg-[#2454D6]'
                    : 'dash-text-secondary hover:dash-text-primary'
                }`}
              >
                Units ({loading ? '—' : units.length})
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="dash-btn-flat hidden md:inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold transition active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 stroke-[2.25]" />
            <span>{mainAddLabel}</span>
          </button>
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
              onClick={fetchCategoriesAndUnits}
              className="dash-btn-flat px-3 py-1 rounded-[6px] border border-[#FCA5A5] dark:border-red-800 text-[12px] font-semibold text-[#C42B2B] dark:text-[#F87171] hover:bg-white/60 transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* Joined Toolbar + Table Container */}
        <div className="dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Compact Toolbar */}
          <div className="p-3 border-b border-[#E2E6ED] dark:border-[#25324D] flex items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 dash-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={activeTab === 'categories' ? 'Search categories or regional names...' : 'Search units...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-[36px] pl-9 pr-8 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary placeholder:text-[#5B6474] dark:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2454D6]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="dash-btn-flat absolute right-2 top-1/2 -translate-y-1/2 p-1 dash-text-secondary hover:dash-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={fetchCategoriesAndUnits}
              disabled={loading}
              aria-label="Refresh"
              title="Refresh"
              className="dash-btn-flat inline-flex items-center justify-center w-[36px] h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Mobile Cards (< 768px) */}
          <div className="md:hidden flex-1 overflow-y-auto p-3 space-y-2.5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-20 rounded-[8px] bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse" />
              ))
            ) : activeTab === 'categories' ? (
              filteredCategories.length === 0 ? (
                <div className="py-12 text-center px-4">
                  <Layers className="w-8 h-8 mx-auto mb-2 dash-text-secondary opacity-60" />
                  <p className="text-[14px] font-medium dash-text-primary">
                    {categories.length === 0 ? 'No categories yet' : 'No categories match your search'}
                  </p>
                  <p className="text-[12px] dash-text-secondary mt-1 mb-3">
                    {categories.length === 0 ? 'Add your first category to organize products.' : 'Try clearing your search.'}
                  </p>
                  {categories.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] bg-[#F2A900] text-[#14213D] text-[13px] font-semibold"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add category</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[13px] font-medium dash-text-primary"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear search</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredCategories.map((cat, idx) => (
                  <div
                    key={cat._id}
                    className={`p-3 rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] space-y-2 transition ${
                      highlightedId === cat._id ? 'bg-[#ECFDF5] dark:bg-emerald-950/30' : 'bg-white dark:bg-[#131C31]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color || '#2454D6' }} />
                          <span className="text-[14px] font-semibold dash-text-primary truncate">{getCategoryDisplayName(cat)}</span>
                        </div>
                        {cat.description && <div className="text-[12px] dash-text-secondary mt-0.5">{cat.description}</div>}
                      </div>
                      <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#F3F5F8] dark:bg-[#1A2540] dash-text-secondary tabular-nums shrink-0">
                        {cat.itemCount || 0} items
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E6ED] dark:border-[#25324D]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveOrder(idx, -1)}
                          disabled={idx === 0 || reorderingId === cat._id}
                          aria-label="Move up"
                          className="dash-btn-flat min-w-[36px] min-h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-center disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveOrder(idx, 1)}
                          disabled={idx === filteredCategories.length - 1 || reorderingId === cat._id}
                          aria-label="Move down"
                          className="dash-btn-flat min-w-[36px] min-h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-center disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditCategory(cat)}
                          className="dash-btn-flat h-[36px] px-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-medium dash-text-primary flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          aria-label={`Delete ${cat.name}`}
                          className="dash-btn-flat w-[36px] h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[#C42B2B] dark:text-[#F87171] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )
            ) : filteredUnits.length === 0 ? (
              <div className="py-12 text-center px-4">
                <Scale className="w-8 h-8 mx-auto mb-2 dash-text-secondary opacity-60" />
                <p className="text-[14px] font-medium dash-text-primary">
                  {units.length === 0 ? 'No units configured' : 'No units match your search'}
                </p>
              </div>
            ) : (
              filteredUnits.map((u, idx) => {
                const uName = typeof u === 'string' ? u : u.name;
                const allowDec = typeof u === 'object' ? Boolean(u.allowDecimals) : false;
                return (
                  <div
                    key={uName || idx}
                    className={`p-3 rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between gap-2 ${
                      highlightedId === uName ? 'bg-[#ECFDF5] dark:bg-emerald-950/30' : 'bg-white dark:bg-[#131C31]'
                    }`}
                  >
                    <div>
                      <div className="font-mono font-semibold text-[14px] dash-text-primary">{uName}</div>
                      <div className="text-[12px] dash-text-secondary">
                        {allowDec ? 'Decimals allowed' : 'Whole numbers only'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteUnit(uName)}
                      aria-label={`Delete ${uName}`}
                      className="dash-btn-flat min-w-[38px] min-h-[38px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] text-[#C42B2B] dark:text-[#F87171] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop & Tablet Table (md+) */}
          <div className="hidden md:block flex-1 min-h-0 overflow-y-auto">
            {activeTab === 'categories' ? (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-[#1A2540] border-b border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-semibold dash-text-secondary">
                  <tr>
                    <th className="py-2.5 px-4 w-16 text-center">Order</th>
                    <th className="py-2.5 px-4">Category, description &amp; regional names</th>
                    <th className="py-2.5 px-4 text-right w-32">Linked items</th>
                    <th className="py-2.5 px-4 text-right w-36">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                  {loading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={4} className="py-3 px-4">
                          <div className="h-5 rounded bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : filteredCategories.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-16 text-center px-4">
                        <Layers className="w-8 h-8 mx-auto mb-2 dash-text-secondary opacity-60" />
                        <p className="text-[14px] font-medium dash-text-primary">
                          {categories.length === 0 ? 'No categories yet' : 'No categories match your search'}
                        </p>
                        <p className="text-[12px] dash-text-secondary mt-1 mb-3">
                          {categories.length === 0
                            ? 'Create your first category to group products.'
                            : 'Try clearing your search filter.'}
                        </p>
                        {categories.length === 0 ? (
                          <button
                            type="button"
                            onClick={handleOpenAdd}
                            className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] bg-[#F2A900] text-[#14213D] text-[13px] font-semibold"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add category</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px] font-medium"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Clear search</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredCategories.map((cat, idx) => {
                      const transEntries = languageTabs
                        .map((l) => ({ ...l, val: cat.translations?.[l.code] }))
                        .filter((l) => l.val);

                      return (
                        <tr
                          key={cat._id}
                          className={`transition-colors ${
                            highlightedId === cat._id
                              ? 'bg-[#ECFDF5] dark:bg-emerald-950/30'
                              : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742]'
                          }`}
                        >
                          <td className="py-2.5 px-4 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleMoveOrder(idx, -1)}
                                disabled={idx === 0 || reorderingId === cat._id || search.trim() !== ''}
                                title="Move up"
                                aria-label={`Move ${cat.name} up`}
                                className="dash-btn-flat p-1 rounded-[4px] dash-text-secondary hover:dash-text-primary hover:bg-[#F3F5F8] dark:hover:bg-[#25324D] disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveOrder(idx, 1)}
                                disabled={idx === filteredCategories.length - 1 || reorderingId === cat._id || search.trim() !== ''}
                                title="Move down"
                                aria-label={`Move ${cat.name} down`}
                                className="dash-btn-flat p-1 rounded-[4px] dash-text-secondary hover:dash-text-primary hover:bg-[#F3F5F8] dark:hover:bg-[#25324D] disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                          <td className="py-2.5 px-4">
                            <div className="flex items-start gap-2.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                                style={{ backgroundColor: cat.color || '#2454D6' }}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold dash-text-primary flex items-center gap-2 flex-wrap">
                                  <span>{getCategoryDisplayName(cat)}</span>
                                  {currentLang !== 'en' && cat.translations?.[currentLang] && cat.name !== cat.translations[currentLang] && (
                                    <span className="text-[12px] font-normal dash-text-secondary">({cat.name})</span>
                                  )}
                                </div>
                                {cat.description && (
                                  <div className="text-[12px] dash-text-secondary mt-0.5">{cat.description}</div>
                                )}
                                {transEntries.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 mt-1">
                                    {transEntries.map((t) => (
                                      <span
                                        key={t.code}
                                        className="px-1.5 py-0.5 rounded-[4px] text-[11px] bg-[#F3F5F8] dark:bg-[#1A2540] border border-[#E2E6ED] dark:border-[#25324D] dash-text-secondary"
                                      >
                                        {t.native}: {t.val}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-4 text-right tabular-nums">
                            <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#F3F5F8] dark:bg-[#1A2540] dash-text-primary">
                              {cat.itemCount || 0} items
                            </span>
                          </td>

                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditCategory(cat)}
                                className="dash-btn-flat inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[12px] font-medium"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat)}
                                aria-label={`Delete ${cat.name}`}
                                title="Delete category"
                                className="dash-btn-flat inline-flex items-center justify-center w-[30px] h-[30px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-secondary hover:text-[#C42B2B] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-[#1A2540] border-b border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-semibold dash-text-secondary">
                  <tr>
                    <th className="py-2.5 px-4">Unit name</th>
                    <th className="py-2.5 px-4">Decimal setting</th>
                    <th className="py-2.5 px-4 text-right w-28">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                  {loading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={3} className="py-3 px-4">
                          <div className="h-5 rounded bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : filteredUnits.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-16 text-center px-4">
                        <Scale className="w-8 h-8 mx-auto mb-2 dash-text-secondary opacity-60" />
                        <p className="text-[14px] font-medium dash-text-primary">
                          {units.length === 0 ? 'No units configured' : 'No units match your search'}
                        </p>
                        {units.length === 0 ? (
                          <button
                            type="button"
                            onClick={handleOpenAdd}
                            className="dash-btn-flat mt-3 inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] bg-[#F2A900] text-[#14213D] text-[13px] font-semibold"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add unit</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="dash-btn-flat mt-3 inline-flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px] font-medium"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Clear search</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredUnits.map((u, idx) => {
                      const uName = typeof u === 'string' ? u : u.name;
                      const allowDec = typeof u === 'object' ? Boolean(u.allowDecimals) : false;
                      return (
                        <tr
                          key={uName || idx}
                          className={`transition-colors ${
                            highlightedId === uName
                              ? 'bg-[#ECFDF5] dark:bg-emerald-950/30'
                              : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742]'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold dash-text-primary">{uName}</td>
                          <td className="py-2.5 px-4">
                            <span className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold ${
                              allowDec
                                ? 'bg-[#EEF2FF] text-[#2454D6] dark:bg-blue-950/40 dark:text-[#60A5FA]'
                                : 'bg-[#F3F5F8] text-[#5B6474] dark:bg-[#1A2540] dark:text-[#94A3B8]'
                            }`}>
                              {allowDec ? 'Decimals allowed' : 'Whole numbers only'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteUnit(uName)}
                              aria-label={`Delete unit ${uName}`}
                              title={`Delete unit ${uName}`}
                              className="dash-btn-flat inline-flex items-center justify-center w-[30px] h-[30px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-secondary hover:text-[#C42B2B] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </motion.div>

      {/* Mobile Fixed Bottom Add Button (< 768px) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-sm border-t border-[#E2E6ED] dark:border-[#25324D] px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={handleOpenAdd}
          className="dash-btn-flat w-full min-h-[44px] rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 stroke-[2.25]" />
          <span>{mainAddLabel}</span>
        </button>
      </div>

      {/* Side Panel for Add / Edit Category or Add Unit */}
      {panelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={handleClosePanel}
          />
          <form
            onSubmit={panelMode === 'unit' ? handleSaveUnit : handleSaveCategory}
            noValidate
            className="dash-dropdown relative z-10 w-full max-w-md h-[100dvh] bg-white dark:bg-[#131C31] border-l border-[#E2E6ED] dark:border-[#25324D] flex flex-col shadow-2xl"
          >
            <div className="h-[56px] px-5 border-b border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between shrink-0">
              <h2 className="text-[16px] font-semibold dash-text-primary">
                {panelMode === 'unit'
                  ? 'Add unit'
                  : editingCategory
                  ? 'Edit category'
                  : 'Add category'}
              </h2>
              <button
                type="button"
                onClick={handleClosePanel}
                aria-label="Close panel"
                className="dash-btn-flat p-1.5 rounded-[6px] dash-text-secondary hover:dash-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {panelMode === 'unit' ? (
                <>
                  <div>
                    <label className="block text-[12px] font-medium dash-text-primary mb-1">
                      Unit name *
                    </label>
                    <input
                      type="text"
                      autoFocus
                      placeholder="e.g. kg, pcs, box, litre..."
                      value={unitForm.name}
                      onChange={(e) => {
                        setUnitForm({ ...unitForm, name: e.target.value });
                        setIsDirty(true);
                        setFieldErrors({});
                      }}
                      className={`w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6] ${
                        fieldErrors.unitName ? 'border-[#C42B2B]' : 'border-[#E2E6ED] dark:border-[#25324D]'
                      }`}
                    />
                    {fieldErrors.unitName && (
                      <p className="text-[11px] text-[#C42B2B] dark:text-[#F87171] mt-1">{fieldErrors.unitName}</p>
                    )}
                  </div>

                  <label className="flex items-center gap-2.5 p-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-[#F8FAFC] dark:bg-[#1A2540] cursor-pointer text-[13px] dash-text-primary">
                    <input
                      type="checkbox"
                      checked={unitForm.allowDecimals}
                      onChange={(e) => {
                        setUnitForm({ ...unitForm, allowDecimals: e.target.checked });
                        setIsDirty(true);
                      }}
                      className="w-4 h-4 accent-[#2454D6] rounded"
                    />
                    <span>Allow decimal quantities (e.g. 1.5 kg)</span>
                  </label>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[12px] font-medium dash-text-primary mb-1">
                      Category name *
                    </label>
                    <TransliterateInput
                      autoFocus
                      placeholder="e.g. Groceries, Beverages..."
                      value={formData.name}
                      onChange={(e) => {
                        setFormData({ ...formData, name: e.target.value });
                        setIsDirty(true);
                        setFieldErrors({});
                      }}
                      className={`w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6] ${
                        fieldErrors.name ? 'border-[#C42B2B]' : 'border-[#E2E6ED] dark:border-[#25324D]'
                      }`}
                    />
                    {fieldErrors.name && (
                      <p className="text-[11px] text-[#C42B2B] dark:text-[#F87171] mt-1">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium dash-text-primary mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      placeholder="Optional description"
                      value={formData.description}
                      onChange={(e) => {
                        setFormData({ ...formData, description: e.target.value });
                        setIsDirty(true);
                      }}
                      className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium dash-text-primary mb-1.5">
                      Color tag
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {colorPresets.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setFormData({ ...formData, color: c });
                            setIsDirty(true);
                          }}
                          className={`w-6 h-6 rounded-full border-2 transition ${
                            formData.color === c ? 'border-[#18202F] dark:border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={`Select color ${c}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E2E6ED] dark:border-[#25324D] space-y-2.5">
                    <div className="text-[12px] font-medium dash-text-primary flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 dash-text-secondary" />
                      <span>Regional language names</span>
                    </div>
                    {languageTabs.map((lang) => (
                      <div key={lang.code} className="flex items-center gap-2">
                        <span className="w-20 text-[11px] font-medium dash-text-secondary shrink-0">
                          {lang.native}
                        </span>
                        <TransliterateInput
                          targetLang={lang.code}
                          value={formData.translations?.[lang.code] || ''}
                          onChange={(e) => {
                            setManualTrans((prev) => ({ ...prev, [lang.code]: true }));
                            setFormData({
                              ...formData,
                              translations: { ...(formData.translations || {}), [lang.code]: e.target.value }
                            });
                            setIsDirty(true);
                          }}
                          placeholder={`${lang.label} name`}
                          className="w-full h-[32px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[12px] dash-text-primary"
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="p-4 border-t border-[#E2E6ED] dark:border-[#25324D] flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleClosePanel}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] bg-[#F2A900] hover:bg-[#D99700] text-[#14213D] text-[13px] font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </MotionConfig>
  );
}
