import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { AlertCircle } from 'lucide-react';
import AppDialog from './AppDialog';
import { useToast } from '../context/ToastContext';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export default function SupplierFormModal({
  isOpen,
  onClose,
  editingSupplier = null,
  existingSuppliers = [],
  onSaved
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: '',
    companyName: '',
    phone: '',
    gstin: '',
    address: '',
    openingBalance: '0'
  });
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIsDirty(false);
    if (editingSupplier) {
      setForm({
        name: editingSupplier.name || '',
        companyName: editingSupplier.companyName || '',
        phone: editingSupplier.phone || '',
        gstin: editingSupplier.gstin || '',
        address: editingSupplier.address || '',
        openingBalance: String(editingSupplier.openingBalance || 0)
      });
    } else {
      setForm({
        name: '',
        companyName: '',
        phone: '',
        gstin: '',
        address: '',
        openingBalance: '0'
      });
    }
  }, [isOpen, editingSupplier]);

  const updateField = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const cleanPhone = form.phone.replace(/\D/g, '');
  const cleanGstin = form.gstin.trim().toUpperCase();

  const duplicateWarning = React.useMemo(() => {
    if (!existingSuppliers?.length) return '';
    const match = existingSuppliers.find((s) => {
      if (editingSupplier && s._id === editingSupplier._id) return false;
      if (cleanPhone && s.phone && s.phone.replace(/\D/g, '') === cleanPhone) return true;
      if (cleanGstin && s.gstin && s.gstin.toUpperCase() === cleanGstin) return true;
      return false;
    });
    return match ? `Another supplier (${match.name}) already has this phone or GSTIN.` : '';
  }, [existingSuppliers, editingSupplier, cleanPhone, cleanGstin]);

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Supplier name is required';
    if (form.phone.trim() && cleanPhone.length !== 10) {
      next.phone = 'Mobile number must be 10 digits';
    }
    if (cleanGstin && !GSTIN_REGEX.test(cleanGstin)) {
      next.gstin = 'Enter a valid 15-character GSTIN';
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
        ...(editingSupplier ? { id: editingSupplier._id } : {}),
        name: form.name.trim(),
        companyName: form.companyName.trim(),
        phone: cleanPhone || form.phone.trim(),
        gstin: cleanGstin,
        address: form.address.trim(),
        ...(editingSupplier ? {} : { openingBalance: Math.max(0, parseFloat(form.openingBalance) || 0) })
      };
      const res = await axios.post('/api/suppliers', payload);
      showToast(editingSupplier ? 'Supplier updated' : 'Supplier created', 'success');
      setIsDirty(false);
      if (onSaved) onSaved(res.data);
      onClose();
    } catch (err) {
      setErrors({ submit: err.response?.data?.message || 'Failed to save supplier' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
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
            form="supplier-form-modal"
            disabled={saving}
            className="h-[40px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
          >
            {saving ? 'Saving...' : 'Save Supplier'}
          </button>
        </div>
      }
    >
      <form id="supplier-form-modal" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-semibold mb-1">Supplier Name *</label>
            <input
              type="text"
              autoFocus
              required
              value={form.name}
              onChange={(e) => {
                updateField({ name: e.target.value });
                setErrors((p) => ({ ...p, name: '' }));
              }}
              placeholder="e.g. Ramesh Traders"
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
                errors.name ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            {errors.name && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Company Name</label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => updateField({ companyName: e.target.value })}
              placeholder="e.g. Sri Murugan Wholesale"
              className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Phone (10 digits)</label>
            <input
              type="tel"
              maxLength={15}
              value={form.phone}
              onChange={(e) => {
                updateField({ phone: e.target.value });
                setErrors((p) => ({ ...p, phone: '' }));
              }}
              placeholder="10-digit mobile"
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
                errors.phone ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            {errors.phone && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.phone}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">GSTIN</label>
            <input
              type="text"
              maxLength={15}
              value={form.gstin}
              onChange={(e) => {
                updateField({ gstin: e.target.value.toUpperCase() });
                setErrors((p) => ({ ...p, gstin: '' }));
              }}
              placeholder="15-character GSTIN"
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] font-mono uppercase ${
                errors.gstin ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            {errors.gstin && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.gstin}</p>}
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-semibold mb-1">Address</label>
          <textarea
            rows={2}
            value={form.address}
            onChange={(e) => updateField({ address: e.target.value })}
            placeholder="Full supplier address..."
            className="w-full px-3 py-2 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
          />
        </div>

        {!editingSupplier && (
          <div>
            <label className="block text-[12px] font-semibold mb-1">Opening Payable (₹)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.openingBalance}
              onChange={(e) => updateField({ openingBalance: e.target.value })}
              className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px] tabular-nums"
            />
          </div>
        )}

        {duplicateWarning && (
          <div className="p-2.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{duplicateWarning}</span>
          </div>
        )}

        {errors.submit && (
          <div className="p-2.5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#C42B2B] text-[12px]">
            {errors.submit}
          </div>
        )}
      </form>
    </AppDialog>
  );
}
