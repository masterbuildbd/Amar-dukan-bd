import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  MapPin,
  PackageCheck,
  Plus,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { exportRowsToExcel } from '../../lib/exportUtils';
import {
  cancelLocationTransferTransaction,
  createLocationTransferTransaction,
  receiveLocationTransferTransaction,
  updateShopFields,
} from '../../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import {
  formatDDMMYYYY,
  formatTransferDisplayNo,
  isDateInRange,
} from '../../lib/erpViews';
import {
  formatLocationStockBreakdown,
  getShopLocations,
  getStockAtLocation,
} from '../../lib/locationStock';
import {
  canCancelTransferOutInScope,
  canCreateTransferOutInScope,
  canManageLocationsInScope,
  canReceiveTransferInScope,
  doesTransferMatchScope,
  getAllowedTransferStatuses,
  getTransferReadOnlyStatusNote,
  getTransferScopeCounts,
  resolveTransferViewMode,
  TransferPageScope,
  TransferViewMode,
} from '../../lib/locationTransferNavigation';
import { hasPermission } from '../../lib/permissions';
import { isDeveloperPortal } from '../../lib/procurementPermissions';
import { localListTransferPeerShops } from '../../lib/localStore';
import { isProductAllowedInModule } from '../../lib/shopModules';
import { useBackLayer } from '../../lib/usePortalHistory';
import {
  deriveItemReceiptId,
  InboundReceiveBatch,
  OutboundGridRow,
} from '../../lib/transferWorkflow';
import { getPackingSizeLabel } from '../../lib/erpViews';
import { convertToBaseQty, formatStockSummary, getEffectiveUnitConversions } from '../../lib/units';
import { LocationTransfer, LocationTransferItem, LocationTransferStatus, Product, Shop } from '../../types';
import { TransferDocumentInvoice, TransferInvoiceCopy } from './TransferDocumentInvoice';
import { TransferInboundNewForm } from './TransferInboundNewForm';
import { TransferOutboundNewForm } from './TransferOutboundNewForm';

interface DraftLine {
  productId: string;
  unit: string;
  qty: number;
}

export interface TransfersOverrideShopData {
  shop: Shop;
  products: Product[];
  locationTransfers: LocationTransfer[];
}

export interface LocationTransfersPanelProps {
  scopedView?: 'out' | 'in';
  initialViewMode?: TransferViewMode;
  overrideShopData?: TransfersOverrideShopData | null;
  developerMode?: boolean;
  onActionComplete?: () => Promise<void>;
}

export const LocationTransfersPanel: React.FC<LocationTransfersPanelProps> = ({
  scopedView,
  initialViewMode,
  overrideShopData,
  developerMode = false,
  onActionComplete,
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const effectiveShopData = overrideShopData || activeShopData;
  const isDeveloper = isDeveloperPortal(session, developerMode);

  const shop = effectiveShopData?.shop;
  const products = effectiveShopData?.products || [];
  const locationTransfers = effectiveShopData?.locationTransfers || [];

  const canManageInventory = session
    ? isDeveloper || session.role === 'Shop Owner' || hasPermission(session.permissions, 'inventory.manage')
    : false;
  const canOperateLocations = canManageLocationsInScope(isDeveloper, canManageInventory);

  const locations = useMemo(() => getShopLocations(shop, products), [shop, products]);
  // Strictly scoped to Transfer Out / Transfer In: exposes ONLY peer shop names (zero other fields).
  const peerShopNames = useMemo(
    () => (shop ? localListTransferPeerShops(shop.id).map((p) => p.name) : []),
    [shop?.id]
  );

  const pageScope: TransferPageScope = scopedView || 'combined';
  const [rawViewMode, setViewMode] = useState<TransferViewMode>(
    resolveTransferViewMode(scopedView, initialViewMode)
  );
  const viewMode = resolveTransferViewMode(scopedView, rawViewMode);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showByItems, setShowByItems] = useState(false);
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LocationTransferStatus>('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Add Location mini-modal
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [newLocationName, setNewLocationName] = useState('');

  // Full-page screenshot-matched New forms ('out' = Transfer Outbound - New, 'in' = Transfer Inbound - New)
  const [activeNewForm, setActiveNewForm] = useState<'out' | 'in' | null>(null);

  // Dispatch (Legacy Modal kept unused for backwards compat only when needed)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [fromLocation, setFromLocation] = useState<string>(locations[0] || 'Main Store');
  const [toLocation, setToLocation] = useState<string>(locations[1] || '');
  const [senderNote, setSenderNote] = useState('');
  const [transferDate, setTransferDate] = useState(todayISO());
  const [openSenderInvoiceOnDispatch, setOpenSenderInvoiceOnDispatch] = useState(true);
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);

  // Receive Modal
  const [receiveTarget, setReceiveTarget] = useState<LocationTransfer | null>(null);
  const [receiveQtys, setReceiveQtys] = useState<Record<string, number>>({});
  const [receiveExpiries, setReceiveExpiries] = useState<Record<string, string>>({});
  const [receiverNote, setReceiverNote] = useState('');
  const [openReceiverInvoiceOnConfirm, setOpenReceiverInvoiceOnConfirm] = useState(true);

  // Cancel confirmation state
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Invoice Preview Modal
  const [invoicePreview, setInvoicePreview] = useState<{
    transfer: LocationTransfer;
    copy: TransferInvoiceCopy;
  } | null>(null);

  useBackLayer(activeNewForm !== null, () => setActiveNewForm(null));
  useBackLayer(showCreateModal, () => setShowCreateModal(false));
  useBackLayer(showAddLocation, () => setShowAddLocation(false));
  useBackLayer(Boolean(receiveTarget), () => setReceiveTarget(null));
  useBackLayer(Boolean(invoicePreview), () => setInvoicePreview(null));

  const eligibleProducts = useMemo(
    () => products.filter((p) => isProductAllowedInModule(p, shop, 'inventory')),
    [products, shop]
  );

  const sortedTransfers = useMemo(
    () =>
      [...locationTransfers].sort(
        (a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || '') ||
          (b.date || '').localeCompare(a.date || '')
      ),
    [locationTransfers]
  );

  const pendingTransfers = useMemo(
    () =>
      sortedTransfers.filter((tr) => {
        if (tr.status !== 'in_transit' && tr.status !== 'partially_received') return false;
        if (locationFilter !== 'all' && tr.toLocation !== locationFilter && tr.fromLocation !== locationFilter) {
          return false;
        }
        return true;
      }),
    [sortedTransfers, locationFilter]
  );

  const scopeCounts = useMemo(
    () => getTransferScopeCounts(locationTransfers),
    [locationTransfers]
  );

  const allowedStatuses = useMemo(
    () => getAllowedTransferStatuses(pageScope),
    [pageScope]
  );

  const filteredTransfers = useMemo(() => {
    const q = (appliedSearch || search).trim().toLowerCase();
    return sortedTransfers.filter((tr) => {
      if (!doesTransferMatchScope(tr, pageScope, statusFilter)) return false;
      if (
        locationFilter !== 'all' &&
        tr.fromLocation !== locationFilter &&
        tr.toLocation !== locationFilter
      ) {
        return false;
      }
      const targetDate = viewMode === 'in' ? tr.receivedDate || tr.date : tr.date;
      if (!isDateInRange(targetDate, fromDate, toDate)) return false;
      if (!q) return true;
      return (
        tr.transferNumber.toLowerCase().includes(q) ||
        tr.senderInvoiceNo.toLowerCase().includes(q) ||
        tr.receiverInvoiceNo.toLowerCase().includes(q) ||
        tr.fromLocation.toLowerCase().includes(q) ||
        tr.toLocation.toLowerCase().includes(q) ||
        tr.sentBy.toLowerCase().includes(q) ||
        (tr.receivedBy || '').toLowerCase().includes(q) ||
        tr.items.some(
          (i) =>
            i.productNameEn.toLowerCase().includes(q) ||
            (i.productNameBn || '').toLowerCase().includes(q) ||
            i.productCode.toLowerCase().includes(q)
        )
      );
    });
  }, [sortedTransfers, pageScope, statusFilter, locationFilter, fromDate, toDate, viewMode, appliedSearch, search]);

  const metrics = useMemo(() => {
    const inTransit = locationTransfers.filter(
      (t) => t.status === 'in_transit' || t.status === 'partially_received'
    );
    const received = locationTransfers.filter((t) => t.status === 'received');
    const inTransitValue = inTransit.reduce((acc, t) => acc + (t.totalValue || 0), 0);
    const receivedValue = received.reduce((acc, t) => acc + (t.totalValue || 0), 0);
    const totalOnHandUnits = products.reduce((acc, p) => acc + Math.max(0, p.currentStock || 0), 0);
    return {
      inTransitCount: inTransit.length,
      inTransitValue,
      receivedCount: received.length,
      receivedValue,
      locationCount: locations.length,
      totalOnHandUnits,
    };
  }, [locationTransfers, products, locations.length]);

  const locationStockRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!q) return true;
        return (
          p.nameEn.toLowerCase().includes(q) ||
          p.nameBn.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q)
        );
      })
      .map((p) => {
        const primary = locations[0] || 'Main Store';
        const locQty =
          locationFilter === 'all' ? p.currentStock : getStockAtLocation(p, locationFilter, primary);
        const breakdown = formatLocationStockBreakdown(p, primary);
        return { product: p, locQty, breakdown };
      })
      .filter((row) => (locationFilter === 'all' ? true : row.locQty > 0));
  }, [products, locationFilter, locations, search]);

  if (!effectiveShopData || !session || !shop) return null;

  const triggerRefresh = async () => {
    if (onActionComplete) {
      await onActionComplete();
    } else {
      await refreshActiveShop();
    }
  };

  const openNewTransferModal = () => {
    if (!canCreateTransferOutInScope(pageScope, canManageInventory, isDeveloper)) return;
    setErrorMsg('');
    setNotice('');
    setActiveNewForm('out');
  };

  const openNewTransferInForm = () => {
    if (!canManageInventory) return;
    setErrorMsg('');
    setNotice('');
    setActiveNewForm('in');
  };

  const handleSaveOutboundNewForm = async (payload: {
    fromLocation: string;
    toLocation: string;
    selectedRows: OutboundGridRow[];
  }) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const itemsPayload: LocationTransferItem[] = payload.selectedRows.map((row) => {
        const prod = row.product;
        const unit = row.uom || prod.baseUnit;
        const convMap = getEffectiveUnitConversions(prod);
        const baseQty = convertToBaseQty(row.qty, unit, prod.baseUnit, convMap);
        const unitCost = Number((prod.purchasePrice || prod.sellingPrice || 0).toFixed(2));
        return {
          productId: prod.id,
          productNameEn: prod.nameEn,
          productNameBn: prod.nameBn || '',
          productCode: prod.code,
          receiptId: row.receiptId || deriveItemReceiptId(prod, prod.id),
          categoryName: row.categoryName || prod.category || 'General',
          brandName: row.brandName || prod.brand || '',
          packingSize: row.packingSize || getPackingSizeLabel(prod),
          receiptDate: prod.mfgDate || todayISO(),
          unit,
          baseUnit: prod.baseUnit,
          sentQty: Number(row.qty.toFixed(4)),
          sentBaseQty: baseQty,
          receivedQty: 0,
          receivedBaseQty: 0,
          unitCost,
          totalValue: Number((baseQty * unitCost).toFixed(2)),
        };
      });

      const created = await createLocationTransferTransaction(
        shop.id,
        {
          fromLocation: payload.fromLocation,
          toLocation: payload.toLocation,
          items: itemsPayload,
          senderNote: 'Dispatched via Transfer Outbound - New',
          date: todayISO(),
        },
        session.actorName,
        session.role
      );
      await triggerRefresh();
      setActiveNewForm(null);
      setNotice(
        language === 'bn'
          ? `ট্রান্সফার ${created.transferNumber} পাঠানো হয়েছে (${payload.fromLocation} থেকে বিয়োগ হয়েছে)। ${payload.toLocation}-এ রিসিভ করলে স্টকে দেখাবে।`
          : `Transfer ${created.transferNumber} dispatched and deducted from ${payload.fromLocation}. Items will appear at ${payload.toLocation} once received.`
      );
      setInvoicePreview({ transfer: created, copy: 'sender' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInboundNewForm = async (batches: InboundReceiveBatch[]) => {
    setBusy(true);
    setErrorMsg('');
    try {
      let lastUpdated: LocationTransfer | null = null;
      for (const batch of batches) {
        lastUpdated = await receiveLocationTransferTransaction(
          shop.id,
          batch.transferId,
          batch.entries,
          'Accepted via Transfer Inbound - New',
          session.actorName,
          session.role
        );
      }
      await triggerRefresh();
      setActiveNewForm(null);
      if (lastUpdated) {
        setNotice(
          batches.length === 1
            ? language === 'bn'
              ? `${lastUpdated.transferNumber} রিসিভ সম্পন্ন হয়েছে (${lastUpdated.status === 'received' ? 'সম্পূর্ণ' : 'আংশিক'}) — ${lastUpdated.toLocation} স্টকে যোগ হয়েছে।`
              : `Confirmed receipt for ${lastUpdated.transferNumber} (${lastUpdated.status === 'received' ? 'Received in full' : 'Partially received'}). Stock is now active at ${lastUpdated.toLocation}.`
            : language === 'bn'
              ? `${batches.length}টি ট্রান্সফারের আগত পণ্য গ্রহণ সম্পন্ন হয়েছে।`
              : `Accepted items across ${batches.length} incoming transfers and updated destination stock.`
        );
        setInvoicePreview({ transfer: lastUpdated, copy: 'receiver' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newLocationName.trim();
    if (!cleaned) return;
    if (locations.some((l) => l.toLowerCase() === cleaned.toLowerCase())) {
      setErrorMsg(
        language === 'bn' ? 'এই লোকেশনটি ইতিমধ্যে তালিকায় আছে।' : 'This location already exists.'
      );
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const nextWarehouses = Array.from(new Set([...(shop.warehouses || ['Main Store']), cleaned]));
      await updateShopFields(shop.id, { warehouses: nextWarehouses });
      await triggerRefresh();
      setNewLocationName('');
      setShowAddLocation(false);
      if (showCreateModal && (!toLocation || toLocation === fromLocation)) {
        setToLocation(cleaned);
      }
      setNotice(
        language === 'bn'
          ? `নতুন লোকেশন "${cleaned}" যোগ করা হয়েছে।`
          : `Added new location "${cleaned}".`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add location.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDraftLine = () => {
    const unused =
      eligibleProducts.find(
        (p) =>
          !draftLines.some((d) => d.productId === p.id) &&
          getStockAtLocation(p, fromLocation, locations[0] || 'Main Store') > 0
      ) ||
      eligibleProducts.find((p) => !draftLines.some((d) => d.productId === p.id)) ||
      eligibleProducts[0];
    if (!unused) return;
    setDraftLines((prev) => [...prev, { productId: unused.id, unit: unused.baseUnit, qty: 1 }]);
  };

  const handleDispatchTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!fromLocation || !toLocation) {
      setErrorMsg(
        language === 'bn'
          ? 'প্রেরক ও গ্রহণকারী উভয় লোকেশন নির্বাচন করুন।'
          : 'Please select both From Location and To Location.'
      );
      return;
    }
    if (fromLocation === toLocation) {
      setErrorMsg(
        language === 'bn'
          ? 'প্রেরক ও গ্রহণকারী লোকেশন ভিন্ন হতে হবে।'
          : 'From Location and To Location must be different.'
      );
      return;
    }
    if (draftLines.length === 0) {
      setErrorMsg(
        language === 'bn' ? 'কমপক্ষে একটি পণ্য যোগ করুন।' : 'Add at least one item to transfer.'
      );
      return;
    }

    // Aggregate quantities per product to validate stock at From Location
    const totalBaseByProduct = new Map<string, number>();
    const itemsPayload: LocationTransferItem[] = [];

    for (const line of draftLines) {
      const prod = products.find((p) => p.id === line.productId);
      if (!prod) continue;
      const qty = Number(line.qty) || 0;
      if (qty <= 0) {
        setErrorMsg(`Quantity for "${prod.nameEn}" must be greater than zero.`);
        return;
      }
      const convMap = getEffectiveUnitConversions(prod);
      const baseQty = convertToBaseQty(qty, line.unit, prod.baseUnit, convMap);
      const runningBase = (totalBaseByProduct.get(prod.id) || 0) + baseQty;
      totalBaseByProduct.set(prod.id, runningBase);

      const avail = getStockAtLocation(prod, fromLocation, locations[0] || 'Main Store');
      if (runningBase > avail + 0.0001) {
        setErrorMsg(
          language === 'bn'
            ? `"${prod.nameEn}" এর পর্যাপ্ত স্টক ${fromLocation}-এ নেই (মজুদ: ${avail} ${prod.baseUnit})।`
            : `Insufficient stock for "${prod.nameEn}" at ${fromLocation} (Available: ${avail} ${prod.baseUnit}).`
        );
        return;
      }

      const unitCost = Number((prod.purchasePrice || prod.sellingPrice || 0).toFixed(2));
      itemsPayload.push({
        productId: prod.id,
        productNameEn: prod.nameEn,
        productNameBn: prod.nameBn || '',
        productCode: prod.code,
        unit: line.unit,
        baseUnit: prod.baseUnit,
        sentQty: Number(qty.toFixed(4)),
        sentBaseQty: baseQty,
        receivedQty: 0,
        receivedBaseQty: 0,
        unitCost,
        totalValue: Number((baseQty * unitCost).toFixed(2)),
      });
    }

    if (itemsPayload.length === 0) return;

    setBusy(true);
    try {
      const created = await createLocationTransferTransaction(
        shop.id,
        {
          fromLocation,
          toLocation,
          items: itemsPayload,
          senderNote,
          date: transferDate,
        },
        session.actorName,
        session.role
      );
      await triggerRefresh();
      setShowCreateModal(false);
      setNotice(
        language === 'bn'
          ? `ট্রান্সফার ${created.transferNumber} পাঠানো হয়েছে (${fromLocation} থেকে বিয়োগ হয়েছে)। ${toLocation}-এ রিসিভ করলে স্টকে দেখাবে।`
          : `Transfer ${created.transferNumber} dispatched and deducted from ${fromLocation}. Items will appear at ${toLocation} once received.`
      );
      if (openSenderInvoiceOnDispatch) {
        setInvoicePreview({ transfer: created, copy: 'sender' });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to dispatch location transfer.');
    } finally {
      setBusy(false);
    }
  };

  const openReceiveModal = (tr: LocationTransfer) => {
    const initial: Record<string, number> = {};
    const initialExp: Record<string, string> = {};
    tr.items.forEach((item) => {
      initial[item.productId] = item.sentQty;
      initialExp[item.productId] = item.expiryDate || '';
    });
    setReceiveQtys(initial);
    setReceiveExpiries(initialExp);
    setReceiverNote(tr.receiverNote || '');
    setErrorMsg('');
    setReceiveTarget(tr);
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    setErrorMsg('');
    const missingExpiryItems = receiveTarget.items.filter((item) => {
      const val = Number(receiveQtys[item.productId] ?? item.sentQty);
      const isReceivingNow = val > item.receivedQty + 0.0001;
      const exp = (receiveExpiries[item.productId] || item.expiryDate || '').trim();
      return isReceivingNow && !exp;
    });
    if (missingExpiryItems.length > 0) {
      setErrorMsg(
        `Expiry Date is required before receiving: ${missingExpiryItems
          .map((i) => i.productNameEn)
          .join(', ')}`
      );
      return;
    }
    setBusy(true);
    try {
      const entries = receiveTarget.items.map((item) => {
        const val = Number(receiveQtys[item.productId] ?? item.sentQty);
        const bounded = Math.min(item.sentQty, Math.max(item.receivedQty, val));
        const exp = (receiveExpiries[item.productId] || item.expiryDate || '').trim();
        return {
          productId: item.productId,
          receivedQty: Number(bounded.toFixed(4)),
          ...(exp ? { expiryDate: exp } : {}),
        };
      });
      const updated = await receiveLocationTransferTransaction(
        shop.id,
        receiveTarget.id,
        entries,
        receiverNote,
        session.actorName,
        session.role
      );
      await triggerRefresh();
      setReceiveTarget(null);
      setNotice(
        language === 'bn'
          ? `${updated.transferNumber} রিসিভ সম্পন্ন হয়েছে (${updated.status === 'received' ? 'সম্পূর্ণ' : 'আংশিক'}) — ${updated.toLocation} স্টকে যোগ হয়েছে।`
          : `Confirmed receipt for ${updated.transferNumber} (${updated.status === 'received' ? 'Received in full' : 'Partially received'}). Stock is now active at ${updated.toLocation}.`
      );
      if (openReceiverInvoiceOnConfirm) {
        setInvoicePreview({ transfer: updated, copy: 'receiver' });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to confirm receipt.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelTransfer = async (transferId: string) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const cancelled = await cancelLocationTransferTransaction(
        shop.id,
        transferId,
        session.actorName,
        session.role,
        'Cancelled before receipt'
      );
      await triggerRefresh();
      setConfirmCancelId(null);
      setNotice(
        language === 'bn'
          ? `${cancelled.transferNumber} বাতিল করা হয়েছে এবং স্টক ${cancelled.fromLocation}-এ ফেরত দেওয়া হয়েছে।`
          : `Cancelled ${cancelled.transferNumber}. Stock returned to ${cancelled.fromLocation}.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to cancel transfer.');
    } finally {
      setBusy(false);
    }
  };

  const renderStatusBadge = (status: LocationTransferStatus) => {
    switch (status) {
      case 'received':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3" />
            <span>{language === 'bn' ? 'রিসিভড (গৃহীত)' : 'Received'}</span>
          </span>
        );
      case 'partially_received':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
            <Clock className="w-3 h-3" />
            <span>{language === 'bn' ? 'আংশিক রিসিভড' : 'Partial Received'}</span>
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
            <XCircle className="w-3 h-3" />
            <span>{language === 'bn' ? 'বাতিল / ফেরত' : 'Cancelled'}</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
            <Clock className="w-3 h-3" />
            <span>{language === 'bn' ? 'পথে (অপেক্ষমাণ)' : 'Not Received Yet'}</span>
          </span>
        );
    }
  };

  const renderTransferDirectionStatus = (status: LocationTransferStatus) => {
    if (status === 'received') return language === 'bn' ? 'রিসিভড' : 'Received';
    if (status === 'partially_received') return language === 'bn' ? 'আংশিক' : 'Partial';
    if (status === 'cancelled') return language === 'bn' ? 'বাতিল' : 'Cancelled';
    return language === 'bn' ? 'পথে' : 'In Transit';
  };

  return (
    <div className="space-y-5">
      {activeNewForm === 'out' && canCreateTransferOutInScope(pageScope, canManageInventory, isDeveloper) && (
        <TransferOutboundNewForm
          products={eligibleProducts}
          locations={locations}
          peerShopNames={peerShopNames}
          defaultFromLocation={locationFilter !== 'all' ? locationFilter : locations[0] || 'Main Store'}
          busy={busy}
          onSave={handleSaveOutboundNewForm}
          onExit={() => {
            setErrorMsg('');
            setActiveNewForm(null);
          }}
          onRequestAddLocation={
            canOperateLocations
              ? () => {
                  setErrorMsg('');
                  setShowAddLocation(true);
                }
              : undefined
          }
        />
      )}

      {activeNewForm === 'in' && canManageInventory && (
        <TransferInboundNewForm
          transfers={sortedTransfers}
          products={products}
          busy={busy}
          onSave={handleSaveInboundNewForm}
          onExit={() => {
            setErrorMsg('');
            setActiveNewForm(null);
          }}
        />
      )}

      {!activeNewForm && (
      <>
      {/* View Switcher (combined mode only) or Dedicated Scoped Header */}
      {scopedView ? (
        <div className="erp-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                scopedView === 'out'
                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {scopedView === 'out' ? (
                <ArrowUpFromLine className="w-5 h-5" />
              ) : (
                <ArrowDownToLine className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-display font-bold text-slate-900 truncate">
                {scopedView === 'out'
                  ? language === 'bn'
                    ? 'লোকেশন ট্রান্সফার আউট (প্রেরণ)'
                    : 'Location Transfer Out'
                  : language === 'bn'
                    ? 'লোকেশন ট্রান্সফার ইন (গ্রহণ)'
                    : 'Location Transfer In'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {scopedView === 'out'
                  ? language === 'bn'
                    ? 'এক লোকেশন থেকে অন্য লোকেশনে পণ্য পাঠান ও আউটগোয়িং চালান পরিচালনা করুন।'
                    : 'Dispatch stock from source locations, print sender challans, and track outgoing transfers.'
                  : language === 'bn'
                    ? 'আগত ট্রান্সফার যাচাই করুন ও রিসিভ কনফার্ম করে গন্তব্য স্টকে যোগ করুন।'
                    : 'Verify incoming dispatches, confirm received quantities, and post stock to destination locations.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canOperateLocations && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowAddLocation(true);
                }}
                className="erp-btn-secondary py-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন লোকেশন' : 'Add Location'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel(
                  filteredTransfers.flatMap((tr) =>
                    tr.items.map((item) => ({
                      TransferNo: tr.transferNumber,
                      DocumentNo: scopedView === 'out' ? tr.senderInvoiceNo : tr.receiverInvoiceNo,
                      FromLocation: tr.fromLocation,
                      ToLocation: tr.toLocation,
                      Status: tr.status,
                      ProductCode: item.productCode,
                      ProductName: item.productNameEn,
                      Unit: item.unit,
                      SentQty: item.sentQty,
                      ReceivedQty: item.receivedQty,
                      SentBy: tr.sentBy,
                      SentDate: tr.date,
                      ReceivedBy: tr.receivedBy || 'Pending',
                      ReceivedDate: tr.receivedDate || '',
                    }))
                  ),
                  scopedView === 'out' ? 'LocationTransferOut' : 'LocationTransferIn',
                  `${shop.shopCode}-transfer-${scopedView}-${todayISO()}`
                )
              }
              className="erp-btn-secondary py-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            {canCreateTransferOutInScope(pageScope, canManageInventory, isDeveloper) && (
              <button
                type="button"
                onClick={openNewTransferModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন ট্রান্সফার আউট' : 'New Transfer Out'}</span>
              </button>
            )}
            {scopedView === 'in' && canManageInventory && (
              <button
                type="button"
                onClick={openNewTransferInForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন ট্রান্সফার ইন' : 'New Transfer In'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="erp-segmented">
            <button
              type="button"
              onClick={() => {
                setViewMode('out');
                setShowByItems(false);
              }}
              className={`erp-segment-btn ${viewMode === 'out' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              {language === 'bn' ? 'সকল ট্রান্সফার-আউট' : 'All Transfer-Out'}
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('in');
                setShowByItems(false);
              }}
              className={`erp-segment-btn ${viewMode === 'in' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              {language === 'bn' ? 'সকল ট্রান্সফার-ইন' : 'All Transfer-In'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('stock')}
              className={`erp-segment-btn ${viewMode === 'stock' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              {language === 'bn' ? 'লোকেশন স্টক ও সেটআপ' : 'Live Stock & Locations'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canOperateLocations && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowAddLocation(true);
                }}
                className="erp-btn-secondary py-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন লোকেশন' : 'Add Location'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel(
                  sortedTransfers.flatMap((tr) =>
                    tr.items.map((item) => ({
                      TransferNo: tr.transferNumber,
                      SenderInvoice: tr.senderInvoiceNo,
                      ReceiverInvoice: tr.receiverInvoiceNo,
                      FromLocation: tr.fromLocation,
                      ToLocation: tr.toLocation,
                      Status: tr.status,
                      ProductCode: item.productCode,
                      ProductName: item.productNameEn,
                      Unit: item.unit,
                      SentQty: item.sentQty,
                      ReceivedQty: item.receivedQty,
                      SentBy: tr.sentBy,
                      SentDate: tr.date,
                      ReceivedBy: tr.receivedBy || 'Pending',
                      ReceivedDate: tr.receivedDate || '',
                    }))
                  ),
                  'LocationTransfers',
                  `${shop.shopCode}-transfers-${todayISO()}`
                )
              }
              className="erp-btn-secondary py-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          </div>
        </div>
      )}

      {/* Scoped 3-Card Summary Strip */}
      {scopedView === 'out' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
          <div className="erp-card p-4">
            <div className="text-xs font-medium text-slate-500">
              {language === 'bn' ? 'মোট ট্রান্সফার আউট' : 'Total Dispatched'}
            </div>
            <div className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">
              {scopeCounts.totalOut}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
              {formatBDT(scopeCounts.totalOutValue, language)} dispatched value
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs font-medium text-slate-500">
              {language === 'bn' ? 'পথে (অপেক্ষমাণ)' : 'In Transit (Awaiting Receive)'}
            </div>
            <div className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">
              {scopeCounts.inTransitOut + scopeCounts.partialIn}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
              {scopeCounts.cancelledOut} {language === 'bn' ? 'বাতিল' : 'cancelled'}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs font-medium text-slate-500">
              {language === 'bn' ? 'গন্তব্যে গৃহীত' : 'Received at Destination'}
            </div>
            <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">
              {scopeCounts.receivedIn}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
              {formatBDT(scopeCounts.receivedInValue, language)} delivered
            </div>
          </div>
        </div>
      )}

      {scopedView === 'in' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
          <div className="erp-card p-4">
            <div className="text-xs font-medium text-slate-500">
              {language === 'bn' ? 'রিসিভ অপেক্ষমাণ' : 'Pending Receive'}
            </div>
            <div className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">
              {scopeCounts.pendingIn}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
              {formatBDT(scopeCounts.pendingInValue, language)} awaiting confirmation
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs font-medium text-slate-500">
              {language === 'bn' ? 'আংশিক রিসিভড' : 'Partially Received'}
            </div>
            <div className="text-2xl font-display font-bold font-mono-num text-sky-700 mt-1">
              {scopeCounts.partialIn}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {language === 'bn' ? 'অবশিষ্ট পণ্য অপেক্ষমাণ' : 'Remaining qty pending'}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs font-medium text-slate-500">
              {language === 'bn' ? 'সম্পূর্ণ রিসিভড' : 'Completed Receipts'}
            </div>
            <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">
              {scopeCounts.receivedIn}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
              {formatBDT(scopeCounts.receivedInValue, language)} received in full
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2 no-print">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-700 hover:underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && !showCreateModal && !receiveTarget && !showAddLocation && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 no-print">
          {errorMsg}
        </div>
      )}

      {/* DEDICATED SCREENSHOT-MATCHED TRANSFER-OUT & TRANSFER-IN VIEWS */}
      {(viewMode === 'out' || viewMode === 'in') && (
        <div className="space-y-4 no-print">
          <div className="erp-card p-5 space-y-4">
            {!scopedView && (
              <h2 className="text-xl font-display font-bold text-slate-900">
                {viewMode === 'out'
                  ? language === 'bn'
                    ? 'সকল ট্রান্সফার-আউট'
                    : 'All Transfer-Out'
                  : language === 'bn'
                    ? 'সকল ট্রান্সফার-ইন'
                    : 'All Transfer-In'}
              </h2>
            )}

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px] max-w-sm">
                <label className="sr-only">Search</label>
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-[#133463]">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setAppliedSearch(search);
                      }
                    }}
                    placeholder="Search"
                    className="w-full text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Location
                </label>
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#133463] focus:bg-white"
                >
                  <option value="all">{language === 'bn' ? 'সব লোকেশন' : 'All Locations'}</option>
                  {locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | LocationTransferStatus)}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#133463] focus:bg-white"
                >
                  {allowedStatuses.map((st) => (
                    <option key={st} value={st}>
                      {st === 'all'
                        ? language === 'bn' ? 'সব স্ট্যাটাস' : 'All Status'
                        : st === 'in_transit'
                          ? language === 'bn' ? 'পথে / অপেক্ষমাণ' : 'In Transit'
                          : st === 'partially_received'
                            ? language === 'bn' ? 'আংশিক রিসিভড' : 'Partial'
                            : st === 'received'
                              ? language === 'bn' ? 'রিসিভড' : 'Received'
                              : language === 'bn' ? 'বাতিল' : 'Cancelled'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#133463] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-[#133463] focus:bg-white"
                />
              </div>

              <button
                type="button"
                onClick={() => setAppliedSearch(search)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#133463] hover:bg-[#0e274b] text-white transition-colors whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>

              {viewMode === 'out' &&
                canCreateTransferOutInScope(pageScope, canManageInventory, isDeveloper) && (
                  <button
                    type="button"
                    onClick={openNewTransferModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                )}

              {viewMode === 'in' && canManageInventory && (
                <button
                  type="button"
                  onClick={openNewTransferInForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowByItems((prev) => !prev)}
                className="text-xs font-semibold text-[#1D4E89] hover:underline"
              >
                {showByItems
                  ? 'Report: Show Summary List'
                  : 'Report: Show All By Items'}
              </button>
              {(search || appliedSearch || fromDate || toDate || locationFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setAppliedSearch('');
                    setFromDate('');
                    setToDate('');
                    setLocationFilter('all');
                    setStatusFilter('all');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          <div className="erp-card overflow-hidden">
            <div className="overflow-x-auto">
              {showByItems ? (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold w-10">#</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">No.</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Item</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">From</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">To</th>
                      <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                        {viewMode === 'out' ? 'Sent Qty' : 'Received Qty'}
                      </th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransfers.flatMap((tr) =>
                      tr.items.map((item, iIdx) => ({ tr, item, iIdx }))
                    ).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                          No transfer items found.
                        </td>
                      </tr>
                    ) : (
                      filteredTransfers
                        .flatMap((tr, tIdx) =>
                          tr.items.map((item, iIdx) => ({ tr, tIdx, item, iIdx }))
                        )
                        .map(({ tr, tIdx, item }, rowIdx) => (
                          <tr key={`${tr.id}-${item.productId}-${rowIdx}`} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono-num text-slate-500">{rowIdx + 1}</td>
                            <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {formatTransferDisplayNo(
                                viewMode === 'out' ? tr.transferNumber : tr.receiverInvoiceNo,
                                viewMode,
                                tIdx
                              )}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-800">
                              {item.productNameEn}
                            </td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {tr.fromLocation}
                            </td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {tr.toLocation}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {viewMode === 'out' ? item.sentQty : item.receivedQty} {item.unit}
                            </td>
                            <td className="px-4 py-3 font-mono-num text-slate-600 whitespace-nowrap">
                              {formatDDMMYYYY(
                                viewMode === 'in' ? tr.receivedDate || tr.date : tr.date
                              )}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold w-10">#</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">No.</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Department Name</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">From</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">To</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Date</th>
                      <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">
                        Status
                      </th>
                      <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransfers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-12 text-center text-slate-500"
                        >
                          {viewMode === 'out'
                            ? language === 'bn'
                              ? 'কোনো ট্রান্সফার-আউট পাওয়া যায়নি।'
                              : 'No transfer-out records found.'
                            : language === 'bn'
                              ? 'কোনো ট্রান্সফার-ইন পাওয়া যায়নি।'
                              : 'No transfer-in records found.'}
                        </td>
                      </tr>
                    ) : (
                      filteredTransfers.map((tr, idx) => {
                        const displayNo = formatTransferDisplayNo(
                          viewMode === 'out' ? tr.transferNumber : tr.receiverInvoiceNo,
                          viewMode,
                          idx
                        );
                        const canReceive = canReceiveTransferInScope(
                          pageScope,
                          canManageInventory,
                          tr.status,
                          isDeveloper
                        );
                        const canCancel = canCancelTransferOutInScope(
                          pageScope,
                          canManageInventory,
                          tr.status,
                          isDeveloper
                        );
                        const readOnlyNote = getTransferReadOnlyStatusNote(
                          tr.status,
                          isDeveloper,
                          language
                        );
                        return (
                          <tr key={tr.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-4 py-3 font-mono-num text-slate-500">{idx + 1}</td>
                            <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {displayNo}
                            </td>
                            <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                              Operation
                            </td>
                            <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                              {tr.fromLocation}
                            </td>
                            <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                              {tr.toLocation}
                            </td>
                            <td className="px-4 py-3 font-mono-num text-slate-600 whitespace-nowrap">
                              {formatDDMMYYYY(
                                viewMode === 'in' ? tr.receivedDate || tr.date : tr.date
                              )}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  tr.status === 'received'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : tr.status === 'cancelled'
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {renderTransferDirectionStatus(tr.status)}
                              </span>
                              {readOnlyNote && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {readOnlyNote}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInvoicePreview({
                                      transfer: tr,
                                      copy: viewMode === 'out' ? 'sender' : 'receiver',
                                    })
                                  }
                                  title={
                                    viewMode === 'out'
                                      ? 'View Transfer-Out Invoice'
                                      : 'View Transfer-In Invoice'
                                  }
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1D6FA5] hover:bg-[#165A86] text-white transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {viewMode === 'in' && canReceive && (
                                  <button
                                    type="button"
                                    onClick={() => openReceiveModal(tr)}
                                    title="Confirm Receive"
                                    className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold transition-colors"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{language === 'bn' ? 'রিসিভ' : 'Receive'}</span>
                                  </button>
                                )}
                                {viewMode === 'out' && canCancel && (
                                  confirmCancelId === tr.id ? (
                                    <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-md px-1.5 py-0.5">
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleCancelTransfer(tr.id)}
                                        className="px-1.5 py-0.5 text-[10px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700"
                                      >
                                        Yes
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmCancelId(null)}
                                        className="px-1.5 py-0.5 text-[10px] bg-white border border-slate-200 rounded"
                                      >
                                        No
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelId(tr.id)}
                                      title="Cancel & return stock"
                                      className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {viewMode === 'stock' && (
      <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="erp-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            {language === 'bn'
              ? 'লোকেশন-টু-লোকেশন স্টক ট্রান্সফার ও রিসিভ'
              : 'Location-to-Location Stock Transfers & Receiving'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'bn'
              ? 'প্রেরণের সাথে সাথে প্রেরক লোকেশন থেকে স্টক বিয়োগ হয় এবং গ্রহণকারী রিসিভ কনফার্ম করলেই গন্তব্য লোকেশনে প্রদর্শিত হয়।'
              : 'Stock deducts immediately from sender upon dispatch and appears at the destination only after receipt confirmation.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="text-xs font-medium bg-transparent text-slate-800 focus:outline-none"
            >
              <option value="all">
                {language === 'bn' ? 'সব লোকেশন' : `All Locations (${locations.length})`}
              </option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {canOperateLocations && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setShowAddLocation(true);
              }}
              className="erp-btn-secondary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'নতুন লোকেশন' : 'Add Location'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                sortedTransfers.flatMap((tr) =>
                  tr.items.map((item) => ({
                    TransferNo: tr.transferNumber,
                    SenderInvoice: tr.senderInvoiceNo,
                    ReceiverInvoice: tr.receiverInvoiceNo,
                    FromLocation: tr.fromLocation,
                    ToLocation: tr.toLocation,
                    Status: tr.status,
                    ProductCode: item.productCode,
                    ProductName: item.productNameEn,
                    Unit: item.unit,
                    SentQty: item.sentQty,
                    ReceivedQty: item.receivedQty,
                    SentBy: tr.sentBy,
                    SentDate: tr.date,
                    ReceivedBy: tr.receivedBy || 'Pending',
                    ReceivedDate: tr.receivedDate || '',
                  }))
                ),
                'LocationTransfers',
                `${shop.shopCode}-transfers-${todayISO()}`
              )
            }
            className="erp-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>

          {canCreateTransferOutInScope(pageScope, canManageInventory, isDeveloper) && (
            <button
              type="button"
              onClick={openNewTransferModal}
              className="erp-btn-primary"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'নতুন ট্রান্সফার পাঠান' : 'New Location Transfer'}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2 no-print">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-700 hover:underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && !showCreateModal && !receiveTarget && !showAddLocation && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 no-print">
          {errorMsg}
        </div>
      )}

      {/* 4-Card Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="erp-card p-4">
          <div className="text-xs font-medium text-slate-500">
            {language === 'bn' ? 'রিসিভ অপেক্ষমাণ (পথে)' : 'Pending Receive (In Transit)'}
          </div>
          <div className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">
            {metrics.inTransitCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
            {formatBDT(metrics.inTransitValue, language)} awaiting receipt
          </div>
        </div>

        <div className="erp-card p-4">
          <div className="text-xs font-medium text-slate-500">
            {language === 'bn' ? 'সম্পূর্ণ রিসিভড ট্রান্সফার' : 'Completed Transfers'}
          </div>
          <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">
            {metrics.receivedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
            {formatBDT(metrics.receivedValue, language)} confirmed
          </div>
        </div>

        <div className="erp-card p-4">
          <div className="text-xs font-medium text-slate-500">
            {language === 'bn' ? 'সক্রিয় লোকেশন' : 'Active Locations'}
          </div>
          <div className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">
            {metrics.locationCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{locations.join(' · ')}</div>
        </div>

        <div className="erp-card p-4">
          <div className="text-xs font-medium text-slate-500">
            {language === 'bn' ? 'সব লোকেশনে মোট স্টক' : 'Total On-Hand Stock'}
          </div>
          <div className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">
            {Number(metrics.totalOnHandUnits.toFixed(2))}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {products.length} {language === 'bn' ? 'টি পণ্য তালিকাভুক্ত' : 'SKUs across locations'}
          </div>
        </div>
      </div>

      {/* Pending Receive Queue */}
      {pendingTransfers.length > 0 && (
        <div className="erp-card overflow-hidden border-amber-200 no-print">
          <div className="erp-card-header bg-amber-50/70 border-amber-200">
            <div className="flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-amber-700" />
              <h3 className="text-sm font-semibold text-amber-950">
                {language === 'bn'
                  ? `রিসিভ করার অপেক্ষায় (${pendingTransfers.length})`
                  : `Pending Incoming Receive Queue (${pendingTransfers.length})`}
              </h3>
            </div>
            <span className="text-xs text-amber-800">
              {language === 'bn'
                ? 'রিসিভ কনফার্ম না করা পর্যন্ত গন্তব্য লোকেশনে পণ্য দেখাবে না'
                : 'Items remain hidden from destination stock until receipt is confirmed'}
            </span>
          </div>

          <div className="divide-y divide-amber-100">
            {pendingTransfers.map((tr) => (
              <div
                key={tr.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-amber-50/30 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num font-bold text-sm text-slate-900">
                      {tr.transferNumber}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 px-2.5 py-0.5 rounded-md">
                      <span>{tr.fromLocation}</span>
                      <ArrowRight className="w-3 h-3 text-emerald-700" />
                      <span className="text-emerald-800">{tr.toLocation}</span>
                    </span>
                    {renderStatusBadge(tr.status)}
                  </div>
                  <div className="text-xs text-slate-600">
                    <span className="font-medium">
                      {tr.items.map((i) => `${i.productNameEn} (${i.receivedQty}/${i.sentQty} ${i.unit})`).join(', ')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Sent by <strong>{tr.sentBy}</strong> on {formatBDDate(tr.date, language)} · Sender Inv:{' '}
                    <span className="font-mono">{tr.senderInvoiceNo}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({ transfer: tr, copy: 'sender' })}
                    className="erp-btn-secondary py-1.5 px-3 text-xs"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'প্রেরক ইনভয়েস' : 'Sender Invoice'}</span>
                  </button>

                  {canManageInventory && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openReceiveModal(tr)}
                      className="erp-btn-primary py-1.5 px-3.5 text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'পণ্য রিসিভ করুন' : 'Receive Items'}</span>
                    </button>
                  )}

                  {canManageInventory && tr.status === 'in_transit' && (
                    confirmCancelId === tr.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                        <span className="text-[11px] text-rose-700 font-medium">Return stock?</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancelTransfer(tr.id)}
                          className="px-2 py-0.5 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="px-2 py-0.5 text-[11px] bg-white border border-slate-200 rounded"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(tr.id)}
                        className="erp-btn-danger py-1.5 px-2.5 text-xs"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Transfer History & Dual Invoice Registry */}
      <div className="erp-card overflow-hidden no-print">
        <div className="erp-card-header">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {language === 'bn'
                ? `ট্রান্সফার ইতিহাস ও ইনভয়েস (${filteredTransfers.length})`
                : `Transfer History & Dual Invoices (${filteredTransfers.length})`}
            </h3>
            <div className="erp-segmented">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'in_transit', label: 'In Transit' },
                  { id: 'partially_received', label: 'Partial' },
                  { id: 'received', label: 'Received' },
                  { id: 'cancelled', label: 'Cancelled' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`erp-segment-btn ${
                    statusFilter === tab.id ? 'erp-segment-active' : 'erp-segment-idle'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-72 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transfer #, invoice #, item..."
              className="w-full text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="erp-thead">
              <tr>
                <th className="erp-th">Transfer & Invoice Refs</th>
                <th className="erp-th">Route (From → To)</th>
                <th className="erp-th">Items Sent vs Received</th>
                <th className="erp-th">Status</th>
                <th className="erp-th">Sender / Receiver</th>
                <th className="erp-th text-right">Invoices & Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransfers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                    {language === 'bn'
                      ? 'কোনো লোকেশন ট্রান্সফার পাওয়া যায়নি। "নতুন ট্রান্সফার পাঠান" বাটনে ক্লিক করে শুরু করুন।'
                      : 'No location transfers yet. Click "New Location Transfer" to move items between locations.'}
                  </td>
                </tr>
              ) : (
                filteredTransfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50/70 transition-colors align-top">
                    <td className="erp-td">
                      <div className="font-mono-num font-semibold text-slate-900 text-xs">
                        {tr.transferNumber}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        OUT: {tr.senderInvoiceNo}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-700">
                        IN: {tr.receiverInvoiceNo}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {formatBDDate(tr.date, language)}
                      </div>
                    </td>

                    <td className="erp-td">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                        <span>{tr.fromLocation}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="font-semibold text-emerald-800">{tr.toLocation}</span>
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 mt-1">
                        Value: {formatBDT(tr.totalValue, language)}
                      </div>
                    </td>

                    <td className="erp-td">
                      <div className="space-y-1 max-w-xs">
                        {tr.items.map((item, idx) => (
                          <div key={idx} className="text-xs flex items-center justify-between gap-2">
                            <span className="text-slate-800 truncate">{item.productNameEn}</span>
                            <span className="font-mono-num text-[11px] whitespace-nowrap">
                              <span className="text-slate-600">Sent {item.sentQty}</span>
                              {' · '}
                              <span
                                className={
                                  item.receivedQty >= item.sentQty
                                    ? 'text-emerald-700 font-semibold'
                                    : item.receivedQty > 0
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-400'
                                }
                              >
                                Recv {item.receivedQty} {item.unit}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>

                    <td className="erp-td">{renderStatusBadge(tr.status)}</td>

                    <td className="erp-td text-xs">
                      <div className="text-slate-800">
                        <span className="text-slate-400">Sent:</span> {tr.sentBy}
                      </div>
                      <div className="text-slate-700 mt-0.5">
                        <span className="text-slate-400">Recv:</span>{' '}
                        {tr.receivedBy ? (
                          <span className="font-medium text-emerald-800">
                            {tr.receivedBy} ({formatBDDate(tr.receivedDate || tr.date, language)})
                          </span>
                        ) : (
                          <span className="text-amber-700">Pending</span>
                        )}
                      </div>
                    </td>

                    <td className="erp-td text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInvoicePreview({ transfer: tr, copy: 'sender' })}
                          className="erp-btn-secondary py-1 px-2.5 text-[11px]"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Sender Inv</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInvoicePreview({ transfer: tr, copy: 'receiver' })}
                          className="erp-btn-secondary py-1 px-2.5 text-[11px] text-emerald-800 border-emerald-200 hover:bg-emerald-50"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Receiver Inv</span>
                        </button>
                        {canManageInventory &&
                          (tr.status === 'in_transit' || tr.status === 'partially_received') && (
                            <button
                              type="button"
                              onClick={() => openReceiveModal(tr)}
                              className="erp-btn-primary py-1 px-2.5 text-[11px]"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Receive</span>
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Location-Wise Live Stock Directory */}
      <div className="erp-card overflow-hidden no-print">
        <div className="erp-card-header">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {locationFilter === 'all'
                ? language === 'bn'
                  ? 'লোকেশন-ভিত্তিক লাইভ স্টক তালিকা'
                  : 'Live Stock by Location'
                : `${locationFilter} — Stock Directory (${locationStockRows.length})`}
            </h3>
            <p className="text-[11px] text-slate-500">
              {language === 'bn'
                ? 'ট্রান্সফারকৃত পণ্য রিসিভ না হওয়া পর্যন্ত গন্তব্য লোকেশনে দেখাবে না।'
                : 'Transferred items deduct from source immediately and appear at destination only after receive.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left">
            <thead className="erp-thead">
              <tr>
                <th className="erp-th">Product</th>
                <th className="erp-th">Code</th>
                <th className="erp-th">Location Stock Breakdown</th>
                <th className="erp-th text-right">
                  {locationFilter === 'all' ? 'Total On-Hand' : `Stock at ${locationFilter}`}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locationStockRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    {locationFilter === 'all'
                      ? 'No products found.'
                      : `No received stock currently present at ${locationFilter}.`}
                  </td>
                </tr>
              ) : (
                locationStockRows.map(({ product, locQty, breakdown }) => (
                  <tr key={product.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="erp-td">
                      <div className="font-medium text-slate-900 text-xs">{product.nameEn}</div>
                      {product.nameBn && (
                        <div className="text-[11px] text-slate-500">{product.nameBn}</div>
                      )}
                    </td>
                    <td className="erp-td font-mono-num text-xs text-slate-600">{product.code}</td>
                    <td className="erp-td">
                      <div className="flex flex-wrap gap-1.5">
                        {breakdown.map((entry) => (
                          <span
                            key={entry.location}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-mono-num border ${
                              entry.location === locationFilter
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {entry.location}: {entry.qty} {product.baseUnit}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="erp-td text-right font-mono-num font-semibold text-slate-900 text-xs">
                      {formatStockSummary(
                        locQty,
                        product.baseUnit,
                        getEffectiveUnitConversions(product)
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
      )}
      </>
      )}

      {/* ADD LOCATION MODAL */}
      {showAddLocation && (
        <div className="erp-modal-overlay no-print">
          <div className="erp-modal-panel max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {language === 'bn' ? 'নতুন লোকেশন / শাখা যোগ করুন' : 'Add Store / Warehouse Location'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddLocation(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddLocation} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location / Branch Name
                </label>
                <input
                  type="text"
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  placeholder="e.g. Branch 2 / Godown / Dhaka Hub"
                  className="erp-input"
                  required
                />
                <div className="text-[11px] text-slate-500 mt-1">
                  Existing: {locations.join(', ')}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddLocation(false)}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="erp-btn-primary">
                  {busy ? 'Saving...' : 'Add Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW LOCATION TRANSFER (DISPATCH) MODAL */}
      {showCreateModal && (
        <div className="erp-modal-overlay no-print">
          <div className="erp-modal-panel max-w-4xl space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {language === 'bn'
                    ? 'নতুন লোকেশন ট্রান্সফার (ডিসপ্যাচ)'
                    : 'New Location Transfer (Dispatch Stock)'}
                </h3>
                <p className="text-xs text-slate-500">
                  {language === 'bn'
                    ? 'সাবমিট করার সাথে সাথে প্রেরক লোকেশন থেকে স্টক মাইনাস হবে।'
                    : 'Transferred items are immediately subtracted from From Location and held in transit until received.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleDispatchTransfer} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    From Location (Sender −)
                  </label>
                  <select
                    value={fromLocation}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setFromLocation(nextFrom);
                      if (toLocation === nextFrom) {
                        setToLocation(locations.find((l) => l !== nextFrom) || '');
                      }
                    }}
                    className="erp-select"
                    required
                  >
                    {locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">
                      To Location (Receiver)
                    </label>
                    {canOperateLocations && (
                      <button
                        type="button"
                        onClick={() => setShowAddLocation(true)}
                        className="text-[11px] font-medium text-emerald-700 hover:underline"
                      >
                        + Add Location
                      </button>
                    )}
                  </div>
                  <select
                    value={toLocation}
                    onChange={(e) => setToLocation(e.target.value)}
                    className="erp-select"
                    required
                  >
                    <option value="">Select destination location...</option>
                    {locations.filter((l) => l !== fromLocation).length > 0 && (
                      <optgroup label="Own Locations">
                        {locations
                          .filter((l) => l !== fromLocation)
                          .map((loc) => (
                            <option key={`own-${loc}`} value={loc}>
                              {loc}
                            </option>
                          ))}
                      </optgroup>
                    )}
                    {peerShopNames.filter((n) => n !== fromLocation && !locations.includes(n)).length > 0 && (
                      <optgroup label="Other Shops">
                        {peerShopNames
                          .filter((n) => n !== fromLocation && !locations.includes(n))
                          .map((shopName) => (
                            <option key={`peer-${shopName}`} value={shopName}>
                              {shopName}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Dispatch Date
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="erp-input"
                    required
                  />
                </div>
              </div>

              {locations.length < 2 && (
                <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>
                    {language === 'bn'
                      ? 'ট্রান্সফার করতে কমপক্ষে ২টি লোকেশন প্রয়োজন। নতুন একটি লোকেশন যোগ করুন।'
                      : 'You currently have only 1 location. Add a second location to transfer items.'}
                  </span>
                  {canOperateLocations && (
                    <button
                      type="button"
                      onClick={() => setShowAddLocation(true)}
                      className="erp-btn-primary py-1 px-3 text-[11px]"
                    >
                      + Add 2nd Location
                    </button>
                  )}
                </div>
              )}

              {/* Line Items */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Transfer Items (Deducted from {fromLocation})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddDraftLine}
                    className="erp-btn-secondary py-1 px-2.5 text-[11px]"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {draftLines.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Click &ldquo;Add Item&rdquo; to select products to transfer.
                    </div>
                  ) : (
                    draftLines.map((line, idx) => {
                      const prod = products.find((p) => p.id === line.productId);
                      const convMap = prod ? getEffectiveUnitConversions(prod) : { PCS: 1 };
                      const availAtFrom = prod
                        ? getStockAtLocation(prod, fromLocation, locations[0] || 'Main Store')
                        : 0;
                      const sendBaseQty = prod
                        ? convertToBaseQty(Number(line.qty) || 0, line.unit, prod.baseUnit, convMap)
                        : 0;
                      const remainingAtFrom = Number((availAtFrom - sendBaseQty).toFixed(4));

                      return (
                        <div
                          key={idx}
                          className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Product
                            </label>
                            <select
                              value={line.productId}
                              onChange={(e) => {
                                const nextProd = products.find((p) => p.id === e.target.value);
                                setDraftLines((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          productId: e.target.value,
                                          unit: nextProd?.baseUnit || 'PCS',
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="erp-select text-xs"
                              required
                            >
                              {eligibleProducts.map((p) => {
                                const locAvail = getStockAtLocation(
                                  p,
                                  fromLocation,
                                  locations[0] || 'Main Store'
                                );
                                return (
                                  <option key={p.id} value={p.id}>
                                    {p.nameEn} ({locAvail} {p.baseUnit} @ {fromLocation})
                                  </option>
                                );
                              })}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Unit
                            </label>
                            <select
                              value={line.unit}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, unit: e.target.value } : row
                                  )
                                )
                              }
                              className="erp-select text-xs"
                            >
                              {Object.keys(convMap).map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Transfer Qty
                            </label>
                            <input
                              type="number"
                              step="any"
                              min={0.01}
                              value={line.qty}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, qty: Number(e.target.value) } : row
                                  )
                                )
                              }
                              className="erp-input text-xs font-mono-num"
                              required
                            />
                          </div>

                          <div className="sm:col-span-2 text-[11px] font-mono-num pb-1.5">
                            <div className="text-slate-500">
                              Avail: {availAtFrom} {prod?.baseUnit}
                            </div>
                            <div
                              className={
                                remainingAtFrom < 0
                                  ? 'text-rose-600 font-semibold'
                                  : 'text-emerald-700 font-semibold'
                              }
                            >
                              After: {remainingAtFrom} {prod?.baseUnit}
                            </div>
                          </div>

                          <div className="sm:col-span-1 flex justify-end pb-1">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 text-rose-600 border border-slate-200 rounded-md hover:bg-rose-50"
                              title="Remove line"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sender / Dispatch Note
                  </label>
                  <input
                    type="text"
                    value={senderNote}
                    onChange={(e) => setSenderNote(e.target.value)}
                    placeholder="Driver / courier / seal note..."
                    className="erp-input"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-4">
                  <input
                    type="checkbox"
                    checked={openSenderInvoiceOnDispatch}
                    onChange={(e) => setOpenSenderInvoiceOnDispatch(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Open Sender Dispatch Invoice automatically after sending</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !toLocation || draftLines.length === 0}
                  className="erp-btn-primary"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {busy
                      ? 'Dispatching...'
                      : language === 'bn'
                        ? 'ট্রান্সফার কনফার্ম ও বিয়োগ করুন'
                        : 'Dispatch Transfer (Deduct Sender)'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEIVE ITEMS MODAL */}
      {receiveTarget && (
        <div className="erp-modal-overlay no-print">
          <div className="erp-modal-panel max-w-3xl space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {language === 'bn'
                    ? `ট্রান্সফার রিসিভ কনফার্মেশন · ${receiveTarget.transferNumber}`
                    : `Confirm Transfer Receipt · ${receiveTarget.transferNumber}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {receiveTarget.fromLocation} → <strong>{receiveTarget.toLocation}</strong> · Sent by{' '}
                  {receiveTarget.sentBy} on {formatBDDate(receiveTarget.date, language)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleConfirmReceive} className="space-y-4">
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Product</th>
                      <th className="erp-th text-right">Sent Qty</th>
                      <th className="erp-th text-right">Already Received</th>
                      <th className="erp-th text-right">Total Received Qty</th>
                      <th className="erp-th text-center text-rose-700">Expiry Date *</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receiveTarget.items.map((item) => {
                      const val = receiveQtys[item.productId] ?? item.sentQty;
                      const expVal = receiveExpiries[item.productId] ?? item.expiryDate ?? '';
                      const needsExp = val > item.receivedQty + 0.0001;
                      const missingExp = needsExp && !expVal.trim();
                      return (
                        <tr key={item.productId} className={missingExp ? 'bg-rose-50/50' : ''}>
                          <td className="erp-td">
                            <div className="font-medium text-slate-900 text-xs">
                              {item.productNameEn}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {item.productCode}
                            </div>
                          </td>
                          <td className="erp-td text-right font-mono-num text-xs text-slate-700">
                            {item.sentQty} {item.unit}
                          </td>
                          <td className="erp-td text-right font-mono-num text-xs text-slate-500">
                            {item.receivedQty} {item.unit}
                          </td>
                          <td className="erp-td text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                step="any"
                                min={item.receivedQty}
                                max={item.sentQty}
                                value={val}
                                onChange={(e) =>
                                  setReceiveQtys((prev) => ({
                                    ...prev,
                                    [item.productId]: Number(e.target.value),
                                  }))
                                }
                                className="erp-input w-24 text-right text-xs font-mono-num"
                                required
                              />
                              <span className="text-xs text-slate-500">{item.unit}</span>
                            </div>
                          </td>
                          <td className="erp-td text-center">
                            <input
                              type="date"
                              value={expVal}
                              onChange={(e) =>
                                setReceiveExpiries((prev) => ({
                                  ...prev,
                                  [item.productId]: e.target.value,
                                }))
                              }
                              required={needsExp}
                              aria-label={`Expiry date for ${item.productNameEn}`}
                              className={`erp-input w-36 text-xs font-mono-num ${
                                missingExp
                                  ? 'border-rose-500 bg-rose-50 text-rose-900 ring-1 ring-rose-300'
                                  : ''
                              }`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Receiver Note / Condition
                  </label>
                  <input
                    type="text"
                    value={receiverNote}
                    onChange={(e) => setReceiverNote(e.target.value)}
                    placeholder="Checked & placed in destination stock..."
                    className="erp-input"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-4">
                  <input
                    type="checkbox"
                    checked={openReceiverInvoiceOnConfirm}
                    onChange={(e) => setOpenReceiverInvoiceOnConfirm(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Open Receiver Invoice automatically after confirmation</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReceiveTarget(null)}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="erp-btn-primary">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {busy
                      ? 'Confirming...'
                      : language === 'bn'
                        ? `রিসিভ কনফার্ম ও ${receiveTarget.toLocation}-এ যোগ করুন`
                        : `Confirm Receive into ${receiveTarget.toLocation}`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DUAL COPY PREVIEW & INVOICE MODAL */}
      {invoicePreview && (
        <TransferDocumentInvoice
          transfer={invoicePreview.transfer}
          shop={shop}
          products={products}
          initialCopy={invoicePreview.copy}
          initialLang={language}
          onClose={() => setInvoicePreview(null)}
        />
      )}
    </div>
  );
};
