import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  Store,
  Printer,
  Shield,
  Users,
  Plus,
  Check,
  Languages,
  Barcode,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  FileText,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import TransliterateInput from '../components/TransliterateInput';
import BarcodeCheatSheetModal from '../components/BarcodeCheatSheetModal';
import AppDialog from '../components/AppDialog';

export default function Settings() {
  const { user, updateShop } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('SHOP');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const [settings, setSettings] = useState({
    shopName: '',
    phone: '',
    address: '',
    chargeGst: false,
    gstin: '',
    priceIncludesGst: true,
    defaultGstRate: 0,
    upiId: '',
    footerNote: 'Thank you! Visit again.',
    printerWidth: '58mm',
    roundOff: true,
    allowNegativeStock: true,
    lowStockThreshold: 5,
    autoPrintReceipt: true,
    itemCodePrefix: 'ITM',
    itemCodeStartNumber: 1001,
    itemCodeDigits: 4,
    itemCodeAutoGenerate: true,
    purchasePrefix: 'PUR-',
    purchaseStartNumber: 1001,
    purchaseDigits: 4,
    purchaseAutoGenerate: true,
    withoutGstEnabled: true,
    withoutGstHotkey: 'F5',
    withoutGstPassword: '',
    withoutGstBillTitle: 'ESTIMATE / CASH MEMO',
    withoutGstBillPrefix: 'EST-',
    withoutGstHideGstin: true
  });
  const [initialSettingsJson, setInitialSettingsJson] = useState('');

  // Staff users
  const [staffUsers, setStaffUsers] = useState([]);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newStaff, setNewStaff] = useState({ name: '', role: 'CASHIER', pin: '' });
  const [savingStaff, setSavingStaff] = useState(false);

  // Language & Phonetic Settings
  const { currentLang, selectLanguage, phoneticEnabled, setPhoneticEnabled, languageList } = useLanguage();
  const [testTyping, setTestTyping] = useState('');

  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [allItemsList, setAllItemsList] = useState([]);
  const [showWithoutGstPass, setShowWithoutGstPass] = useState(false);

  const isAdmin = !user || ['owner', 'admin'].includes(String(user?.role || '').toLowerCase());

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const [setRes, usersRes, itemsRes] = await Promise.all([
        axios.get('/api/settings'),
        axios.get('/api/auth/users'),
        axios.get('/api/items').catch(() => ({ data: [] }))
      ]);
      if (setRes.data) {
        const merged = { ...settings, ...setRes.data };
        setSettings(merged);
        setInitialSettingsJson(JSON.stringify(merged));
      } else {
        setInitialSettingsJson(JSON.stringify(settings));
      }
      if (usersRes.data?.users) setStaffUsers(usersRes.data.users);
      if (itemsRes.data) setAllItemsList(itemsRes.data || []);
    } catch (err) {
      console.error('Error fetching settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const isDirty = useMemo(
    () => Boolean(initialSettingsJson) && JSON.stringify(settings) !== initialSettingsJson,
    [settings, initialSettingsJson]
  );

  const handleCancelChanges = () => {
    if (!initialSettingsJson) return;
    setSettings(JSON.parse(initialSettingsJson));
  };

  const handleTabSwitch = (nextTab) => {
    if (isDirty && activeTab !== nextTab) {
      if (!window.confirm('You have unsaved changes. Switch tab without saving?')) return;
    }
    setActiveTab(nextTab);
  };

  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    if (saving || !isDirty) return;
    try {
      setSaving(true);
      const res = await axios.put('/api/settings', settings);
      const updated = res.data?.settings || settings;
      setSettings((prev) => ({ ...prev, ...updated }));
      setInitialSettingsJson(JSON.stringify({ ...settings, ...updated }));
      if (updateShop) updateShop(updated);
      toast.success('Settings updated successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (savingStaff) return;
    if (!newStaff.name.trim() || !/^\d{4}$/.test(newStaff.pin)) {
      toast.warning('Provide staff name and a 4-digit numeric PIN');
      return;
    }
    setSavingStaff(true);
    try {
      await axios.post('/api/auth/users', { ...newStaff, name: newStaff.name.trim() });
      setShowAddStaff(false);
      setNewStaff({ name: '', role: 'CASHIER', pin: '' });
      toast.success('Staff operator added!');
      const res = await axios.get('/api/auth/users');
      setStaffUsers(res.data.users || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add staff');
    } finally {
      setSavingStaff(false);
    }
  };

  const navTabs = [
    { id: 'SHOP', label: 'Shop & Receipt', icon: Store },
    { id: 'ITEM_CODE', label: 'Item Code & Barcodes', icon: Barcode },
    { id: 'PURCHASE_CODE', label: 'Purchase Invoice No.', icon: FileText },
    { id: 'PRINTER', label: 'Thermal Printer & Billing', icon: Printer },
    { id: 'LANGUAGE', label: 'Language & Phonetic Typing', icon: Languages },
    { id: 'STAFF', label: 'Staff PINs & Roles', icon: Users },
    { id: 'WITHOUT_GST', label: 'Without-GST Billing', icon: Lock, adminOnly: true }
  ];

  const showSaveBar = !['STAFF', 'LANGUAGE'].includes(activeTab);

  return (
    <div className="w-full p-3 space-y-3 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9]">
      {/* Title Only */}
      <h1 className="text-[20px] font-semibold tracking-tight">Settings</h1>

      {/* Mobile Menu Dropdown */}
      <div className="md:hidden">
        <select
          value={activeTab}
          onChange={(e) => handleTabSwitch(e.target.value)}
          className="w-full h-[40px] px-3 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[6px] text-[13px] font-semibold"
        >
          {navTabs.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </div>

      {/* 2-Column Layout: 240px Fixed Left Menu + White Right Panel */}
      <div className="flex flex-col md:flex-row gap-4 items-start">
        <aside className="hidden md:flex w-[240px] shrink-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-2 flex-col gap-1">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSwitch(tab.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 h-[38px] rounded-[6px] text-[13px] transition text-left ${
                  isActive
                    ? 'bg-[#EEF3FF] text-[#2454D6] dark:bg-[#1E2B48] dark:text-[#93C5FD] font-semibold'
                    : 'text-[#5B6474] hover:text-[#18202F] hover:bg-[#F7F8FA] font-medium'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right White Panel */}
        <div className="flex-1 min-w-0 w-full bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col">
          <div className="p-5 max-w-[840px] w-full space-y-6">
            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-6 w-48 bg-[#E5E7EB] rounded" />
                <div className="h-10 bg-[#F3F4F6] rounded" />
                <div className="h-10 bg-[#F3F4F6] rounded" />
              </div>
            ) : (
              <>
                {/* TAB 1: SHOP & RECEIPT */}
                {activeTab === 'SHOP' && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-[16px] font-semibold">Shop &amp; Receipt</h2>
                      <p className="text-[12px] text-[#5B6474] mt-0.5">Configure store details, GST billing, and receipt footer.</p>
                    </div>

                    <div className="space-y-4 pt-4 border-t border-[#E5E7EB]">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-6">
                          <label className="block text-[12px] font-semibold mb-1">Shop Name</label>
                          <input type="text" value={settings.shopName} onChange={(e) => setSettings({ ...settings, shopName: e.target.value })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                        </div>
                        <div className="md:col-span-6">
                          <label className="block text-[12px] font-semibold mb-1">Phone</label>
                          <input type="text" value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[12px] font-semibold mb-1">Address</label>
                        <textarea rows={3} value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between gap-4">
                      <div>
                        <div className="text-[13px] font-semibold">Enable GST</div>
                        <div className="text-[12px] text-[#5B6474]">Calculate CGST / SGST on bills and print GSTIN on receipts.</div>
                      </div>
                      <input type="checkbox" checked={Boolean(settings.chargeGst)} onChange={(e) => setSettings({ ...settings, chargeGst: e.target.checked })} className="w-5 h-5 accent-[#2454D6] rounded" />
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-6">
                        <label className="block text-[12px] font-semibold mb-1">UPI ID</label>
                        <input type="text" value={settings.upiId || ''} onChange={(e) => setSettings({ ...settings, upiId: e.target.value })} placeholder="shop@upi" className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                      </div>
                      <div className="md:col-span-6">
                        <label className="block text-[12px] font-semibold mb-1">Footer Message</label>
                        <input type="text" value={settings.footerNote || ''} onChange={(e) => setSettings({ ...settings, footerNote: e.target.value })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: ITEM CODE & BARCODES */}
                {activeTab === 'ITEM_CODE' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[16px] font-semibold">Item Code &amp; Barcodes</h2>
                        <p className="text-[12px] text-[#5B6474] mt-0.5">Branded items use manufacturer barcodes; loose items use auto-generated store codes.</p>
                      </div>
                      <button type="button" onClick={() => setBarcodeModalOpen(true)} className="h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] text-[12px] font-semibold">
                        Print Barcode Sheet
                      </button>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-4">
                        <label className="block text-[12px] font-semibold mb-1">Prefix</label>
                        <input type="text" value={settings.itemCodePrefix || 'ITM'} onChange={(e) => setSettings({ ...settings, itemCodePrefix: e.target.value.toUpperCase() })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono uppercase" />
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-[12px] font-semibold mb-1">Starting Number</label>
                        <input type="number" min={1} value={settings.itemCodeStartNumber || 1001} onChange={(e) => setSettings({ ...settings, itemCodeStartNumber: parseInt(e.target.value, 10) || 1 })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono" />
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-[12px] font-semibold mb-1">Digits</label>
                        <select value={settings.itemCodeDigits || 4} onChange={(e) => setSettings({ ...settings, itemCodeDigits: parseInt(e.target.value, 10) || 4 })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono">
                          <option value={3}>3 Digits</option>
                          <option value={4}>4 Digits</option>
                          <option value={5}>5 Digits</option>
                          <option value={6}>6 Digits</option>
                        </select>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-semibold">Auto-generate item codes</div>
                        <div className="text-[12px] text-[#5B6474]">
                          Preview:{' '}
                          <span className="font-mono font-semibold text-[#18202F]">
                            {[0, 1, 2].map((i) => `${(settings.itemCodePrefix || 'ITM').toUpperCase()}${String((parseInt(settings.itemCodeStartNumber, 10) || 1001) + i).padStart(Number(settings.itemCodeDigits) || 4, '0')}`).join(', ')}
                          </span>
                        </div>
                      </div>
                      <input type="checkbox" checked={settings.itemCodeAutoGenerate !== false} onChange={(e) => setSettings({ ...settings, itemCodeAutoGenerate: e.target.checked })} className="w-5 h-5 accent-[#2454D6] rounded" />
                    </div>
                  </div>
                )}

                {/* TAB 3: PURCHASE INVOICE NO. */}
                {activeTab === 'PURCHASE_CODE' && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-[16px] font-semibold">Purchase Invoice No.</h2>
                      <p className="text-[12px] text-[#5B6474] mt-0.5">Configure sequential numbering for supplier purchase entries.</p>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-4">
                        <label className="block text-[12px] font-semibold mb-1">Prefix</label>
                        <input type="text" value={settings.purchasePrefix ?? 'PUR-'} onChange={(e) => setSettings({ ...settings, purchasePrefix: e.target.value.toUpperCase() })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono uppercase" />
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-[12px] font-semibold mb-1">Starting Number</label>
                        <input type="number" min={1} value={settings.purchaseStartNumber || 1001} onChange={(e) => setSettings({ ...settings, purchaseStartNumber: parseInt(e.target.value, 10) || 1 })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono" />
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-[12px] font-semibold mb-1">Digits</label>
                        <select value={settings.purchaseDigits || 4} onChange={(e) => setSettings({ ...settings, purchaseDigits: parseInt(e.target.value, 10) || 4 })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono">
                          <option value={3}>3 Digits</option>
                          <option value={4}>4 Digits</option>
                          <option value={5}>5 Digits</option>
                          <option value={6}>6 Digits</option>
                        </select>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-semibold">Auto-generate purchase numbers</div>
                        <div className="text-[12px] text-[#5B6474]">
                          Preview:{' '}
                          <span className="font-mono font-semibold text-[#18202F]">
                            {[0, 1, 2].map((i) => `${(settings.purchasePrefix ?? 'PUR-').toUpperCase()}${String((parseInt(settings.purchaseStartNumber, 10) || 1001) + i).padStart(Number(settings.purchaseDigits) || 4, '0')}`).join(', ')}
                          </span>
                        </div>
                      </div>
                      <input type="checkbox" checked={settings.purchaseAutoGenerate !== false} onChange={(e) => setSettings({ ...settings, purchaseAutoGenerate: e.target.checked })} className="w-5 h-5 accent-[#2454D6] rounded" />
                    </div>
                  </div>
                )}

                {/* TAB 4: THERMAL PRINTER & BILLING */}
                {activeTab === 'PRINTER' && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-[16px] font-semibold">Thermal Printer &amp; Billing</h2>
                      <p className="text-[12px] text-[#5B6474] mt-0.5">Select receipt paper width and POS counter defaults.</p>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB]">
                      <label className="block text-[12px] font-semibold mb-2">Paper Width</label>
                      <div className="inline-flex bg-[#F7F8FA] p-1 rounded-[6px] border border-[#E5E7EB]">
                        {['58mm', '80mm'].map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setSettings({ ...settings, printerWidth: w })}
                            className={`px-5 h-[34px] rounded-[4px] text-[13px] font-semibold transition ${
                              settings.printerWidth === w ? 'bg-[#2454D6] text-white' : 'text-[#5B6474]'
                            }`}
                          >
                            {w}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] divide-y divide-[#E5E7EB]">
                      <label className="py-3 flex items-center justify-between cursor-pointer">
                        <div>
                          <div className="text-[13px] font-semibold">Round off bill amount</div>
                          <div className="text-[12px] text-[#5B6474]">Round grand total to nearest ₹1.</div>
                        </div>
                        <input type="checkbox" checked={Boolean(settings.roundOff)} onChange={(e) => setSettings({ ...settings, roundOff: e.target.checked })} className="w-5 h-5 accent-[#2454D6] rounded" />
                      </label>
                      <label className="py-3 flex items-center justify-between cursor-pointer">
                        <div>
                          <div className="text-[13px] font-semibold">Allow negative stock billing</div>
                          <div className="text-[12px] text-[#5B6474]">Continue billing even when stock reaches 0.</div>
                        </div>
                        <input type="checkbox" checked={Boolean(settings.allowNegativeStock)} onChange={(e) => setSettings({ ...settings, allowNegativeStock: e.target.checked })} className="w-5 h-5 accent-[#2454D6] rounded" />
                      </label>
                      <label className="py-3 flex items-center justify-between cursor-pointer">
                        <div>
                          <div className="text-[13px] font-semibold">Auto print receipt after payment</div>
                          <div className="text-[12px] text-[#5B6474]">Open thermal print dialog automatically after saving bill.</div>
                        </div>
                        <input type="checkbox" checked={Boolean(settings.autoPrintReceipt)} onChange={(e) => setSettings({ ...settings, autoPrintReceipt: e.target.checked })} className="w-5 h-5 accent-[#2454D6] rounded" />
                      </label>
                    </div>
                  </div>
                )}

                {/* TAB 5: LANGUAGE & PHONETIC TYPING */}
                {activeTab === 'LANGUAGE' && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-[16px] font-semibold">Language &amp; Phonetic Typing</h2>
                      <p className="text-[12px] text-[#5B6474] mt-0.5">Choose store language and test regional phonetic transliteration.</p>
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {languageList.map((lang) => {
                        const isSelected = currentLang === lang.code;
                        return (
                          <button
                            key={lang.code}
                            type="button"
                            onClick={() => selectLanguage(lang.code)}
                            className={`p-3 rounded-[8px] border text-left transition flex items-center justify-between ${
                              isSelected ? 'bg-[#EEF3FF] border-[#2454D6]' : 'bg-white border-[#E5E7EB] hover:bg-[#F7F8FA]'
                            }`}
                          >
                            <div>
                              <div className="text-[15px] font-semibold">{lang.native}</div>
                              <div className="text-[11px] text-[#5B6474]">{lang.label}</div>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-[#2454D6]" />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-semibold">Phonetic typing</div>
                        <div className="text-[12px] text-[#5B6474]">
                          {currentLang === 'en'
                            ? 'Disabled for English (type directly in English).'
                            : `Convert English phonetic words into ${languageList.find((l) => l.code === currentLang)?.native || 'regional script'} on Space.`}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={currentLang === 'en'}
                        checked={currentLang !== 'en' && phoneticEnabled}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setPhoneticEnabled(val);
                          axios.put('/api/settings', { phoneticEnabled: val }).catch(() => {});
                        }}
                        className="w-5 h-5 accent-[#2454D6] rounded disabled:opacity-40"
                      />
                    </div>

                    <div className="pt-4 border-t border-[#E5E7EB] space-y-2">
                      <label className="block text-[12px] font-semibold">Test Typing Box</label>
                      <TransliterateInput
                        value={testTyping}
                        onChange={(e) => setTestTyping(e.target.value)}
                        placeholder={currentLang === 'en' ? 'Type in English...' : 'Type phonetically and press Space...'}
                        className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[14px]"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 6: STAFF PINS & ROLES */}
                {activeTab === 'STAFF' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[16px] font-semibold">Staff PINs &amp; Roles</h2>
                        <p className="text-[12px] text-[#5B6474] mt-0.5">Manage store cashiers, managers, and login PIN status.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddStaff(true)}
                        className="h-[36px] px-3.5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Operator</span>
                      </button>
                    </div>

                    <div className="border border-[#E5E7EB] rounded-[8px] overflow-hidden">
                      <table className="w-full text-[13px] text-left">
                        <thead className="bg-[#F7F8FA] border-b border-[#E5E7EB] text-[12px] font-semibold text-[#5B6474]">
                          <tr>
                            <th className="px-4 py-2.5">Name</th>
                            <th className="px-4 py-2.5">Role</th>
                            <th className="px-4 py-2.5 text-right">PIN Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                          {staffUsers.map((u) => (
                            <tr key={u._id}>
                              <td className="px-4 py-2.5 font-medium">{u.name}</td>
                              <td className="px-4 py-2.5 text-[#5B6474]">{u.role}</td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="inline-flex px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F7B4F] text-[11px] font-semibold">
                                  PIN Set
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* TAB 7: WITHOUT-GST BILLING (UNCHANGED LOGIC) */}
                {activeTab === 'WITHOUT_GST' && (
                  <div className="space-y-4">
                    {!isAdmin ? (
                      <div className="p-6 text-center space-y-2">
                        <Lock className="w-10 h-10 text-[#B45309] mx-auto" />
                        <h3 className="text-[15px] font-semibold">Administrator Access Required</h3>
                        <p className="text-[12px] text-[#5B6474]">Only the Store Owner or Admin can configure Without-GST billing.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-3.5 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-between gap-2">
                          <div>
                            <h2 className="text-[14px] font-semibold text-[#92400E] flex items-center gap-1.5">
                              <Shield className="w-4 h-4" />
                              Without-GST / Secret Key Billing Mode
                            </h2>
                            <p className="text-[12px] text-[#92400E]/80">Configure hotkey and password to toggle Estimate Mode.</p>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-white text-[#92400E] text-[11px] font-semibold">Secret Mode</span>
                        </div>

                        <label className="flex items-center justify-between py-2 border-b border-[#E5E7EB]">
                          <span className="text-[13px] font-semibold">Enable Without-GST Billing Mode</span>
                          <input type="checkbox" checked={Boolean(settings.withoutGstEnabled)} onChange={(e) => setSettings({ ...settings, withoutGstEnabled: e.target.checked })} className="w-5 h-5 accent-[#2454D6]" />
                        </label>

                        {settings.withoutGstEnabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[12px] font-semibold mb-1">Hotkey</label>
                              <select value={settings.withoutGstHotkey || 'F5'} onChange={(e) => setSettings({ ...settings, withoutGstHotkey: e.target.value })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]">
                                <option value="F5">F5</option>
                                <option value="F7">F7</option>
                                <option value="BOTH">F5 or F7</option>
                                <option value="Ctrl+F5">Ctrl + F5</option>
                                <option value="Alt+F5">Alt + F5</option>
                                <option value="F9">F9</option>
                                <option value="Ctrl+B">Ctrl + B</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[12px] font-semibold mb-1">Secret Password</label>
                              <div className="relative">
                                <input type={showWithoutGstPass ? 'text' : 'password'} value={settings.withoutGstPassword || ''} onChange={(e) => setSettings({ ...settings, withoutGstPassword: e.target.value })} className="w-full h-[40px] px-3 pr-9 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                                <button type="button" onClick={() => setShowWithoutGstPass(!showWithoutGstPass)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5B6474]">
                                  {showWithoutGstPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[12px] font-semibold mb-1">Bill Title</label>
                              <input type="text" value={settings.withoutGstBillTitle || 'ESTIMATE / CASH MEMO'} onChange={(e) => setSettings({ ...settings, withoutGstBillTitle: e.target.value })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px]" />
                            </div>
                            <div>
                              <label className="block text-[12px] font-semibold mb-1">Bill Prefix</label>
                              <input type="text" value={settings.withoutGstBillPrefix || 'EST-'} onChange={(e) => setSettings({ ...settings, withoutGstBillPrefix: e.target.value.toUpperCase() })} className="w-full h-[40px] px-3 border border-[#E5E7EB] rounded-[6px] text-[13px] font-mono uppercase" />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Sticky Bottom Save Bar */}
          {showSaveBar && !loading && (
            <div className="sticky bottom-0 px-5 py-3 border-t border-[#E5E7EB] dark:border-[#25324D] bg-white/95 dark:bg-[#131C31]/95 flex items-center justify-end gap-2 rounded-b-[8px]">
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={handleCancelChanges}
                className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={handleSaveSettings}
                className="h-[38px] px-5 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-40 text-white text-[13px] font-semibold"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add Staff Modal */}
      <AppDialog
        isOpen={showAddStaff}
        onClose={() => !savingStaff && setShowAddStaff(false)}
        size="sm"
        title="Add Operator"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddStaff(false)}
              disabled={savingStaff}
              className="h-[38px] px-4 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] text-[13px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-staff-form"
              disabled={savingStaff}
              className="h-[38px] px-4 rounded-[6px] bg-[#2454D6] hover:bg-[#1D44B8] disabled:opacity-50 text-white text-[13px] font-semibold"
            >
              {savingStaff ? 'Saving...' : 'Create Staff'}
            </button>
          </div>
        }
      >
        <form id="add-staff-form" onSubmit={handleAddStaff} className="space-y-3">
          <div>
            <label className="block text-[12px] font-semibold mb-1">Staff Name *</label>
            <input type="text" required value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[13px]" autoFocus />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">Role</label>
            <select value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })} className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[13px]">
              <option value="CASHIER">Cashier (Billing only)</option>
              <option value="MANAGER">Manager (Billing, Day Close, Reports)</option>
              <option value="ADMIN">Admin (Full Control)</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">4-Digit Login PIN *</label>
            <input type="password" maxLength={4} pattern="\d{4}" required value={newStaff.pin} onChange={(e) => setNewStaff({ ...newStaff, pin: e.target.value.replace(/\D/g, '') })} className="w-full h-[38px] px-3 border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] rounded-[6px] text-[14px] font-mono tracking-widest" />
          </div>
        </form>
      </AppDialog>

      {barcodeModalOpen && (
        <BarcodeCheatSheetModal isOpen={barcodeModalOpen} onClose={() => setBarcodeModalOpen(false)} items={allItemsList} />
      )}
    </div>
  );
}
