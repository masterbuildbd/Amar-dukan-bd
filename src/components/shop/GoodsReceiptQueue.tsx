import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Database,
  Info,
  Printer,
  Search,
  Star,
  Truck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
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
  if (!isoDate) return '—';
  const part = isoDate.split('T')[0];
  const bits = part.split('-');
  if (bits.length === 3) return `${bits[2]}/${bits[1]}/${bits[0]}`;
  return isoDate;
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
  const [tabFilter, setTabFilter] = useState<'pending' | 'completed' | 'all'>('pending');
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

  const queueDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...purchases]
      .filter((p) => {
        const isOpenPo =
          p.type === 'PO' && (p.status === 'ordered' || p.status === 'partially_received');
        const isApprovedPrn =
          (p.type === 'PR' || p.type === 'PR_CASH') &&
          (p.status === 'approved' || p.status === 'partially_received');
        const isCompletedGrn = p.type === 'GRN' || (p.type === 'PO' && p.status === 'received');

        if (tabFilter === 'pending') {
          if (!isOpenPo && !isApprovedPrn) return false;
        } else if (tabFilter === 'completed') {
          if (!isCompletedGrn) return false;
        } else {
          if (!isOpenPo && !isApprovedPrn && !isCompletedGrn) return false;
        }

        if (!q) return true;
        return (
          p.referenceNo.toLowerCase().includes(q) ||
          (p.linkedPoRef || '').toLowerCase().includes(q) ||
          (p.supplierName || '').toLowerCase().includes(q) ||
          (p.department || '').toLowerCase().includes(q) ||
          (p.warehouseTo || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [purchases, tabFilter, search]);

  const counts = useMemo(() => {
    const pending = purchases.filter(
      (p) =>
        (p.type === 'PO' && (p.status === 'ordered' || p.status === 'partially_received')) ||
        ((p.type === 'PR' || p.type === 'PR_CASH') &&
          (p.status === 'approved' || p.status === 'partially_received'))
    ).length;
    const completed = purchases.filter(
      (p) => p.type === 'GRN' || (p.type === 'PO' && p.status === 'received')
    ).length;
    return { pending, completed, all: pending + completed };
  }, [purchases]);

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

  // IMAGE 1: GOODS RECEIPTS GRN QUEUE TABLE
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">
            {language === 'bn' ? 'গুডস রিসিপ্ট (GRN) তালিকা' : 'Goods Receipts GRN'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isDeveloper
              ? language === 'bn'
                ? 'Developer মোড: সবুজ চেক বাটনে ক্লিক করে পণ্য গ্রহণ করুন, Expiry Date দিন এবং অটোমেটিক PO নম্বর পান।'
                : 'Developer Mode: Click the green check action button to receive items, enter mandatory expiry dates, and generate the PO number.'
              : language === 'bn'
                ? 'এখানে শপ ওনার শুধু Status দেখতে পারবেন — পণ্য গ্রহণ ও Actions কেবল Developer-এর কাছে থাকবে।'
                : 'Shop Owner view is read-only for status tracking. All GRN receiving actions are managed by the Developer.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadDemoData}
            disabled={demoBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            <span>
              {demoBusy
                ? language === 'bn'
                  ? 'যোগ হচ্ছে...'
                  : 'Loading...'
                : language === 'bn'
                  ? 'ডেমো PO যোগ করুন'
                  : 'Load Demo POs'}
            </span>
          </button>
          <div className="erp-segmented">
            <button
              type="button"
              onClick={() => setTabFilter('pending')}
              className={`erp-segment-btn ${tabFilter === 'pending' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Pending / Confirmed ({counts.pending})
            </button>
            <button
              type="button"
              onClick={() => setTabFilter('completed')}
              className={`erp-segment-btn ${tabFilter === 'completed' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Received ({counts.completed})
            </button>
            <button
              type="button"
              onClick={() => setTabFilter('all')}
              className={`erp-segment-btn ${tabFilter === 'all' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              All ({counts.all})
            </button>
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

      <div className="flex items-center gap-2 max-w-md bg-white border border-slate-200 rounded-lg px-3 py-2">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search PO No, supplier, department, location..."
          className="w-full text-xs bg-transparent focus:outline-none"
        />
      </div>

      {/* Exact Screenshot 1 Table Columns */}
      <div className="erp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-4 py-3 font-semibold">#</th>
                <th className="px-4 py-3 font-semibold">PO No</th>
                <th className="px-4 py-3 font-semibold">PO Date</th>
                <th className="px-4 py-3 font-semibold">Department Name</th>
                <th className="px-4 py-3 font-semibold">Location Name</th>
                <th className="px-4 py-3 font-semibold">Supplier Name</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queueDocs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-3">
                      <span>
                        {language === 'bn'
                          ? 'এই তালিকায় এখনো কোনো অনুমোদিত PO বা PRN নেই।'
                          : 'No confirmed POs or approved PRNs waiting for GRN yet.'}
                      </span>
                      <button
                        type="button"
                        onClick={handleLoadDemoData}
                        disabled={demoBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition-colors"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>
                          {demoBusy
                            ? language === 'bn'
                              ? 'যোগ হচ্ছে...'
                              : 'Loading Demo POs...'
                            : language === 'bn'
                              ? '৫টি ডেমো PO যোগ করুন (টেস্ট করার জন্য)'
                              : 'Load 5 Demo POs to Test GRN'}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                queueDocs.map((doc, idx) => {
                  const canReceive =
                    (doc.type === 'PO' && (doc.status === 'ordered' || doc.status === 'partially_received')) ||
                    ((doc.type === 'PR' || doc.type === 'PR_CASH') &&
                      (doc.status === 'approved' || doc.status === 'partially_received'));
                  const statusText =
                    doc.status === 'approved' || doc.status === 'ordered'
                      ? 'Confirmed'
                      : doc.status === 'partially_received'
                        ? 'Partial'
                        : 'Received';
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {doc.linkedPoRef || doc.referenceNo}
                        {doc.type !== 'PO' && doc.linkedPoRef && (
                          <div className="text-[10px] font-normal text-slate-500">
                            {doc.referenceNo}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {formatDDMMYYYY(doc.date)}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{doc.department || 'Operation'}</td>
                      <td className="px-4 py-3 text-slate-700">{doc.warehouseTo || warehouses[0]}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {doc.supplierName || 'Assigned Supplier'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium ${
                            statusText === 'Confirmed'
                              ? 'text-slate-700'
                              : statusText === 'Partial'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {statusText}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {canReceive ? (
                          isDeveloper ? (
                            <button
                              type="button"
                              onClick={() => openGrnPage(doc)}
                              title="Receive Goods (New GRN)"
                              className="inline-flex items-center justify-center w-7 h-7 rounded bg-emerald-900 hover:bg-emerald-950 text-white shadow-xs transition-colors"
                            >
                              <span className="w-4 h-4 rounded-full bg-white text-emerald-900 flex items-center justify-center">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                              {language === 'bn' ? 'ডেভেলপার অপেক্ষমাণ' : 'Developer Only'}
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            title="Print GRN / PO Invoice"
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Invoice</span>
                          </button>
                        )}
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
