import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Ban,
  Banknote,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { exportRowsToExcel } from '../../lib/exportUtils';
import {
  completePendingPutawayTransaction,
  convertPrnToPoTransaction,
  deleteShopSubdoc,
  executeGrnFromSourceTransaction,
  executePurchaseTransaction,
  logShopActivity,
  makeId,
  recordPlatformAuditNotification,
  updatePurchaseDocStatusTransaction,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import {
  doesPurchaseMatchScope,
  getDefaultCreateTypeForScope,
  resolveScopedFilter,
  ScopedProcurementView,
} from '../../lib/procurementNavigation';
import {
  canManageProcurementDocType,
  getDocumentActionPermissions,
  isDeveloperPortal,
} from '../../lib/procurementPermissions';
import { useBackLayer } from '../../lib/usePortalHistory';
import {
  doesProductBelongToCatalog,
  findProductByScanQuery,
  formatProductNumber,
  inferShopCatalogKey,
} from '../../lib/shopCatalogTemplates';
import { isProductAllowedInModule, isShopModuleEnabled } from '../../lib/shopModules';
import { convertToBaseQty } from '../../lib/units';
import {
  PaymentMethod,
  PaymentRecord,
  Product,
  Purchase,
  PurchaseDocumentStatus,
  PurchaseDocumentType,
  PurchaseItem,
  Shop,
  Supplier,
} from '../../types';
import {
  formatDDMMYYYY,
  getPrnStatusDisplayLabel,
  getPrnStatusTabBucket,
  isDateInRange,
  PrnStatusTab,
} from '../../lib/erpViews';
import { CustomDocumentInvoice } from './CustomDocumentInvoice';
import { PurchaseRequisitionDetailView } from './PurchaseRequisitionDetailView';
import { PurchaseRequisitionNewPage } from './PurchaseRequisitionNewPage';

export interface PurchasesOverrideShopData {
  shop: Shop;
  products: Product[];
  suppliers: Supplier[];
  purchases: Purchase[];
  payments?: PaymentRecord[];
}

interface WorkflowDef {
  type: PurchaseDocumentType;
  group: 'inbound' | 'movement';
  labelEn: string;
  labelBn: string;
  shortLabelEn: string;
  shortLabelBn: string;
  hintEn: string;
  hintBn: string;
  statusTone: string;
  requiresSupplier: boolean;
  hasWarehouseRoute: boolean;
  hasDeliveryWarehouse: boolean;
}

const WORKFLOW_DEFS: WorkflowDef[] = [
  {
    type: 'PR',
    group: 'inbound',
    labelEn: 'Purchase Requisition Note (PRN)',
    labelBn: 'পারচেজ রিকুইজিশন নোট (PRN)',
    shortLabelEn: 'PRN',
    shortLabelBn: 'PRN',
    hintEn: 'Internal purchase request (no stock impact). Approve and convert to PO or receive via GR.',
    hintBn: 'অভ্যন্তরীণ ক্রয় অনুরোধ (স্টক বদলায় না)। অনুমোদন করে PO বা সরাসরি GR করা যায়।',
    statusTone: 'text-sky-700',
    requiresSupplier: false,
    hasWarehouseRoute: false,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'PR_CASH',
    group: 'inbound',
    labelEn: 'Cash PRN (Petty Cash)',
    labelBn: 'নগদ PRN (ক্যাশ রিকুইজিশন)',
    shortLabelEn: 'Cash PRN',
    shortLabelBn: 'নগদ PRN',
    hintEn: 'Cash-funded requisition with immediate petty cash voucher; stock adds once GR is received.',
    hintBn: 'নগদ টাকায় ক্রয় রিকুইজিশন ও ক্যাশ ভাউচার; GR গ্রহণের পর স্টক যোগ হবে।',
    statusTone: 'text-cyan-700',
    requiresSupplier: false,
    hasWarehouseRoute: false,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'PO',
    group: 'inbound',
    labelEn: 'Purchase Order (PO)',
    labelBn: 'পারচেজ অর্ডার (PO)',
    shortLabelEn: 'PO',
    shortLabelBn: 'PO',
    hintEn: 'Formal supplier order (no stock or due yet). Receive partial or full deliveries via GR.',
    hintBn: 'সরবরাহকারীর জন্য আনুষ্ঠানিক অর্ডার (এখনই স্টক/বকেয়া যোগ হয় না)। পরে আংশিক বা পূর্ণ GR করুন।',
    statusTone: 'text-indigo-700',
    requiresSupplier: true,
    hasWarehouseRoute: false,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'GRN',
    group: 'inbound',
    labelEn: 'Goods Receipt Note (GR / GRN)',
    labelBn: 'গুডস রিসিপ্ট নোট (GR / জিআরএন)',
    shortLabelEn: 'GR / GRN',
    shortLabelBn: 'GR / জিআরএন',
    hintEn: 'Verifies received delivery, adds stock to warehouse, and posts supplier invoice & payment.',
    hintBn: 'প্রাপ্ত পণ্য যাচাই করে স্টকে যোগ করে এবং সরবরাহকারী লেজার ও পেমেন্ট আপডেট করে।',
    statusTone: 'text-emerald-700',
    requiresSupplier: false,
    hasWarehouseRoute: true,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'PENDING_PUTAWAY',
    group: 'inbound',
    labelEn: 'Pending Putaway',
    labelBn: 'পেন্ডিং পুটঅ্যাওয়ে',
    shortLabelEn: 'Putaway',
    shortLabelBn: 'পুটঅ্যাওয়ে',
    hintEn: 'Stages received goods in Receiving Bay until shelf putaway is confirmed.',
    hintBn: 'শেল্ফে তোলার আগে পণ্য রিসিভিং বে-তে অপেক্ষমাণ হিসেবে সংরক্ষণ করে।',
    statusTone: 'text-amber-700',
    requiresSupplier: false,
    hasWarehouseRoute: true,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'PURCHASE',
    group: 'inbound',
    labelEn: 'Direct Purchase',
    labelBn: 'সরাসরি ক্রয়',
    shortLabelEn: 'Purchase',
    shortLabelBn: 'সরাসরি ক্রয়',
    hintEn: 'Posts an immediate supplier purchase invoice and adds stock to warehouse.',
    hintBn: 'সরাসরি সরবরাহকারী ক্রয় ইনভয়েস ও স্টক আপডেট করে।',
    statusTone: 'text-slate-800',
    requiresSupplier: true,
    hasWarehouseRoute: false,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'TRANSFER_INBOUND',
    group: 'movement',
    labelEn: 'Transfer Inbound',
    labelBn: 'ট্রান্সফার ইনবাউন্ড',
    shortLabelEn: 'Transfer In',
    shortLabelBn: 'ইনবাউন্ড',
    hintEn: 'Receives stock transferred from another branch or central depot into store.',
    hintBn: 'অন্য শাখা বা গুদাম থেকে আসা পণ্য বর্তমান স্টোরে গ্রহণ করে।',
    statusTone: 'text-indigo-700',
    requiresSupplier: false,
    hasWarehouseRoute: true,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'TRANSFER_OUTBOUND',
    group: 'movement',
    labelEn: 'Transfer Outbound',
    labelBn: 'ট্রান্সফার আউটবাউন্ড',
    shortLabelEn: 'Transfer Out',
    shortLabelBn: 'আউটবাউন্ড',
    hintEn: 'Dispatches stock out to another branch, kitchen, or outlet with a Challan.',
    hintBn: 'অন্য শাখা বা আউটলেটে পণ্য পাঠায় এবং চালান তৈরি করে।',
    statusTone: 'text-orange-700',
    requiresSupplier: false,
    hasWarehouseRoute: true,
    hasDeliveryWarehouse: false,
  },
  {
    type: 'RETURN_INWARD',
    group: 'movement',
    labelEn: 'Return Inward',
    labelBn: 'রিটার্ন ইনওয়ার্ড',
    shortLabelEn: 'Return In',
    shortLabelBn: 'রিটার্ন ইন',
    hintEn: 'Adds returned items back into store stock with a Credit Note voucher.',
    hintBn: 'ফেরত আসা পণ্য পুনরায় স্টকে যোগ করে এবং ক্রেডিট নোট তৈরি করে।',
    statusTone: 'text-teal-700',
    requiresSupplier: false,
    hasWarehouseRoute: true,
    hasDeliveryWarehouse: true,
  },
  {
    type: 'RETURN_OUTWARD',
    group: 'movement',
    labelEn: 'Return Outward',
    labelBn: 'রিটার্ন আউটওয়ার্ড',
    shortLabelEn: 'Return Out',
    shortLabelBn: 'রিটার্ন আউট',
    hintEn: 'Deducts stock sent back to supplier or external source and adjusts balance.',
    hintBn: 'সরবরাহকারীর কাছে ফেরত পাঠানো পণ্যের স্টক ও বকেয়া সমন্বয় করে।',
    statusTone: 'text-rose-700',
    requiresSupplier: false,
    hasWarehouseRoute: true,
    hasDeliveryWarehouse: false,
  },
];

export type DocFilterKey = 'ALL' | 'PRN_ALL' | 'GR_ALL' | 'MOVEMENTS_ALL' | PurchaseDocumentType;

interface GrLineForm {
  productId: string;
  productName: string;
  productNumber?: string;
  productCode?: string;
  unit: string;
  orderedQty: number;
  alreadyReceivedQty: number;
  remainingQty: number;
  receiveQty: number;
  rejectedQty: number;
  unitPrice: number;
  expiryDate: string;
}

function getWorkflowDef(type: PurchaseDocumentType): WorkflowDef {
  if (type === 'RETURN') {
    return WORKFLOW_DEFS.find((w) => w.type === 'RETURN_OUTWARD')!;
  }
  return WORKFLOW_DEFS.find((w) => w.type === type) || WORKFLOW_DEFS[0];
}

function getWorkflowLabel(type: PurchaseDocumentType, lang: 'en' | 'bn'): string {
  const found = getWorkflowDef(type);
  return lang === 'bn' ? found.labelBn : found.labelEn;
}

function resolveStatusForType(type: PurchaseDocumentType): PurchaseDocumentStatus {
  switch (type) {
    case 'PENDING_PUTAWAY':
      return 'pending_putaway';
    case 'PR':
    case 'PR_CASH':
      return 'requisition';
    case 'PO':
      return 'ordered';
    case 'RETURN':
    case 'RETURN_OUTWARD':
      return 'returned_outward';
    case 'RETURN_INWARD':
      return 'returned_inward';
    case 'TRANSFER_INBOUND':
      return 'transferred_in';
    case 'TRANSFER_OUTBOUND':
      return 'transferred_out';
    default:
      return 'received';
  }
}

function getStatusBadgeMeta(
  status: PurchaseDocumentStatus,
  lang: 'en' | 'bn'
): { label: string; cls: string; dotCls: string; pulse?: boolean } {
  const map: Record<
    PurchaseDocumentStatus,
    { en: string; bn: string; cls: string; dotCls: string; pulse?: boolean }
  > = {
    requisition: {
      en: 'Requisition',
      bn: 'রিকুইজিশন',
      cls: 'bg-sky-50 text-sky-700 border-sky-200',
      dotCls: 'bg-sky-500',
      pulse: true,
    },
    approved: {
      en: 'Approved',
      bn: 'অনুমোদিত',
      cls: 'bg-teal-50 text-teal-700 border-teal-200',
      dotCls: 'bg-teal-500',
      pulse: true,
    },
    converted_to_po: {
      en: 'Converted to PO',
      bn: 'PO-তে রূপান্তরিত',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      dotCls: 'bg-indigo-500',
    },
    ordered: {
      en: 'Ordered (Open PO)',
      bn: 'অর্ডারকৃত (PO)',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      dotCls: 'bg-indigo-500',
      pulse: true,
    },
    partially_received: {
      en: 'Partially Received',
      bn: 'আংশিক গৃহীত',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      dotCls: 'bg-amber-500',
      pulse: true,
    },
    received: {
      en: 'Received',
      bn: 'গৃহীত (সম্পন্ন)',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotCls: 'bg-emerald-500',
    },
    pending_putaway: {
      en: 'Pending Putaway',
      bn: 'পেন্ডিং পুটঅ্যাওয়ে',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      dotCls: 'bg-amber-500',
      pulse: true,
    },
    cancelled: {
      en: 'Cancelled',
      bn: 'বাতিল',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      dotCls: 'bg-rose-500',
    },
    returned: {
      en: 'Returned',
      bn: 'ফেরত',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      dotCls: 'bg-rose-500',
    },
    returned_inward: {
      en: 'Return Inward',
      bn: 'রিটার্ন ইন',
      cls: 'bg-teal-50 text-teal-700 border-teal-200',
      dotCls: 'bg-teal-500',
    },
    returned_outward: {
      en: 'Return Outward',
      bn: 'রিটার্ন আউট',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      dotCls: 'bg-rose-500',
    },
    transferred_in: {
      en: 'Transferred In',
      bn: 'ট্রান্সফার ইন',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      dotCls: 'bg-indigo-500',
    },
    transferred_out: {
      en: 'Transferred Out',
      bn: 'ট্রান্সফার আউট',
      cls: 'bg-orange-50 text-orange-700 border-orange-200',
      dotCls: 'bg-orange-500',
    },
  };
  const found = map[status] || {
    en: String(status).replace(/_/g, ' '),
    bn: String(status).replace(/_/g, ' '),
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
    dotCls: 'bg-slate-400',
  };
  return {
    label: lang === 'bn' ? found.bn : found.en,
    cls: found.cls,
    dotCls: found.dotCls,
    pulse: found.pulse,
  };
}

export const PurchasesAndSuppliers: React.FC<{
  initialSubTab?: 'purchases' | 'suppliers';
  initialTypeFilter?: DocFilterKey;
  scopedView?: ScopedProcurementView;
  overrideShopData?: PurchasesOverrideShopData | null;
  developerMode?: boolean;
  onActionComplete?: () => Promise<void> | void;
}> = ({
  initialSubTab = 'purchases',
  initialTypeFilter = 'ALL',
  scopedView,
  overrideShopData,
  developerMode = false,
  onActionComplete,
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const effectiveShopData = overrideShopData || activeShopData;
  const isDeveloper = isDeveloperPortal(session, developerMode);
  const [subTab, setSubTab] = useState<'purchases' | 'suppliers'>(
    scopedView ? 'purchases' : initialSubTab
  );
  const [typeFilter, setTypeFilter] = useState<DocFilterKey>(
    resolveScopedFilter(initialTypeFilter, scopedView)
  );
  const [poStatusFilter, setPoStatusFilter] = useState<
    'all' | 'ordered' | 'partially_received' | 'received' | 'cancelled'
  >('all');
  const [prnNewMode, setPrnNewMode] = useState<null | 'PR' | 'PR_CASH'>(null);
  const [prnFromDate, setPrnFromDate] = useState('');
  const [prnToDate, setPrnToDate] = useState('');
  const [prnStatusTab, setPrnStatusTab] = useState<PrnStatusTab>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const effectiveSubTab: 'purchases' | 'suppliers' = scopedView ? 'purchases' : subTab;
  const effectiveTypeFilter: DocFilterKey = resolveScopedFilter(typeFilter, scopedView);

  // Custom Invoice Preview Modal
  const [previewDoc, setPreviewDoc] = useState<Purchase | null>(null);
  // Read-only Order Status & Receiving Tracking Modal
  const [trackDoc, setTrackDoc] = useState<Purchase | null>(null);

  const handleExportSingleDoc = (doc: Purchase) => {
    const fileLabel = (doc.referenceNo || doc.id).replace(/[^a-zA-Z0-9_-]+/g, '-');
    exportRowsToExcel(
      (doc.items || []).map((item, idx) => {
        const prod = products.find((x) => x.id === item.productId);
        const ordered = item.orderedQty ?? item.qty ?? 0;
        const received = item.receivedQty ?? 0;
        return {
          '#': idx + 1,
          'Doc No': doc.referenceNo || doc.id,
          Type: doc.type,
          Date: doc.date,
          Status: doc.status,
          'Item No': item.productNumber || prod?.productNumber || item.productCode || prod?.code || '',
          'Item Name': item.productName || prod?.nameEn || '',
          Unit: item.unit || prod?.baseUnit || '',
          Ordered: ordered,
          Received: received,
          Pending: Math.max(0, Number((ordered - received).toFixed(4))),
          'Unit Price': item.unitPrice || 0,
          Total: item.total || 0,
        };
      }),
      doc.type.slice(0, 31),
      `${doc.type}-${fileLabel}`
    );
  };

  // New Document / Convert PRN->PO Modal
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [convertingPrnSource, setConvertingPrnSource] = useState<Purchase | null>(null);
  const [purType, setPurType] = useState<PurchaseDocumentType>('PO');
  const [supplierId, setSupplierId] = useState('');
  const [warehouseFrom, setWarehouseFrom] = useState('Receiving Bay');
  const [warehouseTo, setWarehouseTo] = useState('Main Store');
  const [expectedDate, setExpectedDate] = useState('');
  const [challanNo, setChallanNo] = useState('');
  const [department, setDepartment] = useState('');
  const [requestedBy, setRequestedBy] = useState('');
  const [scanLineInput, setScanLineInput] = useState('');
  const [items, setItems] = useState<
    { productId: string; qty: number; unit: string; unitPrice: number }[]
  >([]);
  const [discount, setDiscount] = useState(0);
  const [charges, setCharges] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [purNote, setPurNote] = useState('');
  const [openInvoiceAfterSave, setOpenInvoiceAfterSave] = useState(true);

  // Dedicated GR (Goods Receipt) Verification Modal
  const [grSourceDoc, setGrSourceDoc] = useState<Purchase | null>(null);
  const [grTargetType, setGrTargetType] = useState<'GRN' | 'PENDING_PUTAWAY'>('GRN');
  const [grWarehouseTo, setGrWarehouseTo] = useState('Main Store');
  const [grChallanNo, setGrChallanNo] = useState('');
  const [grLines, setGrLines] = useState<GrLineForm[]>([]);
  const [grDiscount, setGrDiscount] = useState(0);
  const [grCharges, setGrCharges] = useState(0);
  const [grPaidAmount, setGrPaidAmount] = useState(0);
  const [grPaymentMethod, setGrPaymentMethod] = useState<PaymentMethod>('Cash');
  const [grNote, setGrNote] = useState('');

  // Cancel Confirmation Modal
  const [cancelTargetDoc, setCancelTargetDoc] = useState<Purchase | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Supplier Modal
  const [showSupModal, setShowSupModal] = useState(false);

  useBackLayer(prnNewMode !== null, () => setPrnNewMode(null));
  useBackLayer(Boolean(previewDoc), () => setPreviewDoc(null));
  useBackLayer(Boolean(trackDoc), () => setTrackDoc(null));
  useBackLayer(showPurchaseModal, () => {
    setShowPurchaseModal(false);
    setConvertingPrnSource(null);
  });
  useBackLayer(Boolean(grSourceDoc), () => setGrSourceDoc(null));
  useBackLayer(Boolean(cancelTargetDoc), () => setCancelTargetDoc(null));
  useBackLayer(showSupModal, () => setShowSupModal(false));
  const [supForm, setSupForm] = useState({
    id: '',
    name: '',
    company: '',
    mobile: '',
    whatsapp: '',
    address: '',
    email: '',
    openingBalance: 0,
    customFields: {} as Record<string, string>,
  });

  // Supplier Payment Modal
  const [paySup, setPaySup] = useState<Supplier | null>(null);
  const [supPayAmount, setSupPayAmount] = useState(0);
  const [supPayMethod, setSupPayMethod] = useState<PaymentMethod>('Cash');
  const [supPayRef, setSupPayRef] = useState('');

  const shop = effectiveShopData?.shop;
  const shopCatalogKey = shop ? inferShopCatalogKey(shop) : 'mudi_dokan';

  // Strict catalog isolation: only products belonging to this shop's business catalog
  const products = useMemo(() => {
    const raw = effectiveShopData?.products || [];
    if (!shop) return [];
    return raw.filter((p) => doesProductBelongToCatalog(p, shopCatalogKey));
  }, [effectiveShopData?.products, shop, shopCatalogKey]);

  const purchaseEligibleProducts = useMemo(() => {
    if (!shop) return [];
    return products.filter((p) => isProductAllowedInModule(p, shop, 'purchases'));
  }, [products, shop]);

  const suppliers = effectiveShopData?.suppliers || [];
  const purchases = effectiveShopData?.purchases || [];
  const payments = effectiveShopData?.payments || [];

  const subtotal = useMemo(
    () => items.reduce((acc, i) => acc + i.qty * i.unitPrice, 0),
    [items]
  );
  const totalAmount = Math.max(0, subtotal - discount + charges);

  const grSubtotal = useMemo(
    () => grLines.reduce((acc, l) => acc + Math.max(0, l.receiveQty) * l.unitPrice, 0),
    [grLines]
  );
  const grTotalAmount = Math.max(0, grSubtotal - grDiscount + grCharges);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...purchases]
      .filter((p) => {
        if (!doesPurchaseMatchScope(p.type, scopedView)) return false;
        if (scopedView === 'po' && poStatusFilter !== 'all' && p.status !== poStatusFilter) {
          return false;
        }
        if (scopedView === 'prn') {
          if (!isDateInRange(p.date, prnFromDate, prnToDate)) return false;
          if (prnStatusTab !== 'all' && getPrnStatusTabBucket(p.status) !== prnStatusTab) {
            return false;
          }
        }
        if (effectiveTypeFilter === 'PRN_ALL') {
          if (p.type !== 'PR' && p.type !== 'PR_CASH') return false;
        } else if (effectiveTypeFilter === 'GR_ALL') {
          const isApprovedPrn =
            (p.type === 'PR' || p.type === 'PR_CASH') &&
            (p.status === 'approved' || p.status === 'partially_received');
          if (p.type !== 'GRN' && p.type !== 'PURCHASE' && !isApprovedPrn) return false;
        } else if (effectiveTypeFilter === 'MOVEMENTS_ALL') {
          if (
            p.type !== 'TRANSFER_INBOUND' &&
            p.type !== 'TRANSFER_OUTBOUND' &&
            p.type !== 'RETURN_INWARD' &&
            p.type !== 'RETURN_OUTWARD' &&
            p.type !== 'RETURN'
          ) {
            return false;
          }
        } else if (effectiveTypeFilter !== 'ALL') {
          if (effectiveTypeFilter === 'RETURN_OUTWARD') {
            if (p.type !== 'RETURN_OUTWARD' && p.type !== 'RETURN') return false;
          } else if (p.type !== effectiveTypeFilter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          (p.referenceNo || '').toLowerCase().includes(q) ||
          (p.supplierName || '').toLowerCase().includes(q) ||
          (p.challanNo || '').toLowerCase().includes(q) ||
          (p.linkedPrnRef || '').toLowerCase().includes(q) ||
          (p.linkedPoRef || '').toLowerCase().includes(q) ||
          (p.department || '').toLowerCase().includes(q) ||
          (p.warehouseTo || '').toLowerCase().includes(q) ||
          (p.warehouseFrom || '').toLowerCase().includes(q) ||
          (p.note || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [purchases, scopedView, poStatusFilter, prnFromDate, prnToDate, prnStatusTab, effectiveTypeFilter, search]);

  const workflowCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of purchases) {
      const key = p.type === 'RETURN' ? 'RETURN_OUTWARD' : p.type;
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [purchases]);

  const summaryStats = useMemo(() => {
    const requisitions = purchases.filter((p) => p.type === 'PR' || p.type === 'PR_CASH');
    const openRequisitions = requisitions.filter(
      (p) => p.status === 'requisition' || p.status === 'approved'
    );
    const pos = purchases.filter((p) => p.type === 'PO');
    const openPos = pos.filter((p) => p.status === 'ordered' || p.status === 'partially_received');
    const grns = purchases.filter((p) => p.type === 'GRN' || p.type === 'PURCHASE');
    const putaways = purchases.filter((p) => p.status === 'pending_putaway');
    const movements = purchases.filter(
      (p) =>
        p.type === 'TRANSFER_INBOUND' ||
        p.type === 'TRANSFER_OUTBOUND' ||
        p.type === 'RETURN_INWARD' ||
        p.type === 'RETURN_OUTWARD' ||
        p.type === 'RETURN'
    );
    return {
      reqCount: requisitions.length,
      openReqCount: openRequisitions.length,
      reqValue: requisitions.reduce((a, p) => a + p.totalAmount, 0),
      poCount: pos.length,
      openPoCount: openPos.length,
      poValue: pos.reduce((a, p) => a + p.totalAmount, 0),
      grnCount: grns.length,
      grnValue: grns.reduce((a, p) => a + p.totalAmount, 0),
      putawayCount: putaways.length,
      putawayValue: putaways.reduce((a, p) => a + p.totalAmount, 0),
      moveCount: movements.length,
      moveValue: movements.reduce((a, p) => a + p.totalAmount, 0),
    };
  }, [purchases]);

  if (!effectiveShopData || !session || !shop) return null;

  const syncWorkspace = async () => {
    if (onActionComplete) {
      await onActionComplete();
    }
    if (!overrideShopData || activeShopData?.shop.id === shop.id) {
      await refreshActiveShop();
    }
  };

  const activeDef = getWorkflowDef(purType);
  const warehouses = shop.warehouses?.length ? shop.warehouses : ['Main Store'];
  const inboundWorkflows = WORKFLOW_DEFS.filter((w) => w.group === 'inbound');
  const movementWorkflows = WORKFLOW_DEFS.filter((w) => w.group === 'movement');
  const canUsePrn = isShopModuleEnabled(shop, 'prn');
  const canUsePo = isShopModuleEnabled(shop, 'po');
  const canUseGr = isShopModuleEnabled(shop, 'gr');
  const canUseSuppliers = isShopModuleEnabled(shop, 'suppliers');

  const openNewDocModal = (presetType?: PurchaseDocumentType) => {
    const rawRequested =
      presetType || getDefaultCreateTypeForScope(scopedView, isDeveloper);
    const requestedType = doesPurchaseMatchScope(rawRequested, scopedView)
      ? rawRequested
      : getDefaultCreateTypeForScope(scopedView, isDeveloper);
    const chosenType = canManageProcurementDocType(requestedType, isDeveloper)
      ? requestedType
      : 'PR';
    if (!canManageProcurementDocType(chosenType, isDeveloper)) {
      setErrorNotice(
        language === 'bn'
          ? 'PO এবং GRN কার্যক্রম কেন্দ্রীয়ভাবে পরিচালিত হয়।'
          : 'PO and GRN actions are managed centrally.'
      );
      return;
    }
    setConvertingPrnSource(null);
    setPurType(chosenType);
    setSupplierId(
      chosenType === 'PURCHASE' || chosenType === 'PO' || chosenType === 'GRN'
        ? suppliers[0]?.id || ''
        : ''
    );
    setWarehouseFrom(chosenType === 'TRANSFER_OUTBOUND' ? warehouses[0] : 'Receiving Bay');
    setWarehouseTo(chosenType === 'TRANSFER_OUTBOUND' ? 'Branch / Kitchen' : warehouses[0]);
    setExpectedDate('');
    setChallanNo('');
    setDepartment('');
    setRequestedBy(session.actorName || '');
    setScanLineInput('');
    if (chosenType === 'PR_CASH') {
      setPaymentMethod('Cash');
    }
    setItems(
      purchaseEligibleProducts[0]
        ? [
            {
              productId: purchaseEligibleProducts[0].id,
              qty: 1,
              unit: purchaseEligibleProducts[0].baseUnit,
              unitPrice:
                chosenType === 'PR' || chosenType === 'PR_CASH'
                  ? 0
                  : purchaseEligibleProducts[0].purchasePrice,
            },
          ]
        : []
    );
    setDiscount(0);
    setCharges(0);
    setPaidAmount(0);
    setPurNote('');
    setErrorNotice('');
    setShowPurchaseModal(true);
  };

  const openConvertPrnToPoModal = (prn: Purchase) => {
    if (!isDeveloper) {
      setErrorNotice('Converting an approved PRN into a Purchase Order (PO) is managed centrally.');
      return;
    }
    setConvertingPrnSource(prn);
    setPurType('PO');
    setSupplierId(prn.supplierId || suppliers[0]?.id || '');
    setWarehouseFrom('Supplier Delivery');
    setWarehouseTo(prn.warehouseTo || warehouses[0]);
    setExpectedDate(prn.expectedDate || '');
    setChallanNo('');
    setDepartment(prn.department || '');
    setRequestedBy(prn.requestedBy || session.actorName);
    setScanLineInput('');
    setItems(
      prn.items.map((item) => {
        const ordered = item.orderedQty ?? item.qty;
        const alreadyRcvd = item.receivedQty ?? 0;
        const remaining = Math.max(0.01, ordered - alreadyRcvd);
        return {
          productId: item.productId,
          qty: remaining,
          unit: item.unit,
          unitPrice: item.unitPrice,
        };
      })
    );
    setDiscount(prn.discount || 0);
    setCharges(prn.charges || 0);
    setPaidAmount(0);
    setPaymentMethod(prn.type === 'PR_CASH' ? 'Cash' : 'Bank');
    setPurNote(prn.note ? `From PRN ${prn.referenceNo} · ${prn.note}` : `From PRN ${prn.referenceNo}`);
    setErrorNotice('');
    setShowPurchaseModal(true);
  };

  const handleScanAddLine = () => {
    if (!scanLineInput.trim()) return;
    const found = findProductByScanQuery(purchaseEligibleProducts, scanLineInput);
    if (!found) {
      setErrorNotice(
        language === 'bn'
          ? `"${scanLineInput}" দিয়ে এই দোকানের কোনো পণ্য পাওয়া যায়নি।`
          : `No catalog product matched "${scanLineInput}".`
      );
      return;
    }
    setErrorNotice('');
    setItems((prev) => {
      const idx = prev.findIndex((r) => r.productId === found.id && r.unit === found.baseUnit);
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, qty: r.qty + 1 } : r));
      }
      return [
        ...prev,
        {
          productId: found.id,
          qty: 1,
          unit: found.baseUnit,
          unitPrice: purType === 'PR' || purType === 'PR_CASH' ? 0 : found.purchasePrice,
        },
      ];
    });
    setScanLineInput('');
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    const effectiveType = convertingPrnSource ? 'PO' : purType;
    if (!canManageProcurementDocType(effectiveType, isDeveloper)) {
      setErrorNotice('PO, GRN, and Putaway actions are managed centrally.');
      return;
    }
    const effectiveDef = getWorkflowDef(effectiveType);
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (effectiveDef.requiresSupplier && !supplier) {
      setErrorNotice(
        language === 'bn'
          ? 'এই ডকুমেন্টের জন্য অনুগ্রহ করে একটি সরবরাহকারী নির্বাচন করুন।'
          : 'Please select a supplier for this document type.'
      );
      return;
    }

    setBusy(true);
    setNotice('');
    setErrorNotice('');
    try {
      const builtItems: PurchaseItem[] = items
        .map((row): PurchaseItem | null => {
          const prod = products.find((p) => p.id === row.productId);
          if (!prod) return null;
          const baseQty = convertToBaseQty(row.qty, row.unit, prod.baseUnit, prod.unitConversions);
          const isOrderTrack = effectiveType === 'PO' || effectiveType === 'PR' || effectiveType === 'PR_CASH';
          return {
            productId: prod.id,
            productName: prod.nameEn,
            productNumber: prod.productNumber,
            productCode: prod.code,
            qty: row.qty,
            ...(isOrderTrack
              ? { orderedQty: row.qty, receivedQty: 0, rejectedQty: 0 }
              : {}),
            unit: row.unit,
            baseQty,
            unitPrice: row.unitPrice,
            total: Number((row.qty * row.unitPrice).toFixed(2)),
          };
        })
        .filter((x): x is PurchaseItem => Boolean(x));

      const refPrefix = effectiveType === 'PR' ? 'PRN' : effectiveType === 'PR_CASH' ? 'PRN-CASH' : effectiveType;
      const refNo = `${shop.shopCode}-${refPrefix}-${String(purchases.length + 1).padStart(4, '0')}`;
      const status = resolveStatusForType(effectiveType);
      const isPending =
        effectiveType === 'PO' || effectiveType === 'PR' || effectiveType === 'PENDING_PUTAWAY';
      const resolvedPaid =
        effectiveType === 'PR_CASH'
          ? paidAmount > 0
            ? paidAmount
            : totalAmount
          : isPending
            ? 0
            : paidAmount;
      const resolvedDue =
        effectiveType === 'PR_CASH' || isPending || !supplier
          ? 0
          : Number(Math.max(0, totalAmount - resolvedPaid).toFixed(2));
      const partyDisplay =
        supplier?.company ||
        supplier?.name ||
        (effectiveDef.hasWarehouseRoute
          ? `${warehouseFrom || 'External'} → ${warehouseTo || 'Main Store'}`
          : effectiveType === 'PR_CASH'
            ? department
              ? `Cash PRN (${department})`
              : 'Cash Requisition'
            : department
              ? `Internal (${department})`
              : 'Internal Store');

      const payload: Omit<Purchase, 'id'> = {
        shopId: shop.id,
        referenceNo: refNo,
        type: effectiveType,
        supplierId: supplier?.id || '',
        supplierName: partyDisplay,
        items: builtItems,
        subtotal,
        discount,
        charges,
        totalAmount,
        paidAmount: resolvedPaid,
        dueAmount: resolvedDue,
        paymentMethod: effectiveType === 'PR_CASH' ? 'Cash' : paymentMethod,
        status,
        warehouseFrom: effectiveDef.hasWarehouseRoute ? warehouseFrom : undefined,
        warehouseTo:
          effectiveDef.hasWarehouseRoute || effectiveDef.hasDeliveryWarehouse
            ? warehouseTo
            : undefined,
        expectedDate: expectedDate.trim() || undefined,
        challanNo: challanNo.trim() || undefined,
        department: department.trim() || undefined,
        requestedBy: requestedBy.trim() || undefined,
        cashPrepaid: effectiveType === 'PR_CASH',
        date: todayISO(),
        note: purNote.trim(),
        createdAt: new Date().toISOString(),
      };

      const created = convertingPrnSource
        ? await convertPrnToPoTransaction(
            shop.id,
            convertingPrnSource.id,
            payload,
            session.actorName,
            session.role
          )
        : await executePurchaseTransaction(shop.id, payload, session.actorName, session.role);

      if (!convertingPrnSource && (effectiveType === 'PR' || effectiveType === 'PR_CASH')) {
        await recordPlatformAuditNotification({
          actorName: session.actorName,
          actorUsername: session.actorUsername,
          actorRole: session.role,
          shopId: shop.id,
          shopCode: shop.shopCode,
          shopName: shop.name,
          module: 'Purchase Requests',
          action: 'PRN_SUBMITTED',
          details: `New Purchase Request ${refNo} (${builtItems.length} items · ৳${totalAmount}) awaiting Developer approval.`,
          changes: builtItems.map((it) => `${it.productName}: ${it.qty} ${it.unit}`),
          severity: 'warning',
        }).catch(() => {});
      }

      setShowPurchaseModal(false);
      setConvertingPrnSource(null);
      setItems([]);
      setDiscount(0);
      setCharges(0);
      setPaidAmount(0);
      setPurNote('');
      await syncWorkspace();
      setNotice(
        convertingPrnSource
          ? `Converted PRN ${convertingPrnSource.referenceNo} into Purchase Order (${refNo}).`
          : effectiveType === 'PR' || effectiveType === 'PR_CASH'
            ? language === 'bn'
              ? `Purchase Request (${refNo}) অনুমোদনের জন্য পাঠানো হয়েছে। অনুমোদনের পর এটি GRN-এ চলে আসবে।`
              : `Purchase Request (${refNo}) submitted for approval. Once approved, it will appear in GRN.`
            : `${getWorkflowLabel(effectiveType, language)} (${refNo}) saved successfully.`
      );
      if (openInvoiceAfterSave) {
        setPreviewDoc(created);
      }
    } finally {
      setBusy(false);
    }
  };

  const openGrModal = (sourceDoc: Purchase, targetMode: 'GRN' | 'PENDING_PUTAWAY' = 'GRN') => {
    if (!isDeveloper) {
      setErrorNotice('PO Putaway and Receive GR actions are managed centrally.');
      return;
    }
    const lines: GrLineForm[] = sourceDoc.items.map((item) => {
      const ordered = item.orderedQty ?? item.qty;
      const alreadyReceived = item.receivedQty ?? 0;
      const alreadyRejected = item.rejectedQty ?? 0;
      const remaining = Math.max(0, Number((ordered - alreadyReceived - alreadyRejected).toFixed(4)));
      const matchedProd = products.find((p) => p.id === item.productId);
      return {
        productId: item.productId,
        productName: item.productName,
        productNumber: item.productNumber || matchedProd?.productNumber,
        productCode: item.productCode || matchedProd?.code,
        unit: item.unit,
        orderedQty: ordered,
        alreadyReceivedQty: alreadyReceived,
        remainingQty: remaining,
        receiveQty: remaining > 0 ? remaining : ordered,
        rejectedQty: 0,
        unitPrice: item.unitPrice,
        expiryDate: '',
      };
    });

    setGrSourceDoc(sourceDoc);
    setGrTargetType(targetMode);
    setGrWarehouseTo(sourceDoc.warehouseTo || warehouses[0]);
    setGrChallanNo('');
    setGrLines(lines);
    setGrDiscount(0);
    setGrCharges(0);
    setGrPaidAmount(0);
    setGrPaymentMethod(sourceDoc.type === 'PR_CASH' || sourceDoc.cashPrepaid ? 'Cash' : 'Cash');
    setGrNote(`GR against ${sourceDoc.type} ${sourceDoc.referenceNo}`);
    setErrorNotice('');
  };

  const handleSubmitGrFromSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grSourceDoc) return;

    const validLines = grLines.filter((l) => l.receiveQty > 0 || l.rejectedQty > 0);
    if (validLines.length === 0) {
      setErrorNotice(
        language === 'bn'
          ? 'অন্তত একটি পণ্যের Receive Qty দিন।'
          : 'Please enter a positive Receive Qty for at least one line item.'
      );
      return;
    }

    const missingExpiry = validLines.filter(
      (l) => l.receiveQty > 0 && !l.expiryDate.trim()
    );
    if (missingExpiry.length > 0) {
      setErrorNotice(
        language === 'bn'
          ? `প্রতিটি পণ্যের মেয়াদোত্তীর্ণের তারিখ (Expiry Date) দেওয়া বাধ্যতামূলক। বাকি আছে: ${missingExpiry.map((m) => m.productName).join(', ')}`
          : `Expiry Date is mandatory for every product before receiving. Missing for: ${missingExpiry.map((m) => m.productName).join(', ')}`
      );
      return;
    }

    setBusy(true);
    setNotice('');
    setErrorNotice('');
    try {
      const builtItems: PurchaseItem[] = validLines.map((l) => {
        const prod = products.find((p) => p.id === l.productId);
        const baseQty = prod
          ? convertToBaseQty(l.receiveQty, l.unit, prod.baseUnit, prod.unitConversions)
          : l.receiveQty;
        return {
          productId: l.productId,
          productName: l.productName,
          productNumber: l.productNumber || prod?.productNumber,
          productCode: l.productCode || prod?.code,
          qty: l.receiveQty,
          orderedQty: l.orderedQty,
          receivedQty: l.receiveQty,
          rejectedQty: l.rejectedQty,
          unit: l.unit,
          baseQty,
          unitPrice: l.unitPrice,
          total: Number((l.receiveQty * l.unitPrice).toFixed(2)),
          expiryDate: l.expiryDate.trim() || undefined,
        };
      });

      const isPrepaidCash =
        grSourceDoc.type === 'PR_CASH' || Boolean(grSourceDoc.cashPrepaid);
      const targetPrefix = grTargetType === 'GRN' ? 'GR' : 'PUTAWAY';
      const targetRef = `${shop.shopCode}-${targetPrefix}-${String(purchases.length + 1).padStart(
        4,
        '0'
      )}`;
      const generatedPoRef =
        grSourceDoc.linkedPoRef ||
        (grSourceDoc.type === 'PO'
          ? grSourceDoc.referenceNo
          : `${shop.shopCode}-PO-${String(purchases.length + 1).padStart(4, '0')}`);
      const resolvedPaid =
        grTargetType === 'PENDING_PUTAWAY' || isPrepaidCash ? 0 : Math.max(0, grPaidAmount);
      const resolvedDue =
        grTargetType === 'PENDING_PUTAWAY' || isPrepaidCash || !grSourceDoc.supplierId
          ? 0
          : Number(Math.max(0, grTotalAmount - resolvedPaid).toFixed(2));

      const created = await executeGrnFromSourceTransaction(
        shop.id,
        grSourceDoc.id,
        {
          shopId: shop.id,
          referenceNo: targetRef,
          type: grTargetType,
          supplierId: grSourceDoc.supplierId || '',
          supplierName: grSourceDoc.supplierName,
          items: builtItems,
          subtotal: grSubtotal,
          discount: grDiscount,
          charges: grCharges,
          totalAmount: grTotalAmount,
          paidAmount: resolvedPaid,
          dueAmount: resolvedDue,
          paymentMethod: isPrepaidCash ? 'Cash' : grPaymentMethod,
          status: grTargetType === 'GRN' ? 'received' : 'pending_putaway',
          linkedPoRef: grTargetType === 'GRN' ? generatedPoRef : grSourceDoc.linkedPoRef,
          warehouseFrom: 'Supplier Delivery',
          warehouseTo: grWarehouseTo || warehouses[0],
          challanNo: grChallanNo.trim() || undefined,
          cashPrepaid: isPrepaidCash,
          date: todayISO(),
          note: grNote.trim() || `GR from ${grSourceDoc.referenceNo}`,
          createdAt: new Date().toISOString(),
        },
        session.actorName,
        session.role
      );

      setGrSourceDoc(null);
      await syncWorkspace();
      setNotice(
        grTargetType === 'GRN'
          ? language === 'bn'
            ? `GRN (${targetRef}) সম্পন্ন হয়েছে! স্টক ও মেয়াদোত্তীর্ণের তারিখ আপডেট হয়েছে। নতুন PO নম্বর: ${generatedPoRef}`
            : `Goods Receipt (${targetRef}) completed against ${grSourceDoc.referenceNo}. Stock & expiry dates updated. Generated PO Number: ${generatedPoRef}`
          : `Staged Putaway (${targetRef}) from ${grSourceDoc.referenceNo} in Receiving Bay.`
      );
      setPreviewDoc(created);
    } finally {
      setBusy(false);
    }
  };

  const handleApprovePrn = async (docItem: Purchase) => {
    if (!isDeveloper) return;
    setBusy(true);
    setNotice('');
    try {
      await updatePurchaseDocStatusTransaction(
        shop.id,
        docItem.id,
        'approved',
        session.actorName,
        session.role
      );
      await syncWorkspace();
      setNotice(`Approved PRN ${docItem.referenceNo}. Ready to convert to PO or receive via GR.`);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancelDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetDoc) return;
    const perms = getDocumentActionPermissions(cancelTargetDoc, isDeveloper, language);
    if (!perms.canCancelDoc) {
      setCancelTargetDoc(null);
      setErrorNotice('Cancelling PRNs, Purchase Orders, or approved documents is managed centrally.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await updatePurchaseDocStatusTransaction(
        shop.id,
        cancelTargetDoc.id,
        'cancelled',
        session.actorName,
        session.role,
        cancelReason.trim() ? `Cancelled: ${cancelReason.trim()}` : 'Cancelled'
      );
      const ref = cancelTargetDoc.referenceNo;
      setCancelTargetDoc(null);
      setCancelReason('');
      await syncWorkspace();
      setNotice(`Cancelled ${ref}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePutaway = async (docItem: Purchase) => {
    if (!isDeveloper) {
      setErrorNotice('Completing Putaway actions is managed centrally.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const updated = await completePendingPutawayTransaction(
        shop.id,
        docItem.id,
        session.actorName,
        session.role,
        docItem.warehouseTo || warehouses[0]
      );
      await syncWorkspace();
      setNotice(`Completed putaway for ${docItem.referenceNo}. Stock added to inventory.`);
      setPreviewDoc(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const isEdit = Boolean(supForm.id);
      const existing = suppliers.find((s) => s.id === supForm.id);
      const id = supForm.id || makeId('sup');
      const sup: Supplier = {
        id,
        shopId: shop.id,
        name: supForm.name.trim(),
        company: supForm.company.trim(),
        mobile: supForm.mobile.trim(),
        whatsapp: supForm.whatsapp.trim() || supForm.mobile.trim(),
        address: supForm.address.trim(),
        email: supForm.email.trim(),
        openingBalance: Number(supForm.openingBalance) || 0,
        totalPurchase: existing?.totalPurchase || 0,
        totalPaid: existing?.totalPaid || 0,
        currentDue: isEdit ? existing?.currentDue || 0 : Number(supForm.openingBalance) || 0,
        customFields: supForm.customFields,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'suppliers', sup);
      await syncWorkspace();
      setShowSupModal(false);
      setNotice(`Saved supplier "${sup.company || sup.name}".`);
    } finally {
      setBusy(false);
    }
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySup || supPayAmount <= 0) return;
    setBusy(true);
    try {
      await upsertShopSubdoc(shop.id, 'suppliers', {
        ...paySup,
        totalPaid: Number((paySup.totalPaid + supPayAmount).toFixed(2)),
        currentDue: Number((paySup.currentDue - supPayAmount).toFixed(2)),
      });
      const pay: PaymentRecord = {
        id: makeId('pay'),
        shopId: shop.id,
        ledgerType: 'supplier_payment',
        partyId: paySup.id,
        partyName: paySup.company || paySup.name,
        amount: supPayAmount,
        method: supPayMethod,
        reference: supPayRef || `SUP-${todayISO()}`,
        note: 'Supplier due settlement',
        date: todayISO(),
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'payments', pay);
      await logShopActivity(
        shop.id,
        'SUPPLIER_PAYMENT',
        'Suppliers',
        session.actorName,
        session.role,
        `Paid ৳${supPayAmount} to ${paySup.company || paySup.name}`
      );
      await syncWorkspace();
      setPaySup(null);
      setSupPayAmount(0);
      setNotice(`Recorded supplier payment of ${formatBDT(supPayAmount, language)}.`);
    } finally {
      setBusy(false);
    }
  };

  const filteredSuppliers = suppliers.filter((s) => {
    const q = search.toLowerCase();
    return (
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.company.toLowerCase().includes(q) ||
      s.mobile.includes(q)
    );
  });

  if (scopedView === 'prn' && prnNewMode) {
    return (
      <PurchaseRequisitionNewPage
        shop={shop}
        products={purchaseEligibleProducts}
        existingPurchases={purchases}
        session={session}
        language={language}
        docType={prnNewMode}
        onBack={() => setPrnNewMode(null)}
        onCreated={async (created) => {
          setPrnNewMode(null);
          await syncWorkspace();
          if (created.type === 'PR_CASH' && created.status === 'received') {
            setNotice(
              language === 'bn'
                ? `ক্যাশ পারচেজ রিসিভ সম্পন্ন! অটো PRN: ${created.referenceNo}${created.challanNo ? ` · ইনভয়েস: ${created.challanNo}` : ''} — আইটেমগুলো Sell (POS), Inventory ও সকল লিস্টে আপডেট হয়েছে।`
                : `Cash Purchase received! Auto PRN: ${created.referenceNo}${created.challanNo ? ` · Invoice No.: ${created.challanNo}` : ''} — items added to POS Sell list, Inventory, Barcodes & all linked lists.`
            );
          } else {
            setNotice(
              language === 'bn'
                ? `রিকুইজিশন ${created.referenceNo} সফলভাবে সাবমিট হয়েছে।`
                : `Purchase Requisition ${created.referenceNo} submitted successfully.`
            );
          }
          if (openInvoiceAfterSave) {
            setPreviewDoc(created);
          }
        }}
      />
    );
  }

  const allPrnDocs = purchases.filter((p) => p.type === 'PR' || p.type === 'PR_CASH');
  const prnTabCounts: Record<PrnStatusTab, number> = {
    all: allPrnDocs.length,
    open: allPrnDocs.filter((p) => getPrnStatusTabBucket(p.status) === 'open').length,
    approved: allPrnDocs.filter((p) => getPrnStatusTabBucket(p.status) === 'approved').length,
    partially_ordered: allPrnDocs.filter((p) => getPrnStatusTabBucket(p.status) === 'partially_ordered').length,
    closed: allPrnDocs.filter((p) => getPrnStatusTabBucket(p.status) === 'closed').length,
  };

  return (
    <div className="space-y-5">
      {/* Main Workspace (hidden on print when invoice modal is active) */}
      <div className={`space-y-5 ${previewDoc ? 'no-print' : ''}`}>
        {scopedView === 'prn' ? (
          <div className="space-y-4">
            {/* Dark Navy Header Banner matching Screenshot */}
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <div className="bg-[#0F172A] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-white shrink-0">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-display font-bold text-white leading-tight">
                      {language === 'bn' ? 'পারচেজ রিকুইজিশন (PRN)' : 'Purchase Requisition'}
                    </h2>
                    <div className="text-xs font-mono-num text-slate-300 mt-0.5">
                      {filteredPurchases.length} {language === 'bn' ? 'টি ফলাফল' : 'results'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToExcel(
                      filteredPurchases.map((p) => ({
                        PRNo: p.referenceNo,
                        Date: formatDDMMYYYY(p.date),
                        Subject: p.supplierName || p.note || 'Purchase Requisition',
                        Department: p.department || 'Operation',
                        Location: p.warehouseTo || warehouses[0],
                        ItemCount: p.items.length,
                        Status: getPrnStatusDisplayLabel(p.status, language === 'bn'),
                      })),
                      'PRN',
                      `${shop.shopCode}-prn-${todayISO()}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>
              </div>

              {/* Action Row matching Screenshot */}
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center gap-2.5 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setPrnNewMode('PR')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] hover:bg-[#0D5F59] text-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'নতুন যোগ করুন' : 'Add New'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrnNewMode('PR_CASH')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] hover:bg-[#166534] text-white transition-colors whitespace-nowrap"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn' ? 'পারচেজ রিকুইজিশন: নগদ' : 'Purchase Requisition: Cash'}
                  </span>
                </button>
                <div className="ml-auto flex items-center gap-1.5">
                  {[
                    { key: 'PRN_ALL' as DocFilterKey, label: language === 'bn' ? 'সব' : 'All Types' },
                    { key: 'PR' as DocFilterKey, label: 'PRN' },
                    { key: 'PR_CASH' as DocFilterKey, label: language === 'bn' ? 'নগদ PRN' : 'Cash PRN' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setTypeFilter(f.key)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        effectiveTypeFilter === f.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter & Date Range Bar */}
              <div className="px-5 py-4 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[220px] max-w-md">
                    <label className="sr-only">Search</label>
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus-within:border-[#133463] focus-within:bg-white">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={
                          language === 'bn'
                            ? 'PR নম্বর, বিষয়, বিভাগ খুঁজুন...'
                            : 'Search PR No, subject, department...'
                        }
                        className="w-full text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      From Date
                    </label>
                    <input
                      type="date"
                      value={prnFromDate}
                      onChange={(e) => setPrnFromDate(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#133463] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={prnToDate}
                      onChange={(e) => setPrnToDate(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#133463] focus:bg-white"
                    />
                  </div>
                  {(search || prnFromDate || prnToDate || prnStatusTab !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setPrnFromDate('');
                        setPrnToDate('');
                        setPrnStatusTab('all');
                        setTypeFilter('PRN_ALL');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Status Filter Tabs with Counts */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(
                    [
                      { key: 'all', label: language === 'bn' ? 'সকল' : 'All' },
                      { key: 'open', label: language === 'bn' ? 'খোলা' : 'Open' },
                      { key: 'approved', label: language === 'bn' ? 'অনুমোদিত' : 'Approved' },
                      { key: 'partially_ordered', label: language === 'bn' ? 'আংশিক অর্ডার' : 'Partially Ordered' },
                      { key: 'closed', label: language === 'bn' ? 'বন্ধ' : 'Closed' },
                    ] as { key: PrnStatusTab; label: string }[]
                  ).map((tab) => {
                    const active = prnStatusTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setPrnStatusTab(tab.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#1D6FA5] text-white border-[#1D6FA5]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`font-mono-num text-[11px] ${
                            active ? 'text-sky-100' : 'text-slate-500'
                          }`}
                        >
                          {prnTabCounts[tab.key]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {notice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {notice}
              </div>
            )}
            {errorNotice && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
                {errorNotice}
              </div>
            )}

            {/* Clean 9-Column PRN Table matching Screenshot */}
            <div className="erp-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold w-10">#</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">PR No</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Date</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Subject</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Department Name</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Location Name</th>
                      <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Item Count</th>
                      <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPurchases.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-12 text-center space-y-3">
                          <div className="text-xs text-slate-500">
                            {language === 'bn'
                              ? 'কোনো PRN (পারচেজ রিকুইজিশন) পাওয়া যায়নি।'
                              : 'No Purchase Requisitions match the current filters.'}
                          </div>
                          <button
                            type="button"
                            onClick={() => setPrnNewMode('PR')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] hover:bg-[#0D5F59] text-white"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{language === 'bn' ? 'প্রথম PRN তৈরি করুন' : 'Add New PRN'}</span>
                          </button>
                        </td>
                      </tr>
                    ) : (
                      filteredPurchases.map((p, idx) => {
                        const bucket = getPrnStatusTabBucket(p.status);
                        const statusLabel = getPrnStatusDisplayLabel(p.status, language === 'bn');
                        const perms = getDocumentActionPermissions(p, isDeveloper, language);
                        const subjectText =
                          p.supplierName && !p.supplierName.startsWith('Pending')
                            ? p.supplierName
                            : p.note || 'Purchase Requisition';
                        const statusClass =
                          bucket === 'approved'
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : bucket === 'open'
                              ? 'text-sky-700 bg-sky-50 border-sky-200'
                              : bucket === 'partially_ordered'
                                ? 'text-amber-700 bg-amber-50 border-amber-200'
                                : 'text-rose-700 bg-rose-50 border-rose-200';
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-4 py-3 font-mono-num text-slate-500">{idx + 1}</td>
                            <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {p.referenceNo}
                            </td>
                            <td className="px-4 py-3 font-mono-num text-slate-600 whitespace-nowrap">
                              {formatDDMMYYYY(p.date)}
                            </td>
                            <td className="px-4 py-3 text-slate-800 font-medium max-w-[260px] truncate">
                              {subjectText}
                            </td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {p.department || 'Operation'}
                            </td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {p.warehouseTo || warehouses[0]}
                            </td>
                            <td className="px-4 py-3 text-center font-mono-num font-medium text-slate-700">
                              {p.items.length}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${statusClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    bucket === 'approved'
                                      ? 'bg-emerald-500'
                                      : bucket === 'open'
                                        ? 'bg-sky-500 animate-pulse'
                                        : bucket === 'partially_ordered'
                                          ? 'bg-amber-500 animate-pulse'
                                          : 'bg-rose-500'
                                  }`}
                                />
                                <span>{statusLabel}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(p)}
                                  title={language === 'bn' ? 'প্রিভিউ / প্রিন্ট' : 'View PRN Document'}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1D6FA5] hover:bg-[#165A86] text-white transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {perms.canApprovePrn && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovePrn(p)}
                                    title="Approve PRN"
                                    className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {perms.canCancelDoc && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelReason('');
                                      setCancelTargetDoc(p);
                                    }}
                                    title={language === 'bn' ? 'বাতিল' : 'Cancel PRN'}
                                    className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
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
          </div>
        ) : (
        <>
        {/* Top Segmented Header & Quick Procurement Creation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {scopedView === 'po' ? (
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">
                {language === 'bn'
                  ? `PO — পারচেজ অর্ডার (${summaryStats.poCount})`
                  : `PO — Purchase Orders (${summaryStats.poCount})`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isDeveloper
                  ? language === 'bn'
                    ? 'এখানে কেবল PO (পারচেজ অর্ডার) পরিচালনা করা যাবে।'
                    : 'Manage Purchase Orders (PO) independently.'
                  : language === 'bn'
                    ? 'এখানে কেবল PO (পারচেজ অর্ডার) ও অ্যাকশনের স্ট্যাটাস দেখা যাবে।'
                    : 'Track Purchase Order (PO) status and action progress.'}
              </p>
            </div>
          ) : (
            <div className="erp-segmented">
              <button
                type="button"
                onClick={() => setSubTab('purchases')}
                className={`erp-segment-btn ${
                  effectiveSubTab === 'purchases' ? 'erp-segment-active' : 'erp-segment-idle'
                }`}
              >
                {language === 'bn'
                  ? `PO, PRN, GR ও চালান (${purchases.length})`
                  : `PO, PRN, GR & Documents (${purchases.length})`}
              </button>
              {canUseSuppliers && (
                <button
                  type="button"
                  onClick={() => setSubTab('suppliers')}
                  className={`erp-segment-btn ${
                    effectiveSubTab === 'suppliers' ? 'erp-segment-active' : 'erp-segment-idle'
                  }`}
                >
                  {language === 'bn'
                    ? `সরবরাহকারী ও লেজার (${suppliers.length})`
                    : `Suppliers & Ledger (${suppliers.length})`}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel(
                  filteredPurchases.map((p) => ({
                    Reference: p.referenceNo,
                    Type: getWorkflowLabel(p.type, language),
                    Date: p.date,
                    ChallanNo: p.challanNo || '',
                    LinkedPRN: p.linkedPrnRef || '',
                    LinkedPO: p.linkedPoRef || '',
                    PartyOrRoute: p.supplierName,
                    FromWarehouse: p.warehouseFrom || '',
                    ToWarehouse: p.warehouseTo || '',
                    Total: p.totalAmount,
                    Paid: p.paidAmount,
                    Due: p.dueAmount,
                    Status: p.status,
                  })),
                  scopedView === 'po' ? 'PO' : 'Procurement',
                  `${shop.shopCode}-${scopedView || 'procurement'}-${todayISO()}`
                )
              }
              className="erp-btn-secondary"
            >
              <Download className="w-4 h-4" />
              <span>Export Excel</span>
            </button>

            {effectiveSubTab === 'purchases' ? (
              <>
                {canUsePrn && !scopedView && (
                  <button
                    type="button"
                    onClick={() => openNewDocModal('PR')}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 inline-flex items-center gap-1.5"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>+ PRN</span>
                  </button>
                )}
                {canUsePo && isDeveloper && (!scopedView || scopedView === 'po') && (
                  <button
                    type="button"
                    onClick={() => openNewDocModal('PO')}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>+ PO</span>
                  </button>
                )}
                {canUseGr && isDeveloper && !scopedView && (
                  <button
                    type="button"
                    onClick={() => openNewDocModal('GRN')}
                    className="erp-btn-primary"
                  >
                    <Truck className="w-4 h-4" />
                    <span>+ GR / Receive</span>
                  </button>
                )}
              </>
            ) : canUseSuppliers ? (
              <button
                type="button"
                onClick={() => {
                  setSupForm({
                    id: '',
                    name: '',
                    company: '',
                    mobile: '',
                    whatsapp: '',
                    address: '',
                    email: '',
                    openingBalance: 0,
                    customFields: {},
                  });
                  setShowSupModal(true);
                }}
                className="erp-btn-primary"
              >
                <Plus className="w-4 h-4" />
                <span>Add Supplier</span>
              </button>
            ) : null}
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            {notice}
          </div>
        )}
        {errorNotice && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
            {errorNotice}
          </div>
        )}

        {effectiveSubTab === 'purchases' && (
          <div className="space-y-4">
            {!isDeveloper &&
              (effectiveTypeFilter === 'PO' ||
                effectiveTypeFilter === 'PENDING_PUTAWAY' ||
                effectiveTypeFilter === 'ALL') && (
              <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {language === 'bn'
                    ? 'PO ও স্ট্যাটাস ভিউ: এখানে অর্ডারের অবস্থা ও রিসিভিং অগ্রগতি দেখুন। নতুন PO তৈরি, Putaway, Receive GR এবং Cancel কার্যক্রম কেন্দ্রীয়ভাবে পরিচালিত হয়।'
                    : 'PO & Action Status View: Track order status and receiving progress here. Creating POs, Putaway, Receive GR, and Cancel actions are managed centrally.'}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-white border border-slate-200 text-slate-700 whitespace-nowrap">
                  {language === 'bn' ? 'কেবল স্ট্যাটাস ভিউ' : 'Status View Only'}
                </span>
              </div>
            )}

            {scopedView === 'po' ? (
              <div className="space-y-3">
                {/* Active PO Lifecycle Status Overview */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    {
                      key: 'ordered' as const,
                      label: language === 'bn' ? 'অর্ডারকৃত (Active)' : 'Ordered (Open)',
                      count: purchases.filter((d) => d.type === 'PO' && d.status === 'ordered').length,
                      dot: 'bg-indigo-500 animate-pulse',
                      border: 'border-indigo-200 bg-indigo-50/50',
                      text: 'text-indigo-700',
                    },
                    {
                      key: 'partially_received' as const,
                      label: language === 'bn' ? 'আংশিক গৃহীত' : 'Partially Received',
                      count: purchases.filter((d) => d.type === 'PO' && d.status === 'partially_received').length,
                      dot: 'bg-amber-500 animate-pulse',
                      border: 'border-amber-200 bg-amber-50/50',
                      text: 'text-amber-800',
                    },
                    {
                      key: 'received' as const,
                      label: language === 'bn' ? 'সম্পন্ন (Received)' : 'Completed',
                      count: purchases.filter((d) => d.type === 'PO' && d.status === 'received').length,
                      dot: 'bg-emerald-500',
                      border: 'border-emerald-200 bg-emerald-50/50',
                      text: 'text-emerald-700',
                    },
                    {
                      key: 'cancelled' as const,
                      label: language === 'bn' ? 'বাতিল' : 'Cancelled',
                      count: purchases.filter((d) => d.type === 'PO' && d.status === 'cancelled').length,
                      dot: 'bg-rose-500',
                      border: 'border-rose-200 bg-rose-50/50',
                      text: 'text-rose-700',
                    },
                    {
                      key: 'all' as const,
                      label: language === 'bn' ? 'মোট PO' : 'Total POs',
                      count: summaryStats.poCount,
                      dot: 'bg-slate-600',
                      border: 'border-slate-200 bg-white',
                      text: 'text-slate-900',
                    },
                  ].map((card) => (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => setPoStatusFilter(card.key)}
                      className={`text-left rounded-xl border p-3 transition-all ${card.border} ${
                        poStatusFilter === card.key
                          ? 'ring-2 ring-emerald-600/30 shadow-xs'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${card.dot}`} />
                        <span className="truncate">{card.label}</span>
                      </div>
                      <div className={`text-xl font-display font-bold font-mono-num mt-1 ${card.text}`}>
                        {card.count}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="erp-card p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-[240px] flex-1 max-w-md bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        language === 'bn'
                          ? 'PO নম্বর, সরবরাহকারী, গুদাম খুঁজুন...'
                          : 'Search PO ref, supplier, warehouse...'
                      }
                      className="w-full text-xs bg-transparent focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { key: 'all' as const, label: `${language === 'bn' ? 'সকল PO' : 'All PO'} (${summaryStats.poCount})` },
                      { key: 'ordered' as const, label: `${language === 'bn' ? 'অর্ডারকৃত' : 'Ordered'} (${purchases.filter((d) => d.type === 'PO' && d.status === 'ordered').length})` },
                      { key: 'partially_received' as const, label: `${language === 'bn' ? 'আংশিক' : 'Partial'} (${purchases.filter((d) => d.type === 'PO' && d.status === 'partially_received').length})` },
                      { key: 'received' as const, label: `${language === 'bn' ? 'সম্পন্ন' : 'Received'} (${purchases.filter((d) => d.type === 'PO' && d.status === 'received').length})` },
                      { key: 'cancelled' as const, label: `${language === 'bn' ? 'বাতিল' : 'Cancelled'} (${purchases.filter((d) => d.type === 'PO' && d.status === 'cancelled').length})` },
                    ].map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => setPoStatusFilter(btn.key)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          poStatusFilter === btn.key
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                    {isDeveloper && (
                      <button
                        type="button"
                        onClick={() => openNewDocModal('PO')}
                        className="erp-btn-primary py-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'নতুন PO' : 'New Purchase Order (PO)'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* 5-Column Procurement Lifecycle Summary Strip (PRN -> PO -> GR -> Putaway -> Transfers) */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <button
                    type="button"
                    onClick={() => setTypeFilter('PRN_ALL')}
                    className={`text-left erp-card p-3.5 transition-colors ${
                      effectiveTypeFilter === 'PRN_ALL' || effectiveTypeFilter === 'PR' || effectiveTypeFilter === 'PR_CASH'
                        ? 'border-sky-400 ring-1 ring-sky-200'
                        : 'hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                      <span>{language === 'bn' ? '১. PRN (রিকুইজিশন)' : '1. PRN (Requisitions)'}</span>
                      {summaryStats.openReqCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-100 text-sky-800 rounded">
                          {summaryStats.openReqCount} open
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-xl font-display font-bold font-mono-num text-sky-700">
                        {summaryStats.reqCount}
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {formatBDT(summaryStats.reqValue, language)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTypeFilter('PO')}
                    className={`text-left erp-card p-3.5 transition-colors ${
                      effectiveTypeFilter === 'PO'
                        ? 'border-indigo-400 ring-1 ring-indigo-200'
                        : 'hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                      <span>{language === 'bn' ? '২. PO (পারচেজ অর্ডার)' : '2. PO (Purchase Orders)'}</span>
                      {summaryStats.openPoCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-100 text-indigo-800 rounded">
                          {summaryStats.openPoCount} active
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-xl font-display font-bold font-mono-num text-indigo-700">
                        {summaryStats.poCount}
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {formatBDT(summaryStats.poValue, language)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTypeFilter('GR_ALL')}
                    className={`text-left erp-card p-3.5 transition-colors ${
                      effectiveTypeFilter === 'GR_ALL' || effectiveTypeFilter === 'GRN' || effectiveTypeFilter === 'PURCHASE'
                        ? 'border-emerald-400 ring-1 ring-emerald-200'
                        : 'hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-500">
                      {language === 'bn' ? '৩. GR / জিআরএন ও ক্রয়' : '3. GR / GRN & Direct'}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-xl font-display font-bold font-mono-num text-emerald-700">
                        {summaryStats.grnCount}
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {formatBDT(summaryStats.grnValue, language)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTypeFilter('PENDING_PUTAWAY')}
                    className={`text-left erp-card p-3.5 transition-colors ${
                      effectiveTypeFilter === 'PENDING_PUTAWAY'
                        ? 'border-amber-400 ring-1 ring-amber-200'
                        : 'hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-500">
                      {language === 'bn' ? 'পেন্ডিং পুটঅ্যাওয়ে' : 'Pending Putaway'}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-xl font-display font-bold font-mono-num text-amber-700">
                        {summaryStats.putawayCount}
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {formatBDT(summaryStats.putawayValue, language)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTypeFilter('MOVEMENTS_ALL')}
                    className={`text-left erp-card p-3.5 transition-colors col-span-2 lg:col-span-1 ${
                      effectiveTypeFilter === 'MOVEMENTS_ALL'
                        ? 'border-slate-400 ring-1 ring-slate-200'
                        : 'hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-500">
                      {language === 'bn' ? 'ট্রান্সফার ও রিটার্ন' : 'Transfers & Returns'}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-xl font-display font-bold font-mono-num text-slate-900">
                        {summaryStats.moveCount}
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {formatBDT(summaryStats.moveValue, language)}
                      </span>
                    </div>
                  </button>
                </div>

                {/* Organized Workflow Groups & Search Toolbar */}
                <div className="erp-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-[240px] flex-1 max-w-md bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                      <Search className="w-4 h-4 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search PRN / PO / GR ref, challan, party, department..."
                        className="w-full text-xs bg-transparent focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTypeFilter('ALL')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          effectiveTypeFilter === 'ALL'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        All Documents ({purchases.length})
                      </button>
                      {effectiveTypeFilter !== 'ALL' &&
                        effectiveTypeFilter !== 'PRN_ALL' &&
                        effectiveTypeFilter !== 'GR_ALL' &&
                        effectiveTypeFilter !== 'MOVEMENTS_ALL' &&
                        canManageProcurementDocType(effectiveTypeFilter, isDeveloper) && (
                          <button
                            type="button"
                            onClick={() => openNewDocModal(effectiveTypeFilter)}
                            className="erp-btn-primary py-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>New {getWorkflowLabel(effectiveTypeFilter, language)}</span>
                          </button>
                        )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-500">
                        {language === 'bn'
                          ? 'প্রকিউরমেন্ট চক্র: PRN → PO → GR / পুটঅ্যাওয়ে'
                          : 'Procurement Cycle: PRN → PO → GR / Putaway'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inboundWorkflows.map((wf) => {
                          const count = workflowCounts[wf.type] || 0;
                          const active = effectiveTypeFilter === wf.type;
                          return (
                            <button
                              key={wf.type}
                              type="button"
                              onClick={() => setTypeFilter(wf.type)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {language === 'bn' ? wf.shortLabelBn : wf.shortLabelEn} · {count}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-500">
                        {language === 'bn'
                          ? 'গুদাম ট্রান্সফার ও রিটার্ন'
                          : 'Warehouse Transfers & Returns'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {movementWorkflows.map((wf) => {
                          const count = workflowCounts[wf.type] || 0;
                          const active = effectiveTypeFilter === wf.type;
                          return (
                            <button
                              key={wf.type}
                              type="button"
                              onClick={() => setTypeFilter(wf.type)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {language === 'bn' ? wf.shortLabelBn : wf.shortLabelEn} · {count}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Operations Documents & Invoices Table */}
            <div className="erp-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Reference & Date</th>
                      <th className="erp-th">Workflow & Links</th>
                      <th className="erp-th">Party / Dept / Warehouse</th>
                      <th className="erp-th text-right">Qty / Progress</th>
                      <th className="erp-th text-right">Total</th>
                      <th className="erp-th text-right">Paid / Due</th>
                      <th className="erp-th">Status</th>
                      <th className="erp-th text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPurchases.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center space-y-2.5">
                          <div className="text-xs sm:text-sm text-slate-600">
                            {scopedView === 'po'
                              ? language === 'bn'
                                ? 'এখনো কোনো PO (পারচেজ অর্ডার) পাওয়া যায়নি।'
                                : 'No PO (Purchase Order) documents found.'
                              : language === 'bn'
                                ? 'এই ক্যাটাগরিতে এখনো কোনো PRN, PO বা GR ডকুমেন্ট নেই।'
                                : 'No documents recorded for this workflow yet.'}
                          </div>
                          {(() => {
                            const emptyTargetType: PurchaseDocumentType =
                              effectiveTypeFilter === 'ALL' ||
                              effectiveTypeFilter === 'PRN_ALL' ||
                              effectiveTypeFilter === 'GR_ALL' ||
                              effectiveTypeFilter === 'MOVEMENTS_ALL'
                                ? effectiveTypeFilter === 'PRN_ALL'
                                  ? 'PR'
                                  : effectiveTypeFilter === 'GR_ALL'
                                    ? 'GRN'
                                    : isDeveloper
                                      ? 'PO'
                                      : 'PR'
                                : effectiveTypeFilter;
                            if (!canManageProcurementDocType(emptyTargetType, isDeveloper)) {
                              return (
                                <div className="text-xs text-slate-500">
                                  {language === 'bn'
                                    ? 'PO ও GRN অ্যাকশন কেন্দ্রীয়ভাবে পরিচালিত হয়।'
                                    : 'PO and GRN actions are managed centrally.'}
                                </div>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() => openNewDocModal(emptyTargetType)}
                                className="erp-btn-primary"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>
                                  {effectiveTypeFilter === 'PRN_ALL'
                                    ? '+ Create PRN'
                                    : effectiveTypeFilter === 'GR_ALL'
                                      ? '+ Create GR / GRN'
                                      : effectiveTypeFilter === 'PO'
                                        ? '+ Create PO'
                                        : isDeveloper
                                          ? 'Create First Document'
                                          : '+ Create PRN'}
                                </span>
                              </button>
                            );
                          })()}
                        </td>
                      </tr>
                    ) : (
                      filteredPurchases.map((p) => {
                        const wf = getWorkflowDef(p.type);
                        const statusMeta = getStatusBadgeMeta(p.status, language);
                        const isPrn = p.type === 'PR' || p.type === 'PR_CASH';
                        const isPo = p.type === 'PO';
                        const perms = getDocumentActionPermissions(p, isDeveloper, language);
                        const {
                          canApprovePrn,
                          canConvertPrnToPo,
                          canReceiveGr,
                          canStagePutaway,
                          canCompletePutaway,
                          canCancelDoc,
                          readOnlyStatusNote,
                        } = perms;

                        const totalOrderedQty = p.items.reduce(
                          (a, i) => a + (i.orderedQty ?? i.qty),
                          0
                        );
                        const totalRcvdQty = p.items.reduce((a, i) => a + (i.receivedQty ?? 0), 0);

                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="erp-td">
                              <div className="font-mono font-semibold text-slate-900">
                                {p.referenceNo}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {formatBDDate(p.date, language)}
                              </div>
                              {p.challanNo && (
                                <div className="font-mono text-[10px] text-emerald-700">
                                  Challan: {p.challanNo}
                                </div>
                              )}
                              {p.expectedDate && (isPo || isPrn) && (
                                <div className="font-mono text-[10px] text-slate-500">
                                  Due: {formatBDDate(p.expectedDate, language)}
                                </div>
                              )}
                            </td>

                            <td className="erp-td">
                              <div className={`font-semibold text-xs ${wf.statusTone}`}>
                                {getWorkflowLabel(p.type, language)}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {p.linkedPrnRef && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-sky-50 text-sky-700 border border-sky-200 rounded">
                                    PRN: {p.linkedPrnRef}
                                  </span>
                                )}
                                {p.linkedPoRef && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                                    PO: {p.linkedPoRef}
                                  </span>
                                )}
                                {p.linkedGrnRefs &&
                                  p.linkedGrnRefs.length > 0 &&
                                  p.linkedGrnRefs.map((ref) => (
                                    <span
                                      key={ref}
                                      className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200 rounded"
                                    >
                                      GR: {ref}
                                    </span>
                                  ))}
                                {p.cashPrepaid && p.type !== 'PR_CASH' && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-medium bg-cyan-50 text-cyan-800 border border-cyan-200 rounded">
                                    Cash Prepaid
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="erp-td text-slate-800">
                              <div className="font-medium text-slate-900">{p.supplierName}</div>
                              {(p.department || p.requestedBy) && (
                                <div className="text-[11px] text-slate-500">
                                  {p.department ? `${p.department}` : ''}
                                  {p.department && p.requestedBy ? ' · ' : ''}
                                  {p.requestedBy ? `Req: ${p.requestedBy}` : ''}
                                </div>
                              )}
                              {(p.warehouseFrom || p.warehouseTo) && (
                                <div className="text-[11px] text-slate-500">
                                  {p.warehouseFrom ? `${p.warehouseFrom} → ` : 'To: '}
                                  {p.warehouseTo || '—'}
                                </div>
                              )}
                            </td>

                            <td className="erp-td text-right font-mono-num text-slate-600">
                              <div>{p.items.length} items</div>
                              {(isPo || isPrn) && (
                                <div className="text-[11px] text-slate-500">
                                  {totalRcvdQty} / {totalOrderedQty} rcvd
                                </div>
                              )}
                            </td>

                            <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                              {formatBDT(p.totalAmount, language)}
                            </td>

                            <td className="erp-td text-right font-mono-num">
                              <div className="text-emerald-700">
                                {formatBDT(p.paidAmount, language)}
                              </div>
                              {p.dueAmount > 0 && (
                                <div className="text-[11px] text-amber-700">
                                  Due {formatBDT(p.dueAmount, language)}
                                </div>
                              )}
                            </td>

                            <td className="erp-td">
                              <div className="space-y-1.5 min-w-[138px]">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border whitespace-nowrap ${statusMeta.cls}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotCls} ${
                                      statusMeta.pulse ? 'animate-pulse' : ''
                                    }`}
                                  />
                                  <span>{statusMeta.label}</span>
                                </span>
                                {(isPo || isPrn) && totalOrderedQty > 0 && p.status !== 'cancelled' && (
                                  <div className="space-y-0.5">
                                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all ${
                                          totalRcvdQty >= totalOrderedQty
                                            ? 'bg-emerald-500'
                                            : totalRcvdQty > 0
                                              ? 'bg-amber-500'
                                              : 'bg-indigo-400'
                                        }`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            Math.round((totalRcvdQty / totalOrderedQty) * 100)
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                    <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-500">
                                      <span>
                                        {totalRcvdQty}/{totalOrderedQty} rcvd
                                      </span>
                                      <span>
                                        {Math.min(
                                          100,
                                          Math.round((totalRcvdQty / totalOrderedQty) * 100)
                                        )}
                                        %
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>

                            <td className="erp-td text-right">
                              <div className="flex justify-end items-center flex-wrap gap-1.5">
                                {readOnlyStatusNote && (
                                  <span
                                    className={`px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap ${
                                      p.status === 'received'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : p.status === 'cancelled'
                                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                                          : 'bg-sky-50 text-sky-700 border-sky-200'
                                    }`}
                                  >
                                    {readOnlyStatusNote}
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setTrackDoc(p)}
                                  title={language === 'bn' ? 'অবস্থা ও আইটেম ট্র্যাক করুন' : 'Track status & items'}
                                  className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-white text-slate-700 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{language === 'bn' ? 'ট্র্যাক' : 'Track'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleExportSingleDoc(p)}
                                  title={language === 'bn' ? 'Excel ডাউনলোড' : 'Download Excel'}
                                  className="px-2 py-1 text-[11px] font-medium border border-emerald-200 bg-emerald-50/60 text-emerald-800 rounded-md hover:bg-emerald-100 inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Excel</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(p)}
                                  className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-white text-slate-800 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Invoice</span>
                                </button>

                                {canCompletePutaway && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleCompletePutaway(p)}
                                    className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Complete Putaway</span>
                                  </button>
                                )}

                                {isPrn && p.status === 'requisition' && (
                                  <span className="px-2 py-1 text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded-md whitespace-nowrap">
                                    {language === 'bn' ? 'অনুমোদনের অপেক্ষায়' : 'Pending Approval'}
                                  </span>
                                )}

                                {canApprovePrn && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApprovePrn(p)}
                                    className="px-2 py-1 text-[11px] font-medium bg-teal-600 text-white rounded-md hover:bg-teal-700 inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Approve</span>
                                  </button>
                                )}

                                {canConvertPrnToPo && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => openConvertPrnToPoModal(p)}
                                    className="px-2 py-1 text-[11px] font-medium bg-indigo-600 text-white rounded-md hover:bg-indigo-700 inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <ArrowRight className="w-3 h-3" />
                                    <span>Create PO</span>
                                  </button>
                                )}

                                {canReceiveGr && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => openGrModal(p, 'GRN')}
                                      className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
                                    >
                                      <Truck className="w-3 h-3" />
                                      <span>Receive GR</span>
                                    </button>
                                    {canStagePutaway && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => openGrModal(p, 'PENDING_PUTAWAY')}
                                        className="px-2 py-1 text-[11px] font-medium bg-amber-600 text-white rounded-md hover:bg-amber-700 whitespace-nowrap"
                                      >
                                        Putaway
                                      </button>
                                    )}
                                  </>
                                )}

                                {canCancelDoc && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setCancelTargetDoc(p);
                                      setCancelReason('');
                                    }}
                                    className="px-2 py-1 text-[11px] font-medium border border-rose-200 text-rose-700 bg-rose-50 rounded-md hover:bg-rose-100 inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>Cancel</span>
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
          </div>
        )}

        {subTab === 'suppliers' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 max-w-md bg-white border border-slate-200 rounded-lg px-3 py-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier name, company, mobile..."
                className="w-full text-sm focus:outline-none bg-transparent"
              />
            </div>

            <div className="erp-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Company & Contact</th>
                      <th className="erp-th">Mobile / WhatsApp</th>
                      <th className="erp-th text-right">Total Purchase</th>
                      <th className="erp-th text-right">Total Paid</th>
                      <th className="erp-th text-right">Current Due</th>
                      <th className="erp-th text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSuppliers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                          No suppliers registered yet.
                        </td>
                      </tr>
                    ) : (
                      filteredSuppliers.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="erp-td">
                            <div className="font-medium text-slate-900">{s.company || s.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {s.name} · {s.address}
                            </div>
                          </td>
                          <td className="erp-td font-mono text-slate-600">{s.mobile}</td>
                          <td className="erp-td text-right font-mono-num">
                            {formatBDT(s.totalPurchase, language)}
                          </td>
                          <td className="erp-td text-right font-mono-num text-emerald-700">
                            {formatBDT(s.totalPaid, language)}
                          </td>
                          <td className="erp-td text-right font-mono-num font-semibold text-amber-700">
                            {formatBDT(s.currentDue, language)}
                          </td>
                          <td className="erp-td">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setPaySup(s);
                                  setSupPayAmount(Math.max(0, s.currentDue));
                                }}
                                className="px-3 py-1 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                              >
                                Pay Due
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteShopSubdoc(shop.id, 'suppliers', s.id);
                                  await syncWorkspace();
                                }}
                                className="p-1.5 text-rose-600 border border-slate-200 rounded-md hover:bg-rose-50"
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
                <span className="text-sm font-semibold text-slate-900">Supplier Payment Ledger</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Date</th>
                      <th className="erp-th">Supplier</th>
                      <th className="erp-th">Method</th>
                      <th className="erp-th">Ref</th>
                      <th className="erp-th text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments
                      .filter((p) => p.ledgerType === 'supplier_payment')
                      .slice(0, 20)
                      .map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="erp-td font-mono text-slate-600">
                            {formatBDDate(p.date, language)}
                          </td>
                          <td className="erp-td font-medium text-slate-800">{p.partyName}</td>
                          <td className="erp-td text-slate-600">{p.method}</td>
                          <td className="erp-td font-mono text-slate-500">{p.reference}</td>
                          <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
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
        </>
        )}
      </div>

      {/* NEW OPERATION / DOCUMENT OR CONVERT PRN -> PO MODAL */}
      {showPurchaseModal && (
        <div className="erp-modal-overlay no-print">
          <form onSubmit={handleCreatePurchase} className="erp-modal-panel max-w-4xl space-y-4 my-8">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-display font-semibold text-slate-900">
                  {convertingPrnSource
                    ? `Convert PRN (${convertingPrnSource.referenceNo}) → Purchase Order (PO)`
                    : `New Document · ${getWorkflowLabel(purType, language)}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {language === 'bn' ? activeDef.hintBn : activeDef.hintEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPurchaseModal(false);
                  setConvertingPrnSource(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorNotice && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {errorNotice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Workflow Type
                </label>
                <select
                  value={convertingPrnSource ? 'PO' : purType}
                  disabled={Boolean(convertingPrnSource)}
                  onChange={(e) => {
                    const nextType = e.target.value as PurchaseDocumentType;
                    setPurType(nextType);
                    if (nextType === 'PR_CASH') {
                      setPaymentMethod('Cash');
                    }
                    if (nextType === 'TRANSFER_OUTBOUND') {
                      setWarehouseFrom(warehouses[0]);
                      setWarehouseTo('Branch / Kitchen');
                    } else if (nextType === 'TRANSFER_INBOUND' || nextType === 'PENDING_PUTAWAY') {
                      setWarehouseFrom('Receiving Bay');
                      setWarehouseTo(warehouses[0]);
                    }
                  }}
                  className="erp-select disabled:bg-slate-100"
                >
                  <optgroup label={scopedView === 'prn' ? 'PRN Requisition Types' : scopedView === 'po' ? 'Purchase Order' : 'Procurement Cycle (PRN → PO → GR)'}>
                    {inboundWorkflows
                      .filter(
                        (wf) =>
                          canManageProcurementDocType(wf.type, isDeveloper) &&
                          doesPurchaseMatchScope(wf.type, scopedView)
                      )
                      .map((wf) => (
                        <option key={wf.type} value={wf.type}>
                          {wf.labelEn} {language === 'bn' ? `(${wf.labelBn})` : ''}
                        </option>
                      ))}
                  </optgroup>
                  {!scopedView && (
                    <optgroup label="Warehouse Transfers & Returns">
                      {movementWorkflows.map((wf) => (
                        <option key={wf.type} value={wf.type}>
                          {wf.labelEn} {language === 'bn' ? `(${wf.labelBn})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Supplier {activeDef.requiresSupplier ? '(Required)' : '(Optional)'}
                </label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="erp-select"
                  required={activeDef.requiresSupplier}
                >
                  <option value="">Internal / No Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.company || s.name} ({s.mobile})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Workflow-specific Metadata Fields (PRN Dept/Requester, PO Expected Date, GR Challan, Warehouses) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
              {(purType === 'PR' || purType === 'PR_CASH') && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Department / Section
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g., Main Store, Sales Counter"
                      className="erp-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Requested By
                    </label>
                    <input
                      type="text"
                      value={requestedBy}
                      onChange={(e) => setRequestedBy(e.target.value)}
                      placeholder="Staff / Manager name"
                      className="erp-input"
                    />
                  </div>
                </>
              )}

              {(purType === 'PO' || purType === 'PR' || purType === 'PR_CASH') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {purType === 'PO' ? 'Expected Delivery Date' : 'Required By Date'}
                  </label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="erp-input font-mono"
                  />
                </div>
              )}

              {(purType === 'GRN' || purType === 'PENDING_PUTAWAY' || purType === 'PURCHASE') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier Challan / Invoice No.
                  </label>
                  <input
                    type="text"
                    value={challanNo}
                    onChange={(e) => setChallanNo(e.target.value)}
                    placeholder="e.g., CH-2026-041"
                    className="erp-input font-mono"
                  />
                </div>
              )}

              {activeDef.hasWarehouseRoute && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    From Warehouse / Source
                  </label>
                  <input
                    type="text"
                    list="warehouse-options-list"
                    value={warehouseFrom}
                    onChange={(e) => setWarehouseFrom(e.target.value)}
                    className="erp-input"
                  />
                </div>
              )}

              {(activeDef.hasWarehouseRoute || activeDef.hasDeliveryWarehouse) && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {activeDef.hasWarehouseRoute
                      ? 'To Warehouse / Destination'
                      : 'Delivery Warehouse'}
                  </label>
                  <input
                    type="text"
                    list="warehouse-options-list"
                    value={warehouseTo}
                    onChange={(e) => setWarehouseTo(e.target.value)}
                    className="erp-input"
                  />
                </div>
              )}
              <datalist id="warehouse-options-list">
                {warehouses.map((w) => (
                  <option key={w} value={w} />
                ))}
                <option value="Receiving Bay" />
                <option value="Main Store" />
                <option value="Outlet / Counter" />
              </datalist>
            </div>

            <div className="space-y-2 border-y border-slate-200 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Line Items ({items.length}) · Catalog: {purchaseEligibleProducts.length} items
                </span>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                    <QrCode className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={scanLineInput}
                      onChange={(e) => setScanLineInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleScanAddLine();
                        }
                      }}
                      placeholder="Scan barcode / #001"
                      className="text-xs bg-transparent w-36 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleScanAddLine}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline px-1"
                    >
                      Add
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      purchaseEligibleProducts[0] &&
                      setItems([
                        ...items,
                        {
                          productId: purchaseEligibleProducts[0].id,
                          qty: 1,
                          unit: purchaseEligibleProducts[0].baseUnit,
                          unitPrice:
                            purType === 'PR' || purType === 'PR_CASH'
                              ? 0
                              : purchaseEligibleProducts[0].purchasePrice,
                        },
                      ])
                    }
                    className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    + Add Line
                  </button>
                </div>
              </div>

              {items.map((row, idx) => {
                const prod = products.find((p) => p.id === row.productId);
                const units = prod
                  ? Object.keys(prod.unitConversions || { [prod.baseUnit]: 1 })
                  : ['PCS'];
                const lineSum = row.qty * row.unitPrice;
                const isManualPrPrice = !convertingPrnSource && (purType === 'PR' || purType === 'PR_CASH');
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={row.productId}
                      onChange={(e) => {
                        const np = purchaseEligibleProducts.find((p) => p.id === e.target.value);
                        setItems(
                          items.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  productId: e.target.value,
                                  unit: np?.baseUnit || 'PCS',
                                  unitPrice: isManualPrPrice ? 0 : np?.purchasePrice || 0,
                                }
                              : r
                          )
                        );
                      }}
                      className="col-span-4 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {purchaseEligibleProducts.map((p, pIdx) => (
                        <option key={p.id} value={p.id}>
                          {formatProductNumber(p, pIdx)} · {p.nameEn}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      min={0.01}
                      value={row.qty}
                      onChange={(e) =>
                        setItems(
                          items.map((r, i) =>
                            i === idx ? { ...r, qty: Number(e.target.value) } : r
                          )
                        )
                      }
                      className="col-span-2 px-2 py-2 text-xs border border-slate-200 rounded-lg font-mono-num"
                    />
                    <select
                      value={row.unit}
                      onChange={(e) => {
                        const newU = e.target.value;
                        const factor = prod?.unitConversions?.[newU] ?? 1;
                        setItems(
                          items.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  unit: newU,
                                  unitPrice: isManualPrPrice
                                    ? r.unitPrice
                                    : Number(((prod?.purchasePrice || 0) * factor).toFixed(2)),
                                }
                              : r
                          )
                        );
                      }}
                      className="col-span-2 px-2 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {units.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      placeholder="0"
                      value={isManualPrPrice && row.unitPrice === 0 ? '' : row.unitPrice}
                      onChange={(e) =>
                        setItems(
                          items.map((r, i) =>
                            i === idx ? { ...r, unitPrice: Number(e.target.value) || 0 } : r
                          )
                        )
                      }
                      className="col-span-2 px-2 py-2 text-xs border border-slate-200 rounded-lg font-mono-num"
                    />
                    <div className="col-span-1 text-right font-mono-num text-[11px] font-medium text-slate-700">
                      {formatBDT(lineSum, language)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-600 text-xs text-center"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Discount (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="erp-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Additional Charges (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={charges}
                  onChange={(e) => setCharges(Number(e.target.value))}
                  className="erp-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  {purType === 'PO' || purType === 'PR' || purType === 'PENDING_PUTAWAY'
                    ? 'Paid (Posted on GR)'
                    : 'Paid Amount (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={purType === 'PO' || purType === 'PR' || purType === 'PENDING_PUTAWAY'}
                  value={
                    purType === 'PO' || purType === 'PR' || purType === 'PENDING_PUTAWAY'
                      ? 0
                      : paidAmount
                  }
                  onChange={(e) => setPaidAmount(Number(e.target.value))}
                  className="erp-input font-mono-num disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Method</label>
                <select
                  value={purType === 'PR_CASH' ? 'Cash' : paymentMethod}
                  disabled={purType === 'PR_CASH'}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="erp-select disabled:bg-slate-100"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Remarks / Note (Optional)</label>
                <input
                  type="text"
                  value={purNote}
                  onChange={(e) => setPurNote(e.target.value)}
                  placeholder="Reference details, driver, delivery terms..."
                  className="erp-input"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={openInvoiceAfterSave}
                  onChange={(e) => setOpenInvoiceAfterSave(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Open Custom Invoice Preview immediately after saving</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-sm font-semibold text-slate-900 font-mono-num">
                Total: {formatBDT(totalAmount, language)} ·{' '}
                {purType === 'PR_CASH'
                  ? `Cash Disbursement: ${formatBDT(paidAmount > 0 ? paidAmount : totalAmount, language)}`
                  : purType === 'PO' || purType === 'PR' || purType === 'PENDING_PUTAWAY'
                    ? 'No Stock / Due Impact Yet'
                    : `Due: ${formatBDT(Math.max(0, totalAmount - paidAmount), language)}`}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPurchaseModal(false);
                    setConvertingPrnSource(null);
                  }}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="erp-btn-primary">
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {convertingPrnSource
                      ? 'Issue PO from PRN'
                      : `Save ${getWorkflowLabel(purType, language)}`}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* DEDICATED GR (GOODS RECEIPT) VERIFICATION MODAL FROM PO OR PRN */}
      {grSourceDoc && (
        <div className="erp-modal-overlay no-print">
          <form onSubmit={handleSubmitGrFromSource} className="erp-modal-panel max-w-5xl space-y-4 my-8">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-display font-semibold text-slate-900">
                  {grTargetType === 'GRN'
                    ? `Receive Goods (GR / GRN) · Against ${grSourceDoc.referenceNo}`
                    : `Stage Putaway · Against ${grSourceDoc.referenceNo}`}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                    <Truck className="w-3.5 h-3.5 text-emerald-700" />
                    Supplier: {grSourceDoc.supplierName || 'Not Assigned'}
                  </span>
                  <span className="text-slate-500">
                    Source: <strong className="text-slate-700">{grSourceDoc.type}</strong>
                  </span>
                  <span className="text-indigo-700 font-medium">
                    · PO Number auto-generates on GRN receipt
                  </span>
                  {(grSourceDoc.type === 'PR_CASH' || grSourceDoc.cashPrepaid) && (
                    <span className="px-1.5 py-0.5 bg-cyan-50 text-cyan-800 border border-cyan-200 rounded font-medium">
                      Cash Prepaid
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGrSourceDoc(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorNotice && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {errorNotice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Receiving Mode
                </label>
                <select
                  value={grTargetType}
                  onChange={(e) => setGrTargetType(e.target.value as 'GRN' | 'PENDING_PUTAWAY')}
                  className="erp-select"
                >
                  <option value="GRN">Direct GR (Add to Stock & Ledger Now)</option>
                  <option value="PENDING_PUTAWAY">Stage in Receiving Bay (Pending Putaway)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Destination Warehouse
                </label>
                <input
                  type="text"
                  list="gr-warehouse-list"
                  value={grWarehouseTo}
                  onChange={(e) => setGrWarehouseTo(e.target.value)}
                  className="erp-input"
                  required
                />
                <datalist id="gr-warehouse-list">
                  {warehouses.map((w) => (
                    <option key={w} value={w} />
                  ))}
                  <option value="Main Store" />
                  <option value="Receiving Bay" />
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Supplier Challan / Delivery Note No.
                </label>
                <input
                  type="text"
                  value={grChallanNo}
                  onChange={(e) => setGrChallanNo(e.target.value)}
                  placeholder="e.g., CH-2026-102"
                  className="erp-input font-mono"
                />
              </div>
            </div>

            {/* Per-line Ordered vs Received vs Rejected Verification Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Item</th>
                    <th className="px-2 py-2 font-semibold text-right">Ordered</th>
                    <th className="px-2 py-2 font-semibold text-right">Prev Rcvd</th>
                    <th className="px-2 py-2 font-semibold text-right">Remaining</th>
                    <th className="px-2 py-2 font-semibold text-right">Receive Now</th>
                    <th className="px-2 py-2 font-semibold text-right">Rejected / Dmg</th>
                    <th className="px-2 py-2 font-semibold text-left">Expiry Date *</th>
                    <th className="px-2 py-2 font-semibold text-right">Unit Cost (৳)</th>
                    <th className="px-3 py-2 font-semibold text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grLines.map((line, idx) => (
                    <tr key={`${line.productId}-${idx}`}>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">
                          {line.productNumber ? `#${line.productNumber.replace(/^#/, '')} · ` : ''}
                          {line.productName}
                        </div>
                        {line.productCode && (
                          <div className="text-[10px] font-mono text-slate-400">
                            SKU: {line.productCode}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                        {line.orderedQty} {line.unit}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num text-slate-500">
                        {line.alreadyReceivedQty}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-semibold text-indigo-700">
                        {line.remainingQty}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={line.receiveQty}
                          onChange={(e) =>
                            setGrLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, receiveQty: Math.max(0, Number(e.target.value)) } : row
                              )
                            )
                          }
                          className="w-20 px-2 py-1 text-right text-xs border border-emerald-300 rounded font-mono-num bg-emerald-50/40"
                        />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={line.rejectedQty}
                          onChange={(e) =>
                            setGrLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, rejectedQty: Math.max(0, Number(e.target.value)) } : row
                              )
                            )
                          }
                          className="w-16 px-2 py-1 text-right text-xs border border-slate-200 rounded font-mono-num"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="date"
                          required={line.receiveQty > 0}
                          value={line.expiryDate}
                          onChange={(e) =>
                            setGrLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, expiryDate: e.target.value } : row
                              )
                            )
                          }
                          className={`px-2 py-1 text-xs border rounded font-mono ${
                            line.receiveQty > 0 && !line.expiryDate
                              ? 'border-rose-400 bg-rose-50/60'
                              : 'border-emerald-300 bg-white'
                          }`}
                        />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={line.unitPrice}
                          onChange={(e) =>
                            setGrLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, unitPrice: Math.max(0, Number(e.target.value)) } : row
                              )
                            )
                          }
                          className="w-20 px-2 py-1 text-right text-xs border border-slate-200 rounded font-mono-num"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num font-semibold text-slate-900">
                        {formatBDT(line.receiveQty * line.unitPrice, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Discount (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={grDiscount}
                  onChange={(e) => setGrDiscount(Number(e.target.value))}
                  className="erp-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Freight / Charges (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={grCharges}
                  onChange={(e) => setGrCharges(Number(e.target.value))}
                  className="erp-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  {grSourceDoc.type === 'PR_CASH' || grSourceDoc.cashPrepaid
                    ? 'Paid (Cash Prepaid on PRN)'
                    : grTargetType === 'PENDING_PUTAWAY'
                      ? 'Paid (After Putaway)'
                      : 'Paid Now (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={
                    grTargetType === 'PENDING_PUTAWAY' ||
                    grSourceDoc.type === 'PR_CASH' ||
                    Boolean(grSourceDoc.cashPrepaid)
                  }
                  value={
                    grTargetType === 'PENDING_PUTAWAY' ||
                    grSourceDoc.type === 'PR_CASH' ||
                    grSourceDoc.cashPrepaid
                      ? 0
                      : grPaidAmount
                  }
                  onChange={(e) => setGrPaidAmount(Number(e.target.value))}
                  className="erp-input font-mono-num disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Payment Method</label>
                <select
                  value={grPaymentMethod}
                  disabled={
                    grTargetType === 'PENDING_PUTAWAY' ||
                    grSourceDoc.type === 'PR_CASH' ||
                    Boolean(grSourceDoc.cashPrepaid)
                  }
                  onChange={(e) => setGrPaymentMethod(e.target.value as PaymentMethod)}
                  className="erp-select disabled:bg-slate-100"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">Inspection / GR Notes</label>
              <input
                type="text"
                value={grNote}
                onChange={(e) => setGrNote(e.target.value)}
                placeholder="Quality check remarks, shortage/damage notes, driver name..."
                className="erp-input"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-sm font-semibold text-slate-900 font-mono-num">
                GR Net Total: {formatBDT(grTotalAmount, language)}
                {grTargetType === 'GRN' &&
                  grSourceDoc.type !== 'PR_CASH' &&
                  !grSourceDoc.cashPrepaid && (
                    <>
                      {' '}
                      · Supplier Due:{' '}
                      {formatBDT(Math.max(0, grTotalAmount - grPaidAmount), language)}
                    </>
                  )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGrSourceDoc(null)}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="erp-btn-primary">
                  <Truck className="w-3.5 h-3.5" />
                  <span>
                    {grTargetType === 'GRN'
                      ? 'Confirm Goods Receipt (GR)'
                      : 'Stage Pending Putaway'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* CANCEL PRN / PO CONFIRMATION MODAL */}
      {cancelTargetDoc && (
        <div className="erp-modal-overlay no-print">
          <form onSubmit={handleConfirmCancelDoc} className="erp-modal-panel max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Cancel {cancelTargetDoc.type} · {cancelTargetDoc.referenceNo}
              </h3>
              <button
                type="button"
                onClick={() => setCancelTargetDoc(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {language === 'bn'
                ? 'এই ডকুমেন্টটি বাতিল করলে এটি আর GR বা PO হিসেবে ব্যবহার করা যাবে না।'
                : 'Cancelling this document prevents any future PO conversion or GR receiving against it.'}
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cancellation Reason (Optional)
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Supplier out of stock / Requirement changed"
                className="erp-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCancelTargetDoc(null)}
                className="erp-btn-secondary"
              >
                Keep Active
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700"
              >
                Confirm Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD SUPPLIER MODAL */}
      {showSupModal && (
        <div className="erp-modal-overlay no-print">
          <form onSubmit={handleSaveSupplier} className="erp-modal-panel max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Add Supplier</h3>
              <button
                type="button"
                onClick={() => setShowSupModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Supplier Name"
                value={supForm.name}
                onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                className="erp-input"
                required
              />
              <input
                type="text"
                placeholder="Company Name"
                value={supForm.company}
                onChange={(e) => setSupForm({ ...supForm, company: e.target.value })}
                className="erp-input"
                required
              />
              <input
                type="text"
                placeholder="Mobile Number"
                value={supForm.mobile}
                onChange={(e) => setSupForm({ ...supForm, mobile: e.target.value })}
                className="erp-input font-mono"
                required
              />
              <input
                type="text"
                placeholder="WhatsApp Number"
                value={supForm.whatsapp}
                onChange={(e) => setSupForm({ ...supForm, whatsapp: e.target.value })}
                className="erp-input font-mono"
              />
              <input
                type="email"
                placeholder="Email"
                value={supForm.email}
                onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                className="erp-input"
              />
              <input
                type="number"
                placeholder="Opening Balance (৳)"
                value={supForm.openingBalance}
                onChange={(e) =>
                  setSupForm({ ...supForm, openingBalance: Number(e.target.value) })
                }
                className="erp-input font-mono-num"
              />
              <input
                type="text"
                placeholder="Address"
                value={supForm.address}
                onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
                className="col-span-2 erp-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSupModal(false)}
                className="erp-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUPPLIER PAYMENT MODAL */}
      {paySup && (
        <div className="erp-modal-overlay no-print">
          <form onSubmit={handlePaySupplier} className="erp-modal-panel max-w-md space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Pay Supplier · {paySup.company || paySup.name}
            </h3>
            <div className="text-xs text-slate-500">
              Current Due:{' '}
              <span className="font-mono-num font-semibold text-amber-700">
                {formatBDT(paySup.currentDue, language)}
              </span>
            </div>
            <input
              type="number"
              min={1}
              step="any"
              value={supPayAmount}
              onChange={(e) => setSupPayAmount(Number(e.target.value))}
              className="erp-input font-mono-num"
              required
            />
            <select
              value={supPayMethod}
              onChange={(e) => setSupPayMethod(e.target.value as PaymentMethod)}
              className="erp-select"
            >
              <option value="Cash">Cash</option>
              <option value="Bank">Bank Transfer</option>
              <option value="bKash">bKash</option>
              <option value="Nagad">Nagad</option>
              <option value="Rocket">Rocket</option>
              <option value="Upay">Upay</option>
            </select>
            <input
              type="text"
              placeholder="Reference / TrxID"
              value={supPayRef}
              onChange={(e) => setSupPayRef(e.target.value)}
              className="erp-input"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setPaySup(null)} className="erp-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                Confirm Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ORDER STATUS & RECEIVING TRACKER MODAL */}
      {trackDoc && (() => {
        const orderedTotal = (trackDoc.items || []).reduce(
          (sum, i) => sum + (i.orderedQty ?? i.qty ?? 0),
          0
        );
        const receivedTotal = (trackDoc.items || []).reduce(
          (sum, i) => sum + (i.receivedQty ?? 0),
          0
        );
        const pct =
          orderedTotal > 0 ? Math.min(100, Math.round((receivedTotal / orderedTotal) * 100)) : 0;
        const trackMeta = getDocumentActionPermissions(trackDoc, isDeveloper, language);
        return (
          <div className="erp-modal-overlay" onClick={() => setTrackDoc(null)}>
            <div
              className="erp-modal-panel max-w-2xl space-y-4 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {trackDoc.referenceNo || trackDoc.id}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {trackDoc.type} · {formatBDDate(trackDoc.date, language)} ·{' '}
                    {trackDoc.supplierName || 'Internal'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTrackDoc(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close tracker"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">
                    {language === 'bn' ? 'রিসিভিং অগ্রগতি' : 'Receiving Progress'}{' '}
                    {trackMeta.readOnlyStatusNote ? `· ${trackMeta.readOnlyStatusNote}` : ''}
                  </span>
                  <span className="font-mono-num font-semibold text-slate-700">
                    {receivedTotal}/{orderedTotal} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct >= 100
                        ? 'bg-emerald-600'
                        : pct > 0
                          ? 'bg-amber-500'
                          : 'bg-indigo-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[300px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="erp-thead sticky top-0">
                    <tr>
                      <th className="erp-th">#</th>
                      <th className="erp-th">{language === 'bn' ? 'পণ্য' : 'Item'}</th>
                      <th className="erp-th text-right">{language === 'bn' ? 'অর্ডার' : 'Ordered'}</th>
                      <th className="erp-th text-right">{language === 'bn' ? 'রিসিভড' : 'Received'}</th>
                      <th className="erp-th text-right">{language === 'bn' ? 'বাকি' : 'Pending'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(trackDoc.items || []).map((item, idx) => {
                      const ord = item.orderedQty ?? item.qty ?? 0;
                      const rcv = item.receivedQty ?? 0;
                      const pending = Math.max(0, Number((ord - rcv).toFixed(4)));
                      return (
                        <tr key={`${item.productId}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="erp-td font-mono-num text-slate-400">{idx + 1}</td>
                          <td className="erp-td font-medium text-slate-800">{item.productName}</td>
                          <td className="erp-td text-right font-mono-num">
                            {ord} {item.unit}
                          </td>
                          <td className="erp-td text-right font-mono-num text-emerald-700 font-semibold">
                            {rcv} {item.unit}
                          </td>
                          <td className="erp-td text-right font-mono-num text-amber-700">
                            {pending} {item.unit}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {trackDoc.note && (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span className="font-semibold text-slate-800">
                    {language === 'bn' ? 'নোট:' : 'Note:'}
                  </span>{' '}
                  {trackDoc.note}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleExportSingleDoc(trackDoc)}
                  className="erp-btn-secondary"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const docToOpen = trackDoc;
                    setTrackDoc(null);
                    setPreviewDoc(docToOpen);
                  }}
                  className="erp-btn-dark"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'প্রিন্ট / ইনভয়েস' : 'Print / Invoice'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrackDoc(null)}
                  className="erp-btn-secondary"
                >
                  {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CUSTOM WORKFLOW INVOICE / PURCHASE REQUISITION DETAIL MODAL */}
      {previewDoc &&
        (previewDoc.type === 'PR' || previewDoc.type === 'PR_CASH' ? (
          <PurchaseRequisitionDetailView
            doc={previewDoc}
            shop={shop}
            products={products}
            supplier={suppliers.find((s) => s.id === previewDoc.supplierId)}
            defaultLocation={warehouses[0]}
            initialLang={language}
            onClose={() => setPreviewDoc(null)}
          />
        ) : (
          <CustomDocumentInvoice
            doc={previewDoc}
            shop={shop}
            supplier={suppliers.find((s) => s.id === previewDoc.supplierId)}
            products={products}
            initialLang={language}
            onClose={() => setPreviewDoc(null)}
          />
        ))}
    </div>
  );
};
