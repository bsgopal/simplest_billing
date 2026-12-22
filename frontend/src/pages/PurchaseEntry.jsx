import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ShoppingBag, Plus, Trash2, Check, Search, Calendar, Truck, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';

export default function PurchaseEntry() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  
  // Purchase items
  const [purchaseItems, setPurchaseItems] = useState([
    { itemId: '', itemName: '', quantity: 1, unit: 'PCS', costPrice: 0, sellPrice: 0, gstRate: 0, total: 0 }
  ]);

  // Payment State
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH');

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const [suppRes, itemsRes, nextNumRes] = await Promise.all([
        axios.get('/api/suppliers'),
        axios.get('/api/items'),
        axios.get('/api/purchases/next-number').catch(() => ({ data: null }))
      ]);
      setSuppliers(suppRes.data.suppliers || suppRes.data || []);
      setItems(itemsRes.data.items || itemsRes.data || []);
      if (nextNumRes?.data?.autoGen && nextNumRes.data.purchaseNo) {
        setInvoiceNumber((prev) => prev || nextNumRes.data.purchaseNo);
      }
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleItemSelect = (index, selectedItemId) => {
    const item = items.find(i => i._id === selectedItemId);
    const updated = [...purchaseItems];
    if (item) {
      const cost = item.purchasePrice ?? item.costPrice ?? 0;
      const sell = item.sellingPrice ?? item.sellPrice ?? 0;
      updated[index] = {
        ...updated[index],
        itemId: item._id,
        itemName: item.name,
        unit: item.unit || 'PCS',
        costPrice: cost,
        sellPrice: sell,
        gstRate: item.gstPercent ?? item.gstRate ?? 0,
        total: (updated[index].quantity || 1) * cost
      };
    } else {
      updated[index] = {
        ...updated[index],
        itemId: '',
        itemName: '',
        costPrice: 0,
        sellPrice: 0,
        total: 0
      };
    }
    setPurchaseItems(updated);
  };

  const handleRowChange = (index, field, value) => {
    const updated = [...purchaseItems];
    updated[index][field] = value;
    if (field === 'quantity' || field === 'costPrice') {
      const qty = field === 'quantity' ? Number(value) : Number(updated[index].quantity);
      const cost = field === 'costPrice' ? Number(value) : Number(updated[index].costPrice);
      updated[index].total = Number((qty * cost).toFixed(2));
    }
    setPurchaseItems(updated);
  };

  const addRow = () => {
    setPurchaseItems([
      ...purchaseItems,
      { itemId: '', itemName: '', quantity: 1, unit: 'PCS', costPrice: 0, sellPrice: 0, gstRate: 0, total: 0 }
    ]);
  };

  const removeRow = (index) => {
    if (purchaseItems.length === 1) return;
    setPurchaseItems(purchaseItems.filter((_, i) => i !== index));
  };

  const subtotal = purchaseItems.reduce((acc, row) => acc + (row.total || 0), 0);
  const totalAmount = subtotal; // can add taxes/freight if needed
  const balanceDue = Math.max(0, totalAmount - (Number(paidAmount) || 0));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierId) {
      toast.warning('Please select a supplier');
      return;
    }
    const validItems = purchaseItems.filter(i => i.itemId && i.quantity > 0);
    if (validItems.length === 0) {
      toast.warning('Please select at least one item with quantity greater than 0');
      return;
    }

    try {
      setSubmitting(true);
      await axios.post('/api/purchases', {
        supplierId,
        invoiceNumber,
        purchaseDate,
        items: validItems,
        totalAmount,
        paidAmount: Number(paidAmount) || 0,
        paymentMode,
        balanceDue,
        notes
      });
      toast.success('Purchase entry saved successfully! Stock updated.');
      navigate('/items');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save purchase entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-16 md:pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-xl border border-[#B2E0E8]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 rounded-lg border border-[#B2E0E8] text-[#143A45] hover:bg-[#E1F5F8] transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-[16px] sm:text-[18px] font-semibold text-[#071921] flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#0891B2]" strokeWidth={1.75} />
              New Purchase Entry
            </h1>
            <p className="text-[12px] text-[#143A45] mt-0.5">
              Record stock received from suppliers to update inventory &amp; prices
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Top Info Grid */}
        <div className="bg-white p-4 rounded-xl border border-[#B2E0E8] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#143A45] mb-1">Select Supplier *</label>
            <select
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="input-saas w-full font-semibold"
            >
              <option value="">-- Choose Supplier --</option>
              {suppliers.map(s => (
                <option key={s._id} value={s._id}>
                  {s.name} {s.companyName ? `(${s.companyName})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#143A45] mb-1">Supplier Invoice / Bill No.</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="e.g. INV-9812"
              className="input-saas w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#143A45] mb-1">Purchase Date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="input-saas w-full"
            />
          </div>
        </div>

        {/* Purchase Items Table */}
        <div className="bg-white rounded-xl border border-[#B2E0E8] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#D5EFF4] flex justify-between items-center">
            <h2 className="text-[14px] font-semibold text-[#071921]">
              Stock Items ({purchaseItems.length})
            </h2>
            <button
              type="button"
              onClick={addRow}
              className="btn-secondary !h-[32px] !text-[12px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#0891B2]" />
              <span>Add Item Row</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#D5EFF4] text-[#143A45] text-[12px] font-semibold bg-[#ECF9FB]">
                  <th className="py-2.5 px-3 min-w-[240px]">Item</th>
                  <th className="py-2.5 px-3 w-28 text-center">Qty</th>
                  <th className="py-2.5 px-3 w-32 text-center">Cost Price (₹)</th>
                  <th className="py-2.5 px-3 w-32 text-center">New Sell (₹)</th>
                  <th className="py-2.5 px-3 w-32 text-right">Row Total</th>
                  <th className="py-2.5 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4F4F7]">
                {purchaseItems.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F2FBFD]">
                    <td className="py-2 px-3">
                      <select
                        required
                        value={row.itemId}
                        onChange={(e) => handleItemSelect(idx, e.target.value)}
                        className="input-saas w-full !h-[34px] font-medium"
                      >
                        <option value="">-- Select Item --</option>
                        {items.map(it => (
                          <option key={it._id} value={it._id}>
                            {it.name} ({it.unit}) — Sell: ₹{it.sellingPrice ?? it.sellPrice ?? 0}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={row.quantity}
                        onChange={(e) => handleRowChange(idx, 'quantity', e.target.value)}
                        className="input-saas w-full !h-[34px] font-mono text-center font-semibold tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.costPrice}
                        onChange={(e) => handleRowChange(idx, 'costPrice', e.target.value)}
                        className="input-saas w-full !h-[34px] font-mono text-center tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.sellPrice}
                        onChange={(e) => handleRowChange(idx, 'sellPrice', e.target.value)}
                        className="input-saas w-full !h-[34px] font-mono text-center font-semibold tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-[#071921] tabular-nums">
                      ₹{row.total.toFixed(2)}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        disabled={purchaseItems.length === 1}
                        className="p-1.5 text-[#1F4E5B] hover:text-rose-600 disabled:opacity-30 transition rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals & Payment Summary */}
        <div className="bg-white p-4 rounded-xl border border-[#B2E0E8] grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-6">
            <label className="block text-xs font-semibold text-[#143A45] mb-1">Remarks / Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Delivery via tempo, driver Mohan..."
              className="w-full px-3 py-2 bg-white border border-[#8FD0DC] rounded-lg text-[13px] text-[#071921] placeholder:text-[#2B5966] focus:outline-none focus:border-[#0891B2]"
            />
          </div>

          <div className="md:col-span-6 space-y-2.5 bg-[#ECF9FB] p-3.5 rounded-xl border border-[#B2E0E8]">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-[#143A45] uppercase">Invoice Total</span>
              <span className="text-lg font-bold text-[#071921] tabular-nums">₹{totalAmount.toFixed(2)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 items-center">
              <span className="text-xs font-semibold text-[#143A45] uppercase">Amount Paid (₹)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="0.00"
                className="input-saas w-full !h-[34px] font-mono text-right font-semibold tabular-nums"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-0.5">
              {['CASH', 'UPI', 'CREDIT'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMode(m)}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition border ${
                    paymentMode === m
                      ? 'bg-[#0891B2] text-white border-[#0891B2]'
                      : 'bg-white text-[#071921] border-[#99D6E0] hover:bg-[#E1F5F8]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[#B2E0E8] flex justify-between items-center text-xs">
              <span className="font-semibold text-[#143A45]">Balance Added to Payable</span>
              <span className={`text-sm font-bold tabular-nums ${balanceDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                ₹{balanceDue.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary"
          >
            <Check className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : 'Confirm & Receive Stock'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
