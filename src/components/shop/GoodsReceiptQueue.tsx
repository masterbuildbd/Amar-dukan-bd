import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  FilterX,
  Info,
  PackageCheck,
  Plus,
  Search,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  computeGrnLeadTimeHours,
  computeGrnSummaryMetrics,
  formatDDMMYYYY as formatDDMMYYYYShared,
  isDateInRange,
} from '../../lib/erpViews';
import { executeGrnFromSourceTransaction } from '../../lib/firestoreService';
import { formatBDT, todayISO } from '../../lib/i18n';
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

function formatDDMMYYYY(isoDate: string): string {
  return formatDDMMYYYYShared(isoDate);
}

interface GrnLineState {
  productId: string;
  itemNo: string;
  itemName: string;
  itemNameBn: string;
  brandName: string;
  packingSize: string;
  uom: string;
  orderedQty: number;
  alreadyReceivedQty: number;
  remainingQty: number;
  qtyReceivedText: string;
  qtyReceived: number;
  unitPrice: number;
  expiryDate: string;
  supplierLotNo: string;
  manufactureDate: string;
  quarantine: boolean;
  productRating: number;
}

const StarRating: React.FC<{
  value: number;
  onChange: (next: number) => void;
  size?: 'sm' | 'md';
}> = ({ value, onChange, size = 'sm' }) => {
  const cls = size === 'md' ? 'w-5 h-5' : 'w-3.5 h-3.5';
  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(value === star ? 0 : star)}
          className="p-0.5 hover:scale-110 transition-transform"
          aria-label={`Rate ${star} stars`}
        >
          <Star
            className={`${cls} ${
              star <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
            }`}
          />
        </button>
      ))}
    </div>
  );
};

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

export const GoodsReceiptQueue: React.FC<GoodsReceiptQueueProps> = ({
  overrideShopData,
  developerMode,
  onActionComplete,
  initialSelectedSourceId,
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const effectiveShopData = overrideShopData || activeShopData;
  const isDeveloper = Boolean(developerMode || session?.portal === 'developer');

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [tabFilter, setTabFilter] = useState<'pending' | 'completed' | 'all'>('all');
  const [selectedSource, setSelectedSource] = useState<Purchase | null>(() => {
    if (!initialSelectedSourceId || !overrideShopData) return null;
    return overrideShopData.purchases.find((p) => p.id === initialSelectedSourceId) || null;
  });
  const [previewDoc, setPreviewDoc] = useState<Purchase | null>(null);

  // New Goods Receipt Note state
  const [lines, setLines] = useState<GrnLineState[]>([]);
  const [supplierServiceRating, setSupplierServiceRating] = useState(0);
  const [challanNo, setChallanNo] = useState('');
  const [warehouseTo, setWarehouseTo] = useState('Main Store');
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

  const allGrnBaseDocs = useMemo(() => {
    return [...purchases]
      .filter((p) => {
        const isOpenPo =
          p.type === 'PO' && (p.status === 'ordered' || p.status === 'partially_received');
        const isApprovedPrn =
          (p.type === 'PR' || p.type === 'PR_CASH') &&
          (p.status === 'approved' || p.status === 'partially_received');
        const isCompletedGrn = p.type === 'GRN' || (p.type === 'PO' && p.status === 'received');
        return isOpenPo || isApprovedPrn || isCompletedGrn;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [purchases]);

  const enrichedDocs = useMemo(() => {
    return allGrnBaseDocs.map((doc) => {
      const isOpen =
        (doc.type === 'PO' && (doc.status === 'ordered' || doc.status === 'partially_received')) ||
        ((doc.type === 'PR' || doc.type === 'PR_CASH') &&
          (doc.status === 'approved' || doc.status === 'partially_received'));
      const sourcePo = doc.sourceDocId
        ? purchases.find((p) => p.id === doc.sourceDocId)
        : undefined;
      const poDate = doc.type === 'GRN' ? sourcePo?.date || doc.date : doc.date;
      const receiptDate = doc.type === 'GRN' ? doc.date : doc.status === 'received' ? (doc.updatedAt || doc.date) : '';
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

  const netTotal = useMemo(
    () => lines.reduce((acc, l) => acc + Math.max(0, l.qtyReceived) * l.unitPrice, 0),
    [lines]
  );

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

      setTabFilter('pending');
      await triggerRefresh();
      setNotice(
        language === 'bn'
          ? `সম্পূর্ণ ডেমো ডাটা যোগ হয়েছে! (সাপ্লায়ার: +${res.suppliersAdded}, পণ্য: +${res.productsAdded}, PRN/PO/GRN: +${res.purchasesAdded}, ট্রান্সফার: +${res.transfersAdded}, HR: +${res.hrAdded})`
          : `Demo data loaded! (Suppliers: +${res.suppliersAdded}, Items: +${res.productsAdded}, PRN/PO/GRN: +${res.purchasesAdded}, Transfers: +${res.transfersAdded}, HR: +${res.hrAdded})`
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to load demo data.');
    } finally {
      setDemoBusy(false);
    }
  };

  const openGrnPage = (doc: Purchase) => {
    const mapped: GrnLineState[] = doc.items.map((item) => {
      const prod = products.find((p) => p.id === item.productId);
      const ordered = item.orderedQty ?? item.qty;
      const already = item.receivedQty ?? 0;
      const remaining = Math.max(0, Number((ordered - already).toFixed(4)));
      return {
        productId: item.productId,
        itemNo: item.productNumber || prod?.productNumber || item.productCode || prod?.code || '—',
        itemName: item.productName || prod?.nameEn || 'Item',
        itemNameBn: prod?.nameBn || '—',
        brandName: prod?.brand || 'N/A',
        packingSize: item.unit || prod?.baseUnit || 'unit',
        uom: item.unit || prod?.baseUnit || 'unit',
        orderedQty: ordered,
        alreadyReceivedQty: already,
        remainingQty: remaining,
        qtyReceivedText: remaining > 0 ? String(remaining) : '',
        qtyReceived: remaining > 0 ? remaining : 0,
        unitPrice: item.unitPrice,
        expiryDate: '',
        supplierLotNo: '',
        manufactureDate: '',
        quarantine: false,
        productRating: 0,
      };
    });
    setLines(mapped);
    setSupplierServiceRating(0);
    setChallanNo('');
    setWarehouseTo(doc.warehouseTo || warehouses[0]);
    setPaidAmount(0);
    setPaymentMethod('Cash');
    setGrNote('');
    setNotice('');
    setErrorNotice('');
    setSelectedSource(doc);
  };

  const handleConfirmGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSource) return;

    const receivingLines = lines.filter((l) => l.qtyReceived > 0);
    if (receivingLines.length === 0) {
      setErrorNotice(
        language === 'bn'
          ? 'অন্তত একটি পণ্যের Qty Received লিখুন।'
          : 'Please enter Qty Received for at least one item.'
      );
      return;
    }

    const missingExpiry = receivingLines.filter((l) => !l.expiryDate.trim());
    if (missingExpiry.length > 0) {
      setErrorNotice(
        language === 'bn'
          ? `প্রতিটি পণ্যের Expiry Date (মেয়াদোত্তীর্ণের তারিখ) দেওয়া বাধ্যতামূলক। বাকি আছে: ${missingExpiry.map((m) => m.itemName).join(', ')}`
          : `Expiry Date is required for every received item. Missing for: ${missingExpiry.map((m) => m.itemName).join(', ')}`
      );
      return;
    }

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
      const grnRef = `${shop.shopCode}-GR-${String(purchases.length + 1).padStart(4, '0')}`;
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
      await triggerRefresh();
      setNotice(
        language === 'bn'
          ? `Goods Receipt (${grnRef}) সম্পন্ন! স্টক ও Expiry Date আপডেট হয়েছে। নতুন PO নম্বর: ${generatedPoRef}`
          : `Goods Receipt (${grnRef}) saved! Stock & expiry dates updated. Generated PO No: ${generatedPoRef}`
      );
      setPreviewDoc(created);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save GRN.');
    } finally {
      setBusy(false);
    }
  };

  // IMAGE 2: NEW GOODS RECEIPT NOTE FULL PAGE
  if (selectedSource) {
    const sup = suppliers.find((s) => s.id === selectedSource.supplierId);
    const displayPoNo = selectedSource.linkedPoRef || selectedSource.referenceNo;
    const displaySupCode = sup?.id ? `SPL-${sup.id.slice(-6).toUpperCase()}` : 'SPL-000001';

    return (
      <form onSubmit={handleConfirmGrn} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedSource(null)}
              className="erp-btn-secondary py-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'তালিকায় ফিরুন' : 'Back to Queue'}</span>
            </button>
            <h1 className="text-xl font-display font-bold text-slate-900">
              New Goods Receipt Note
            </h1>
          </div>
          <span className="text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg">
            PO Number auto-generates after GRN receipt
          </span>
        </div>

        {errorNotice && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900">
            {errorNotice}
          </div>
        )}

        {/* PO Information Exact 4-Column Table (matching Screenshot 2) */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-800">PO Information</h2>
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="w-40 px-3.5 py-2.5 bg-slate-100/80 font-semibold text-slate-700 border-r border-slate-200">
                      PO No
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 border-r border-slate-200">
                      {displayPoNo.replace(/^PO-/, 'PON ')}
                    </td>
                    <td className="w-40 px-3.5 py-2.5 bg-slate-100/80 font-semibold text-slate-700 border-r border-slate-200">
                      Supplier No
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900">
                      {displaySupCode.replace('-', ' ')}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 bg-slate-100/80 font-semibold text-slate-700 border-r border-slate-200">
                      Date
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-800 border-r border-slate-200">
                      {formatDDMMYYYY(selectedSource.date)}
                    </td>
                    <td className="px-3.5 py-2.5 bg-slate-100/80 font-semibold text-slate-700 border-r border-slate-200">
                      Supplier Name
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-900">
                      {selectedSource.supplierName || 'Assigned Supplier'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 bg-slate-100/80 font-semibold text-slate-700 border-r border-slate-200">
                      Department Name
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-800 border-r border-slate-200">
                      {selectedSource.department || 'Operation'}
                    </td>
                    <td className="px-3.5 py-2.5 bg-slate-100/80 font-semibold text-slate-700 border-r border-slate-200">
                      Location Name
                    </td>
                    <td className="px-3.5 py-1.5">
                      <input
                        type="text"
                        value={warehouseTo}
                        onChange={(e) => setWarehouseTo(e.target.value)}
                        className="w-full max-w-xs px-2 py-1 text-xs text-slate-900 border border-transparent hover:border-slate-300 focus:border-emerald-600 rounded bg-transparent focus:bg-white focus:outline-none"
                        required
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Supplier Service Rating (matching Screenshot 2) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-900">Supplier Service Rating</span>
            <StarRating value={supplierServiceRating} onChange={setSupplierServiceRating} size="md" />
          </div>
          <div className="w-full flex items-center gap-2 px-3.5 py-2 rounded-md bg-sky-50 border border-sky-200/80 text-xs text-sky-900">
            <Info className="w-4 h-4 text-sky-500 shrink-0" />
            <span>Note: Zero point means no evaluation!</span>
          </div>
        </div>

        {/* Full 15-Column GRN Verification Table (matching Screenshot 2) */}
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">#</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Item No</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Item Name</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Item Name (Other Lang)</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Brand Name</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Packing Size</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">UOM</th>
                  <th className="px-2.5 py-2.5 font-semibold text-right whitespace-nowrap">Qty Ordered</th>
                  <th className="px-2.5 py-2.5 font-semibold text-right whitespace-nowrap">Remaining</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Qty Received *</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Expiry Date *</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Supplier Lot No</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Manufacture Date</th>
                  <th className="px-2.5 py-2.5 font-semibold text-center whitespace-nowrap">Quarantine</th>
                  <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Product Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, idx) => (
                  <tr key={`${line.productId}-${idx}`} className="hover:bg-slate-50/50">
                    <td className="px-2.5 py-2 font-mono text-slate-500">{idx + 1}</td>
                    <td className="px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap">{line.itemNo}</td>
                    <td className="px-2.5 py-2 font-semibold text-slate-900 whitespace-nowrap">{line.itemName}</td>
                    <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">{line.itemNameBn}</td>
                    <td className="px-2.5 py-2 text-slate-500 whitespace-nowrap">{line.brandName}</td>
                    <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">{line.packingSize}</td>
                    <td className="px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap">{line.uom}</td>
                    <td className="px-2.5 py-2 text-right font-mono-num text-slate-700">{line.orderedQty}</td>
                    <td className="px-2.5 py-2 text-right font-mono-num font-semibold text-indigo-700">{line.remainingQty}</td>
                    <td className="px-2.5 py-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.qtyReceivedText}
                        placeholder="0"
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
                            const parsed = raw === '' || raw === '.' ? 0 : Number(raw);
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, qtyReceivedText: raw, qtyReceived: Number.isFinite(parsed) ? parsed : 0 }
                                  : row
                              )
                            );
                          }
                        }}
                        className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-mono-num bg-white focus:border-emerald-600 focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        type="date"
                        required={line.qtyReceived > 0}
                        value={line.expiryDate}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, expiryDate: e.target.value } : row))
                          )
                        }
                        className={`px-2 py-1 text-xs border rounded font-mono ${
                          line.qtyReceived > 0 && !line.expiryDate
                            ? 'border-rose-400 bg-rose-50/50'
                            : 'border-emerald-300 bg-white'
                        }`}
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        type="text"
                        value={line.supplierLotNo}
                        placeholder="Lot #"
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, supplierLotNo: e.target.value } : row))
                          )
                        }
                        className="w-24 px-2 py-1 text-xs border border-slate-200 rounded font-mono bg-white"
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        type="date"
                        value={line.manufactureDate}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, manufactureDate: e.target.value } : row))
                          )
                        }
                        className="px-2 py-1 text-xs border border-slate-200 rounded font-mono bg-white"
                      />
                    </td>
                    <td className="px-2.5 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={line.quarantine}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, quarantine: e.target.checked } : row))
                          )
                        }
                        className="w-4 h-4 rounded border-slate-300 text-amber-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      <StarRating
                        value={line.productRating}
                        onChange={(rating) =>
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, productRating: rating } : row))
                          )
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Payment / Challan / Confirm Strip */}
        <div className="erp-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Challan No.</label>
            <input
              type="text"
              value={challanNo}
              onChange={(e) => setChallanNo(e.target.value)}
              placeholder="e.g., CH-2026-01"
              className="erp-input font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Paid Now (৳)</label>
            <input
              type="number"
              min={0}
              value={paidAmount}
              onChange={(e) => setPaidAmount(Number(e.target.value))}
              className="erp-input font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="erp-select"
            >
              <option value="Cash">Cash</option>
              <option value="Bank">Bank</option>
              <option value="bKash">bKash</option>
              <option value="Nagad">Nagad</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={grNote}
              onChange={(e) => setGrNote(e.target.value)}
              placeholder="Inspection remarks..."
              className="erp-input"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="text-sm font-bold text-slate-900 font-mono-num">
              GRN Total: {formatBDT(netTotal, language)}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setSelectedSource(null)} className="erp-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                <Truck className="w-4 h-4" />
                <span>{busy ? 'Receiving...' : 'Confirm Goods Receipt Note (GRN)'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    );
  }

  // GOODS RECEIPTS GRN DASHBOARD (matching Screenshot)
  const firstOpenDoc = enrichedDocs.find((r) => r.isOpen)?.doc;
  const hasFilters = Boolean(search || fromDate || toDate || locationFilter !== 'all' || tabFilter !== 'all');
  const locationOptions = Array.from(
    new Set([...warehouses, ...enrichedDocs.map((r) => r.locationName).filter(Boolean)])
  );

  return (
    <div className="space-y-4">
      {/* Dark Navy Header + Filter Bar + 5 KPI Cards Container */}
      <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
        <div className="bg-[#0F172A] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-white shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-display font-bold text-white leading-tight">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{demoBusy ? 'Loading...' : 'Load Demo POs'}</span>
            </button>
          )}
        </div>

        {/* Filter Row matching Screenshot */}
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-end gap-3">
          {isDeveloper ? (
            <button
              type="button"
              onClick={() => {
                if (firstOpenDoc) {
                  openGrnPage(firstOpenDoc);
                } else {
                  setTabFilter('pending');
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4E89] hover:bg-[#163D6C] text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'নতুন GR তৈরি করুন' : 'Create New GR'}</span>
              <span className="px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-white/20 text-white">
                {counts.pending}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 border border-slate-200 text-slate-700 whitespace-nowrap">
              <PackageCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {language === 'bn' ? 'অপেক্ষমাণ GR' : 'Open Receipts'}:{' '}
                <span className="font-mono-num text-slate-900">{counts.pending}</span>
              </span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#1D4E89] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#1D4E89] focus:bg-white"
            />
          </div>

          <div className="min-w-[150px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Location Name</label>
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#1D4E89] focus:bg-white"
            >
              <option value="all">All Locations</option>
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[120px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
            <select
              value={tabFilter}
              onChange={(e) => setTabFilter(e.target.value as 'pending' | 'completed' | 'all')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#1D4E89] focus:bg-white"
            >
              <option value="all">All ({counts.all})</option>
              <option value="pending">Open ({counts.pending})</option>
              <option value="completed">Closed ({counts.completed})</option>
            </select>
          </div>

          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Search</label>
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus-within:border-[#1D4E89] focus-within:bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search GR, PO, supplier..."
                className="w-full text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#15803D] text-white font-mono-num whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{queueRows.length} results</span>
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFromDate('');
                  setToDate('');
                  setLocationFilter('all');
                  setTabFilter('all');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors whitespace-nowrap"
              >
                <FilterX className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* 5 KPI Summary Cards matching Screenshot */}
        <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 bg-slate-50/50">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">
              {language === 'bn' ? 'মোট রিসিপ্ট' : 'Total Receipts'}
            </div>
            <div className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1">
              {kpiMetrics.total}
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 px-4 py-3">
            <div className="text-[11px] font-medium text-emerald-700">
              {language === 'bn' ? 'খোলা (Open)' : 'Open'}
            </div>
            <div className="text-xl font-display font-bold font-mono-num text-emerald-900 mt-1">
              {kpiMetrics.open}
            </div>
          </div>

          <div className="rounded-lg border border-rose-200 bg-rose-50/40 px-4 py-3">
            <div className="text-[11px] font-medium text-rose-700">
              {language === 'bn' ? 'বন্ধ (Closed)' : 'Closed'}
            </div>
            <div className="text-xl font-display font-bold font-mono-num text-rose-900 mt-1">
              {kpiMetrics.closed}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{language === 'bn' ? 'গড় ডেলিভারি সময়' : 'Avg Lead Time'}</span>
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-xl font-display font-bold font-mono-num text-slate-900">
                {kpiMetrics.avgLeadHours}
              </span>
              <span className="text-[11px] text-slate-500">hours</span>
            </div>
            <div className="text-[10px] text-slate-400 font-mono-num">
              {kpiMetrics.avgLeadDays} days
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-medium text-slate-500">
              {language === 'bn' ? 'সরবরাহকারী সংখ্যা' : 'Suppliers'}
            </div>
            <div className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1">
              {kpiMetrics.uniqueSuppliers}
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

      {/* 11-Column Goods Receipts GRN Table matching Screenshot */}
      <div className="erp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-2.5 py-2.5 font-semibold w-8">#</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight">Supplier Name</th>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">GR No.</th>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">PO No</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight whitespace-nowrap">PO Date</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight whitespace-nowrap">Receipt Date</th>
                <th className="px-2.5 py-2.5 font-semibold text-center leading-tight">
                  Lead (hrs)
                </th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight">Dept.</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight">Location</th>
                <th className="px-2.5 py-2.5 font-semibold text-center whitespace-nowrap">Status</th>
                <th className="px-2.5 py-2.5 font-semibold text-center whitespace-nowrap">Actions</th>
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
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
                  const { doc, isOpen, poDate, receiptDate, leadTimeHours, grNo, poNo, locationName } =
                    row;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-2.5 py-2.5 font-mono-num text-slate-500">{idx + 1}</td>
                      <td className="px-2.5 py-2.5 font-medium text-slate-900 max-w-[155px] truncate" title={doc.supplierName || 'Assigned Supplier'}>
                        {doc.supplierName || 'Assigned Supplier'}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                        {grNo}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono-num text-slate-700 whitespace-nowrap">
                        {poNo}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono-num text-slate-600 whitespace-nowrap">
                        {formatDDMMYYYY(poDate)}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono-num text-slate-600 whitespace-nowrap">
                        {receiptDate ? formatDDMMYYYY(receiptDate) : '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono-num text-[11px] text-slate-700">
                          {leadTimeHours}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">
                        {doc.department || 'Operation'}
                      </td>
                      <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">
                        {locationName}
                      </td>
                      <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                            isOpen
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isOpen ? 'Open' : 'Closed'}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            title={language === 'bn' ? 'প্রিভিউ / ইনভয়েস' : 'View Receipt Details'}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1D6FA5] hover:bg-[#165A86] text-white transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {isOpen && isDeveloper && (
                            <button
                              type="button"
                              onClick={() => openGrnPage(doc)}
                              title="Receive Goods (New GRN)"
                              className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                          )}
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
