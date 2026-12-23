import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  Eye,
  FilterX,
  PackageCheck,
  Plus,
  Search,
  Store,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  computeGrnLeadTimeHours,
  computeGrnSummaryMetrics,
  formatDDMMYYYY,
  isDateInRange,
} from '../../lib/erpViews';
import { executeGrnFromSourceTransaction } from '../../lib/firestoreService';
import {
  buildGrnLineDrafts,
  getDeliveryHoursTone,
  getEligibleSourceDocsForGr,
  GrnLineDraft,
  isGrnDashboardRowOpen,
  validateGrnLines,
} from '../../lib/grWorkflow';
import { todayISO } from '../../lib/i18n';
import { convertToBaseQty } from '../../lib/units';
import { seedFullWorkflowDemoData } from '../../lib/workflowDemoSeed';
import {
  HrRecord,
  LocationTransfer,
  PaymentMethod,
  Product,
  Purchase,
  PurchaseItem,
  Shop,
  Supplier,
} from '../../types';
import { CustomDocumentInvoice } from './CustomDocumentInvoice';
import { GoodsReceiptNoteForm } from './GoodsReceiptNoteForm';
import { GoodsReceiptPickerTable } from './GoodsReceiptPickerTable';

export interface GoodsReceiptQueueProps {
  overrideShopData?: {
    shop: Shop;
    products: Product[];
    suppliers: Supplier[];
    purchases: Purchase[];
    locationTransfers?: LocationTransfer[];
    hrRecords?: HrRecord[];
  };
  developerMode?: boolean;
  onActionComplete?: () => Promise<void> | void;
  initialSelectedSourceId?: string;
}

type GrViewMode = 'dashboard' | 'picker' | 'form';

export const GoodsReceiptQueue: React.FC<GoodsReceiptQueueProps> = ({
  overrideShopData,
  developerMode,
  onActionComplete,
  initialSelectedSourceId,
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const effectiveShopData = overrideShopData || activeShopData;
  const isDeveloper = Boolean(developerMode || session?.portal === 'developer');

  const initialSourceDoc = useMemo(() => {
    if (!initialSelectedSourceId || !overrideShopData) return null;
    return overrideShopData.purchases.find((p) => p.id === initialSelectedSourceId) || null;
  }, [initialSelectedSourceId, overrideShopData]);

  const [viewMode, setViewMode] = useState<GrViewMode>(
    initialSourceDoc && isDeveloper ? 'form' : 'dashboard'
  );
  const [selectedSource, setSelectedSource] = useState<Purchase | null>(
    initialSourceDoc && isDeveloper ? initialSourceDoc : null
  );
  const [previewDoc, setPreviewDoc] = useState<Purchase | null>(null);

  // Dashboard filters
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [tabFilter, setTabFilter] = useState<'pending' | 'completed' | 'all'>('all');

  // New Goods Receipt Note form state
  const [lines, setLines] = useState<GrnLineDraft[]>(() =>
    initialSourceDoc && overrideShopData
      ? buildGrnLineDrafts(initialSourceDoc, overrideShopData.products, todayISO())
      : []
  );
  const [supplierServiceRating, setSupplierServiceRating] = useState(0);
  const [challanNo, setChallanNo] = useState('');
  const [warehouseTo, setWarehouseTo] = useState(
    initialSourceDoc?.warehouseTo || overrideShopData?.shop?.warehouses?.[0] || 'Main Store'
  );
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [grNote, setGrNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  const shop = effectiveShopData?.shop;
  const products = effectiveShopData?.products || [];
  const suppliers = effectiveShopData?.suppliers || [];
  const purchases = effectiveShopData?.purchases || [];
  const warehouses = shop?.warehouses?.length ? shop.warehouses : ['Main Store'];

  const eligibleSourceDocs = useMemo(
    () => getEligibleSourceDocsForGr(purchases),
    [purchases]
  );

  const allGrnBaseDocs = useMemo(() => {
    const grnSourceIds = new Set(
      purchases.filter((p) => p.type === 'GRN' && p.sourceDocId).map((p) => p.sourceDocId as string)
    );
    return [...purchases]
      .filter((p) => {
        const isGrn = p.type === 'GRN';
        if (isGrn) return true;
        if (grnSourceIds.has(p.id)) return false;
        const isCompletedPo = p.type === 'PO' && p.status === 'received';
        const isOpenPo =
          p.type === 'PO' && (p.status === 'ordered' || p.status === 'partially_received');
        const isApprovedPrn =
          (p.type === 'PR' || p.type === 'PR_CASH') &&
          (p.status === 'approved' || p.status === 'partially_received');
        return isCompletedPo || isOpenPo || isApprovedPrn;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [purchases]);

  const enrichedDocs = useMemo(() => {
    return allGrnBaseDocs.map((doc) => {
      const sourcePo = doc.sourceDocId
        ? purchases.find((p) => p.id === doc.sourceDocId)
        : undefined;
      const isOpen = isGrnDashboardRowOpen(doc, sourcePo);
      const poDate = doc.type === 'GRN' ? sourcePo?.date || doc.date : doc.date;
      const receiptDate =
        doc.type === 'GRN'
          ? doc.date
          : doc.status === 'received'
          ? doc.updatedAt || doc.date
          : '';
      const leadTimeHours = receiptDate
        ? computeGrnLeadTimeHours(poDate, receiptDate)
        : computeGrnLeadTimeHours(poDate, todayISO());
      const grNo = doc.type === 'GRN' ? doc.referenceNo : doc.linkedGrnRefs?.[0] || '—';
      const poNo = doc.linkedPoRef || (doc.type === 'PO' ? doc.referenceNo : doc.referenceNo);
      const locationName = doc.warehouseTo || warehouses[0];
      return {
        doc,
        isOpen,
        poDate,
        receiptDate,
        leadTimeHours,
        grNo,
        poNo,
        locationName,
      };
    });
  }, [allGrnBaseDocs, purchases, warehouses]);

  const queueRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedDocs.filter((row) => {
      const { doc, isOpen, locationName, grNo, poNo } = row;
      if (tabFilter === 'pending' && !isOpen) return false;
      if (tabFilter === 'completed' && isOpen) return false;
      if (locationFilter !== 'all' && locationName !== locationFilter) return false;
      if (!isDateInRange(row.poDate, fromDate, toDate)) return false;
      if (!q) return true;
      return (
        doc.referenceNo.toLowerCase().includes(q) ||
        grNo.toLowerCase().includes(q) ||
        poNo.toLowerCase().includes(q) ||
        (doc.supplierName || '').toLowerCase().includes(q) ||
        (doc.department || '').toLowerCase().includes(q) ||
        locationName.toLowerCase().includes(q)
      );
    });
  }, [enrichedDocs, tabFilter, locationFilter, fromDate, toDate, search]);

  const kpiMetrics = useMemo(
    () =>
      computeGrnSummaryMetrics(
        queueRows.map((r) => ({
          isOpen: r.isOpen,
          leadTimeHours: r.leadTimeHours,
          supplierName: r.doc.supplierName || '',
        }))
      ),
    [queueRows]
  );

  const counts = useMemo(() => {
    const pending = enrichedDocs.filter((r) => r.isOpen).length;
    const completed = enrichedDocs.filter((r) => !r.isOpen).length;
    return { pending, completed, all: pending + completed };
  }, [enrichedDocs]);

  if (!effectiveShopData || !session || !shop) return null;

  const triggerRefresh = async () => {
    if (onActionComplete) {
      await onActionComplete();
    } else {
      await refreshActiveShop();
    }
  };

  const handleLoadDemoData = async () => {
    setDemoBusy(true);
    setNotice('');
    setErrorNotice('');
    try {
      const res = await seedFullWorkflowDemoData({
        shop,
        existingProducts: products,
        existingSuppliers: suppliers,
        existingPurchases: purchases,
        existingTransfers: effectiveShopData.locationTransfers || [],
        existingHrRecords: effectiveShopData.hrRecords || [],
        actorName: session.actorName,
        actorRole: session.role,
      });

      await triggerRefresh();
      setNotice(
        language === 'bn'
          ? `সম্পূর্ণ ডেমো ডাটা যোগ হয়েছে! (সাপ্লায়ার: +${res.suppliersAdded}, পণ্য: +${res.productsAdded}, PRN/PO/GRN: +${res.purchasesAdded})`
          : `Demo data loaded! (Suppliers: +${res.suppliersAdded}, Items: +${res.productsAdded}, PRN/PO/GRN: +${res.purchasesAdded})`
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to load demo data.');
    } finally {
      setDemoBusy(false);
    }
  };

  const openGrnFormForSource = (doc: Purchase) => {
    if (!isDeveloper) return;
    setLines(buildGrnLineDrafts(doc, products, todayISO()));
    setSupplierServiceRating(0);
    setChallanNo('');
    setWarehouseTo(doc.warehouseTo || warehouses[0]);
    setPaidAmount(0);
    setPaymentMethod('Cash');
    setGrNote('');
    setNotice('');
    setErrorNotice('');
    setSelectedSource(doc);
    setViewMode('form');
  };

  const handleConfirmGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSource || !isDeveloper) return;

    const validation = validateGrnLines(lines);
    if (!validation.valid) {
      setErrorNotice(language === 'bn' ? validation.errorMessageBn : validation.errorMessageEn);
      return;
    }

    const receivingLines = validation.receivingLines;
    const netTotal = receivingLines.reduce(
      (acc, l) => acc + Math.max(0, l.qtyReceived) * l.unitPrice,
      0
    );

    setBusy(true);
    setErrorNotice('');
    setNotice('');
    try {
      const builtItems: PurchaseItem[] = receivingLines.map((l) => {
        const prod = products.find((p) => p.id === l.productId);
        const baseQty = prod
          ? convertToBaseQty(l.qtyReceived, l.uom, prod.baseUnit, prod.unitConversions)
          : l.qtyReceived;
        return {
          productId: l.productId,
          productName: l.itemName,
          productNumber: l.itemNo !== '—' ? l.itemNo : undefined,
          productCode: prod?.code,
          qty: l.qtyReceived,
          orderedQty: l.orderedQty,
          receivedQty: l.qtyReceived,
          rejectedQty: 0,
          unit: l.uom,
          baseQty,
          unitPrice: l.unitPrice,
          total: Number((l.qtyReceived * l.unitPrice).toFixed(2)),
          expiryDate: l.expiryDate.trim(),
          supplierLotNo: l.supplierLotNo.trim() || undefined,
          manufactureDate: l.manufactureDate.trim() || undefined,
          quarantine: l.quarantine || undefined,
          productRating: l.productRating > 0 ? l.productRating : undefined,
        };
      });

      const isPrepaidCash =
        selectedSource.type === 'PR_CASH' || Boolean(selectedSource.cashPrepaid);
      const grnSeq = purchases.filter((p) => p.type === 'GRN').length + 1;
      const grnRef = `GRN ${String(grnSeq).padStart(6, '0')}`;
      const generatedPoRef =
        selectedSource.linkedPoRef ||
        (selectedSource.type === 'PO'
          ? selectedSource.referenceNo
          : `${shop.shopCode}-PO-${String(purchases.length + 1).padStart(4, '0')}`);
      const resolvedPaid = isPrepaidCash ? 0 : Math.max(0, paidAmount);
      const resolvedDue =
        isPrepaidCash || !selectedSource.supplierId
          ? 0
          : Number(Math.max(0, netTotal - resolvedPaid).toFixed(2));

      const created = await executeGrnFromSourceTransaction(
        shop.id,
        selectedSource.id,
        {
          shopId: shop.id,
          referenceNo: grnRef,
          type: 'GRN',
          supplierId: selectedSource.supplierId || '',
          supplierName: selectedSource.supplierName || 'Assigned Supplier',
          items: builtItems,
          subtotal: netTotal,
          discount: 0,
          charges: 0,
          totalAmount: netTotal,
          paidAmount: resolvedPaid,
          dueAmount: resolvedDue,
          paymentMethod: isPrepaidCash ? 'Cash' : paymentMethod,
          status: 'received',
          linkedPoRef: generatedPoRef,
          warehouseFrom: 'Supplier Delivery',
          warehouseTo: warehouseTo || warehouses[0],
          challanNo: challanNo.trim() || undefined,
          department: selectedSource.department || 'Operation',
          cashPrepaid: isPrepaidCash,
          date: todayISO(),
          note: grNote.trim() || `GRN against ${selectedSource.referenceNo}`,
          supplierServiceRating: supplierServiceRating > 0 ? supplierServiceRating : undefined,
          createdAt: new Date().toISOString(),
        },
        session.actorName,
        session.role
      );

      setSelectedSource(null);
      setViewMode('dashboard');
      await triggerRefresh();
      setNotice(
        language === 'bn'
          ? `Goods Receipt (${grnRef}) সংরক্ষণ হয়েছে! স্টক ও Expiry Date আপডেট হয়েছে।`
          : `Goods Receipt (${grnRef}) saved! Stock, ratings, and expiry dates updated.`
      );
      setPreviewDoc(created);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save GRN.');
    } finally {
      setBusy(false);
    }
  };

  // SCREEN 3: NEW GOODS RECEIPT NOTE (matching Screenshots 3 & 4)
  if (viewMode === 'form' && selectedSource && isDeveloper) {
    const supplier = suppliers.find((s) => s.id === selectedSource.supplierId);
    return (
      <GoodsReceiptNoteForm
        sourceDoc={selectedSource}
        supplier={supplier}
        lines={lines}
        supplierServiceRating={supplierServiceRating}
        warehouseTo={warehouseTo}
        challanNo={challanNo}
        paidAmount={paidAmount}
        paymentMethod={paymentMethod}
        grNote={grNote}
        busy={busy}
        errorNotice={errorNotice}
        language={language}
        onChangeLines={setLines}
        onChangeSupplierRating={setSupplierServiceRating}
        onChangeWarehouseTo={setWarehouseTo}
        onChangeChallanNo={setChallanNo}
        onChangePaidAmount={setPaidAmount}
        onChangePaymentMethod={setPaymentMethod}
        onChangeGrNote={setGrNote}
        onBack={() => {
          setErrorNotice('');
          setSelectedSource(null);
          setViewMode('picker');
        }}
        onSubmit={handleConfirmGrn}
      />
    );
  }

  // SCREEN 2: SELECT CONFIRMED PO TABLE (matching Screenshot 2)
  if (viewMode === 'picker' && isDeveloper) {
    return (
      <div className="space-y-4">
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {errorNotice && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900">
            {errorNotice}
          </div>
        )}
        <GoodsReceiptPickerTable
          eligibleDocs={eligibleSourceDocs}
          defaultWarehouse={warehouses[0]}
          language={language}
          demoBusy={demoBusy}
          onSelectDoc={openGrnFormForSource}
          onBack={() => setViewMode('dashboard')}
          onLoadDemo={handleLoadDemoData}
        />
      </div>
    );
  }

  // SCREEN 1: GOODS RECEIPTS GRN DASHBOARD (matching Screenshot 1)
  const hasFilters = Boolean(
    search || fromDate || toDate || locationFilter !== 'all' || tabFilter !== 'all'
  );
  const locationOptions = Array.from(
    new Set([...warehouses, ...enrichedDocs.map((r) => r.locationName).filter(Boolean)])
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
        {/* Dark Navy Banner Header */}
        <div className="bg-[#182235] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0">
              <PackageCheck className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg font-display font-bold text-white leading-tight tracking-tight">
                {language === 'bn' ? 'গুডস রিসিপ্ট (GRN)' : 'Goods Receipts GRN'}
              </h1>
              {!isDeveloper && (
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {language === 'bn'
                    ? 'শপ ওনার ভিউ: শুধুমাত্র স্ট্যাটাস দেখা যাবে (রিসিভ অ্যাকশন ডেভেলপার-এর কাছে)।'
                    : 'Read-only status view · GRN receiving actions are managed by the Developer.'}
                </div>
              )}
            </div>
          </div>

          {queueRows.length === 0 && (
            <button
              type="button"
              onClick={handleLoadDemoData}
              disabled={demoBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-700 hover:bg-slate-600 text-slate-100 border border-slate-600 transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{demoBusy ? 'Loading...' : 'Load Demo POs'}</span>
            </button>
          )}
        </div>

        {/* Filter Toolbar matching Screenshot 1 */}
        <div className="px-4 py-3 border-b border-slate-200/80 flex flex-wrap xl:flex-nowrap items-end gap-2 bg-white">
          {isDeveloper ? (
            <button
              type="button"
              onClick={() => {
                setNotice('');
                setErrorNotice('');
                setViewMode('picker');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold tracking-wide uppercase rounded-md bg-[#235391] hover:bg-[#1B4275] text-white transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>{language === 'bn' ? 'নতুন GR' : 'CREATE NEW GR'}</span>
              <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-white text-[#235391] leading-none">
                {eligibleSourceDocs.length}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-slate-100 border border-slate-200 text-slate-700 whitespace-nowrap shrink-0">
              <PackageCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {language === 'bn' ? 'অপেক্ষমাণ GR' : 'Open Receipts'}:{' '}
                <span className="font-mono-num text-slate-900">{eligibleSourceDocs.length}</span>
              </span>
            </div>
          )}

          <div className="shrink-0">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="w-[126px] px-2 py-1.5 text-[11px] font-mono-num border border-slate-200 rounded-md bg-slate-50/80 text-slate-800 focus:outline-none focus:border-[#235391] focus:bg-white"
            />
          </div>

          <div className="shrink-0">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="w-[126px] px-2 py-1.5 text-[11px] font-mono-num border border-slate-200 rounded-md bg-slate-50/80 text-slate-800 focus:outline-none focus:border-[#235391] focus:bg-white"
            />
          </div>

          <div className="w-[130px] shrink-0">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Location Name
            </label>
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              aria-label="Location name"
              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50/80 text-slate-800 focus:outline-none focus:border-[#235391] focus:bg-white"
            >
              <option value="all">All Locations</option>
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="w-[88px] shrink-0">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Status
            </label>
            <select
              value={tabFilter}
              onChange={(e) => setTabFilter(e.target.value as 'pending' | 'completed' | 'all')}
              aria-label="Status filter"
              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50/80 text-slate-800 focus:outline-none focus:border-[#235391] focus:bg-white"
            >
              <option value="all">All</option>
              <option value="pending">Open ({counts.pending})</option>
              <option value="completed">Closed ({counts.completed})</option>
            </select>
          </div>

          <div className="flex-1 min-w-[115px]">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Search
            </label>
            <div className="flex items-center gap-1.5 bg-slate-50/80 border border-slate-200 rounded-md px-2 py-1.5 focus-within:border-[#235391] focus-within:bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                aria-label="Search goods receipts"
                className="w-full min-w-0 text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pb-0.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-full bg-[#388E3C] text-white font-mono-num whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{queueRows.length} results</span>
            </span>
            <button
              type="button"
              disabled={!hasFilters}
              onClick={() => {
                setSearch('');
                setFromDate('');
                setToDate('');
                setLocationFilter('all');
                setTabFilter('all');
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                hasFilters
                  ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
              }`}
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'মুছুন' : 'Clear'}</span>
            </button>
          </div>
        </div>

        {/* 5 KPI Summary Cards matching Screenshot 1 */}
        <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 bg-slate-50/40">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                {language === 'bn' ? 'মোট রিসিপ্ট' : 'Total Receipts'}
              </div>
              <div className="text-xl font-display font-bold font-mono-num text-slate-900 leading-tight">
                {kpiMetrics.total}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center gap-3">
            <span className="w-5 h-5 rounded-full bg-emerald-600 ring-2 ring-emerald-200 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                {language === 'bn' ? 'খোলা' : 'Open'}
              </div>
              <div className="text-xl font-display font-bold font-mono-num text-emerald-900 leading-tight">
                {kpiMetrics.open}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center gap-3">
            <span className="w-5 h-5 rounded-full bg-rose-700 ring-2 ring-rose-200 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                {language === 'bn' ? 'বন্ধ' : 'Closed'}
              </div>
              <div className="text-xl font-display font-bold font-mono-num text-rose-900 leading-tight">
                {kpiMetrics.closed}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 truncate">
                {language === 'bn' ? 'গড় সময়' : 'Avg Lead Time'}
              </div>
              <div className="flex items-baseline gap-1 leading-tight">
                <span className="text-xl font-display font-bold font-mono-num text-slate-900">
                  {kpiMetrics.avgLeadHours}
                </span>
                <span className="text-[11px] text-slate-500">hours</span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono-num leading-none mt-0.5">
                {kpiMetrics.avgLeadDays} days
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center gap-3 col-span-2 sm:col-span-1">
            <div className="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center text-amber-800 shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                {language === 'bn' ? 'সরবরাহকারী' : 'Suppliers'}
              </div>
              <div className="text-xl font-display font-bold font-mono-num text-slate-900 leading-tight">
                {kpiMetrics.uniqueSuppliers}
              </div>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorNotice && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900">
          {errorNotice}
        </div>
      )}

      {/* 11-Column Goods Receipts GRN Table matching Screenshot 1 */}
      <div className="erp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-2.5 py-2.5 font-semibold w-8 text-center">#</th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px]">
                  Supplier Name
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  GR No.
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  PO No
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  PO Date
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  Receipt Date
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  Delivery Time (Hrs)
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  Department Name
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  Location Name
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  Status
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center uppercase tracking-wider text-[10px] whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queueRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-3">
                      <span>
                        {language === 'bn'
                          ? 'কোনো GRN রেকর্ড পাওয়া যায়নি।'
                          : 'No goods receipts match the current filters.'}
                      </span>
                      <button
                        type="button"
                        onClick={handleLoadDemoData}
                        disabled={demoBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>
                          {demoBusy ? 'Loading Demo POs...' : 'Load Demo POs to Test GRN'}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                queueRows.map((row, idx) => {
                  const {
                    doc,
                    isOpen,
                    poDate,
                    receiptDate,
                    leadTimeHours,
                    grNo,
                    poNo,
                    locationName,
                  } = row;
                  const tone = getDeliveryHoursTone(leadTimeHours);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-500">
                        {idx + 1}
                      </td>
                      <td
                        className="px-2.5 py-2.5 text-center font-medium text-slate-900 max-w-[180px] truncate"
                        title={doc.supplierName || 'Assigned Supplier'}
                      >
                        {doc.supplierName || 'Assigned Supplier'}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                        {grNo}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-700 whitespace-nowrap">
                        {poNo}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-600 whitespace-nowrap">
                        {formatDDMMYYYY(poDate)}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-600 whitespace-nowrap">
                        {receiptDate ? formatDDMMYYYY(receiptDate) : '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono-num text-[11px] font-medium ${
                            tone === 'delayed'
                              ? 'bg-sky-50 border-sky-200 text-slate-800'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              tone === 'instant'
                                ? 'bg-slate-500'
                                : tone === 'delayed'
                                ? 'bg-sky-600'
                                : 'bg-emerald-600'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{leadTimeHours}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-center text-slate-600 whitespace-nowrap">
                        {doc.department || 'Operation'}
                      </td>
                      <td className="px-2.5 py-2.5 text-center text-slate-600 whitespace-nowrap">
                        {locationName}
                      </td>
                      <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-medium ${
                            isOpen
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isOpen ? 'Open' : 'Closed'}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          aria-label={`View receipt ${grNo !== '—' ? grNo : poNo}`}
                          title={language === 'bn' ? 'প্রিভিউ / ইনভয়েস' : 'View Receipt Details'}
                          className="inline-flex items-center justify-center w-8 h-7 rounded-md bg-[#1D6FA5] hover:bg-[#165A86] text-white transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewDoc && (
        <CustomDocumentInvoice
          doc={previewDoc}
          shop={shop}
          initialLang={language}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};
