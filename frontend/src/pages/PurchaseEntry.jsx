import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import axios from 'axios';
import {
  Plus,
  Trash2,
  Check,
  Search,
  ArrowLeft,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  X,
  RefreshCw,
  RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function getLocalTodayString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function unitAllowsDecimals(unit, allowDecimalsFlag) {
  if (allowDecimalsFlag) return true;
  const u = String(unit || '').trim().toLowerCase();
  return ['kg', 'kgs', 'g', 'gm', 'grams', 'ltr', 'litre', 'litres', 'l', 'ml'].includes(u);
}

const EMPTY_ROW = () => ({
  itemId: '',
  itemName: '',
  unit: 'pcs',
  allowDecimals: false,
  currentStock: 0,
  lastCost: 0,
  currentSell: 0,
  quantity: '1',
  costPrice: '0',
  sellPrice: '0',
  gstRate: 0,
  total: 0
});

export default function PurchaseEntry() {
  const navigate = useNavigate();
  const { user, shop } = useAuth();
  const { toast } = useToast();

  const draftKey = `simple_billing_purchase_draft_${shop?._id || 'default'}_${user?._id || user?.id || 'user'}`;

  const [suppliers, setSuppliers] = useState([]);
  const [items, setItems] = useState([]);
  const [existingPurchases, setExistingPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Top Form State
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => getLocalTodayString());
  const [supplierBillCheck, setSupplierBillCheck] = useState('');
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);

  // Searchable Supplier Dropdown
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState('');

  // Searchable Item Dropdown (per row)
  const [activeItemRow, setActiveItemRow] = useState(null);
  const [itemSearch, setItemSearch] = useState('');

  // Purchase Rows
  const [purchaseItems, setPurchaseItems] = useState([EMPTY_ROW()]);

  // Payment State
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH');

  // Draft, Modals & Success State
  const [pendingDraft, setPendingDraft] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savedPurchase, setSavedPurchase] = useState(null);
  const [duplicateCombinePrompt, setDuplicateCombinePrompt] = useState(null);

  // Inline Quick Create Supplier / Item Modals
  const [newSupplierModal, setNewSupplierModal] = useState(false);
  const [newSupForm, setNewSupForm] = useState({ name: '', companyName: '', phone: '', gstin: '' });
  const [savingSupplier, setSavingSupplier] = useState(false);

  const [newItemModal, setNewItemModal] = useState(false);
  const [newItemRowIdx, setNewItemRowIdx] = useState(null);
  const [newItemForm, setNewItemForm] = useState({ name: '', unit: 'pcs', purchasePrice: '', sellingPrice: '', barcode: '' });
  const [savingNewItem, setSavingNewItem] = useState(false);

  const fieldRefs = useRef({});

  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [suppRes, itemsRes, nextNumRes, purRes] = await Promise.allSettled([
        axios.get('/api/suppliers'),
        axios.get('/api/items'),
        axios.get('/api/purchases/next-number'),
        axios.get('/api/purchases')
      ]);

      if (suppRes.status === 'rejected' && itemsRes.status === 'rejected') {
        throw suppRes.reason;
      }

      if (suppRes.status === 'fulfilled') {
        setSuppliers(suppRes.value.data?.suppliers || suppRes.value.data || []);
      }
      if (itemsRes.status === 'fulfilled') {
        setItems(itemsRes.value.data?.items || itemsRes.value.data || []);
      }
      if (nextNumRes.status === 'fulfilled' && nextNumRes.value.data?.autoGen && nextNumRes.value.data?.purchaseNo) {
        setInvoiceNumber((prev) => prev || nextNumRes.value.data.purchaseNo);
      }
      if (purRes.status === 'fulfilled') {
        setExistingPurchases(Array.isArray(purRes.value.data) ? purRes.value.data : []);
      }
    } catch (err) {
      console.error('Error fetching purchase data:', err);
      setLoadError(err?.response?.data?.message || 'Failed to load suppliers and items');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Check for saved draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.supplierId || parsed.purchaseItems?.some((r) => r.itemId))) {
          setPendingDraft(parsed);
        }
      }
    } catch {
      // ignore corrupted draft
    }
  }, [draftKey]);

  // Auto-save draft whenever form changes (unless saved or logged out)
  useEffect(() => {
    const token = localStorage.getItem('simple_billing_token');
    if (!token) {
      localStorage.removeItem(draftKey);
      return;
    }
    if (savedPurchase || pendingDraft) return;
    const hasMeaningfulData =
      supplierId ||
      supplierBillCheck ||
      notes ||
      paidAmount ||
      purchaseItems.some((r) => r.itemId);
    if (!hasMeaningfulData) return;

    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          supplierId,
          invoiceNumber,
          purchaseDate,
          supplierBillCheck,
          notes,
          purchaseItems,
          paidAmount,
          paymentMode,
          savedAt: new Date().toISOString()
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [draftKey, supplierId, invoiceNumber, purchaseDate, supplierBillCheck, notes, purchaseItems, paidAmount, paymentMode, savedPurchase, pendingDraft]);

  const restoreDraft = () => {
    if (!pendingDraft) return;
    setSupplierId(pendingDraft.supplierId || '');
    setInvoiceNumber(pendingDraft.invoiceNumber || '');
    setPurchaseDate(pendingDraft.purchaseDate || getLocalTodayString());
    setSupplierBillCheck(pendingDraft.supplierBillCheck || '');
    setNotes(pendingDraft.notes || '');
    setPurchaseItems(pendingDraft.purchaseItems?.length ? pendingDraft.purchaseItems : [EMPTY_ROW()]);
    setPaidAmount(pendingDraft.paidAmount || '');
    setPaymentMode(pendingDraft.paymentMode || 'CASH');
    setPendingDraft(null);
    toast.success('Draft restored');
  };

  const discardDraft = () => {
    localStorage.removeItem(draftKey);
    setPendingDraft(null);
  };

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s._id === supplierId) || null,
    [suppliers, supplierId]
  );

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.companyName || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const filteredItemsForDropdown = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        (it.name || '').toLowerCase().includes(q) ||
        (it.code || '').toLowerCase().includes(q) ||
        (it.barcode || '').toLowerCase().includes(q) ||
        (Array.isArray(it.barcodes) && it.barcodes.some((b) => b.toLowerCase().includes(q)))
    );
  }, [items, itemSearch]);

  // Duplicate invoice number warning for same supplier
  const duplicateInvoiceWarning = useMemo(() => {
    const cleanInv = invoiceNumber.trim().toLowerCase();
    if (!supplierId || !cleanInv) return false;
    return existingPurchases.some(
      (p) =>
        String(p.supplierId) === String(supplierId) &&
        (p.supplierBillNo || '').trim().toLowerCase() === cleanInv
    );
  }, [supplierId, invoiceNumber, existingPurchases]);

  const applyItemToRow = (index, item, skipDupCheck = false) => {
    if (!item) return;
    const cost = Number(item.purchasePrice ?? item.costPrice ?? 0);
    const sell = Number(item.sellingPrice ?? item.sellPrice ?? 0);

    // Check if same item already exists on another row
    if (!skipDupCheck) {
      const existingIdx = purchaseItems.findIndex((r, i) => i !== index && r.itemId === item._id);
      if (existingIdx !== -1) {
        const existingRow = purchaseItems[existingIdx];
        const pricesMatch =
          Math.abs(Number(existingRow.costPrice) - cost) < 0.01 &&
          Math.abs(Number(existingRow.sellPrice) - sell) < 0.01;
        setDuplicateCombinePrompt({
          targetRowIdx: index,
          existingIdx,
          item,
          pricesMatch
        });
      }
    }

    const updated = [...purchaseItems];
    const qty = Math.max(0.01, parseFloat(updated[index].quantity) || 1);
    updated[index] = {
      ...updated[index],
      itemId: item._id,
      itemName: item.name,
      unit: item.unit || 'pcs',
      allowDecimals: unitAllowsDecimals(item.unit, item.allowDecimals),
      currentStock: Number(item.currentStock || 0),
      lastCost: cost,
      currentSell: sell,
      costPrice: String(cost),
      sellPrice: String(sell),
      gstRate: item.gstPercent ?? item.gstRate ?? 0,
      total: Number((qty * cost).toFixed(2))
    };
    setPurchaseItems(updated);
    setActiveItemRow(null);
    setItemSearch('');
    setTimeout(() => fieldRefs.current[`qty-${index}`]?.focus(), 30);
  };

  const handleCombineDuplicate = () => {
    if (!duplicateCombinePrompt) return;
    const { targetRowIdx, existingIdx } = duplicateCombinePrompt;
    const updated = [...purchaseItems];
    const addQty = parseFloat(updated[targetRowIdx].quantity) || 1;
    const prevQty = parseFloat(updated[existingIdx].quantity) || 0;
    const newQty = Number((prevQty + addQty).toFixed(3));
    const cost = parseFloat(updated[existingIdx].costPrice) || 0;
    updated[existingIdx] = {
      ...updated[existingIdx],
      quantity: String(newQty),
      total: Number((newQty * cost).toFixed(2))
    };
    if (updated.length > 1) {
      updated.splice(targetRowIdx, 1);
    } else {
      updated[targetRowIdx] = EMPTY_ROW();
    }
    setPurchaseItems(updated);
    setDuplicateCombinePrompt(null);
    toast.success('Combined duplicate item quantities');
  };

  const handleRowChange = (index, field, rawValue) => {
    const updated = [...purchaseItems];
    let val = rawValue;
    if (Number(val) < 0) val = '0';
    if (field === 'quantity' && !updated[index].allowDecimals && val.includes('.')) {
      val = val.split('.')[0];
    }
    updated[index] = { ...updated[index], [field]: val };

    if (field === 'quantity' || field === 'costPrice') {
      const qty = Math.max(0, parseFloat(field === 'quantity' ? val : updated[index].quantity) || 0);
      const cost = Math.max(0, parseFloat(field === 'costPrice' ? val : updated[index].costPrice) || 0);
      updated[index].total = Number((qty * cost).toFixed(2));
    }
    setPurchaseItems(updated);
  };

  const addRow = (focusNew = false) => {
    const nextIdx = purchaseItems.length;
    setPurchaseItems((prev) => [...prev, EMPTY_ROW()]);
    if (focusNew) {
      setTimeout(() => {
        setActiveItemRow(nextIdx);
        setItemSearch('');
      }, 20);
    }
  };

  const removeRow = (index) => {
    if (purchaseItems.length === 1) {
      setPurchaseItems([EMPTY_ROW()]);
      return;
    }
    setPurchaseItems(purchaseItems.filter((_, i) => i !== index));
  };

  // Enter navigation across row cells; never submits form
  const handleCellKeyDown = (e, rowIdx, field) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (field === 'qty') {
      fieldRefs.current[`cost-${rowIdx}`]?.focus();
    } else if (field === 'cost') {
      fieldRefs.current[`sell-${rowIdx}`]?.focus();
    } else if (field === 'sell') {
      if (rowIdx === purchaseItems.length - 1) {
        addRow(true);
      } else {
        setActiveItemRow(rowIdx + 1);
      }
    }
  };

  const handleSelectZeroOnFocus = (e) => {
    if (Number(e.target.value) === 0) {
      e.target.select();
    }
  };

  const totalAmount = useMemo(
    () => Number(purchaseItems.reduce((acc, row) => acc + (Number(row.total) || 0), 0).toFixed(2)),
    [purchaseItems]
  );

  const numericPaid = Math.max(0, parseFloat(paidAmount) || 0);
  const balanceDue = Math.max(0, Number((totalAmount - numericPaid).toFixed(2)));
  const supplierBillMismatch =
    supplierBillCheck !== '' &&
    !Number.isNaN(parseFloat(supplierBillCheck)) &&
    Math.abs(parseFloat(supplierBillCheck) - totalAmount) > 0.01;

  const validItems = useMemo(
    () =>
      purchaseItems.filter(
        (r) =>
          r.itemId &&
          (parseFloat(r.quantity) || 0) > 0 &&
          (parseFloat(r.costPrice) || 0) >= 0 &&
          (parseFloat(r.sellPrice) || 0) >= 0
      ),
    [purchaseItems]
  );

  const handleOpenConfirm = (e) => {
    e.preventDefault();
    if (!supplierId) {
      toast.warning('Please select a supplier');
      return;
    }
    if (validItems.length === 0) {
      toast.warning('Add at least one item with quantity greater than 0');
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const payloadItems = validItems.map((r) => ({
        itemId: r.itemId,
        itemName: r.itemName,
        quantity: parseFloat(r.quantity),
        unit: r.unit,
        costPrice: parseFloat(r.costPrice) || 0,
        sellPrice: parseFloat(r.sellPrice) || 0,
        gstRate: r.gstRate || 0,
        total: Number(r.total || 0)
      }));

      const res = await axios.post('/api/purchases', {
        supplierId,
        invoiceNumber: invoiceNumber.trim(),
        purchaseDate,
        items: payloadItems,
        totalAmount,
        paidAmount: numericPaid,
        paymentMode,
        balanceDue,
        notes: notes.trim()
      });

      localStorage.removeItem(draftKey);
      setConfirmOpen(false);
      setSavedPurchase(res.data || { purchaseNo: invoiceNumber || 'Saved', totalAmount });
      toast.success('Purchase saved and stock updated!');
    } catch (err) {
      setConfirmOpen(false);
      toast.error(err?.response?.data?.message || 'Failed to save purchase entry');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForNewPurchase = () => {
    localStorage.removeItem(draftKey);
    setSavedPurchase(null);
    setSupplierId('');
    setInvoiceNumber('');
    setPurchaseDate(getLocalTodayString());
    setSupplierBillCheck('');
    setNotes('');
    setPurchaseItems([EMPTY_ROW()]);
    setPaidAmount('');
    setPaymentMode('CASH');
    fetchInitialData();
  };

  // Create Supplier Inline
  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    if (savingSupplier || !newSupForm.name.trim()) return;
    setSavingSupplier(true);
    try {
      const res = await axios.post('/api/suppliers', {
        name: newSupForm.name.trim(),
        companyName: newSupForm.companyName.trim(),
        phone: newSupForm.phone.trim(),
        gstin: newSupForm.gstin.trim().toUpperCase()
      });
      const created = res.data;
      setSuppliers((prev) => [created, ...prev]);
      setSupplierId(created._id);
      setNewSupplierModal(false);
      setSupplierDropdownOpen(false);
      setNewSupForm({ name: '', companyName: '', phone: '', gstin: '' });
      toast.success('Supplier created and selected');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create supplier');
    } finally {
      setSavingSupplier(false);
    }
  };

  // Create Item Inline
  const handleCreateNewItem = async (e) => {
    e.preventDefault();
    if (savingNewItem || !newItemForm.name.trim()) return;
    setSavingNewItem(true);
    try {
      const res = await axios.post('/api/items', {
        name: newItemForm.name.trim(),
        unit: newItemForm.unit || 'pcs',
        purchasePrice: parseFloat(newItemForm.purchasePrice) || 0,
        sellingPrice: parseFloat(newItemForm.sellingPrice) || 0,
        barcode: newItemForm.barcode.trim()
      });
      const created = res.data;
      setItems((prev) => [created, ...prev]);
      if (newItemRowIdx !== null) {
        applyItemToRow(newItemRowIdx, created, true);
      }
      setNewItemModal(false);
      setNewItemForm({ name: '', unit: 'pcs', purchasePrice: '', sellingPrice: '', barcode: '' });
      toast.success('Item created and selected');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create item');
    } finally {
      setSavingNewItem(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full p-3 gap-2.5 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="h-[34px] w-[34px] rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] inline-flex items-center justify-center"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-[20px] font-semibold tracking-tight">New Purchase Entry</h1>
        </div>
      </div>

      {/* Saved Success Banner */}
      {savedPurchase && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-[8px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[#0F7B4F] text-[13px] font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Purchase {savedPurchase.purchaseNo || ''} saved ({formatInr(savedPurchase.totalAmount)}) and stock updated.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/items')}
              className="h-[34px] px-3 rounded-[6px] border border-[#A7F3D0] bg-white text-[#0F7B4F] text-[12px] font-semibold"
            >
              View purchases
            </button>
            <button
              type="button"
              onClick={resetForNewPurchase}
              className="h-[34px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[12px] font-semibold"
            >
              New purchase
            </button>
          </div>
        </div>
      )}

      {/* Restore Draft Banner */}
      {pendingDraft && (
        <div className="bg-[#EEF3FF] border border-[#C7D7FE] rounded-[8px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] shrink-0">
          <div className="flex items-center gap-2 text-[#2454D6] font-medium">
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Unsaved purchase draft found from {new Date(pendingDraft.savedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={discardDraft} className="px-2.5 py-1 rounded border border-[#C7D7FE] bg-white text-[#5B6474] font-medium">
              Discard
            </button>
            <button type="button" onClick={restoreDraft} className="px-3 py-1 rounded bg-[#2454D6] text-white font-semibold">
              Restore draft
            </button>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {loadError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[#C42B2B] text-[13px] font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button type="button" onClick={fetchInitialData} className="h-[32px] px-3 rounded-[6px] bg-[#2454D6] text-white text-[12px] font-semibold inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Duplicate Item Combine Warning */}
      {duplicateCombinePrompt && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[8px] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#92400E] shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{duplicateCombinePrompt.item.name}</strong> is already in row #{duplicateCombinePrompt.existingIdx + 1}.
              {duplicateCombinePrompt.pricesMatch ? ' Cost & selling prices match.' : ' Prices differ.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {duplicateCombinePrompt.pricesMatch && (
              <button type="button" onClick={handleCombineDuplicate} className="px-2.5 py-1 rounded bg-[#2454D6] text-white font-semibold">
                Combine rows
              </button>
            )}
            <button type="button" onClick={() => setDuplicateCombinePrompt(null)} className="px-2.5 py-1 rounded border border-[#FDE68A] bg-white font-medium">
              Keep separate
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleOpenConfirm} className="flex-1 min-h-0 flex flex-col gap-2.5">
        {/* One-Row Header Inputs: Supplier, Invoice No, Date, Supplier Bill Amount */}
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
          {/* Searchable Supplier Dropdown */}
          <div className="relative">
            <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">Supplier *</label>
            <button
              type="button"
              onClick={() => setSupplierDropdownOpen((p) => !p)}
              className="w-full h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] font-medium flex items-center justify-between gap-2 text-left"
            >
              <span className={`truncate ${selectedSupplier ? '' : 'text-[#5B6474]'}`}>
                {selectedSupplier ? `${selectedSupplier.name}${selectedSupplier.companyName ? ` (${selectedSupplier.companyName})` : ''}` : 'Select supplier...'}
              </span>
              <ChevronDown className="w-4 h-4 text-[#5B6474] shrink-0" />
            </button>

            {supplierDropdownOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setSupplierDropdownOpen(false)} />
                <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] shadow-xl z-40 overflow-hidden">
                  <div className="p-2 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-[#5B6474]" />
                    <input
                      type="text"
                      value={supplierSearch}
                      onChange={(e) => setSupplierSearch(e.target.value)}
                      placeholder="Search supplier..."
                      className="w-full text-[12px] bg-transparent focus:outline-none"
                      autoFocus
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto thin-scrollbar divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                    {filteredSuppliers.map((s) => (
                      <button
                        key={s._id}
                        type="button"
                        onClick={() => {
                          setSupplierId(s._id);
                          setSupplierDropdownOpen(false);
                          setSupplierSearch('');
                        }}
                        className="w-full px-3 py-2 text-left text-[12px] hover:bg-[#EEF3FF] dark:hover:bg-[#1E2B48] flex justify-between items-center"
                      >
                        <span className="font-medium truncate">{s.name}{s.companyName ? ` (${s.companyName})` : ''}</span>
                        {s.balanceDue > 0 && <span className="text-[11px] text-[#C42B2B] tabular-nums">{formatInr(s.balanceDue)}</span>}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSupplierDropdownOpen(false);
                      setNewSupplierModal(true);
                    }}
                    className="w-full px-3 py-2 text-left text-[12px] font-semibold text-[#2454D6] bg-[#F7F8FA] dark:bg-[#0F1626] border-t border-[#E5E7EB] dark:border-[#25324D] hover:bg-[#EEF3FF] flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New supplier</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Invoice Number */}
          <div>
            <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">Invoice / Bill No.</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="e.g. INV-9812"
              className="w-full h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
            />
            {duplicateInvoiceWarning && (
              <p className="text-[11px] text-[#B45309] mt-0.5">Duplicate invoice no. for this supplier</p>
            )}
          </div>

          {/* Purchase Date */}
          <div>
            <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">Purchase Date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
            />
          </div>

          {/* Supplier Bill Amount (Check only) */}
          <div>
            <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">Supplier Bill Amt (Check)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={supplierBillCheck}
              onChange={(e) => setSupplierBillCheck(e.target.value)}
              placeholder="Optional check total"
              className="w-full h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] tabular-nums"
            />
            {supplierBillMismatch && (
              <p className="text-[11px] text-[#B45309] mt-0.5">
                Differs from total ({formatInr(totalAmount)})
              </p>
            )}
          </div>
        </div>

        {/* Scrollable Items Table (Desktop) + Cards (Mobile) */}
        <div className="flex-1 min-h-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between shrink-0">
            <span className="text-[13px] font-semibold">Stock Items ({purchaseItems.length})</span>
            <button
              type="button"
              onClick={() => addRow(true)}
              className="h-[32px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[12px] font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[#2454D6]" />
              <span>Add row</span>
            </button>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block flex-1 min-h-0 overflow-auto thin-scrollbar">
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F7F8FA] dark:bg-[#0F1626] border-b border-[#E5E7EB] dark:border-[#25324D] text-[11px] font-semibold uppercase text-[#5B6474]">
                <tr>
                  <th className="px-3 py-2 min-w-[260px]">Item (Name / Barcode)</th>
                  <th className="px-3 py-2 w-28">Stock / Unit</th>
                  <th className="px-3 py-2 w-24 text-right">Qty</th>
                  <th className="px-3 py-2 w-28 text-right">Cost (₹)</th>
                  <th className="px-3 py-2 w-28 text-right">Sell (₹)</th>
                  <th className="px-3 py-2 w-28 text-right">Row Total</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                {purchaseItems.map((row, idx) => {
                  const belowCost = row.itemId && (parseFloat(row.sellPrice) || 0) < (parseFloat(row.costPrice) || 0);
                  return (
                    <tr key={idx} className="hover:bg-[#F7F8FA]/60 dark:hover:bg-[#1B2742]/40">
                      <td className="px-3 py-2 relative">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveItemRow(activeItemRow === idx ? null : idx);
                            setItemSearch('');
                          }}
                          className="w-full h-[36px] px-2.5 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-left flex items-center justify-between gap-2"
                        >
                          <span className={`truncate ${row.itemId ? 'font-medium' : 'text-[#5B6474]'}`}>
                            {row.itemName || 'Search or scan item...'}
                          </span>
                          <ChevronDown className="w-3.5 h-3.5 text-[#5B6474] shrink-0" />
                        </button>

                        {activeItemRow === idx && (
                          <>
                            <div className="fixed inset-0 z-30" onClick={() => setActiveItemRow(null)} />
                            <div className="absolute left-3 right-3 mt-1 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] shadow-2xl z-40 overflow-hidden">
                              <div className="p-2 border-b border-[#E5E7EB] flex items-center gap-1.5">
                                <Search className="w-3.5 h-3.5 text-[#5B6474]" />
                                <input
                                  type="text"
                                  value={itemSearch}
                                  onChange={(e) => setItemSearch(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const q = itemSearch.trim().toLowerCase();
                                      const exact = items.find(
                                        (it) =>
                                          (it.barcode && it.barcode.toLowerCase() === q) ||
                                          (it.code && it.code.toLowerCase() === q)
                                      );
                                      if (exact) applyItemToRow(idx, exact);
                                      else if (filteredItemsForDropdown.length > 0) applyItemToRow(idx, filteredItemsForDropdown[0]);
                                    }
                                  }}
                                  placeholder="Type name or scan barcode..."
                                  className="w-full text-[12px] bg-transparent focus:outline-none"
                                  autoFocus
                                />
                              </div>
                              <div className="max-h-48 overflow-y-auto thin-scrollbar divide-y divide-[#E5E7EB] dark:divide-[#25324D]">
                                {filteredItemsForDropdown.map((it) => (
                                  <button
                                    key={it._id}
                                    type="button"
                                    onClick={() => applyItemToRow(idx, it)}
                                    className="w-full px-3 py-2 text-left text-[12px] hover:bg-[#EEF3FF] dark:hover:bg-[#1E2B48] flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-medium truncate">{it.name}</div>
                                      <div className="text-[10px] text-[#5B6474] tabular-nums">
                                        Stock: {it.currentStock} {it.unit} • Last cost: ₹{it.purchasePrice || 0}
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-semibold text-[#2454D6] tabular-nums shrink-0">
                                      Sell ₹{it.sellingPrice || 0}
                                    </span>
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveItemRow(null);
                                  setNewItemRowIdx(idx);
                                  setNewItemModal(true);
                                }}
                                className="w-full px-3 py-2 text-left text-[12px] font-semibold text-[#2454D6] bg-[#F7F8FA] dark:bg-[#0F1626] border-t border-[#E5E7EB] hover:bg-[#EEF3FF] flex items-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>New item</span>
                              </button>
                            </div>
                          </>
                        )}
                      </td>

                      <td className="px-3 py-2 text-[12px] text-[#5B6474] tabular-nums">
                        {row.itemId ? `${row.currentStock} ${row.unit}` : '—'}
                      </td>

                      <td className="px-3 py-2">
                        <input
                          ref={(el) => (fieldRefs.current[`qty-${idx}`] = el)}
                          type="number"
                          min="0"
                          step={row.allowDecimals ? '0.01' : '1'}
                          value={row.quantity}
                          onFocus={handleSelectZeroOnFocus}
                          onChange={(e) => handleRowChange(idx, 'quantity', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 'qty')}
                          className="w-full h-[36px] px-2 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-right font-semibold tabular-nums"
                        />
                      </td>

                      <td className="px-3 py-2">
                        <input
                          ref={(el) => (fieldRefs.current[`cost-${idx}`] = el)}
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.costPrice}
                          onFocus={handleSelectZeroOnFocus}
                          onChange={(e) => handleRowChange(idx, 'costPrice', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 'cost')}
                          className="w-full h-[36px] px-2 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-right tabular-nums"
                        />
                        {row.itemId && (
                          <div className="text-[10px] text-[#5B6474] text-right tabular-nums">Last ₹{row.lastCost}</div>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        <input
                          ref={(el) => (fieldRefs.current[`sell-${idx}`] = el)}
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.sellPrice}
                          onFocus={handleSelectZeroOnFocus}
                          onChange={(e) => handleRowChange(idx, 'sellPrice', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 'sell')}
                          className={`w-full h-[36px] px-2 bg-white dark:bg-[#0F1626] border rounded-[6px] text-right tabular-nums ${
                            belowCost ? 'border-[#F59E0B]' : 'border-[#E5E7EB] dark:border-[#334155]'
                          }`}
                        />
                        {belowCost && (
                          <div className="text-[10px] text-[#B45309] text-right">Below cost</div>
                        )}
                      </td>

                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatInr(row.total)}
                      </td>

                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="p-1.5 text-[#5B6474] hover:text-[#C42B2B] rounded"
                          aria-label="Remove row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Item Cards (< 768px) */}
          <div className="md:hidden divide-y divide-[#E5E7EB] dark:divide-[#25324D] p-2 space-y-2">
            {purchaseItems.map((row, idx) => (
              <div key={idx} className="pt-2 first:pt-0 space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={row.itemId}
                    onChange={(e) => applyItemToRow(idx, items.find((it) => it._id === e.target.value))}
                    className="flex-1 h-[40px] px-2.5 bg-white border border-[#E5E7EB] rounded-[6px] text-[13px] font-medium"
                  >
                    <option value="">Select item...</option>
                    {items.map((it) => (
                      <option key={it._id} value={it._id}>
                        {it.name} ({it.currentStock} {it.unit})
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => removeRow(idx)} className="p-2 text-[#5B6474]">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[12px]">
                  <div>
                    <span className="text-[10px] text-[#5B6474] block">Qty</span>
                    <input
                      type="number"
                      min="0"
                      step={row.allowDecimals ? '0.01' : '1'}
                      value={row.quantity}
                      onFocus={handleSelectZeroOnFocus}
                      onChange={(e) => handleRowChange(idx, 'quantity', e.target.value)}
                      className="w-full h-[38px] px-2 border border-[#E5E7EB] rounded-[6px] tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-[#5B6474] block">Cost (₹)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.costPrice}
                      onFocus={handleSelectZeroOnFocus}
                      onChange={(e) => handleRowChange(idx, 'costPrice', e.target.value)}
                      className="w-full h-[38px] px-2 border border-[#E5E7EB] rounded-[6px] tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-[#5B6474] block">Sell (₹)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.sellPrice}
                      onFocus={handleSelectZeroOnFocus}
                      onChange={(e) => handleRowChange(idx, 'sellPrice', e.target.value)}
                      className="w-full h-[38px] px-2 border border-[#E5E7EB] rounded-[6px] tabular-nums"
                    />
                  </div>
                </div>
                <div className="text-right text-[12px] font-semibold tabular-nums">
                  Row Total: {formatInr(row.total)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sticky Footer: Notes, Total, Amount Paid, Mode, Balance & Confirm */}
        <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-3 space-y-2.5 shrink-0">
          {showNotes && (
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional remarks / driver / tempo notes..."
              className="w-full h-[36px] px-3 bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px]"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <button
                type="button"
                onClick={() => setShowNotes((p) => !p)}
                className="text-[12px] font-medium text-[#2454D6] hover:underline"
              >
                {showNotes ? 'Hide notes' : '+ Add note'}
              </button>

              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6474] font-medium">Total:</span>
                <span className="text-[16px] font-bold tabular-nums">{formatInr(totalAmount)}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6474] font-medium">Paid:</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={paidAmount}
                  onFocus={handleSelectZeroOnFocus}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-24 h-[34px] px-2 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-right font-semibold tabular-nums"
                />
                {paymentMode !== 'CREDIT' && totalAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPaidAmount(String(totalAmount))}
                    className="h-[34px] px-2.5 rounded-[6px] bg-[#EEF3FF] text-[#2454D6] text-[11px] font-semibold"
                  >
                    Paid in full
                  </button>
                )}
              </div>

              <div className="inline-flex bg-[#F7F8FA] dark:bg-[#0F1626] p-0.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D]">
                {['CASH', 'UPI', 'CREDIT'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setPaymentMode(m);
                      if (m === 'CREDIT') setPaidAmount('0');
                    }}
                    className={`px-2.5 h-[28px] rounded-[4px] text-[11px] font-semibold transition ${
                      paymentMode === m
                        ? 'bg-[#2454D6] text-white'
                        : 'text-[#5B6474] hover:text-[#18202F]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6474] font-medium">Balance:</span>
                <span className={`font-bold tabular-nums ${balanceDue > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>
                  {formatInr(balanceDue)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || loading}
                className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'Saving...' : 'Confirm & Receive Stock'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Confirm Summary Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 shadow-2xl border border-[#E5E7EB] dark:border-[#25324D] space-y-3">
            <h3 className="text-[15px] font-semibold">Confirm purchase &amp; receive stock</h3>
            <div className="p-3 rounded-[6px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] space-y-1.5 text-[13px]">
              <div className="flex justify-between"><span className="text-[#5B6474]">Supplier</span><span className="font-semibold">{selectedSupplier?.name}</span></div>
              <div className="flex justify-between"><span className="text-[#5B6474]">Items</span><span className="font-semibold tabular-nums">{validItems.length}</span></div>
              <div className="flex justify-between"><span className="text-[#5B6474]">Total</span><span className="font-bold tabular-nums">{formatInr(totalAmount)}</span></div>
              <div className="flex justify-between"><span className="text-[#5B6474]">Paid ({paymentMode})</span><span className="font-semibold text-[#0F7B4F] tabular-nums">{formatInr(numericPaid)}</span></div>
              <div className="flex justify-between pt-1.5 border-t border-[#E5E7EB] font-bold">
                <span>Balance payable</span>
                <span className={`tabular-nums ${balanceDue > 0 ? 'text-[#C42B2B]' : 'text-[#0F7B4F]'}`}>{formatInr(balanceDue)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} disabled={submitting} className="h-[38px] rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium">
                Back
              </button>
              <button type="button" onClick={handleConfirmSave} disabled={submitting} className="h-[38px] rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold">
                {submitting ? 'Saving...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline New Supplier Modal */}
      {newSupplierModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleCreateSupplier} className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 shadow-2xl border border-[#E5E7EB] space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <h3 className="text-[15px] font-semibold">New supplier</h3>
              <button type="button" onClick={() => setNewSupplierModal(false)}><X className="w-4 h-4 text-[#5B6474]" /></button>
            </div>
            <div>
              <label className="text-[12px] font-semibold block mb-1">Supplier Name *</label>
              <input type="text" required value={newSupForm.name} onChange={(e) => setNewSupForm({ ...newSupForm, name: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" autoFocus />
            </div>
            <div>
              <label className="text-[12px] font-semibold block mb-1">Company Name</label>
              <input type="text" value={newSupForm.companyName} onChange={(e) => setNewSupForm({ ...newSupForm, companyName: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
            </div>
            <div>
              <label className="text-[12px] font-semibold block mb-1">Phone</label>
              <input type="tel" value={newSupForm.phone} onChange={(e) => setNewSupForm({ ...newSupForm, phone: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setNewSupplierModal(false)} className="h-[36px] px-3.5 rounded-[6px] border border-[#E5E7EB] text-[13px]">Cancel</button>
              <button type="submit" disabled={savingSupplier} className="h-[36px] px-4 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold">{savingSupplier ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Inline New Item Modal */}
      {newItemModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleCreateNewItem} className="bg-white dark:bg-[#131C31] rounded-[8px] max-w-sm w-full p-5 shadow-2xl border border-[#E5E7EB] space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <h3 className="text-[15px] font-semibold">New item</h3>
              <button type="button" onClick={() => setNewItemModal(false)}><X className="w-4 h-4 text-[#5B6474]" /></button>
            </div>
            <div>
              <label className="text-[12px] font-semibold block mb-1">Item Name *</label>
              <input type="text" required value={newItemForm.name} onChange={(e) => setNewItemForm({ ...newItemForm, name: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[12px] font-semibold block mb-1">Unit</label>
                <select value={newItemForm.unit} onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })} className="w-full h-[36px] px-2 border border-[#E5E7EB] rounded-[6px] text-[13px]">
                  <option value="pcs">pcs</option>
                  <option value="kg">kg</option>
                  <option value="ltr">ltr</option>
                  <option value="pack">pack</option>
                  <option value="box">box</option>
                </select>
              </div>
              <div>
                <label className="text-[12px] font-semibold block mb-1">Barcode</label>
                <input type="text" value={newItemForm.barcode} onChange={(e) => setNewItemForm({ ...newItemForm, barcode: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[12px] font-semibold block mb-1">Cost Price (₹)</label>
                <input type="number" min="0" step="0.01" value={newItemForm.purchasePrice} onChange={(e) => setNewItemForm({ ...newItemForm, purchasePrice: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
              </div>
              <div>
                <label className="text-[12px] font-semibold block mb-1">Selling Price (₹)</label>
                <input type="number" min="0" step="0.01" value={newItemForm.sellingPrice} onChange={(e) => setNewItemForm({ ...newItemForm, sellingPrice: e.target.value })} className="w-full h-[36px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setNewItemModal(false)} className="h-[36px] px-3.5 rounded-[6px] border border-[#E5E7EB] text-[13px]">Cancel</button>
              <button type="submit" disabled={savingNewItem} className="h-[36px] px-4 rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold">{savingNewItem ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
