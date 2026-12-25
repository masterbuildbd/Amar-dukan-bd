import React, { useMemo, useState } from 'react';
import {
  Camera,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileUp,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { sendSmsViaGateway } from '../../lib/api';
import {
  compressImageFileToDataUrl,
  exportRowsToExcel,
  readDocumentFileToDataUrl,
} from '../../lib/exportUtils';
import {
  deleteShopSubdoc,
  logShopActivity,
  makeId,
  updateShopFields,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { useBackLayer } from '../../lib/usePortalHistory';
import { Customer, PaymentMethod, PaymentRecord, SmsLog } from '../../types';

export const CustomersAndSms: React.FC<{ initialSubTab?: 'customers' | 'sms' }> = ({
  initialSubTab = 'customers',
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const [subTab, setSubTab] = useState<'customers' | 'sms'>(initialSubTab);
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Customer Add/Edit Modal
  const [showCustModal, setShowCustModal] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [custForm, setCustForm] = useState({
    id: '',
    name: '',
    mobile: '',
    whatsapp: '',
    villageAddress: '',
    address: '',
    nidNumber: '',
    nidCopyUrl: '',
    profileImageUrl: '',
    openingBalance: 0,
    customFields: {} as Record<string, string>,
  });

  // NID Copy Viewer Modal
  const [previewNidCustomer, setPreviewNidCustomer] = useState<Customer | null>(null);

  // Due Collection Modal
  const [collectCust, setCollectCust] = useState<Customer | null>(null);
  useBackLayer(showCustModal, () => setShowCustModal(false));
  useBackLayer(Boolean(previewNidCustomer), () => setPreviewNidCustomer(null));
  useBackLayer(Boolean(collectCust), () => setCollectCust(null));
  const [collectAmount, setCollectAmount] = useState(0);
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('Cash');
  const [collectRef, setCollectRef] = useState('');

  // SMS Composer
  const [smsTargetId, setSmsTargetId] = useState('');
  const [smsLang, setSmsLang] = useState<'en' | 'bn'>('bn');
  const [smsTemplate, setSmsTemplate] = useState('Polite Balance Reminder');
  const [smsMessage, setSmsMessage] = useState('');
  const [smsScheduleDate, setSmsScheduleDate] = useState('');

  const shop = activeShopData?.shop;
  const customers = activeShopData?.customers || [];
  const payments = activeShopData?.payments || [];
  const smsLogs = activeShopData?.smsLogs || [];

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (dueOnly && c.currentDue <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        (c.whatsapp || '').toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        (c.villageAddress || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.nidNumber || '').toLowerCase().includes(q)
      );
    });
  }, [customers, dueOnly, search]);

  const totalCustomerDue = useMemo(
    () => customers.reduce((acc, c) => acc + Math.max(0, c.currentDue), 0),
    [customers]
  );

  if (!activeShopData || !session || !shop) return null;

  const openAddCustomer = () => {
    setUploadError('');
    setCustForm({
      id: '',
      name: '',
      mobile: '',
      whatsapp: '',
      villageAddress: '',
      address: '',
      nidNumber: '',
      nidCopyUrl: '',
      profileImageUrl: '',
      openingBalance: 0,
      customFields: {},
    });
    setShowCustModal(true);
  };

  const openEditCustomer = (c: Customer) => {
    setUploadError('');
    setCustForm({
      id: c.id,
      name: c.name,
      mobile: c.mobile,
      whatsapp: c.whatsapp || '',
      villageAddress: c.villageAddress || '',
      address: c.address || '',
      nidNumber: c.nidNumber || '',
      nidCopyUrl: c.nidCopyUrl || '',
      profileImageUrl: c.profileImageUrl || '',
      openingBalance: c.openingBalance || 0,
      customFields: { ...(c.customFields || {}) },
    });
    setShowCustModal(true);
  };

  const handleProfileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 360, 0.78);
      setCustForm((prev) => ({ ...prev, profileImageUrl: dataUrl }));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    }
  };

  const handleNidCopyUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const dataUrl = await readDocumentFileToDataUrl(file, 1500000);
      setCustForm((prev) => ({ ...prev, nidCopyUrl: dataUrl }));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload NID copy.');
    }
  };

  const buildTemplateMessage = (cust: Customer | undefined, lang: 'en' | 'bn', tpl: string) => {
    const due = cust ? Math.max(0, cust.currentDue) : 0;
    const dueFormatted = due.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-IN');
    const name = cust ? cust.name : lang === 'bn' ? 'সম্মানিত গ্রাহক' : 'Valued Customer';
    const contact = shop.mobile ? ` (${shop.mobile})` : '';
    const dateStr = formatBDDate(todayISO(), lang);

    if (lang === 'bn') {
      if (tpl === 'Urgent Reminder') {
        return `আসসালামু আলাইকুম, প্রিয় ${name}।\n${shop.name}-এ আপনার বকেয়া হিসাব ৳${dueFormatted} টাকা (${dateStr} পর্যন্ত)। অনুরোধ করছি দ্রুত বকেয়া পরিশোধ করে আমাদের সহায়তা করুন।\nযেকোনো প্রয়োজনে যোগাযোগ: ${shop.name}${contact}\nধন্যবাদ ও শুভকামনা।`;
      }
      if (tpl === 'Month-End Closing') {
        return `আসসালামু আলাইকুম, প্রিয় ${name}।\nমাসিক হিসাব ক্লোজিং উপলক্ষে জানানো যাচ্ছে যে, ${shop.name}-এ আপনার বর্তমান বকেয়া ৳${dueFormatted} টাকা। অনুগ্রহ করে সুবিধাজনক সময়ে পরিশোধ করে আমাদের সাথে থাকুন।\nবিনীত, ${shop.name}${contact}`;
      }
      return `আসসালামু আলাইকুম, প্রিয় ${name}।\nআমাদের প্রতিষ্ঠান ${shop.name}-এ আপনার প্রতি আন্তরিক কৃতজ্ঞতা। আপনার বর্তমান বকেয়া হিসাব ৳${dueFormatted} টাকা। অনুগ্রহ করে আপনার সুবিধাজনক সময়ে বকেয়াটি পরিশোধ করুন।\nধন্যবাদান্তে, ${shop.name}${contact}`;
    }

    if (tpl === 'Urgent Reminder') {
      return `Assalamu Alaikum ${name},\nYour overdue balance at ${shop.name} is ৳${dueFormatted} as of ${dateStr}. We kindly request you to settle it at your earliest convenience.\nFor any query, call: ${shop.name}${contact}\nThank you!`;
    }
    if (tpl === 'Month-End Closing') {
      return `Assalamu Alaikum ${name},\nFor our monthly account closing, your current outstanding balance at ${shop.name} is ৳${dueFormatted}. We appreciate your timely payment and continued trust.\nWarm regards, ${shop.name}${contact}`;
    }
    return `Assalamu Alaikum ${name},\nThank you for shopping with ${shop.name}. This is a gentle reminder that your current due balance is ৳${dueFormatted}. Please clear it at your convenience.\nWarm regards, ${shop.name}${contact}`;
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim() || !custForm.mobile.trim()) return;
    setBusy(true);
    try {
      const existing = customers.find((c) => c.id === custForm.id);
      const id = custForm.id || makeId('cust');
      const code = existing?.customerCode || `CUST-${String(customers.length + 1).padStart(3, '0')}`;
      const cleanVillage = custForm.villageAddress.trim();
      const cleanAddress = custForm.address.trim() || cleanVillage;

      const record: Customer = {
        id,
        shopId: shop.id,
        customerCode: code,
        name: custForm.name.trim(),
        mobile: custForm.mobile.trim(),
        whatsapp: custForm.whatsapp.trim() || custForm.mobile.trim(),
        address: cleanAddress,
        ...(cleanVillage ? { villageAddress: cleanVillage } : {}),
        ...(custForm.nidNumber.trim() ? { nidNumber: custForm.nidNumber.trim() } : {}),
        ...(custForm.nidCopyUrl ? { nidCopyUrl: custForm.nidCopyUrl } : {}),
        ...(custForm.profileImageUrl ? { profileImageUrl: custForm.profileImageUrl } : {}),
        openingBalance: Number(custForm.openingBalance) || 0,
        totalPurchase: existing?.totalPurchase || 0,
        totalPaid: existing?.totalPaid || 0,
        previousDue: existing?.previousDue ?? (Number(custForm.openingBalance) || 0),
        currentDue: existing ? existing.currentDue : Number(custForm.openingBalance) || 0,
        customFields: custForm.customFields,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'customers', record);
      await refreshActiveShop();
      setShowCustModal(false);
      setNotice(`Saved customer "${record.name}" (${record.customerCode}).`);
    } finally {
      setBusy(false);
    }
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectCust || collectAmount <= 0) return;
    setBusy(true);
    try {
      const nextDue = Number((collectCust.currentDue - collectAmount).toFixed(2));
      await upsertShopSubdoc(shop.id, 'customers', {
        ...collectCust,
        previousDue: collectCust.currentDue,
        currentDue: nextDue,
        totalPaid: Number((collectCust.totalPaid + collectAmount).toFixed(2)),
      });
      const pay: PaymentRecord = {
        id: makeId('pay'),
        shopId: shop.id,
        ledgerType: 'customer_collection',
        partyId: collectCust.id,
        partyName: collectCust.name,
        amount: collectAmount,
        method: collectMethod,
        reference: collectRef || `DUE-${todayISO()}`,
        note: 'Customer due collection',
        date: todayISO(),
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'payments', pay);
      await logShopActivity(
        shop.id,
        'DUE_COLLECTED',
        'Customers',
        session.actorName,
        session.role,
        `Collected ৳${collectAmount} from ${collectCust.name} via ${collectMethod}`
      );
      await refreshActiveShop();
      setCollectCust(null);
      setCollectAmount(0);
      setNotice(`Collected ${formatBDT(collectAmount, language)} from ${collectCust.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === smsTargetId);
    if (!cust || !smsMessage.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      let status: SmsLog['status'] = 'scheduled';
      let sentAt = new Date().toISOString();

      if (!smsScheduleDate) {
        const res = await sendSmsViaGateway(cust.mobile, smsMessage.trim());
        status = res.status === 'sent' ? 'sent' : 'logged_sandbox';
        sentAt = res.sentAt;
        if (res.note) setNotice(res.note);
      } else {
        setNotice(`Scheduled SMS reminder for ${cust.name} on ${formatBDDate(smsScheduleDate, language)}.`);
      }

      const log: SmsLog = {
        id: makeId('sms'),
        shopId: shop.id,
        customerId: cust.id,
        customerName: cust.name,
        mobile: cust.mobile,
        message: smsMessage.trim(),
        language: smsLang,
        templateName: smsTemplate,
        scheduleDate: smsScheduleDate || undefined,
        status,
        sentAt,
      };
      await upsertShopSubdoc(shop.id, 'smsLogs', log);
      await refreshActiveShop();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'SMS send failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDueReminders = async () => {
    const dueCustomers = customers.filter((c) => c.currentDue > 0);
    if (dueCustomers.length === 0) return;
    setBusy(true);
    try {
      for (const c of dueCustomers) {
        const msg = buildTemplateMessage(c, smsLang, smsTemplate);
        const res = await sendSmsViaGateway(c.mobile, msg);
        await upsertShopSubdoc(shop.id, 'smsLogs', {
          id: makeId('sms'),
          shopId: shop.id,
          customerId: c.id,
          customerName: c.name,
          mobile: c.mobile,
          message: msg,
          language: smsLang,
          templateName: smsTemplate,
          status: res.status === 'sent' ? 'sent' : 'logged_sandbox',
          sentAt: res.sentAt,
        });
      }
      await refreshActiveShop();
      setNotice(`Dispatched due reminder SMS to ${dueCustomers.length} customer(s).`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="erp-segmented">
          <button
            type="button"
            onClick={() => setSubTab('customers')}
            className={`erp-segment-btn ${subTab === 'customers' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            Customers & Due ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sms')}
            className={`erp-segment-btn ${subTab === 'sms' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            SMS Due Reminders ({smsLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-amber-700 font-mono-num">
            Total Customer Due: {formatBDT(totalCustomerDue, language)}
          </span>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                customers.map((c) => ({
                  Code: c.customerCode,
                  Name: c.name,
                  Mobile: c.mobile,
                  VillageAddress: c.villageAddress || c.address || '',
                  NID: c.nidNumber || '',
                  TotalPurchase: c.totalPurchase,
                  TotalPaid: c.totalPaid,
                  CurrentDue: c.currentDue,
                })),
                'CustomerDue',
                `${shop.shopCode}-customers-${todayISO()}`
              )
            }
            className="erp-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Due Report</span>
          </button>
          <button type="button" onClick={openAddCustomer} className="erp-btn-primary">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}

      {subTab === 'customers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-600/15 transition-colors">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, village, NID, ID..."
                className="w-full text-sm bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 px-3 py-2 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
              <input
                type="checkbox"
                checked={dueOnly}
                onChange={(e) => setDueOnly(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Due Customers Only</span>
            </label>
          </div>

          {/* Mobile Responsive Customer Cards */}
          <div className="md:hidden space-y-3">
            {filteredCustomers.length === 0 ? (
              <div className="erp-card p-8 text-center text-sm text-slate-500">
                No matching customers found.
              </div>
            ) : (
              filteredCustomers.map((c) => (
                <div key={c.id} className="erp-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {c.profileImageUrl ? (
                        <img
                          src={c.profileImageUrl}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">{c.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {c.customerCode} · {c.mobile}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-500">Due</div>
                      <div className="font-mono-num text-sm font-bold text-amber-700">
                        {formatBDT(c.currentDue, language)}
                      </div>
                    </div>
                  </div>

                  {(c.villageAddress || c.address || c.nidNumber || c.nidCopyUrl) && (
                    <div className="text-xs text-slate-600 space-y-1 bg-slate-50 rounded-lg p-2.5">
                      {(c.villageAddress || c.address) && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{c.villageAddress || c.address}</span>
                        </div>
                      )}
                      {(c.nidNumber || c.nidCopyUrl) && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-mono text-[11px]">
                            <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>NID: {c.nidNumber || 'Attached'}</span>
                          </span>
                          {c.nidCopyUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewNidCustomer(c)}
                              className="text-[11px] font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View NID</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCollectCust(c);
                        setCollectAmount(Math.max(0, c.currentDue));
                      }}
                      className="erp-btn-primary py-1.5 px-3 text-xs flex-1"
                    >
                      Collect Due
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCustomer(c)}
                      className="erp-btn-secondary py-1.5 px-2.5 text-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSmsTargetId(c.id);
                        setSmsMessage(buildTemplateMessage(c, smsLang, smsTemplate));
                        setSubTab('sms');
                      }}
                      className="erp-btn-secondary py-1.5 px-2.5 text-xs"
                    >
                      SMS
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">ID</th>
                    <th className="erp-th">Customer & Village</th>
                    <th className="erp-th">Phone / NID</th>
                    <th className="erp-th text-right">Total Purchase</th>
                    <th className="erp-th text-right">Total Paid</th>
                    <th className="erp-th text-right">Current Due</th>
                    <th className="erp-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                        No matching customers found.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-mono-num text-slate-600">{c.customerCode}</td>
                        <td className="erp-td">
                          <div className="flex items-center gap-2.5">
                            {c.profileImageUrl ? (
                              <img
                                src={c.profileImageUrl}
                                alt={c.name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                                <User className="w-4 h-4" />
                              </div>
                            )}
                            <div>
                              <div className="font-semibold text-slate-900">{c.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {c.villageAddress || c.address || '—'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="erp-td">
                          <div className="font-mono-num text-slate-700">{c.mobile}</div>
                          {(c.nidNumber || c.nidCopyUrl) && (
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              {c.nidNumber && <span className="font-mono">NID: {c.nidNumber}</span>}
                              {c.nidCopyUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewNidCustomer(c)}
                                  className="text-emerald-700 font-medium hover:underline inline-flex items-center gap-0.5"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>NID Copy</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="erp-td text-right font-mono-num text-slate-800">
                          {formatBDT(c.totalPurchase, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num text-emerald-700">
                          {formatBDT(c.totalPaid, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num font-semibold text-amber-700">
                          {formatBDT(c.currentDue, language)}
                        </td>
                        <td className="erp-td">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCollectCust(c);
                                setCollectAmount(Math.max(0, c.currentDue));
                              }}
                              className="erp-btn-primary py-1 px-2.5 text-[11px]"
                            >
                              Collect Due
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCustomer(c)}
                              className="p-1.5 text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50"
                              title="Edit Customer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSmsTargetId(c.id);
                                setSmsMessage(buildTemplateMessage(c, smsLang, smsTemplate));
                                setSubTab('sms');
                              }}
                              className="erp-btn-secondary py-1 px-2.5 text-[11px]"
                            >
                              SMS
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteShopSubdoc(shop.id, 'customers', c.id);
                                await refreshActiveShop();
                              }}
                              className="p-1.5 text-rose-600 border border-slate-200 rounded-md hover:bg-rose-50"
                              title="Delete Customer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="erp-card overflow-hidden">
            <div className="erp-card-header">
              <h3 className="text-sm font-semibold text-slate-900">Due Collection History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Date</th>
                    <th className="erp-th">Customer</th>
                    <th className="erp-th">Method</th>
                    <th className="erp-th">Reference</th>
                    <th className="erp-th text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments
                    .filter((p) => p.ledgerType === 'customer_collection')
                    .slice(0, 20)
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-mono-num text-slate-600">{formatBDDate(p.date, language)}</td>
                        <td className="erp-td font-medium text-slate-900">{p.partyName}</td>
                        <td className="erp-td text-slate-700">{p.method}</td>
                        <td className="erp-td font-mono-num text-slate-500">{p.reference}</td>
                        <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                          {formatBDT(p.amount, language)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SMS REMINDER SYSTEM */}
      {subTab === 'sms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSendSms} className="lg:col-span-5 erp-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-semibold text-slate-900">Send Due Reminder SMS</h3>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shop.smsAutoSchedule}
                  onChange={async (e) => {
                    await updateShopFields(shop.id, { smsAutoSchedule: e.target.checked });
                    await refreshActiveShop();
                  }}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Auto Monthly Schedule</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
              <select
                value={smsTargetId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setSmsTargetId(cid);
                  const cust = customers.find((c) => c.id === cid);
                  setSmsMessage(buildTemplateMessage(cust, smsLang, smsTemplate));
                }}
                className="erp-select"
                required
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.mobile}) · Due ৳{c.currentDue}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Language</label>
                <select
                  value={smsLang}
                  onChange={(e) => {
                    const nl = e.target.value as 'en' | 'bn';
                    setSmsLang(nl);
                    const cust = customers.find((c) => c.id === smsTargetId);
                    setSmsMessage(buildTemplateMessage(cust, nl, smsTemplate));
                  }}
                  className="erp-select"
                >
                  <option value="en">English SMS</option>
                  <option value="bn">বাংলা SMS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Template</label>
                <select
                  value={smsTemplate}
                  onChange={(e) => {
                    const nt = e.target.value;
                    setSmsTemplate(nt);
                    const cust = customers.find((c) => c.id === smsTargetId);
                    setSmsMessage(buildTemplateMessage(cust, smsLang, nt));
                  }}
                  className="erp-select"
                >
                  <option value="Polite Balance Reminder">Polite Balance Reminder</option>
                  <option value="Month-End Closing">Month-End Closing</option>
                  <option value="Urgent Reminder">Urgent Reminder</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">Automatic Message</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cust = customers.find((c) => c.id === smsTargetId);
                      setSmsMessage(buildTemplateMessage(cust, smsLang, smsTemplate));
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Auto-Fill
                  </button>
                  <span className="text-[10px] font-mono text-slate-400">
                    {smsMessage.length} chars
                  </span>
                </div>
              </div>
              <textarea
                rows={5}
                value={smsMessage || buildTemplateMessage(customers.find((c) => c.id === smsTargetId), smsLang, smsTemplate)}
                onChange={(e) => setSmsMessage(e.target.value)}
                placeholder="Type or customize SMS..."
                className="erp-input leading-relaxed"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Schedule Date (optional — leave blank to send immediately)
              </label>
              <input
                type="date"
                value={smsScheduleDate}
                onChange={(e) => setSmsScheduleDate(e.target.value)}
                className="erp-input"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" disabled={busy} className="erp-btn-primary flex-1 py-2.5">
                <Send className="w-3.5 h-3.5" />
                <span>{smsScheduleDate ? 'Schedule SMS' : 'Send SMS'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleBulkDueReminders}
                className="erp-btn-dark py-2.5"
              >
                Remind All Due
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 erp-card overflow-hidden">
            <div className="erp-card-header">
              <h3 className="text-sm font-semibold text-slate-900">SMS History & Scheduled Queue</h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {smsLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No SMS reminders sent yet.</div>
              ) : (
                [...smsLogs]
                  .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''))
                  .map((s) => (
                    <div key={s.id} className="p-4 space-y-1 hover:bg-slate-50/60 transition-colors">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">
                          {s.customerName} ({s.mobile})
                        </span>
                        <span className="font-mono-num text-slate-500">
                          {s.status} · {formatBDDate(s.sentAt, language)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{s.message}</p>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT CUSTOMER MODAL */}
      {showCustModal && (
        <div className="erp-modal-overlay">
          <form onSubmit={handleSaveCustomer} className="erp-modal-panel max-w-xl space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {custForm.id ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCustModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {uploadError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {uploadError}
              </div>
            )}

            {/* Custom Profile Picture Upload (Optional) */}
            <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
              {custForm.profileImageUrl ? (
                <img
                  src={custForm.profileImageUrl}
                  alt="Customer profile"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-xs shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                  <User className="w-7 h-7" />
                </div>
              )}
              <div className="flex-1 min-w-[180px] space-y-1.5">
                <div className="text-xs font-medium text-slate-800">
                  Profile Picture <span className="text-slate-400 font-normal">(Optional)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{custForm.profileImageUrl ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProfileUpload}
                      className="hidden"
                    />
                  </label>
                  {custForm.profileImageUrl && (
                    <button
                      type="button"
                      onClick={() => setCustForm((prev) => ({ ...prev, profileImageUrl: '' }))}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter customer full name"
                  value={custForm.name}
                  onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  placeholder="017XXXXXXXX"
                  value={custForm.mobile}
                  onChange={(e) => setCustForm({ ...custForm, mobile: e.target.value })}
                  className="erp-input font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Village Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Village / Ward / Union"
                  value={custForm.villageAddress}
                  onChange={(e) => setCustForm({ ...custForm, villageAddress: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NID Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="National ID number"
                  value={custForm.nidNumber}
                  onChange={(e) => setCustForm({ ...custForm, nidNumber: e.target.value })}
                  className="erp-input font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Same as phone if blank"
                  value={custForm.whatsapp}
                  onChange={(e) => setCustForm({ ...custForm, whatsapp: e.target.value })}
                  className="erp-input font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Opening Due Balance (৳) <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={custForm.openingBalance}
                  onChange={(e) => setCustForm({ ...custForm, openingBalance: Number(e.target.value) })}
                  className="erp-input font-mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full / Shop Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="House / Bazaar / District"
                  value={custForm.address}
                  onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
                  className="erp-input"
                />
              </div>
            </div>

            {/* NID Copy Upload (Optional) */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-800">
                  NID Copy Upload <span className="text-slate-400 font-normal">(Optional · Image or PDF)</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer">
                    <FileUp className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{custForm.nidCopyUrl ? 'Replace NID Copy' : 'Upload NID Copy'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleNidCopyUpload}
                      className="hidden"
                    />
                  </label>
                  {custForm.nidCopyUrl && (
                    <button
                      type="button"
                      onClick={() => setCustForm((prev) => ({ ...prev, nidCopyUrl: '' }))}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              {custForm.nidCopyUrl && (
                <div className="pt-1">
                  {custForm.nidCopyUrl.startsWith('data:application/pdf') ? (
                    <div className="text-xs text-emerald-700 font-medium bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      PDF NID document attached and ready to save.
                    </div>
                  ) : (
                    <img
                      src={custForm.nidCopyUrl}
                      alt="NID Copy Preview"
                      referrerPolicy="no-referrer"
                      className="max-h-32 rounded-lg border border-slate-200 object-contain bg-white"
                    />
                  )}
                </div>
              )}
            </div>

            {(shop.customCustomerFields || []).map((field) => (
              <div key={field}>
                <label className="block text-xs font-medium text-slate-700 mb-1">{field}</label>
                <input
                  type="text"
                  value={custForm.customFields[field] || ''}
                  onChange={(e) =>
                    setCustForm({
                      ...custForm,
                      customFields: { ...custForm.customFields, [field]: e.target.value },
                    })
                  }
                  className="erp-input"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowCustModal(false)} className="erp-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                {busy ? 'Saving...' : 'Save Customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* NID COPY PREVIEW MODAL */}
      {previewNidCustomer && (
        <div className="erp-modal-overlay">
          <div className="erp-modal-panel max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  NID Document · {previewNidCustomer.name}
                </h3>
                {previewNidCustomer.nidNumber && (
                  <div className="text-xs font-mono text-slate-500">
                    NID: {previewNidCustomer.nidNumber}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewNidCustomer(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewNidCustomer.nidCopyUrl?.startsWith('data:application/pdf') ? (
              <div className="space-y-3">
                <iframe
                  src={previewNidCustomer.nidCopyUrl}
                  title="NID PDF Preview"
                  className="w-full h-96 border border-slate-200 rounded-lg"
                />
              </div>
            ) : (
              <img
                src={previewNidCustomer.nidCopyUrl}
                alt={`NID Copy of ${previewNidCustomer.name}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain rounded-lg border border-slate-200 bg-slate-50"
              />
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewNidCustomer(null)}
                className="erp-btn-dark"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COLLECT DUE MODAL */}
      {collectCust && (
        <div className="erp-modal-overlay">
          <form onSubmit={handleCollectDue} className="erp-modal-panel max-w-md space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Collect Customer Due · {collectCust.name}
            </h3>
            <div className="text-xs text-slate-500">
              Current Outstanding:{' '}
              <span className="font-mono-num font-semibold text-amber-700">
                {formatBDT(collectCust.currentDue, language)}
              </span>
            </div>
            <input
              type="number"
              min={1}
              step="any"
              value={collectAmount}
              onChange={(e) => setCollectAmount(Number(e.target.value))}
              className="erp-input font-mono-num"
              required
            />
            <select
              value={collectMethod}
              onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)}
              className="erp-select"
            >
              <option value="Cash">Cash</option>
              <option value="bKash">bKash</option>
              <option value="Nagad">Nagad</option>
              <option value="Rocket">Rocket</option>
              <option value="Upay">Upay</option>
              <option value="Bank">Bank Transfer</option>
            </select>
            <input
              type="text"
              placeholder="Reference / TrxID"
              value={collectRef}
              onChange={(e) => setCollectRef(e.target.value)}
              className="erp-input"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setCollectCust(null)} className="erp-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                Confirm Collection
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
