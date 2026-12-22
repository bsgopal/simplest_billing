import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { AlertTriangle } from 'lucide-react';
import AppDialog from './AppDialog';
import { useToast } from '../context/ToastContext';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export default function RetailerFormModal({
  isOpen,
  onClose,
  editingRetailer = null,
  existingRetailers = [],
  onSaved
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    shopName: '',
    ownerName: '',
    phone: '',
    gstin: '',
    address: '',
    notes: ''
  });
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIsDirty(false);
    if (editingRetailer) {
      setForm({
        shopName: editingRetailer.shopName || editingRetailer.businessName || '',
        ownerName: editingRetailer.ownerName || editingRetailer.name || '',
        phone: editingRetailer.phone || '',
        gstin: editingRetailer.gstin || editingRetailer.gstNumber || '',
        address: editingRetailer.address || '',
        notes: editingRetailer.notes || ''
      });
    } else {
      setForm({ shopName: '', ownerName: '', phone: '', gstin: '', address: '', notes: '' });
    }
  }, [isOpen, editingRetailer]);

  const cleanPhone = form.phone.replace(/\D/g, '');
  const cleanGstin = form.gstin.trim().toUpperCase();

  const duplicateWarning = useMemo(() => {
    if (!existingRetailers?.length) return '';
    const match = existingRetailers.find((r) => {
      if (editingRetailer && r._id === editingRetailer._id) return false;
      if (cleanPhone.length === 10 && (r.phone || '').replace(/\D/g, '') === cleanPhone) return true;
      if (cleanGstin && (r.gstin || r.gstNumber || '').toUpperCase() === cleanGstin) return true;
      return false;
    });
    return match ? `Duplicate phone or GSTIN matches ${match.shopName || match.name}.` : '';
  }, [existingRetailers, editingRetailer, cleanPhone, cleanGstin]);

  const updateField = (patch) => {
    setForm((p) => ({ ...p, ...patch }));
    setIsDirty(true);
  };

  const validate = () => {
    const next = {};
    if (!form.shopName.trim()) next.shopName = 'Shop name is required';
    if (!form.ownerName.trim()) next.ownerName = 'Owner name is required';
    if (form.phone.trim() && cleanPhone.length !== 10) {
      next.phone = 'Mobile number must be 10 digits';
    }
    const existingGstin = (editingRetailer?.gstin || editingRetailer?.gstNumber || '').toUpperCase();
    const isUnchangedLegacyInvalid = editingRetailer && cleanGstin === existingGstin && cleanGstin && !GSTIN_REGEX.test(cleanGstin);
    if (cleanGstin && !isUnchangedLegacyInvalid && !GSTIN_REGEX.test(cleanGstin)) {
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
        ...(editingRetailer ? { id: editingRetailer._id } : {}),
        shopName: form.shopName.trim(),
        ownerName: form.ownerName.trim(),
        name: form.ownerName.trim(),
        businessName: form.shopName.trim(),
        phone: cleanPhone || form.phone.trim(),
        gstin: cleanGstin,
        address: form.address.trim(),
        notes: form.notes.trim()
      };
      const res = await axios.post('/api/retailers', payload);
      showToast(editingRetailer ? 'Retailer updated' : 'Retailer created', 'success');
      setIsDirty(false);
      if (onSaved) onSaved(res.data);
      onClose();
    } catch (err) {
      setErrors({ submit: err.response?.data?.message || 'Failed to save retailer' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={editingRetailer ? 'Edit Retailer' : 'Create Retailer'}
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
            form="retailer-form-modal"
            disabled={saving}
            className="h-[40px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
          >
            {saving ? 'Saving...' : 'Save Retailer'}
          </button>
        </div>
      }
    >
      <form id="retailer-form-modal" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-semibold mb-1">Shop Name *</label>
            <input
              type="text"
              autoFocus
              required
              value={form.shopName}
              onChange={(e) => {
                updateField({ shopName: e.target.value });
                setErrors((p) => ({ ...p, shopName: '' }));
              }}
              placeholder="e.g. Sri Murugan Traders"
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
                errors.shopName ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            {errors.shopName && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.shopName}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Owner Name *</label>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => {
                updateField({ ownerName: e.target.value });
                setErrors((p) => ({ ...p, ownerName: '' }));
              }}
              placeholder="e.g. Karthik"
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
                errors.ownerName ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            {errors.ownerName && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.ownerName}</p>}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Mobile Number</label>
            <input
              type="tel"
              maxLength={15}
              value={form.phone}
              onChange={(e) => {
                updateField({ phone: e.target.value });
                setErrors((p) => ({ ...p, phone: '' }));
              }}
              placeholder="10-digit mobile (optional)"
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
            placeholder="Full shop address..."
            className="w-full px-3 py-2 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
          />
        </div>

        <div>
          <label className="block text-[12px] font-semibold mb-1">Notes</label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => updateField({ notes: e.target.value })}
            placeholder="Optional notes..."
            className="w-full h-[40px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[13px]"
          />
        </div>

        {duplicateWarning && (
          <div className="p-2.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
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
