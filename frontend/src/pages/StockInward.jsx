import React, { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import { motion, MotionConfig } from 'motion/react';
import {
  Package,
  Barcode,
  Camera,
  Plus,
  Search,
  Check,
  X,
  Volume2,
  VolumeX,
  AlertTriangle,
  Trash2,
  ClipboardList,
  Scale,
  Save,
  Undo2,
  Percent,
  RotateCcw,
  Edit3
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import TransliterateInput from '../components/TransliterateInput';
import CameraBarcodeScanner from '../components/CameraBarcodeScanner';

function formatInr(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(val || 0));
}

export default function StockInward() {
  const { currentLang, transliterateWord } = useLanguage();
  const { toast, confirm } = useToast();

  const [allItems, setAllItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  // Top-level mode: 'sheet' | 'individual'
  const [mainMode, setMainMode] = useState('sheet');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  // Daily Sheet state
  const [sheetCategory, setSheetCategory] = useState('All');
  const [sheetSearch, setSheetSearch] = useState('');
  const [sheetFilterMode, setSheetFilterMode] = useState('all'); // 'all' | 'changed'
  const [rateSheetRows, setRateSheetRows] = useState({}); // itemId -> { addStock, costPrice, sellingPrice }
  const [openMarginMenuId, setOpenMarginMenuId] = useState(null);
  const [savingSheet, setSavingSheet] = useState(false);

  // Single Item / Scan state
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [searchItemQuery, setSearchItemQuery] = useState('');
  const [directQty, setDirectQty] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [manualBarcode, setManualBarcode] = useState('');
  const [scanQueue, setScanQueue] = useState([]);
  const [editingQueueId, setEditingQueueId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Create New Product Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    name: '',
    category: '',
    unit: 'pcs',
    sellingPrice: '',
    purchasePrice: '',
    lowStockLevel: 5,
    gstPercent: 0
  });

  // Mobile Numeric Keypad Sheet (for fast touch entry on <768px)
  const [keypadTarget, setKeypadTarget] = useState(null); // { itemId, field, label, value }

  const searchInputRef = useRef(null);
  const singleSearchRef = useRef(null);
  const audioCtxRef = useRef(null);
  const sheetInputsRef = useRef({}); // `${rowIdx}-${colKey}` -> input element

  const getItemDisplayName = (it, lang = currentLang) => {
    if (!it) return '';
    if (lang !== 'en' && it.translations && it.translations[lang]) {
      return it.translations[lang];
    }
    return it.name;
  };

  const isDecimalUnit = (unit, allowDecimals) => {
    if (allowDecimals) return true;
    if (!unit) return false;
    const u = String(unit).toLowerCase().trim();
    return ['kg', 'gram', 'g', 'gm', 'gms', 'kilo', 'litre', 'liter', 'l', 'ml', 'meter', 'm'].includes(u);
  };

  const formatQuantity = (qty, unit, allowDecimals) => {
    const num = parseFloat(qty) || 0;
    if (isDecimalUnit(unit, allowDecimals)) {
      return `${parseFloat(num.toFixed(3))} ${unit}`;
    }
    return `${Math.round(num)} ${unit}`;
  };

  const loadAllItems = async () => {
    setLoading(true);
    setFetchError('');
    try {
      const [itemsRes, catsRes] = await Promise.all([
        axios.get('/api/items?active=true', { timeout: 12000 }),
        axios.get('/api/items/categories-units', { timeout: 12000 })
      ]);
      const items = Array.isArray(itemsRes.data) ? itemsRes.data : [];
      setAllItems(items);
      setCategories(catsRes.data?.categories || []);
      setUnits(catsRes.data?.units || []);
      return items;
    } catch (err) {
      setFetchError(err.response?.data?.message || 'Unable to load products for stock inward.');
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllItems();
  }, []);

  // Shortcut to focus search without clashing with browser shortcuts (Alt+S or '/' when not typing)
  useEffect(() => {
    const onKeyDown = (e) => {
      const activeTag = document.activeElement?.tagName;
      const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag);
      if ((e.altKey && e.key.toLowerCase() === 's') || (e.key === '/' && !inField)) {
        e.preventDefault();
        if (mainMode === 'sheet') searchInputRef.current?.focus();
        else singleSearchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mainMode]);

  // Warn before leaving browser tab/window with unsaved entries
  const hasUnsavedChanges = useMemo(() => {
    if (scanQueue.length > 0) return true;
    return Object.keys(rateSheetRows).length > 0;
  }, [scanQueue.length, rateSheetRows]);

  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Sync selectedItem in Single/Scan mode
  useEffect(() => {
    if (!selectedItemId) {
      setSelectedItem(null);
      setDirectQty('');
      return;
    }
    const found = allItems.find((i) => i._id === selectedItemId);
    if (found) {
      setSelectedItem(found);
      setCostPrice(found.purchasePrice !== undefined && found.purchasePrice !== null ? String(found.purchasePrice) : '');
      setSellingPrice(found.sellingPrice !== undefined && found.sellingPrice !== null ? String(found.sellingPrice) : '');
      setDirectQty('');
    }
  }, [selectedItemId, allItems]);

  const playBeep = () => {
    if (!soundEnabled) return;
    try {
      const ctx = audioCtxRef.current || new (window.AudioContext || window.webkitAudioContext)();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(950, ctx.currentTime);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {}
  };

  const playWarningSound = () => {
    if (!soundEnabled) return;
    try {
      const ctx = audioCtxRef.current || new (window.AudioContext || window.webkitAudioContext)();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {}
  };

  const playSuccessSound = () => {
    if (!soundEnabled) return;
    try {
      const ctx = audioCtxRef.current || new (window.AudioContext || window.webkitAudioContext)();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } catch {}
  };

  // Daily Sheet helpers
  const handleSheetRowChange = (itemId, field, value) => {
    if (value !== '' && parseFloat(value) < 0) return; // block negative values
    setRateSheetRows((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] || {}),
        [field]: value
      }
    }));
  };

  const handleUndoSheetRow = (itemId) => {
    setRateSheetRows((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleApplyMargin = (itemId, marginPercent) => {
    setOpenMarginMenuId(null);
    const original = allItems.find((i) => i._id === itemId);
    if (!original) return;
    const row = rateSheetRows[itemId] || {};
    const cost =
      row.costPrice !== undefined && row.costPrice !== ''
        ? parseFloat(row.costPrice)
        : Number(original.purchasePrice) || 0;
    if (!cost || cost <= 0) {
      toast.warning('Enter a Cost price first to apply margin');
      return;
    }
    const computedSell = Math.ceil(cost * (1 + marginPercent / 100));
    handleSheetRowChange(itemId, 'sellingPrice', String(computedSell));
  };

  const isRowChanged = (item) => {
    const row = rateSheetRows[item._id];
    if (!row) return false;
    const addQty = parseFloat(row.addStock) || 0;
    const hasCost = row.costPrice !== undefined && row.costPrice !== '' && parseFloat(row.costPrice) !== Number(item.purchasePrice || 0);
    const hasSell = row.sellingPrice !== undefined && row.sellingPrice !== '' && parseFloat(row.sellingPrice) !== Number(item.sellingPrice || 0);
    return addQty > 0 || hasCost || hasSell;
  };

  const filteredSheetItems = useMemo(() => {
    const q = sheetSearch.toLowerCase().trim();
    return allItems.filter((it) => {
      if (sheetCategory !== 'All' && it.category !== sheetCategory) return false;
      if (sheetFilterMode === 'changed' && !isRowChanged(it)) return false;
      if (!q) return true;
      const matchName = (it.name || '').toLowerCase().includes(q);
      const matchCode = (it.code || '').toLowerCase().includes(q);
      const matchBarcode = (it.barcode || '').toLowerCase().includes(q);
      const matchBarcodes = Array.isArray(it.barcodes) && it.barcodes.some((b) => String(b).toLowerCase().includes(q));
      const matchTrans = it.translations && Object.values(it.translations).some((t) => t && String(t).toLowerCase().includes(q));
      return matchName || matchCode || matchBarcode || matchBarcodes || matchTrans;
    });
  }, [allItems, sheetCategory, sheetSearch, sheetFilterMode, rateSheetRows]);

  const sheetSummary = useMemo(() => {
    let changedCount = 0;
    let totalCost = 0;
    let belowCostCount = 0;
    for (const id of Object.keys(rateSheetRows)) {
      const original = allItems.find((i) => i._id === id);
      if (!original || !isRowChanged(original)) continue;
      changedCount += 1;
      const row = rateSheetRows[id] || {};
      const qty = parseFloat(row.addStock) || 0;
      const cost = row.costPrice !== undefined && row.costPrice !== '' ? parseFloat(row.costPrice) : Number(original.purchasePrice || 0);
      const sell = row.sellingPrice !== undefined && row.sellingPrice !== '' ? parseFloat(row.sellingPrice) : Number(original.sellingPrice || 0);
      if (qty > 0) totalCost += qty * cost;
      if (cost > 0 && sell < cost) belowCostCount += 1;
    }
    return { changedCount, totalCost, belowCostCount };
  }, [rateSheetRows, allItems]);

  const handleSaveRateSheet = async () => {
    const updates = [];
    for (const id of Object.keys(rateSheetRows)) {
      const row = rateSheetRows[id];
      const original = allItems.find((i) => i._id === id);
      if (!row || !original) continue;

      const addStock = parseFloat(row.addStock) || 0;
      if (row.addStock !== undefined && row.addStock !== '' && addStock < 0) {
        toast.warning(`Invalid negative quantity for "${original.name}"`);
        return;
      }
      if (isRowChanged(original)) {
        updates.push({
          itemId: id,
          addStock: addStock > 0 ? addStock : 0,
          costPrice: row.costPrice !== undefined && row.costPrice !== '' ? parseFloat(row.costPrice) : Number(original.purchasePrice || 0),
          sellingPrice: row.sellingPrice !== undefined && row.sellingPrice !== '' ? parseFloat(row.sellingPrice) : Number(original.sellingPrice || 0)
        });
      }
    }

    if (updates.length === 0) {
      toast.info('No changes to save');
      return;
    }

    if (sheetSummary.belowCostCount > 0) {
      const ok = await confirm({
        title: 'Selling price below cost',
        message: `${sheetSummary.belowCostCount} product(s) have a selling price lower than cost price. Save anyway?`,
        confirmText: 'Save anyway',
        cancelText: 'Review',
        type: 'warning'
      });
      if (!ok) return;
    }

    setSavingSheet(true);
    try {
      const res = await axios.post('/api/items/daily-rate-sheet', { updates });
      playSuccessSound();
      toast.success(`Saved ${res.data?.count || updates.length} product update(s)`);
      setRateSheetRows({});
      await loadAllItems();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save stock updates');
    } finally {
      setSavingSheet(false);
    }
  };

  // Single Item / Scan handlers
  const findItemWithBarcodeInDB = (code) => {
    const clean = code.trim().toLowerCase();
    return allItems.find((it) => {
      if (it.barcode && it.barcode.trim().toLowerCase() === clean) return true;
      if (it.code && it.code.trim().toLowerCase() === clean) return true;
      if (Array.isArray(it.barcodes) && it.barcodes.some((b) => b && b.trim().toLowerCase() === clean)) return true;
      return false;
    });
  };

  const handleIncomingScan = (scannedCode) => {
    const code = (scannedCode || '').trim();
    if (!code) return;

    if (mainMode === 'sheet') {
      setSheetSearch(code);
      playBeep();
      return;
    }

    const duplicateInQueue = scanQueue.find((q) => q.barcode && q.barcode.toLowerCase() === code.toLowerCase());
    if (duplicateInQueue) {
      playWarningSound();
      toast.error(`Barcode "${code}" is already in Items to add`);
      return;
    }

    const existingInDB = findItemWithBarcodeInDB(code);
    let targetItem = selectedItem;

    if (!targetItem) {
      if (existingInDB) {
        targetItem = existingInDB;
        setSelectedItemId(existingInDB._id);
      } else {
        playWarningSound();
        toast.warning(`Barcode "${code}" not linked. Select a product first.`);
        setManualBarcode(code);
        return;
      }
    } else if (existingInDB) {
      playWarningSound();
      toast.error(`Barcode "${code}" is already linked to "${getItemDisplayName(existingInDB)}"`);
      return;
    }

    playBeep();
    const newEntry = {
      id: Date.now() + Math.random().toString(36).slice(2, 7),
      itemId: targetItem._id,
      itemName: getItemDisplayName(targetItem),
      originalName: targetItem.name,
      unit: targetItem.unit,
      quantity: 1,
      barcode: code,
      costPrice: costPrice !== '' ? Number(costPrice) : Number(targetItem.purchasePrice || 0),
      sellingPrice: sellingPrice !== '' ? Number(sellingPrice) : Number(targetItem.sellingPrice || 0)
    };
    setScanQueue((prev) => [newEntry, ...prev]);
    toast.success(`Added barcode "${code}" for "${getItemDisplayName(targetItem)}"`);
    setManualBarcode('');
  };

  const handleStageSingleItem = (e) => {
    e?.preventDefault();
    if (!selectedItem) {
      toast.warning('Select a product first');
      return;
    }
    const qty = parseFloat(directQty);
    if (!qty || qty <= 0) {
      toast.warning('Enter a valid quantity greater than 0');
      return;
    }
    const cPrice = costPrice !== '' ? Number(costPrice) : Number(selectedItem.purchasePrice || 0);
    const sPrice = sellingPrice !== '' ? Number(sellingPrice) : Number(selectedItem.sellingPrice || 0);
    if (cPrice < 0 || sPrice < 0) {
      toast.warning('Prices cannot be negative');
      return;
    }

    playBeep();
    const newEntry = {
      id: Date.now() + Math.random().toString(36).slice(2, 7),
      itemId: selectedItem._id,
      itemName: getItemDisplayName(selectedItem),
      originalName: selectedItem.name,
      unit: selectedItem.unit,
      quantity: qty,
      barcode: manualBarcode.trim(),
      costPrice: cPrice,
      sellingPrice: sPrice
    };
    setScanQueue((prev) => [newEntry, ...prev]);
    toast.success(`Added +${qty} ${selectedItem.unit} of "${getItemDisplayName(selectedItem)}"`);

    // Clear form and focus search
    setSelectedItemId('');
    setSelectedItem(null);
    setDirectQty('');
    setCostPrice('');
    setSellingPrice('');
    setManualBarcode('');
    setSearchItemQuery('');
    setTimeout(() => singleSearchRef.current?.focus(), 50);
  };

  const handleQueueEdit = (id, field, val) => {
    const num = parseFloat(val);
    if (val !== '' && (isNaN(num) || num < 0)) return;
    setScanQueue((prev) =>
      prev.map((q) => (q.id === id ? { ...q, [field]: val === '' ? 0 : num } : q))
    );
  };

  const queueSummary = useMemo(() => {
    const totalCost = scanQueue.reduce(
      (sum, q) => sum + (Number(q.quantity || 1) * Number(q.costPrice || 0)),
      0
    );
    const belowCostCount = scanQueue.filter(
      (q) => Number(q.costPrice) > 0 && Number(q.sellingPrice) < Number(q.costPrice)
    ).length;
    return { count: scanQueue.length, totalCost, belowCostCount };
  }, [scanQueue]);

  const handleBulkCommitStock = async () => {
    if (scanQueue.length === 0) return;
    if (scanQueue.some((q) => Number(q.quantity || 0) <= 0)) {
      toast.warning('All items must have quantity greater than 0');
      return;
    }
    if (queueSummary.belowCostCount > 0) {
      const ok = await confirm({
        title: 'Selling price below cost',
        message: `${queueSummary.belowCostCount} staged item(s) have selling price below cost price. Save anyway?`,
        confirmText: 'Save anyway',
        cancelText: 'Review',
        type: 'warning'
      });
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      await axios.post('/api/items/bulk-barcode-inward', { items: scanQueue });
      playSuccessSound();
      toast.success(`Saved ${scanQueue.length} item(s) into stock`);
      setScanQueue([]);
      await loadAllItems();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save stock inward');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearBottom = async () => {
    if (mainMode === 'sheet') {
      if (sheetSummary.changedCount === 0) return;
      const ok = await confirm({
        title: 'Clear unsaved changes?',
        message: `Discard ${sheetSummary.changedCount} edited product row(s)?`,
        confirmText: 'Clear',
        cancelText: 'Cancel',
        type: 'warning'
      });
      if (ok) setRateSheetRows({});
    } else {
      if (scanQueue.length === 0) return;
      const ok = await confirm({
        title: 'Clear items to add?',
        message: `Remove all ${scanQueue.length} staged item(s)?`,
        confirmText: 'Clear',
        cancelText: 'Cancel',
        type: 'warning'
      });
      if (ok) setScanQueue([]);
    }
  };

  const handleCreateNewItem = async (e) => {
    e.preventDefault();
    if (!newItemForm.name?.trim() || !newItemForm.category?.trim() || newItemForm.sellingPrice === '') {
      toast.warning('Name, category, and selling price are required');
      return;
    }
    setSubmitting(true);
    try {
      let cleanName = newItemForm.name.trim();
      if (currentLang !== 'en' && /[a-zA-Z]/.test(cleanName)) {
        const converted = await transliterateWord(cleanName, currentLang);
        if (converted) cleanName = converted;
      }
      const res = await axios.post('/api/items', {
        name: cleanName,
        language: currentLang,
        category: newItemForm.category.trim(),
        unit: newItemForm.unit,
        sellingPrice: Number(newItemForm.sellingPrice),
        purchasePrice: Number(newItemForm.purchasePrice) || 0,
        lowStockLevel: Number(newItemForm.lowStockLevel) || 5,
        gstPercent: Number(newItemForm.gstPercent) || 0
      });
      const created = res.data;
      setAllItems((prev) => [created, ...prev]);
      setCreateModalOpen(false);
      setNewItemForm({ name: '', category: '', unit: 'pcs', sellingPrice: '', purchasePrice: '', lowStockLevel: 5, gstPercent: 0 });
      toast.success(`Product "${getItemDisplayName(created)}" created`);
      if (mainMode === 'individual') setSelectedItemId(created._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create product');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSheetKeyDown = (e, rowIdx, colKey) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const nextInput = sheetInputsRef.current[`${rowIdx + 1}-${colKey}`];
      if (nextInput) {
        nextInput.focus();
        nextInput.select?.();
      }
    }
  };

  const filteredSingleItems = useMemo(() => {
    const q = searchItemQuery.toLowerCase().trim();
    if (!q) return allItems.slice(0, 30);
    return allItems.filter((i) => {
      const mName = (i.name || '').toLowerCase().includes(q);
      const mCode = (i.code || '').toLowerCase().includes(q);
      const mBar = (i.barcode || '').toLowerCase().includes(q);
      const mTrans = i.translations && Object.values(i.translations).some((t) => t && String(t).toLowerCase().includes(q));
      return mName || mCode || mBar || mTrans;
    });
  }, [allItems, searchItemQuery]);

  const activeBottomCount = mainMode === 'sheet' ? sheetSummary.changedCount : queueSummary.count;
  const activeBottomCost = mainMode === 'sheet' ? sheetSummary.totalCost : queueSummary.totalCost;
  const isSavingAny = mainMode === 'sheet' ? savingSheet : submitting;

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="dash-shell w-full p-[12px] flex flex-col gap-3 lg:h-full lg:min-h-0 lg:overflow-hidden"
      >
        {/* TOP BAR (Single row on desktop) */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <h1 className="text-[18px] font-bold dash-text-primary whitespace-nowrap mr-1">
            Stock inward
          </h1>

          {/* Mode Tabs */}
          <div className="inline-flex p-0.5 rounded-[6px] bg-white dark:bg-[#131C31] border border-[#E2E6ED] dark:border-[#25324D] shrink-0">
            <button
              type="button"
              onClick={() => setMainMode('sheet')}
              className={`dash-btn-flat inline-flex items-center gap-1.5 h-[32px] px-2.5 rounded-[4px] text-[12px] font-medium transition ${
                mainMode === 'sheet'
                  ? 'bg-[#14213D] text-white dark:bg-[#2454D6]'
                  : 'dash-text-secondary hover:dash-text-primary'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Daily sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setMainMode('individual')}
              className={`dash-btn-flat inline-flex items-center gap-1.5 h-[32px] px-2.5 rounded-[4px] text-[12px] font-medium transition ${
                mainMode === 'individual'
                  ? 'bg-[#14213D] text-white dark:bg-[#2454D6]'
                  : 'dash-text-secondary hover:dash-text-primary'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Single item / scan</span>
            </button>
          </div>

          {/* Flex-1 Search / Scan Input */}
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 dash-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={mainMode === 'sheet' ? searchInputRef : singleSearchRef}
              type="text"
              value={mainMode === 'sheet' ? sheetSearch : searchItemQuery}
              onChange={(e) => {
                if (mainMode === 'sheet') setSheetSearch(e.target.value);
                else setSearchItemQuery(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && mainMode === 'individual' && searchItemQuery.trim()) {
                  const exact = findItemWithBarcodeInDB(searchItemQuery);
                  if (exact) {
                    setSelectedItemId(exact._id);
                    setSearchItemQuery('');
                    playBeep();
                  } else if (filteredSingleItems.length === 1) {
                    setSelectedItemId(filteredSingleItems[0]._id);
                    setSearchItemQuery('');
                  }
                }
              }}
              placeholder={mainMode === 'sheet' ? 'Search or scan product (Alt+S)...' : 'Search product or scan barcode (Alt+S)...'}
              className="w-full h-[36px] pl-9 pr-3 bg-white dark:bg-[#131C31] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary placeholder:text-[#5B6474] dark:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2454D6]"
            />
          </div>

          {/* Camera, Sound, Create New Product */}
          <button
            type="button"
            onClick={() => setCameraModalOpen(true)}
            title="Open camera barcode scanner"
            aria-label="Open camera scanner"
            className="dash-btn-flat inline-flex items-center justify-center w-[36px] h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] shrink-0"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? 'Mute sound' : 'Enable sound'}
            aria-label="Toggle sound"
            className="dash-btn-flat inline-flex items-center justify-center w-[36px] h-[36px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] shrink-0"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-50" />}
          </button>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="dash-btn-flat inline-flex items-center gap-1.5 h-[36px] px-3 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] dash-text-primary hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] text-[13px] font-medium shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Create new product</span>
            <span className="sm:hidden">New</span>
          </button>
        </div>

        {/* Error Banner */}
        {fetchError && (
          <div className="dash-card rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 flex items-center justify-between text-[12px] text-[#C42B2B] shrink-0">
            <span>{fetchError}</span>
            <button type="button" onClick={loadAllItems} className="font-semibold underline">Retry</button>
          </div>
        )}

        {/* VIEW 1: DAILY SHEET */}
        {mainMode === 'sheet' && (
          <div className="flex-1 min-h-0 flex flex-col gap-2">
            {/* Single Scrollable Row of Category Filters + All / Changed */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setSheetCategory('All')}
                  className={`dash-btn-flat px-2.5 h-[28px] rounded-[6px] text-[12px] font-medium shrink-0 border transition ${
                    sheetCategory === 'All'
                      ? 'bg-[#14213D] text-white border-[#14213D] dark:bg-[#2454D6] dark:border-[#2454D6]'
                      : 'bg-white dark:bg-[#131C31] border-[#E2E6ED] dark:border-[#25324D] dash-text-secondary'
                  }`}
                >
                  All ({allItems.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSheetCategory(cat)}
                    className={`dash-btn-flat px-2.5 h-[28px] rounded-[6px] text-[12px] font-medium shrink-0 border transition ${
                      sheetCategory === cat
                        ? 'bg-[#14213D] text-white border-[#14213D] dark:bg-[#2454D6] dark:border-[#2454D6]'
                        : 'bg-white dark:bg-[#131C31] border-[#E2E6ED] dark:border-[#25324D] dash-text-secondary'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="inline-flex p-0.5 rounded-[6px] bg-white dark:bg-[#131C31] border border-[#E2E6ED] dark:border-[#25324D] shrink-0">
                <button
                  type="button"
                  onClick={() => setSheetFilterMode('all')}
                  className={`dash-btn-flat px-2.5 h-[26px] rounded-[4px] text-[11px] font-semibold ${
                    sheetFilterMode === 'all'
                      ? 'bg-[#14213D] text-white dark:bg-[#2454D6]'
                      : 'dash-text-secondary'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSheetFilterMode('changed')}
                  className={`dash-btn-flat px-2.5 h-[26px] rounded-[4px] text-[11px] font-semibold ${
                    sheetFilterMode === 'changed'
                      ? 'bg-[#F2A900] text-[#14213D]'
                      : 'dash-text-secondary'
                  }`}
                >
                  Changed ({sheetSummary.changedCount})
                </button>
              </div>
            </div>

            {/* Mobile Cards (< 768px) */}
            <div className="md:hidden space-y-2 pb-16">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-[8px] bg-white dark:bg-[#131C31] animate-pulse" />
                ))
              ) : filteredSheetItems.length === 0 ? (
                <div className="dash-card p-8 text-center text-[13px] dash-text-secondary rounded-[8px] border border-[#E2E6ED]">
                  No products found.
                </div>
              ) : (
                filteredSheetItems.map((item) => {
                  const rowData = rateSheetRows[item._id] || {};
                  const addVal = rowData.addStock ?? '';
                  const costVal = rowData.costPrice ?? String(item.purchasePrice ?? '');
                  const sellVal = rowData.sellingPrice ?? String(item.sellingPrice ?? '');
                  const edited = isRowChanged(item);

                  return (
                    <div
                      key={item._id}
                      className={`dash-card p-3 rounded-[8px] border space-y-2 ${
                        edited ? 'border-[#F2A900] bg-[#FFFBEB]/40 dark:bg-amber-950/20' : 'border-[#E2E6ED] dark:border-[#25324D]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[14px] dash-text-primary truncate">{getItemDisplayName(item)}</div>
                          <div className="text-[11px] dash-text-secondary font-mono">
                            Stock: {formatQuantity(item.currentStock, item.unit, item.allowDecimals)}
                          </div>
                        </div>
                        {edited && (
                          <button
                            type="button"
                            onClick={() => handleUndoSheetRow(item._id)}
                            className="dash-btn-flat p-1.5 rounded-[6px] border border-[#E2E6ED] text-[#B45309]"
                            title="Undo changes"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setKeypadTarget({ itemId: item._id, field: 'addStock', label: `+ Qty (${item.unit})`, value: String(addVal) })}
                          className="dash-btn-flat p-2 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-[#F8FAFC] dark:bg-[#0F1626] text-left"
                        >
                          <div className="text-[10px] dash-text-secondary">+ Add qty</div>
                          <div className="font-semibold text-[13px] tabular-nums dash-text-primary">{addVal || '0'}</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeypadTarget({ itemId: item._id, field: 'costPrice', label: 'Cost (₹)', value: String(costVal) })}
                          className="dash-btn-flat p-2 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-[#F8FAFC] dark:bg-[#0F1626] text-left"
                        >
                          <div className="text-[10px] dash-text-secondary">Cost (₹)</div>
                          <div className="font-semibold text-[13px] tabular-nums dash-text-primary">{costVal || '0'}</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeypadTarget({ itemId: item._id, field: 'sellingPrice', label: 'Sell (₹)', value: String(sellVal) })}
                          className="dash-btn-flat p-2 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-[#F8FAFC] dark:bg-[#0F1626] text-left"
                        >
                          <div className="text-[10px] dash-text-secondary">Sell (₹)</div>
                          <div className="font-semibold text-[13px] tabular-nums dash-text-primary">{sellVal || '0'}</div>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Full-Height Sticky Table (md+) */}
            <div className="hidden md:block flex-1 min-h-0 dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] overflow-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 z-20 bg-[#F8FAFC] dark:bg-[#1A2540] border-b border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-semibold dash-text-secondary">
                  <tr>
                    <th className="py-2.5 px-3 sticky left-0 z-30 bg-[#F8FAFC] dark:bg-[#1A2540] min-w-[200px] border-r border-[#E2E6ED] dark:border-[#25324D]">Product</th>
                    <th className="py-2.5 px-2.5 w-24">Code</th>
                    <th className="py-2.5 px-2.5 text-right w-28">Current stock</th>
                    <th className="py-2.5 px-2.5 text-center w-28">Add qty</th>
                    <th className="py-2.5 px-2.5 text-center w-28">Cost (₹)</th>
                    <th className="py-2.5 px-2.5 text-center w-28">Selling price (₹)</th>
                    <th className="py-2.5 px-2.5 text-center w-24">Margin</th>
                    <th className="py-2.5 px-2.5 text-right w-28">New stock</th>
                    <th className="py-2.5 px-2.5 text-right w-28">Total cost</th>
                    <th className="py-2.5 px-2 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                  {loading ? (
                    Array.from({ length: 8 }).map((_, i) => (
                      <tr key={i} className="h-[48px]">
                        <td colSpan={10} className="px-3">
                          <div className="h-5 rounded bg-[#F3F5F8] dark:bg-[#1A2540] animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : filteredSheetItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center dash-text-secondary">
                        No products match the selected category or filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSheetItems.map((item, rowIdx) => {
                      const rowData = rateSheetRows[item._id] || {};
                      const addVal = rowData.addStock !== undefined ? rowData.addStock : '';
                      const costVal = rowData.costPrice !== undefined ? rowData.costPrice : (item.purchasePrice !== undefined ? String(item.purchasePrice) : '');
                      const sellVal = rowData.sellingPrice !== undefined ? rowData.sellingPrice : (item.sellingPrice !== undefined ? String(item.sellingPrice) : '');

                      const addNum = parseFloat(addVal) || 0;
                      const costNum = parseFloat(costVal) || 0;
                      const sellNum = parseFloat(sellVal) || 0;
                      const newStock = (parseFloat(item.currentStock) || 0) + addNum;
                      const rowTotalCost = addNum * costNum;
                      const marginPct = costNum > 0 ? Math.round(((sellNum - costNum) / costNum) * 100) : null;
                      const edited = isRowChanged(item);
                      const belowCost = costNum > 0 && sellNum < costNum;

                      return (
                        <tr
                          key={item._id}
                          className={`h-[48px] transition-colors ${
                            edited ? 'bg-[#FFFBEB]/60 dark:bg-amber-950/20' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742]'
                          }`}
                        >
                          <td className="px-3 sticky left-0 z-10 bg-inherit border-r border-[#E2E6ED] dark:border-[#25324D]">
                            <div className="font-medium dash-text-primary truncate max-w-[220px]">
                              {getItemDisplayName(item)}
                            </div>
                          </td>
                          <td className="px-2.5 font-mono text-[11px] dash-text-secondary">
                            {item.code || '—'}
                          </td>
                          <td className="px-2.5 text-right tabular-nums dash-text-secondary">
                            {formatQuantity(item.currentStock, item.unit, item.allowDecimals)}
                          </td>
                          <td className="px-2">
                            <input
                              ref={(el) => { sheetInputsRef.current[`${rowIdx}-qty`] = el; }}
                              type="number"
                              min="0"
                              step={isDecimalUnit(item.unit, item.allowDecimals) ? 'any' : '1'}
                              placeholder="0"
                              value={addVal}
                              onChange={(e) => handleSheetRowChange(item._id, 'addStock', e.target.value)}
                              onKeyDown={(e) => handleSheetKeyDown(e, rowIdx, 'qty')}
                              className={`w-full h-[32px] px-2 rounded-[6px] border text-center tabular-nums text-[13px] font-semibold focus:outline-none focus:border-[#2454D6] ${
                                addNum > 0
                                  ? 'border-[#F2A900] bg-[#FFFBEB] dark:bg-amber-950/40 dash-text-primary'
                                  : 'border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#0F1626] dash-text-primary'
                              }`}
                            />
                          </td>
                          <td className="px-2">
                            <input
                              ref={(el) => { sheetInputsRef.current[`${rowIdx}-cost`] = el; }}
                              type="number"
                              min="0"
                              step="0.01"
                              value={costVal}
                              onChange={(e) => handleSheetRowChange(item._id, 'costPrice', e.target.value)}
                              onKeyDown={(e) => handleSheetKeyDown(e, rowIdx, 'cost')}
                              className="w-full h-[32px] px-2 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-right tabular-nums text-[13px] dash-text-primary focus:outline-none focus:border-[#2454D6]"
                            />
                          </td>
                          <td className="px-2">
                            <input
                              ref={(el) => { sheetInputsRef.current[`${rowIdx}-sell`] = el; }}
                              type="number"
                              min="0"
                              step="0.01"
                              value={sellVal}
                              onChange={(e) => handleSheetRowChange(item._id, 'sellingPrice', e.target.value)}
                              onKeyDown={(e) => handleSheetKeyDown(e, rowIdx, 'sell')}
                              className={`w-full h-[32px] px-2 rounded-[6px] border text-right tabular-nums text-[13px] font-semibold focus:outline-none focus:border-[#2454D6] ${
                                belowCost
                                  ? 'border-[#C42B2B] bg-[#FEF2F2] dark:bg-red-950/30 text-[#C42B2B] dark:text-[#F87171]'
                                  : 'border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#0F1626] dash-text-primary'
                              }`}
                            />
                          </td>
                          <td className="px-2 text-center relative">
                            <button
                              type="button"
                              onClick={() => setOpenMarginMenuId(openMarginMenuId === item._id ? null : item._id)}
                              className={`dash-btn-flat inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-semibold tabular-nums border ${
                                belowCost
                                  ? 'border-[#FCA5A5] text-[#C42B2B] bg-[#FEF2F2]'
                                  : 'border-[#E2E6ED] dark:border-[#25324D] dash-text-secondary hover:dash-text-primary'
                              }`}
                              title="Apply margin %"
                            >
                              <span>{marginPct !== null ? `${marginPct}%` : 'Set'}</span>
                              <Percent className="w-2.5 h-2.5" />
                            </button>

                            {openMarginMenuId === item._id && (
                              <>
                                <div className="fixed inset-0 z-30" onClick={() => setOpenMarginMenuId(null)} />
                                <div className="dash-dropdown absolute right-0 top-9 w-24 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-white dark:bg-[#131C31] p-1 z-40 text-[12px]">
                                  {[20, 25, 30].map((pct) => (
                                    <button
                                      key={pct}
                                      type="button"
                                      onClick={() => handleApplyMargin(item._id, pct)}
                                      className="w-full px-2 py-1 rounded-[4px] text-left dash-text-primary hover:bg-[#F3F5F8] dark:hover:bg-[#1B2742] font-medium"
                                    >
                                      +{pct}%
                                    </button>
                                  ))}
                                </div>
                              </>
                            )}
                          </td>
                          <td className="px-2.5 text-right tabular-nums font-semibold dash-text-primary">
                            {formatQuantity(newStock, item.unit, item.allowDecimals)}
                          </td>
                          <td className="px-2.5 text-right tabular-nums font-medium dash-text-primary">
                            {rowTotalCost > 0 ? formatInr(rowTotalCost) : '—'}
                          </td>
                          <td className="px-2 text-center">
                            {edited && (
                              <button
                                type="button"
                                onClick={() => handleUndoSheetRow(item._id)}
                                title="Undo row changes"
                                aria-label={`Undo ${item.name}`}
                                className="dash-btn-flat p-1 rounded-[4px] dash-text-secondary hover:text-[#C42B2B]"
                              >
                                <Undo2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 2: SINGLE ITEM / SCAN (35% Left / 65% Right on >=1024px) */}
        {mainMode === 'individual' && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
            {/* Left (35%): Selected product + entry form */}
            <div className="lg:w-[35%] dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] p-3.5 flex flex-col gap-3 shrink-0 lg:overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold dash-text-primary flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-[#2454D6] dark:text-[#60A5FA]" />
                  <span>Select product &amp; entry</span>
                </span>
                {selectedItem && (
                  <button
                    type="button"
                    onClick={() => { setSelectedItemId(''); setSelectedItem(null); }}
                    className="text-[12px] text-[#2454D6] dark:text-[#60A5FA] hover:underline"
                  >
                    Change
                  </button>
                )}
              </div>

              {!selectedItem ? (
                <div className="flex-1 min-h-[180px] overflow-y-auto border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                  {filteredSingleItems.length === 0 ? (
                    <div className="p-6 text-center text-[12px] dash-text-secondary">
                      No matching products. Use "Create new product" above.
                    </div>
                  ) : (
                    filteredSingleItems.map((it) => (
                      <button
                        key={it._id}
                        type="button"
                        onClick={() => setSelectedItemId(it._id)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742] flex items-center justify-between gap-2 transition"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium dash-text-primary truncate">{getItemDisplayName(it)}</div>
                          <div className="text-[11px] dash-text-secondary font-mono">{it.category} {it.code ? `• #${it.code}` : ''}</div>
                        </div>
                        <span className="text-[12px] font-semibold tabular-nums dash-text-secondary shrink-0">
                          {formatQuantity(it.currentStock, it.unit, it.allowDecimals)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <form onSubmit={handleStageSingleItem} className="space-y-3">
                  <div className="p-2.5 rounded-[6px] bg-[#F8FAFC] dark:bg-[#1A2540] border border-[#E2E6ED] dark:border-[#25324D]">
                    <div className="font-semibold text-[14px] dash-text-primary">{getItemDisplayName(selectedItem)}</div>
                    <div className="text-[12px] dash-text-secondary tabular-nums mt-0.5">
                      Current stock: <strong>{formatQuantity(selectedItem.currentStock, selectedItem.unit, selectedItem.allowDecimals)}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium dash-text-secondary mb-1">Add qty *</label>
                      <input
                        type="number"
                        min="0.001"
                        step={isDecimalUnit(selectedItem.unit, selectedItem.allowDecimals) ? 'any' : '1'}
                        required
                        autoFocus
                        value={directQty}
                        onChange={(e) => setDirectQty(e.target.value)}
                        placeholder="0"
                        className="w-full h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] font-semibold tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium dash-text-secondary mb-1">Cost (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={costPrice}
                        onChange={(e) => setCostPrice(e.target.value)}
                        className="w-full h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium dash-text-secondary mb-1">Sell (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        className="w-full h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] font-semibold tabular-nums dash-text-primary focus:outline-none focus:border-[#2454D6]"
                      />
                    </div>
                  </div>

                  {Number(costPrice) > 0 && sellingPrice !== '' && Number(sellingPrice) < Number(costPrice) && (
                    <div className="p-2 rounded-[6px] bg-[#FFFBEB] dark:bg-amber-950/40 border border-[#FDE68A] text-[#B45309] dark:text-[#FBBF24] text-[11px] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Selling price is below cost price.</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-medium dash-text-secondary mb-1">Optional barcode</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={manualBarcode}
                        onChange={(e) => setManualBarcode(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && manualBarcode.trim()) {
                            e.preventDefault();
                            handleIncomingScan(manualBarcode);
                          }
                        }}
                        placeholder="Scan or type barcode..."
                        className="flex-1 h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[12px] font-mono dash-text-primary focus:outline-none focus:border-[#2454D6]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="dash-btn-flat w-full h-[38px] rounded-[6px] bg-[#14213D] hover:bg-[#1E3158] dark:bg-[#2454D6] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add to list</span>
                  </button>
                </form>
              )}
            </div>

            {/* Right (65%): Items to add table, full height */}
            <div className="lg:w-[65%] flex-1 min-h-[260px] lg:min-h-0 dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] flex flex-col overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[#E2E6ED] dark:border-[#25324D] flex items-center justify-between shrink-0">
                <h2 className="text-[14px] font-semibold dash-text-primary">
                  Items to add ({scanQueue.length})
                </h2>
              </div>

              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-[#1A2540] border-b border-[#E2E6ED] dark:border-[#25324D] text-[12px] font-semibold dash-text-secondary">
                    <tr>
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3">Barcode</th>
                      <th className="py-2 px-3 text-right w-24">Qty</th>
                      <th className="py-2 px-3 text-right w-28">Cost (₹)</th>
                      <th className="py-2 px-3 text-right w-28">Sell (₹)</th>
                      <th className="py-2 px-3 text-right w-28">Total</th>
                      <th className="py-2 px-3 text-right w-24">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6ED] dark:divide-[#25324D]">
                    {scanQueue.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-16 text-center dash-text-secondary">
                          No items staged yet. Select a product or scan a barcode on the left.
                        </td>
                      </tr>
                    ) : (
                      scanQueue.map((q) => {
                        const isEditing = editingQueueId === q.id;
                        const rowTotal = (Number(q.quantity || 1) * Number(q.costPrice || 0));
                        return (
                          <tr key={q.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#1B2742]">
                            <td className="py-2 px-3 font-medium dash-text-primary">{q.itemName}</td>
                            <td className="py-2 px-3 font-mono text-[11px] dash-text-secondary">{q.barcode || '—'}</td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min="0.001"
                                  step="any"
                                  value={q.quantity}
                                  onChange={(e) => handleQueueEdit(q.id, 'quantity', e.target.value)}
                                  className="w-20 h-[28px] px-1.5 border border-[#2454D6] rounded text-right text-[12px]"
                                />
                              ) : (
                                `${q.quantity} ${q.unit}`
                              )}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={q.costPrice}
                                  onChange={(e) => handleQueueEdit(q.id, 'costPrice', e.target.value)}
                                  className="w-20 h-[28px] px-1.5 border border-[#2454D6] rounded text-right text-[12px]"
                                />
                              ) : (
                                formatInr(q.costPrice)
                              )}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={q.sellingPrice}
                                  onChange={(e) => handleQueueEdit(q.id, 'sellingPrice', e.target.value)}
                                  className="w-20 h-[28px] px-1.5 border border-[#2454D6] rounded text-right text-[12px]"
                                />
                              ) : (
                                formatInr(q.sellingPrice)
                              )}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums font-semibold dash-text-primary">
                              {formatInr(rowTotal)}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingQueueId(isEditing ? null : q.id)}
                                  title={isEditing ? 'Done' : 'Edit row'}
                                  className="dash-btn-flat p-1 rounded dash-text-secondary hover:dash-text-primary"
                                >
                                  {isEditing ? <Check className="w-3.5 h-3.5 text-[#0F7B4F]" /> : <Edit3 className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setScanQueue((prev) => prev.filter((x) => x.id !== q.id))}
                                  title="Remove"
                                  className="dash-btn-flat p-1 rounded dash-text-secondary hover:text-[#C42B2B]"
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
              </div>
            </div>
          </div>
        )}

        {/* ALWAYS-VISIBLE BOTTOM BAR */}
        <div className="dash-card rounded-[8px] border border-[#E2E6ED] dark:border-[#25324D] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 sticky bottom-0 lg:static z-20">
          <div className="flex items-center gap-4 text-[13px] tabular-nums">
            <span className="dash-text-secondary">
              Items: <strong className="dash-text-primary">{activeBottomCount}</strong>
            </span>
            <span className="dash-text-secondary">
              Total cost: <strong className="dash-text-primary">{formatInr(activeBottomCost)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearBottom}
              disabled={activeBottomCount === 0 || isSavingAny}
              className="dash-btn-flat h-[36px] px-3.5 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px] font-medium disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={mainMode === 'sheet' ? handleSaveRateSheet : handleBulkCommitStock}
              disabled={activeBottomCount === 0 || isSavingAny}
              className="dash-btn-flat h-[36px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold disabled:opacity-40 inline-flex items-center gap-1.5 transition active:scale-[0.98]"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingAny ? 'Saving...' : 'Save stock'}</span>
            </button>
          </div>
        </div>
      </motion.div>

      {/* Camera Barcode Scanner Modal */}
      <CameraBarcodeScanner
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onScan={(code) => {
          handleIncomingScan(code);
          if (mainMode === 'sheet') setCameraModalOpen(false);
        }}
        continuous={mainMode === 'individual'}
        title="Scan Product Barcode"
      />

      {/* Create New Product Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNewItem}
            className="dash-dropdown bg-white dark:bg-[#131C31] rounded-[8px] max-w-md w-full p-5 border border-[#E2E6ED] dark:border-[#25324D] space-y-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E6ED] dark:border-[#25324D]">
              <h3 className="font-semibold dash-text-primary text-[15px]">Create new product</h3>
              <button type="button" onClick={() => setCreateModalOpen(false)} className="dash-text-secondary">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[12px] font-medium dash-text-primary mb-1">Product name *</label>
              <TransliterateInput
                required
                autoFocus
                value={newItemForm.name}
                onChange={(e) => setNewItemForm({ ...newItemForm, name: e.target.value })}
                placeholder="Enter product name"
                className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium dash-text-primary mb-1">Category *</label>
                <select
                  required
                  value={newItemForm.category}
                  onChange={(e) => setNewItemForm({ ...newItemForm, category: e.target.value })}
                  className="w-full h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary"
                >
                  <option value="">-- Select --</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium dash-text-primary mb-1">Unit *</label>
                <select
                  value={newItemForm.unit}
                  onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                  className="w-full h-[36px] px-2.5 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary"
                >
                  {units.map((u) => {
                    const uName = typeof u === 'string' ? u : u.name;
                    return <option key={uName} value={uName}>{uName}</option>;
                  })}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium dash-text-primary mb-1">Cost price (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newItemForm.purchasePrice}
                  onChange={(e) => setNewItemForm({ ...newItemForm, purchasePrice: e.target.value })}
                  className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium dash-text-primary mb-1">Selling price (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={newItemForm.sellingPrice}
                  onChange={(e) => setNewItemForm({ ...newItemForm, sellingPrice: e.target.value })}
                  className="w-full h-[36px] px-3 bg-[#F8FAFC] dark:bg-[#0F1626] border border-[#E2E6ED] dark:border-[#25324D] rounded-[6px] text-[13px] dash-text-primary"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] dash-text-primary text-[13px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="dash-btn-flat h-[36px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold"
              >
                {submitting ? 'Creating...' : 'Create product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Numeric Keypad Sheet */}
      {keypadTarget && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/50 flex flex-col justify-end">
          <div className="dash-dropdown bg-white dark:bg-[#131C31] rounded-t-2xl p-4 space-y-3 border-t border-[#E2E6ED] dark:border-[#25324D]">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold dash-text-primary">{keypadTarget.label}</span>
              <button type="button" onClick={() => setKeypadTarget(null)} className="p-1 dash-text-secondary">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-[8px] bg-[#F3F5F8] dark:bg-[#0F1626] text-right font-mono text-[22px] font-bold dash-text-primary tabular-nums">
              {keypadTarget.value || '0'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setKeypadTarget((prev) => {
                      if (!prev) return null;
                      if (k === '⌫') return { ...prev, value: prev.value.slice(0, -1) };
                      if (k === '.' && prev.value.includes('.')) return prev;
                      return { ...prev, value: prev.value + k };
                    });
                  }}
                  className="dash-btn-flat h-[44px] rounded-[6px] border border-[#E2E6ED] dark:border-[#25324D] bg-[#F8FAFC] dark:bg-[#1A2540] text-[16px] font-semibold dash-text-primary"
                >
                  {k}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                handleSheetRowChange(keypadTarget.itemId, keypadTarget.field, keypadTarget.value);
                setKeypadTarget(null);
              }}
              className="dash-btn-flat w-full h-[44px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[14px] font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </MotionConfig>
  );
}
