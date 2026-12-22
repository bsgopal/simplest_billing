import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { AlertTriangle } from 'lucide-react';
import AppDialog from './AppDialog';
import { useToast } from '../context/ToastContext';

export default function CustomerFormModal({
  isOpen,
  onClose,
  editingCustomer = null,
  existingCustomers = [],
  onSaved
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: '', phone: '', creditLimit: '0' });
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIsDirty(false);
    if (editingCustomer) {
      setForm({
        name: editingCustomer.name || '',
        phone: editingCustomer.phone || '',
        creditLimit: String(editingCustomer.creditLimit ?? 0)
      });
    } else {
      setForm({ name: '', phone: '', creditLimit: '0' });
    }
  }, [isOpen, editingCustomer]);

  const cleanPhone = form.phone.replace(/\D/g, '');
  const duplicatePhone = useMemo(() => {
    if (cleanPhone.length !== 10 || !existingCustomers?.length) return null;
    return existingCustomers.find(
      (c) => (!editingCustomer || c._id !== editingCustomer._id) && (c.phone || '').replace(/\D/g, '') === cleanPhone
    );
  }, [cleanPhone, existingCustomers, editingCustomer]);

  const updateField = (patch) => {
    setForm((p) => ({ ...p, ...patch }));
    setIsDirty(true);
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Full name is required';
    if (form.phone.trim() && cleanPhone.length !== 10) {
      next.phone = 'Enter a valid 10-digit mobile number';
    }
    const lim = parseFloat(form.creditLimit);
    if (form.creditLimit !== '' && (isNaN(lim) || lim < 0)) {
      next.creditLimit = 'Credit limit cannot be negative';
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
        ...(editingCustomer ? { id: editingCustomer._id } : {}),
        name: form.name.trim(),
        phone: cleanPhone || form.phone.trim(),
        creditLimit: Math.max(0, parseFloat(form.creditLimit) || 0)
      };
      const res = await axios.post('/api/customers', payload);
      showToast(editingCustomer ? 'Customer updated' : 'Customer added', 'success');
      setIsDirty(false);
      if (onSaved) onSaved(res.data);
      onClose();
    } catch (err) {
      setErrors({ submit: err.response?.data?.message || 'Failed to save customer' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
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
            form="customer-form-modal"
            disabled={saving}
            className="h-[40px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
          >
            {saving ? 'Saving...' : 'Save Customer'}
          </button>
        </div>
      }
    >
      <form id="customer-form-modal" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label className="block text-[12px] font-semibold mb-1">Full Name *</label>
          <input
            type="text"
            autoFocus
            required
            value={form.name}
            onChange={(e) => {
              updateField({ name: e.target.value });
              setErrors((p) => ({ ...p, name: '' }));
            }}
            placeholder="e.g. Suresh Kumar"
            className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] ${
              errors.name ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
            }`}
          />
          {errors.name && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
            {duplicatePhone && (
              <p className="text-[11px] text-[#B45309] mt-1 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Already used by {duplicatePhone.name}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Credit Limit (₹)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.creditLimit}
              onChange={(e) => {
                updateField({ creditLimit: e.target.value });
                setErrors((p) => ({ ...p, creditLimit: '' }));
              }}
              className={`w-full h-[40px] px-3 rounded-[6px] border bg-white dark:bg-[#0F1626] text-[13px] tabular-nums ${
                errors.creditLimit ? 'border-[#C42B2B]' : 'border-[#E5E7EB] dark:border-[#25324D]'
              }`}
            />
            <p className="text-[11px] text-[#5B6474] mt-1">Enter 0 for no credit limit.</p>
            {errors.creditLimit && <p className="text-[11px] text-[#C42B2B] mt-1">{errors.creditLimit}</p>}
          </div>
        </div>

        {errors.submit && (
          <div className="p-2.5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#C42B2B] text-[12px]">
            {errors.submit}
          </div>
        )}
      </form>
    </AppDialog>
  );
}
