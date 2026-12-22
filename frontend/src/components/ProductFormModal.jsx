import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { AlertTriangle, ChevronDown, Globe } from 'lucide-react';
import AppDialog from './AppDialog';
import TransliterateInput from './TransliterateInput';
import { useToast } from '../context/ToastContext';
import { languageList } from '../context/LanguageContext';

export default function ProductFormModal({
  isOpen,
  onClose,
  editingItem = null,
  categories = [],
  units = ['pcs', 'kg', 'ltr', 'pack', 'box'],
  canViewCostPrice = true,
  initialBarcode = '',
  onSaved
}) {
  const { showToast } = useToast();
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    unit: 'pcs',
    code: '',
    barcode: '',
    purchasePrice: '0',
    sellingPrice: '0',
    gstPercent: 0,
    currentStock: '0',
    lowStockLimit: '5',
    showInQuickBar: false,
    translations: {}
  });
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showTranslations, setShowTranslations] = useState(false);

  const normalizedUnits = React.useMemo(() => {
    const list = (units || []).map((u) => (typeof u === 'string' ? u : u.name)).filter(Boolean);
    return list.length ? list : ['pcs', 'kg', 'ltr', 'pack', 'box'];
  }, [units]);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIsDirty(false);
    setShowTranslations(false);
    if (editingItem) {
      setFormData({
        name: editingItem.name || '',
        category: editingItem.category || '',
        unit: editingItem.unit || normalizedUnits[0] || 'pcs',
        code: editingItem.code || '',
        barcode: editingItem.barcode || '',
        purchasePrice: String(editingItem.purchasePrice ?? 0),
        sellingPrice: String(editingItem.sellingPrice ?? 0),
        gstPercent: Number(editingItem.gstPercent ?? 0),
        currentStock: String(editingItem.currentStock ?? 0),
        lowStockLimit: String(editingItem.lowStockLimit ?? 5),
        showInQuickBar: Boolean(editingItem.showInQuickBar),
        translations: editingItem.translations || {}
      });
    } else {
      setFormData({
        name: '',
        category: categories[0] || '',
        unit: normalizedUnits[0] || 'pcs',
        code: '',
        barcode: initialBarcode || '',
        purchasePrice: '0',
        sellingPrice: '',
        gstPercent: 0,
        currentStock: '0',
        lowStockLimit: '5',
        showInQuickBar: false,
        translations: {}
      });
    }
  }, [isOpen, editingItem, categories, normalizedUnits, initialBarcode]);

  const updateField = (patch) => {
    setFormData((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const costNum = parseFloat(formData.purchasePrice) || 0;
  const sellNum = parseFloat(formData.sellingPrice) || 0;
  const sellingBelowCost = canViewCostPrice && sellNum > 0 && costNum > 0 && sellNum < costNum;

  const validate = () => {
    const next = {};
    if (!formData.name.trim()) next.name = 'Product name is required';
    if (!formData.category.trim()) next.category = 'Category is required';
    if (!formData.unit.trim()) next.unit = 'Unit is required';
    if (formData.sellingPrice === '' || isNaN(sellNum) || sellNum < 0) {
      next.sellingPrice = 'Enter a valid selling price';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        category: formData.category.trim(),
        unit: formData.unit,
        code: formData.code.trim(),
        barcode: formData.barcode.trim(),
        ...(canViewCostPrice ? { purchasePrice: Math.max(0, costNum) } : {}),
        sellingPrice: Math.max(0, sellNum),
        gstPercent: Number(formData.gstPercent) || 0,
        currentStock: parseFloat(formData.currentStock) || 0,
        lowStockLimit: parseFloat(formData.lowStockLimit) || 0,
        showInQuickBar: Boolean(formData.showInQuickBar),
        translations: formData.translations || {}
      };
      const res = editingItem
        ? await axios.put(`/api/items/${editingItem._id}`, payload)
        : await axios.post('/api/items', payload);
      showToast(editingItem ? 'Product updated' : 'Product created', 'success');
      setIsDirty(false);
      if (onSaved) onSaved(res.data);
      onClose();
    } catch (err) {
      setErrors({ submit: err.response?.data?.message || 'Failed to save product' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={editingItem ? 'Edit Product' : 'Add New Product'}
      isDirty={isDirty && !saving}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-[40px] px-4 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px] font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="product-form-modal"
            disabled={saving}
            className="h-[40px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
          >
            {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Product'}
          </button>
        </div>
      }
    >
      <form id="product-form-modal" onSubmit={handleSubmit} noValidate className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Left Column: Basic & Regional */}
        <div className="space-y-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6474]">
            Basic Details
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Product Name *</label>
            <TransliterateInput
              required
              autoFocus
              value={formData.name}
              onChange={(e) => {
                updateField({ name: e.target.value });
                setErrors((p) => ({ ...p, name: '' }));
              }}
              placeholder="Enter product name..."
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
                errors.name ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            {errors.name && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold mb-1">Category *</label>
              <select
                value={formData.category}
                onChange={(e) => {
                  updateField({ category: e.target.value });
                  setErrors((p) => ({ ...p, category: '' }));
                }}
                className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
                  errors.category ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
                }`}
              >
                <option value="">-- Select category --</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {errors.category && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.category}</p>}
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1">Unit *</label>
              <select
                value={formData.unit}
                onChange={(e) => {
                  updateField({ unit: e.target.value });
                  setErrors((p) => ({ ...p, unit: '' }));
                }}
                className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
              >
                {normalizedUnits.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold mb-1">Short Code</label>
              <input
                type="text"
                value={formData.code}
                onChange={(e) => updateField({ code: e.target.value })}
                placeholder="Auto if empty"
                className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Barcode</label>
              <input
                type="text"
                value={formData.barcode}
                onChange={(e) => updateField({ barcode: e.target.value })}
                placeholder="Scan or enter barcode"
                className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] font-mono"
              />
            </div>
          </div>

          <div className="border border-[#E5E7EB] dark:border-[#25324D] rounded-[6px] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowTranslations((s) => !s)}
              className="w-full px-3 py-2.5 bg-[#F7F8FA] dark:bg-[#1A2540] flex items-center justify-between text-[12px] font-medium"
            >
              <span className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#5B6474]" />
                <span>Regional Language Names</span>
              </span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showTranslations ? 'rotate-180' : ''}`} />
            </button>
            {showTranslations && (
              <div className="p-3 space-y-2 border-t border-[#E5E7EB] dark:border-[#25324D]">
                {languageList.filter((l) => l.code !== 'en').map((lang) => (
                  <div key={lang.code} className="flex items-center gap-2">
                    <span className="w-20 text-[11px] font-medium text-[#5B6474] shrink-0">{lang.native}</span>
                    <TransliterateInput
                      targetLang={lang.code}
                      value={formData.translations?.[lang.code] || ''}
                      onChange={(e) => updateField({
                        translations: { ...(formData.translations || {}), [lang.code]: e.target.value }
                      })}
                      placeholder={`${lang.label} name`}
                      className="w-full h-[34px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[12px]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Pricing, Tax & Stock */}
        <div className="space-y-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6474]">
            Pricing, Tax &amp; Stock
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {canViewCostPrice && (
              <div>
                <label className="block text-[12px] font-semibold mb-1">Cost Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.purchasePrice}
                  onChange={(e) => updateField({ purchasePrice: e.target.value })}
                  className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] tabular-nums"
                />
              </div>
            )}

            <div>
              <label className="block text-[12px] font-semibold mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.sellingPrice}
                onChange={(e) => {
                  updateField({ sellingPrice: e.target.value });
                  setErrors((p) => ({ ...p, sellingPrice: '' }));
                }}
                placeholder="0.00"
                className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] font-semibold tabular-nums ${
                  errors.sellingPrice ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
                }`}
              />
              {errors.sellingPrice && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.sellingPrice}</p>}
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1">GST %</label>
              <select
                value={formData.gstPercent}
                onChange={(e) => updateField({ gstPercent: Number(e.target.value) })}
                className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
              >
                {[0, 5, 12, 18, 28].map((g) => (
                  <option key={g} value={g}>{g}%</option>
                ))}
              </select>
            </div>
          </div>

          {sellingBelowCost && (
            <div className="p-2.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Selling price is below cost price. You can still save if intentional.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold mb-1">Current Stock</label>
              <input
                type="number"
                step="any"
                value={formData.currentStock}
                onChange={(e) => updateField({ currentStock: e.target.value })}
                className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1">Low Stock Alert Limit</label>
              <input
                type="number"
                min="0"
                step="any"
                value={formData.lowStockLimit}
                onChange={(e) => updateField({ lowStockLimit: e.target.value })}
                className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#1A2540] cursor-pointer text-[13px]">
            <input
              type="checkbox"
              checked={formData.showInQuickBar}
              onChange={(e) => updateField({ showInQuickBar: e.target.checked })}
              className="w-4 h-4 accent-[#2454D6] rounded"
            />
            <span>Pin to POS Quick Bar on New Bill screen</span>
          </label>

          {errors.submit && (
            <div className="p-2.5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#C42B2B] text-[12px]">
              {errors.submit}
            </div>
          )}
        </div>
      </form>
    </AppDialog>
  );
}
