import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ClipboardList,
  RefreshCw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  approvePurchaseRequestByDeveloper,
  loadFullShopSnapshot,
  updatePurchaseDocStatusTransaction,
} from '../../lib/firestoreService';
import { formatBDDate, formatBDT } from '../../lib/i18n';
import {
  HrRecord,
  LocationTransfer,
  PaymentRecord,
  Product,
  Purchase,
  Shop,
  Supplier,
} from '../../types';
import { GoodsReceiptQueue } from '../shop/GoodsReceiptQueue';
import { LocationTransfersPanel } from '../shop/LocationTransfersPanel';
import { PurchasesAndSuppliers } from '../shop/PurchasesAndSuppliers';

export type DeveloperOpsMode = 'prn' | 'po' | 'grn' | 'transfer_out' | 'transfer_in';

interface CrossShopPrn {
  shop: Shop;
  doc: Purchase;
  suppliers: Supplier[];
}

interface LoadedShopData {
  shop: Shop;
  products: Product[];
  suppliers: Supplier[];
  purchases: Purchase[];
  payments: PaymentRecord[];
  locationTransfers: LocationTransfer[];
  hrRecords: HrRecord[];
}

export const DeveloperPurchaseRequests: React.FC<{
  shops: Shop[];
  initialMode?: DeveloperOpsMode;
  lockedMode?: boolean;
}> = ({ shops, initialMode = 'prn', lockedMode = false }) => {
  const { session, language } = useApp();
  const [items, setItems] = useState<CrossShopPrn[]>([]);
  const [shopSnapshots, setShopSnapshots] = useState<Record<string, LoadedShopData>>({});
  const [activeMode, setActiveMode] = useState<DeveloperOpsMode>(initialMode);
  const [selectedShopId, setSelectedShopId] = useState<string>(shops[0]?.id || '');

  useEffect(() => {
    setActiveMode(initialMode);
  }, [initialMode]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'requisition' | 'approved' | 'received' | 'cancelled'>('requisition');
  const [notice, setNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  // Per-request assigned supplier overrides before approval
  const [supplierPick, setSupplierPick] = useState<Record<string, { id: string; name: string }>>({});

  const loadAllRequests = useCallback(async () => {
    setLoading(true);
    setErrorNotice('');
    try {
      const results: CrossShopPrn[] = [];
      const nextSnaps: Record<string, LoadedShopData> = {};
      await Promise.all(
        shops.map(async (shop) => {
          const snap = await loadFullShopSnapshot(shop.id);
          nextSnaps[shop.id] = {
            shop: snap.shop || shop,
            products: snap.products || [],
            suppliers: snap.suppliers || [],
            purchases: snap.purchases || [],
            payments: snap.payments || [],
            locationTransfers: snap.locationTransfers || [],
            hrRecords: snap.hrRecords || [],
          };
          const prns = (snap.purchases || []).filter(
            (p) => p.type === 'PR' || p.type === 'PR_CASH'
          );
          for (const prn of prns) {
            results.push({
              shop,
              doc: prn,
              suppliers: snap.suppliers || [],
            });
          }
        })
      );
      results.sort((a, b) => (b.doc.createdAt || '').localeCompare(a.doc.createdAt || ''));
      setShopSnapshots(nextSnaps);
      setItems(results);
      setSelectedShopId((prev) => (prev && nextSnaps[prev] ? prev : shops[0]?.id || ''));
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to load purchase requests.');
    } finally {
      setLoading(false);
    }
  }, [shops]);

  useEffect(() => {
    loadAllRequests();
  }, [loadAllRequests]);

  const counts = useMemo(() => {
    const allSnaps = Object.values(shopSnapshots);
    const openPos = allSnaps.reduce(
      (sum, s) =>
        sum +
        s.purchases.filter(
          (p) => p.type === 'PO' && (p.status === 'ordered' || p.status === 'partially_received')
        ).length,
      0
    );
    const pendingPutaway = allSnaps.reduce(
      (sum, s) => sum + s.purchases.filter((p) => p.status === 'pending_putaway').length,
      0
    );
    const pendingTransfersIn = allSnaps.reduce(
      (sum, s) =>
        sum +
        s.locationTransfers.filter(
          (tr) => tr.status === 'in_transit' || tr.status === 'partially_received'
        ).length,
      0
    );
    const totalTransfersOut = allSnaps.reduce(
      (sum, s) => sum + s.locationTransfers.length,
      0
    );
    return {
      all: items.length,
      requisition: items.filter((i) => i.doc.status === 'requisition').length,
      approved: items.filter(
        (i) => i.doc.status === 'approved' || i.doc.status === 'partially_received'
      ).length,
      received: items.filter((i) => i.doc.status === 'received').length,
      cancelled: items.filter((i) => i.doc.status === 'cancelled').length,
      openPos,
      pendingPutaway,
      pendingTransfersIn,
      totalTransfersOut,
    };
  }, [items, shopSnapshots]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(({ shop, doc }) => {
      if (statusFilter === 'approved') {
        if (doc.status !== 'approved' && doc.status !== 'partially_received') return false;
      } else if (statusFilter !== 'all' && doc.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        shop.name.toLowerCase().includes(q) ||
        shop.shopCode.toLowerCase().includes(q) ||
        doc.referenceNo.toLowerCase().includes(q) ||
        (doc.supplierName || '').toLowerCase().includes(q) ||
        (doc.linkedPoRef || '').toLowerCase().includes(q) ||
        doc.items.some((li) => li.productName.toLowerCase().includes(q))
      );
    });
  }, [items, statusFilter, search]);

  const handleApprove = async (entry: CrossShopPrn) => {
    if (!session) return;
    const { shop, doc, suppliers } = entry;
    const pick = supplierPick[doc.id];
    const resolvedId = pick?.id ?? doc.supplierId ?? suppliers[0]?.id ?? '';
    const resolvedName =
      pick?.name?.trim() ||
      suppliers.find((s) => s.id === resolvedId)?.company ||
      suppliers.find((s) => s.id === resolvedId)?.name ||
      doc.supplierName ||
      '';

    if (!resolvedName || resolvedName === 'Internal Store' || resolvedName === 'Cash Requisition') {
      setErrorNotice(
        language === 'bn'
          ? 'অনুমোদন করার আগে অনুগ্রহ করে একটি সরবরাহকারীর (Supplier) নাম নির্বাচন বা লিখুন।'
          : 'Please select or enter a Supplier Name before approving this Purchase Request.'
      );
      return;
    }

    setBusyId(doc.id);
    setNotice('');
    setErrorNotice('');
    try {
      await approvePurchaseRequestByDeveloper(
        shop.id,
        doc.id,
        resolvedId,
        resolvedName,
        session.actorName,
        session.role,
        `Approved by Developer · Supplier: ${resolvedName}`
      );
      setNotice(
        language === 'bn'
          ? `${doc.referenceNo} (${shop.name}) অনুমোদিত হয়েছে। এখন এটি শপের GRN-এ চলে গেছে (Supplier: ${resolvedName})।`
          : `Approved ${doc.referenceNo} for ${shop.name}. It is now available in the shop's GRN queue (Supplier: ${resolvedName}).`
      );
      await loadAllRequests();
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (entry: CrossShopPrn) => {
    if (!session) return;
    setBusyId(entry.doc.id);
    setNotice('');
    setErrorNotice('');
    try {
      await updatePurchaseDocStatusTransaction(
        entry.shop.id,
        entry.doc.id,
        'cancelled',
        session.actorName,
        session.role,
        'Rejected by Developer'
      );
      setNotice(`Rejected ${entry.doc.referenceNo} (${entry.shop.name}).`);
      await loadAllRequests();
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {activeMode === 'po' || activeMode === 'grn' || activeMode === 'transfer_out' || activeMode === 'transfer_in' ? (
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            {lockedMode ? (
              <>
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {activeMode === 'po'
                    ? language === 'bn' ? 'PO অ্যাকশন ও Putaway কন্ট্রোল · Developer' : 'PO Actions & Putaway Control · Developer'
                    : activeMode === 'grn'
                      ? language === 'bn' ? 'GRN রিসিভ কন্ট্রোল — Developer' : 'GRN Receiving Control · Developer'
                      : activeMode === 'transfer_out'
                        ? language === 'bn' ? 'লোকেশন ট্রান্সফার আউট — Developer' : 'Location Transfer Out Control · Developer'
                        : language === 'bn' ? 'লোকেশন ট্রান্সফার ইন — Developer' : 'Location Transfer In Control · Developer'}
                </span>
                {activeMode === 'po' && counts.pendingPutaway > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap">
                    {counts.pendingPutaway} Pending Putaway
                  </span>
                )}
              </>
            ) : (
              <div className="erp-segmented overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveMode('prn')}
                  className="erp-segment-btn erp-segment-idle whitespace-nowrap"
                >
                  PRN ({counts.requisition})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('po')}
                  className={`erp-segment-btn whitespace-nowrap ${activeMode === 'po' ? 'erp-segment-active' : 'erp-segment-idle'}`}
                >
                  PO ({counts.openPos})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('grn')}
                  className={`erp-segment-btn whitespace-nowrap ${activeMode === 'grn' ? 'erp-segment-active' : 'erp-segment-idle'}`}
                >
                  GRN
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('transfer_out')}
                  className={`erp-segment-btn whitespace-nowrap ${activeMode === 'transfer_out' ? 'erp-segment-active' : 'erp-segment-idle'}`}
                >
                  Transfer Out ({counts.totalTransfersOut})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('transfer_in')}
                  className={`erp-segment-btn whitespace-nowrap ${activeMode === 'transfer_in' ? 'erp-segment-active' : 'erp-segment-idle'}`}
                >
                  Transfer In ({counts.pendingTransfersIn})
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">
              {language === 'bn' ? 'শপ:' : 'Shop:'}
            </label>
            <select
              value={selectedShopId}
              onChange={(e) => setSelectedShopId(e.target.value)}
              className="erp-select text-xs py-1 w-auto max-w-[330px] truncate"
            >
              {shops.map((s) => {
                const snap = shopSnapshots[s.id];
                const badgeText =
                  activeMode === 'transfer_in'
                    ? (() => {
                        const c = snap
                          ? snap.locationTransfers.filter(
                              (tr) => tr.status === 'in_transit' || tr.status === 'partially_received'
                            ).length
                          : 0;
                        return c > 0 ? ` · ${c} Pending` : '';
                      })()
                    : activeMode === 'transfer_out'
                      ? (() => {
                          const c = snap ? snap.locationTransfers.length : 0;
                          return c > 0 ? ` · ${c} Out` : '';
                        })()
                      : (() => {
                          const openPo = snap
                            ? snap.purchases.filter(
                                (p) => p.type === 'PO' && (p.status === 'ordered' || p.status === 'partially_received')
                              ).length
                            : 0;
                          return openPo > 0 ? ` · ${openPo} Open PO` : '';
                        })();
                return (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.shopCode}){badgeText}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={loadAllRequests}
              disabled={loading}
              className="erp-btn-secondary py-1 px-2.5 shrink-0 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900">
              {language === 'bn'
                ? 'পারচেজ রিকোয়েস্ট (PRN) অনুমোদন'
                : 'Purchase Requests (PRN Approval)'}
            </h2>
            <p className="text-xs text-slate-500">
              {language === 'bn'
                ? 'শপ থেকে আসা অর্ডার রিকোয়েস্ট যাচাই করে সাপ্লায়ার নির্ধারণ ও অনুমোদন করুন।'
                : 'Review shop purchase requests, assign the supplier, and approve them into the PO/GRN queue.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!lockedMode && (
              <div className="erp-segmented overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveMode('prn')}
                  className="erp-segment-btn whitespace-nowrap erp-segment-active"
                >
                  PRN ({counts.requisition})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('po')}
                  className="erp-segment-btn whitespace-nowrap erp-segment-idle"
                >
                  PO ({counts.openPos})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('grn')}
                  className="erp-segment-btn erp-segment-idle whitespace-nowrap"
                >
                  GRN
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('transfer_out')}
                  className="erp-segment-btn erp-segment-idle whitespace-nowrap"
                >
                  Transfer Out ({counts.totalTransfersOut})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('transfer_in')}
                  className="erp-segment-btn erp-segment-idle whitespace-nowrap"
                >
                  Transfer In ({counts.pendingTransfersIn})
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={loadAllRequests}
              disabled={loading}
              className="erp-btn-secondary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      )}

      {activeMode === 'po' || activeMode === 'grn' || activeMode === 'transfer_out' || activeMode === 'transfer_in' ? (
        <div className="space-y-3">
          {loading && (!selectedShopId || !shopSnapshots[selectedShopId]) ? (
            <div className="erp-card p-10 text-center text-xs text-slate-500">
              {activeMode === 'po'
                ? 'Loading shop PO & procurement workspace...'
                : activeMode === 'grn'
                  ? 'Loading shop GRN queue...'
                  : 'Loading shop location transfers...'}
            </div>
          ) : selectedShopId && shopSnapshots[selectedShopId] ? (
            activeMode === 'po' ? (
              <PurchasesAndSuppliers
                key={`dev-po-${selectedShopId}`}
                initialSubTab="purchases"
                initialTypeFilter="PO"
                scopedView="po"
                overrideShopData={shopSnapshots[selectedShopId]}
                developerMode
                onActionComplete={loadAllRequests}
              />
            ) : activeMode === 'grn' ? (
              <GoodsReceiptQueue
                key={`dev-gr-${selectedShopId}`}
                overrideShopData={shopSnapshots[selectedShopId]}
                developerMode
                onActionComplete={loadAllRequests}
              />
            ) : (
              <LocationTransfersPanel
                key={`dev-${activeMode}-${selectedShopId}`}
                scopedView={activeMode === 'transfer_out' ? 'out' : 'in'}
                overrideShopData={shopSnapshots[selectedShopId]}
                developerMode
                onActionComplete={loadAllRequests}
              />
            )
          ) : (
            <div className="erp-card p-10 text-center text-xs text-slate-500">
              No shop selected.
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Status KPI Filter Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: 'requisition' as const, label: language === 'bn' ? 'অপেক্ষমাণ (Pending)' : 'Pending Approval', count: counts.requisition, tone: 'text-amber-700' },
          { key: 'approved' as const, label: language === 'bn' ? 'অনুমোদিত → শপ GRN-এ' : 'Approved (In Shop GRN)', count: counts.approved, tone: 'text-teal-700' },
          { key: 'received' as const, label: language === 'bn' ? 'গৃহীত (PO তৈরি)' : 'Received (PO Issued)', count: counts.received, tone: 'text-emerald-700' },
          { key: 'all' as const, label: language === 'bn' ? 'সকল রিকোয়েস্ট' : 'All Requests', count: counts.all, tone: 'text-slate-900' },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setStatusFilter(card.key)}
            className={`erp-card p-3.5 text-left transition-colors ${
              statusFilter === card.key
                ? 'border-emerald-500 ring-1 ring-emerald-200'
                : 'hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-medium text-slate-500">{card.label}</div>
            <div className={`text-2xl font-display font-bold font-mono-num mt-1 ${card.tone}`}>
              {card.count}
            </div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 min-w-[260px] flex-1 max-w-md bg-white border border-slate-200 rounded-lg px-3 py-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shop, PRN ref, PO number, supplier, product..."
            className="w-full text-xs bg-transparent focus:outline-none"
          />
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}
      {errorNotice && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900">
          {errorNotice}
        </div>
      )}

      {loading ? (
        <div className="erp-card p-10 text-center text-xs text-slate-500">
          Loading purchase requests across {shops.length} shop(s)...
        </div>
      ) : filtered.length === 0 ? (
        <div className="erp-card p-10 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-medium text-slate-700">
            {language === 'bn' ? 'কোনো পারচেজ রিকোয়েস্ট পাওয়া যায়নি।' : 'No purchase requests found for this filter.'}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const { shop, doc, suppliers } = entry;
            const isPending = doc.status === 'requisition';
            const pick = supplierPick[doc.id];
            const currentSupplierName =
              pick?.name ??
              (doc.supplierName &&
              doc.supplierName !== 'Internal Store' &&
              doc.supplierName !== 'Cash Requisition'
                ? doc.supplierName
                : suppliers[0]?.company || suppliers[0]?.name || '');
            const currentSupplierId =
              pick?.id ?? doc.supplierId ?? suppliers[0]?.id ?? '';

            return (
              <div key={`${shop.id}-${doc.id}`} className="erp-card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {doc.referenceNo}
                      </span>
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {shop.name} ({shop.shopCode})
                      </span>
                      {doc.status === 'requisition' && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200">
                          Pending Approval
                        </span>
                      )}
                      {(doc.status === 'approved' || doc.status === 'partially_received') && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-teal-50 text-teal-800 border border-teal-200">
                          {doc.status === 'partially_received' ? 'Partially Received (GRN)' : 'Approved → In Shop GRN'}
                        </span>
                      )}
                      {doc.status === 'received' && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Received (GRN Complete)
                        </span>
                      )}
                      {doc.status === 'cancelled' && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-rose-50 text-rose-700 border border-rose-200">
                          Cancelled / Rejected
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Date: {formatBDDate(doc.date, language)}
                      {doc.requestedBy ? ` · Requested by: ${doc.requestedBy}` : ''}
                      {doc.department ? ` · Dept: ${doc.department}` : ''}
                      {doc.approvedBy ? ` · Approved by: ${doc.approvedBy}` : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <Truck className="w-3.5 h-3.5 text-slate-400" />
                        Supplier: <strong>{doc.supplierName || 'Not Assigned'}</strong>
                      </span>
                      {doc.linkedPoRef && (
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                          PO: {doc.linkedPoRef}
                        </span>
                      )}
                      {doc.linkedGrnRefs && doc.linkedGrnRefs.length > 0 && (
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                          GRN: {doc.linkedGrnRefs.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-display font-bold font-mono-num text-slate-900">
                      {formatBDT(doc.totalAmount, language)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {doc.items.length} item(s)
                    </div>
                  </div>
                </div>

                {/* Items summary */}
                <div className="overflow-x-auto border border-slate-100 rounded-lg bg-slate-50/70">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] text-slate-500 border-b border-slate-200/70">
                      <tr>
                        <th className="px-3 py-1.5 font-semibold">Product</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Qty</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Received</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Est. Rate</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {doc.items.map((li, idx) => (
                        <tr key={`${li.productId}-${idx}`}>
                          <td className="px-3 py-1.5 font-medium text-slate-800">
                            {li.productName}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-slate-700">
                            {li.orderedQty ?? li.qty} {li.unit}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-emerald-700">
                            {li.receivedQty ?? 0} {li.unit}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-slate-600">
                            {formatBDT(li.unitPrice, language)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-slate-900">
                            {formatBDT(li.total, language)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {isPending && (
                  <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-end gap-2 flex-1 min-w-[260px]">
                      {suppliers.length > 0 && (
                        <div className="min-w-[180px]">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Select Shop Supplier
                          </label>
                          <select
                            value={currentSupplierId}
                            onChange={(e) => {
                              const sup = suppliers.find((s) => s.id === e.target.value);
                              setSupplierPick((prev) => ({
                                ...prev,
                                [doc.id]: {
                                  id: e.target.value,
                                  name: sup?.company || sup?.name || '',
                                },
                              }));
                            }}
                            className="erp-select text-xs py-1.5"
                          >
                            <option value="">-- Choose supplier --</option>
                            {suppliers.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.company || s.name} ({s.mobile})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="min-w-[200px] flex-1 max-w-xs">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Supplier Name (Shown in Shop GRN) *
                        </label>
                        <input
                          type="text"
                          value={currentSupplierName}
                          onChange={(e) =>
                            setSupplierPick((prev) => ({
                              ...prev,
                              [doc.id]: {
                                id: prev[doc.id]?.id || '',
                                name: e.target.value,
                              },
                            }))
                          }
                          placeholder="e.g., Fresh Agro Traders"
                          className="erp-input text-xs py-1.5"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === doc.id}
                        onClick={() => handleReject(entry)}
                        className="erp-btn-danger py-1.5"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === doc.id}
                        onClick={() => handleApprove(entry)}
                        className="erp-btn-primary py-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {busyId === doc.id ? 'Approving...' : 'Approve → Send to GRN'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {(doc.status === 'approved' || doc.status === 'partially_received') && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedShopId(shop.id);
                        setActiveMode('po');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 transition-colors"
                    >
                      {language === 'bn' ? 'PO / Putaway অ্যাকশনে খুলুন →' : 'Open in PO Actions →'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedShopId(shop.id);
                        setActiveMode('grn');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                    >
                      {language === 'bn' ? 'GRN রিসিভে খুলুন →' : 'Open in GRN Actions →'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
};
