import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileBarChart2,
  History,
  LayoutDashboard,
  PackageCheck,
  PackageMinus,
  PackageOpen,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Undo2,
  Warehouse,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { makeId, upsertShopSubdoc } from '../../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { doesProductBelongToCatalog, inferShopCatalogKey } from '../../lib/shopCatalogTemplates';
import { isShopModuleEnabled } from '../../lib/shopModules';
import { maskLocationForNonTransferViews } from '../../lib/tenantSecurity';
import { InventoryLog, InventoryLogType } from '../../types';
import { ProductsAndInventory } from './ProductsAndInventory';
import { PurchasesAndSuppliers } from './PurchasesAndSuppliers';

type HubFilter = 'all' | 'reports' | 'movements' | 'requests';

type SubView =
  | { kind: 'hub' }
  | { kind: 'stock_ops'; tab: 'inventory' | 'transfers'; title: string }
  | { kind: 'quick_movement'; mode: 'issuance' | 'adjustment' | 'discard'; title: string }
  | { kind: 'pending_picks' }
  | { kind: 'doc_ops'; filter: 'RETURN_OUTWARD' | 'RETURN_INWARD' | 'TRANSFER_OUTBOUND' | 'TRANSFER_INBOUND' | 'PENDING_PUTAWAY'; title: string }
  | { kind: 'report_insights' }
  | { kind: 'report_daily' }
  | { kind: 'report_valuation' }
  | { kind: 'report_aging' }
  | { kind: 'report_ledger' }
  | { kind: 'report_transfers' }
  | { kind: 'cycle_count' };

interface HubTile {
  id: string;
  labelEn: string;
  labelBn: string;
  icon: React.ReactNode;
  iconBg: string;
  disabled?: boolean;
  badge?: string | number;
  onClick: () => void;
}

export const InventoryHub: React.FC<{
  onNavigate: (navId: string) => void;
}> = ({ onNavigate }) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const [filter, setFilter] = useState<HubFilter>('all');
  const [view, setView] = useState<SubView>({ kind: 'hub' });
  const [ledgerProductId, setLedgerProductId] = useState<string>('');
  const [cycleCounts, setCycleCounts] = useState<Record<string, string>>({});
  const [moveProductId, setMoveProductId] = useState<string>('');
  const [moveQty, setMoveQty] = useState<number>(1);
  const [moveReason, setMoveReason] = useState<string>('');
  const [moveAdjDirection, setMoveAdjDirection] = useState<'add' | 'sub'>('sub');
  const [moveDiscardType, setMoveDiscardType] = useState<'damaged' | 'expired'>('damaged');
  const [busy, setBusy] = useState(false);
  const [hubNotice, setHubNotice] = useState('');

  const shop = activeShopData?.shop;
  const shopCatalogKey = shop ? inferShopCatalogKey(shop) : 'mudi_dokan';

  const products = useMemo(() => {
    const raw = activeShopData?.products || [];
    if (!shop) return [];
    return raw.filter((p) => doesProductBelongToCatalog(p, shopCatalogKey));
  }, [activeShopData?.products, shop, shopCatalogKey]);

  const inventoryLogs = useMemo(
    () =>
      [...(activeShopData?.inventoryLogs || [])].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [activeShopData?.inventoryLogs]
  );

  const locationTransfers = useMemo(
    () =>
      [...(activeShopData?.locationTransfers || [])].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    [activeShopData?.locationTransfers]
  );

  const purchases = activeShopData?.purchases || [];

  const stats = useMemo(() => {
    const totalValueCost = products.reduce(
      (acc, p) => acc + Math.max(0, p.currentStock) * (p.purchasePrice || 0),
      0
    );
    const totalValueRetail = products.reduce(
      (acc, p) => acc + Math.max(0, p.currentStock) * (p.sellingPrice || 0),
      0
    );
    const lowStock = products.filter(
      (p) => p.currentStock > 0 && p.currentStock <= (p.minStock || 5)
    );
    const outOfStock = products.filter((p) => p.currentStock <= 0);
    const todayMs = Date.now();
    const expired = products.filter((p) => p.expiryDate && new Date(p.expiryDate).getTime() < todayMs);
    const expiringSoon = products.filter((p) => {
      if (!p.expiryDate) return false;
      const diffDays = (new Date(p.expiryDate).getTime() - todayMs) / 86400000;
      return diffDays >= 0 && diffDays <= 30;
    });
    const pendingPrns = purchases.filter(
      (p) => (p.type === 'PR' || p.type === 'PR_CASH') && p.status === 'requisition'
    ).length;
    const approvedForGrn = purchases.filter(
      (p) =>
        (p.type === 'PR' || p.type === 'PR_CASH') &&
        (p.status === 'approved' || p.status === 'partially_received')
    ).length;
    const pendingPutaway = purchases.filter((p) => p.status === 'pending_putaway').length;
    const pendingTransfers = locationTransfers.filter(
      (t) => t.status === 'in_transit' || t.status === 'partially_received'
    ).length;
    return {
      totalValueCost,
      totalValueRetail,
      lowStock,
      outOfStock,
      expired,
      expiringSoon,
      pendingPrns,
      approvedForGrn,
      pendingPutaway,
      pendingTransfers,
    };
  }, [products, purchases, locationTransfers]);

  if (!activeShopData || !shop) return null;

  const canTransfers = isShopModuleEnabled(shop, 'transfers');
  const canPrn = isShopModuleEnabled(shop, 'prn');
  const canGr = isShopModuleEnabled(shop, 'gr');

  const movementTiles: HubTile[] = [
    {
      id: 'return_outward',
      labelEn: 'Return Outward',
      labelBn: 'রিটার্ন আউটওয়ার্ড',
      icon: <Undo2 className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-rose-50',
      onClick: () => setView({ kind: 'doc_ops', filter: 'RETURN_OUTWARD', title: 'Return Outward' }),
    },
    {
      id: 'issuance',
      labelEn: 'Issuance',
      labelBn: 'ইস্যুয়েন্স (স্টক আউট)',
      icon: <PackageMinus className="w-4 h-4 text-teal-600" />,
      iconBg: 'bg-teal-50',
      onClick: () => {
        setHubNotice('');
        setMoveProductId(products[0]?.id || '');
        setMoveQty(1);
        setMoveReason('');
        setView({ kind: 'quick_movement', mode: 'issuance', title: 'Issuance (Stock Out)' });
      },
    },
    {
      id: 'adjustment',
      labelEn: 'Adjustment',
      labelBn: 'স্টক অ্যাডজাস্টমেন্ট',
      icon: <SlidersHorizontal className="w-4 h-4 text-slate-700" />,
      iconBg: 'bg-slate-100',
      onClick: () => {
        setHubNotice('');
        setMoveProductId(products[0]?.id || '');
        setMoveQty(1);
        setMoveReason('');
        setView({ kind: 'quick_movement', mode: 'adjustment', title: 'Stock Adjustment' });
      },
    },
    {
      id: 'discard',
      labelEn: 'Discard',
      labelBn: 'ডিসকার্ড / নষ্ট পণ্য',
      icon: <Trash2 className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-rose-50',
      onClick: () => {
        setHubNotice('');
        setMoveProductId(products[0]?.id || '');
        setMoveQty(1);
        setMoveReason('');
        setView({ kind: 'quick_movement', mode: 'discard', title: 'Discard & Wastage' });
      },
    },
    {
      id: 'all_site_transfers',
      labelEn: 'All Site Transfers',
      labelBn: 'সকল সাইট ট্রান্সফার',
      icon: <ArrowLeftRight className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      disabled: !canTransfers,
      badge: stats.pendingTransfers || undefined,
      onClick: () => setView({ kind: 'stock_ops', tab: 'transfers', title: 'All Site Transfers' }),
    },
    {
      id: 'transfer_outbound',
      labelEn: 'Transfer Outbound',
      labelBn: 'ট্রান্সফার আউটবাউন্ড',
      icon: <ArrowUpRight className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      disabled: !canTransfers,
      onClick: () => setView({ kind: 'doc_ops', filter: 'TRANSFER_OUTBOUND', title: 'Transfer Outbound' }),
    },
    {
      id: 'pending_pick_lists',
      labelEn: 'Pending Pick Lists',
      labelBn: 'পেন্ডিং পিক লিস্ট',
      icon: <ClipboardCheck className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      disabled: !canTransfers,
      badge: stats.pendingTransfers || undefined,
      onClick: () => setView({ kind: 'pending_picks' }),
    },
    {
      id: 'transfer_inbound',
      labelEn: 'Transfer Inbound',
      labelBn: 'ট্রান্সফার ইনবাউন্ড',
      icon: <ArrowDownLeft className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
      disabled: !canTransfers,
      onClick: () => setView({ kind: 'doc_ops', filter: 'TRANSFER_INBOUND', title: 'Transfer Inbound' }),
    },
    {
      id: 'cycle_count_plan',
      labelEn: 'Cycle Count Plan',
      labelBn: 'সাইকেল কাউন্ট প্ল্যান',
      icon: <Boxes className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      onClick: () => setView({ kind: 'cycle_count' }),
    },
    {
      id: 'return_inward',
      labelEn: 'Return Inward',
      labelBn: 'রিটার্ন ইনওয়ার্ড',
      icon: <RotateCcw className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      onClick: () => setView({ kind: 'doc_ops', filter: 'RETURN_INWARD', title: 'Return Inward' }),
    },
  ];

  const reportTiles: HubTile[] = [
    {
      id: 'inventory_insights',
      labelEn: 'Inventory Insights',
      labelBn: 'ইনভেন্টরি ইনসাইটস',
      icon: <TrendingUp className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      onClick: () => setView({ kind: 'report_insights' }),
    },
    {
      id: 'dashboard',
      labelEn: 'Dashboard',
      labelBn: 'ড্যাশবোর্ড',
      icon: <LayoutDashboard className="w-4 h-4 text-slate-700" />,
      iconBg: 'bg-slate-100',
      onClick: () => onNavigate('overview'),
    },
    {
      id: 'daily_stock_movement',
      labelEn: 'Daily Stock Movement',
      labelBn: 'দৈনিক স্টক মুভমেন্ট',
      icon: <Activity className="w-4 h-4 text-blue-600" />,
      iconBg: 'bg-blue-50',
      badge: inventoryLogs.length || undefined,
      onClick: () => setView({ kind: 'report_daily' }),
    },
    {
      id: 'valuation',
      labelEn: 'Valuation',
      labelBn: 'স্টক ভ্যালুয়েশন',
      icon: <BarChart3 className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      onClick: () => setView({ kind: 'report_valuation' }),
    },
    {
      id: 'aging_report',
      labelEn: 'Aging Report',
      labelBn: 'এজিং ও এক্সপায়ারি রিপোর্ট',
      icon: <CalendarClock className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-rose-50',
      badge: stats.expired.length + stats.expiringSoon.length || undefined,
      onClick: () => setView({ kind: 'report_aging' }),
    },
    {
      id: 'item_ledger',
      labelEn: 'Item Ledger',
      labelBn: 'আইটেম লেজার',
      icon: <History className="w-4 h-4 text-purple-600" />,
      iconBg: 'bg-purple-50',
      onClick: () => {
        if (!ledgerProductId && products[0]) setLedgerProductId(products[0].id);
        setView({ kind: 'report_ledger' });
      },
    },
    {
      id: 'transfer_report',
      labelEn: 'Transfer Report',
      labelBn: 'ট্রান্সফার রিপোর্ট',
      icon: <FileBarChart2 className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      onClick: () => setView({ kind: 'report_transfers' }),
    },
  ];

  const requestTiles: HubTile[] = [
    {
      id: 'purchase_requisition',
      labelEn: 'Purchase Requisition',
      labelBn: 'পারচেজ রিকুইজিশন (PRN)',
      icon: <ClipboardList className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
      disabled: !canPrn,
      badge: stats.pendingPrns || undefined,
      onClick: () => onNavigate('prn'),
    },
    {
      id: 'goods_receipt_grn',
      labelEn: 'Goods Receipt GRN',
      labelBn: 'গুডস রিসিপ্ট (GRN)',
      icon: <PackageCheck className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      disabled: !canGr,
      badge: stats.approvedForGrn || undefined,
      onClick: () => onNavigate('gr'),
    },
    {
      id: 'pending_putaway',
      labelEn: 'Pending Putaway',
      labelBn: 'পেন্ডিং পুটঅ্যাওয়ে',
      icon: <ArchiveRestore className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      badge: stats.pendingPutaway || undefined,
      onClick: () => setView({ kind: 'doc_ops', filter: 'PENDING_PUTAWAY', title: 'Pending Putaway' }),
    },
  ];

  const totalModules = movementTiles.length + reportTiles.length + requestTiles.length;

  const BackBar: React.FC<{ title: string }> = ({ title }) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => setView({ kind: 'hub' })}
        className="erp-btn-secondary"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{language === 'bn' ? 'ইনভেন্টরি ম্যানেজমেন্টে ফিরুন' : 'Back to Inventory Management'}</span>
      </button>
      <div className="text-sm font-display font-bold text-slate-900">{title}</div>
    </div>
  );

  // Embedded Sub-views
  if (view.kind === 'stock_ops') {
    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <ProductsAndInventory key={view.tab} initialSubTab={view.tab} />
      </div>
    );
  }

  if (view.kind === 'quick_movement') {
    const selectedProd = products.find((p) => p.id === moveProductId) || products[0];
    const modeLabel =
      view.mode === 'issuance'
        ? language === 'bn' ? 'ইস্যুয়েন্স (স্টক আউট)' : 'Issuance (Stock Out)'
        : view.mode === 'discard'
          ? language === 'bn' ? 'ডিসকার্ড / নষ্ট পণ্য' : 'Discard & Wastage'
          : language === 'bn' ? 'স্টক অ্যাডজাস্টমেন্ট' : 'Stock Adjustment';

    const handleSubmitMovement = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedProd || !session || moveQty <= 0) return;
      setBusy(true);
      setHubNotice('');
      try {
        const delta =
          view.mode === 'adjustment' && moveAdjDirection === 'add' ? moveQty : -moveQty;
        const nextStock = Math.max(0, Number((selectedProd.currentStock + delta).toFixed(4)));
        const now = new Date().toISOString();
        const logType: InventoryLogType =
          view.mode === 'issuance'
            ? 'stock_out'
            : view.mode === 'discard'
              ? moveDiscardType
              : 'adjustment';
        await upsertShopSubdoc(shop.id, 'products', {
          ...selectedProd,
          currentStock: nextStock,
          updatedAt: now,
        });
        const log: InventoryLog = {
          id: makeId('inv'),
          shopId: shop.id,
          type: logType,
          productId: selectedProd.id,
          productName: selectedProd.nameEn,
          qty: moveQty,
          unit: selectedProd.baseUnit,
          baseQty: moveQty,
          warehouseTo: selectedProd.warehouse || 'Main Store',
          note:
            moveReason.trim() ||
            `${modeLabel} (${delta >= 0 ? `+${delta}` : delta} ${selectedProd.baseUnit})`,
          actorName: session.actorName,
          date: todayISO(),
          createdAt: now,
        };
        await upsertShopSubdoc(shop.id, 'inventoryLogs', log);
        await refreshActiveShop();
        setMoveReason('');
        setMoveQty(1);
        setHubNotice(
          `${modeLabel} saved for ${selectedProd.nameEn}. New stock: ${nextStock} ${selectedProd.baseUnit}.`
        );
      } finally {
        setBusy(false);
      }
    };

    const recentLogs = inventoryLogs.filter((l) =>
      view.mode === 'issuance'
        ? l.type === 'stock_out'
        : view.mode === 'discard'
          ? l.type === 'damaged' || l.type === 'expired'
          : l.type === 'adjustment'
    );

    return (
      <div className="space-y-4">
        <BackBar title={modeLabel} />
        {hubNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
            {hubNotice}
          </div>
        )}
        <form onSubmit={handleSubmitMovement} className="erp-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product *</label>
            <select
              value={selectedProd?.id || ''}
              onChange={(e) => setMoveProductId(e.target.value)}
              className="erp-select"
              required
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameEn} ({p.currentStock} {p.baseUnit})
                </option>
              ))}
            </select>
          </div>
          {view.mode === 'adjustment' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Adjustment Type</label>
              <select
                value={moveAdjDirection}
                onChange={(e) => setMoveAdjDirection(e.target.value as 'add' | 'sub')}
                className="erp-select"
              >
                <option value="add">Add Stock (+)</option>
                <option value="sub">Reduce Stock (−)</option>
              </select>
            </div>
          )}
          {view.mode === 'discard' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discard Reason Type</label>
              <select
                value={moveDiscardType}
                onChange={(e) => setMoveDiscardType(e.target.value as 'damaged' | 'expired')}
                className="erp-select"
              >
                <option value="damaged">Damaged / Wastage</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Quantity ({selectedProd?.baseUnit || 'unit'}) *
            </label>
            <input
              type="number"
              step="any"
              min={0.01}
              value={moveQty}
              onChange={(e) => setMoveQty(Number(e.target.value))}
              className="erp-input font-mono-num"
              required
            />
          </div>
          <div className={view.mode === 'issuance' ? 'sm:col-span-2 lg:col-span-1' : ''}>
            <label className="block text-xs font-medium text-slate-700 mb-1">Note / Reference</label>
            <input
              type="text"
              value={moveReason}
              onChange={(e) => setMoveReason(e.target.value)}
              placeholder={view.mode === 'issuance' ? 'Issued to dept/staff...' : 'Reason / remarks...'}
              className="erp-input"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button type="submit" disabled={busy || !selectedProd} className="erp-btn-primary">
              {busy ? 'Saving...' : `Confirm ${modeLabel}`}
            </button>
          </div>
        </form>

        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">Recent {modeLabel} History ({recentLogs.length})</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">Product</th>
                  <th className="erp-th text-right">Qty</th>
                  <th className="erp-th">Note</th>
                  <th className="erp-th">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">No entries recorded yet.</td>
                  </tr>
                ) : (
                  recentLogs.slice(0, 50).map((l) => (
                    <tr key={l.id}>
                      <td className="erp-td font-mono">{formatBDDate(l.date, language)}</td>
                      <td className="erp-td font-medium text-slate-900">{l.productName}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">{l.qty} {l.unit}</td>
                      <td className="erp-td text-slate-600">{l.note}</td>
                      <td className="erp-td text-slate-500">{l.actorName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'pending_picks') {
    const pendingList = locationTransfers.filter(
      (t) => t.status === 'in_transit' || t.status === 'partially_received'
    );
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'পেন্ডিং পিক লিস্ট' : 'Pending Pick Lists'} />
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">Pending Transfers & Pick Lists ({pendingList.length})</span>
            <button
              type="button"
              onClick={() => setView({ kind: 'stock_ops', tab: 'transfers', title: 'All Site Transfers' })}
              className="erp-btn-primary py-1.5"
            >
              Open Full Transfer Manager
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Pick / Transfer Ref</th>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">From → To</th>
                  <th className="erp-th text-right">Items</th>
                  <th className="erp-th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">No pending pick lists right now.</td>
                  </tr>
                ) : (
                  pendingList.map((tr) => (
                    <tr key={tr.id}>
                      <td className="erp-td font-mono font-semibold text-slate-900">{tr.transferNumber}</td>
                      <td className="erp-td font-mono text-slate-600">{formatBDDate(tr.date, language)}</td>
                      <td className="erp-td text-slate-700">
                        {maskLocationForNonTransferViews(tr.fromLocation, shop.warehouses || ['Main Store'])} →{' '}
                        {maskLocationForNonTransferViews(tr.toLocation, shop.warehouses || ['Main Store'])}
                      </td>
                      <td className="erp-td text-right font-mono-num">{tr.items.length}</td>
                      <td className="erp-td">
                        <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-amber-50 text-amber-800 border border-amber-200">
                          {String(tr.status).replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'doc_ops') {
    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <PurchasesAndSuppliers key={view.filter} initialSubTab="purchases" initialTypeFilter={view.filter} />
      </div>
    );
  }

  if (view.kind === 'report_insights') {
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'ইনভেন্টরি ইনসাইটস' : 'Inventory Insights'} />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Total Catalog SKUs</div>
            <div className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">{products.length}</div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Cost Stock Value</div>
            <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">{formatBDT(stats.totalValueCost, language)}</div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Low / Out of Stock</div>
            <div className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">
              {stats.lowStock.length} / {stats.outOfStock.length}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Expired / ≤30 Days</div>
            <div className="text-2xl font-display font-bold font-mono-num text-rose-700 mt-1">
              {stats.expired.length} / {stats.expiringSoon.length}
            </div>
          </div>
        </div>
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">Low & Out-of-Stock Alerts</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Product</th>
                  <th className="erp-th">SKU</th>
                  <th className="erp-th text-right">Current Stock</th>
                  <th className="erp-th text-right">Min Stock</th>
                  <th className="erp-th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...stats.outOfStock, ...stats.lowStock].length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">All products are adequately stocked.</td>
                  </tr>
                ) : (
                  [...stats.outOfStock, ...stats.lowStock].map((p) => (
                    <tr key={p.id}>
                      <td className="erp-td font-medium text-slate-900">{p.nameEn}</td>
                      <td className="erp-td font-mono text-slate-500">{p.code}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">{p.currentStock} {p.baseUnit}</td>
                      <td className="erp-td text-right font-mono-num text-slate-500">{p.minStock || 5}</td>
                      <td className="erp-td">
                        <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${p.currentStock <= 0 ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                          {p.currentStock <= 0 ? 'Out of Stock' : 'Low Stock'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'report_daily') {
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'দৈনিক স্টক মুভমেন্ট' : 'Daily Stock Movement'} />
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">Type</th>
                  <th className="erp-th">Product</th>
                  <th className="erp-th text-right">Qty</th>
                  <th className="erp-th">Warehouse / Route</th>
                  <th className="erp-th">Note</th>
                  <th className="erp-th">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inventoryLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">No stock movements recorded yet.</td>
                  </tr>
                ) : (
                  inventoryLogs.slice(0, 150).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="erp-td font-mono text-slate-600">{formatBDDate(log.date, language)}</td>
                      <td className="erp-td">
                        <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {String(log.type).replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="erp-td font-medium text-slate-900">{log.productName}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">{log.qty} {log.unit}</td>
                      <td className="erp-td text-slate-600">
                        {log.warehouseFrom
                          ? `${maskLocationForNonTransferViews(log.warehouseFrom, shop.warehouses || ['Main Store'])} → `
                          : ''}
                        {maskLocationForNonTransferViews(log.warehouseTo || shop.warehouses?.[0] || 'Main Store', shop.warehouses || ['Main Store'])}
                      </td>
                      <td className="erp-td text-slate-500 max-w-xs truncate">{log.note}</td>
                      <td className="erp-td text-slate-600">{log.actorName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'report_valuation') {
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'স্টক ভ্যালুয়েশন রিপোর্ট' : 'Inventory Valuation'} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Total Cost Valuation</div>
            <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">{formatBDT(stats.totalValueCost, language)}</div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Estimated Retail Valuation</div>
            <div className="text-2xl font-display font-bold font-mono-num text-indigo-700 mt-1">{formatBDT(stats.totalValueRetail, language)}</div>
          </div>
        </div>
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Product</th>
                  <th className="erp-th text-right">Stock</th>
                  <th className="erp-th text-right">Unit Cost</th>
                  <th className="erp-th text-right">Cost Value</th>
                  <th className="erp-th text-right">Selling Price</th>
                  <th className="erp-th text-right">Retail Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const qty = Math.max(0, p.currentStock);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="erp-td font-medium text-slate-900">{p.nameEn}</td>
                      <td className="erp-td text-right font-mono-num">{p.currentStock} {p.baseUnit}</td>
                      <td className="erp-td text-right font-mono-num">{formatBDT(p.purchasePrice, language)}</td>
                      <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">{formatBDT(qty * p.purchasePrice, language)}</td>
                      <td className="erp-td text-right font-mono-num">{formatBDT(p.sellingPrice, language)}</td>
                      <td className="erp-td text-right font-mono-num font-semibold text-indigo-700">{formatBDT(qty * p.sellingPrice, language)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'report_aging') {
    const todayMs = Date.now();
    const sortedByExpiry = [...products].sort((a, b) => {
      if (!a.expiryDate && !b.expiryDate) return 0;
      if (!a.expiryDate) return 1;
      if (!b.expiryDate) return -1;
      return a.expiryDate.localeCompare(b.expiryDate);
    });
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'এজিং ও এক্সপায়ারি রিপোর্ট' : 'Aging & Expiry Report'} />
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Product</th>
                  <th className="erp-th">SKU</th>
                  <th className="erp-th text-right">Stock</th>
                  <th className="erp-th">Expiry Date</th>
                  <th className="erp-th text-right">Days Left</th>
                  <th className="erp-th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedByExpiry.map((p) => {
                  const daysLeft = p.expiryDate
                    ? Math.ceil((new Date(p.expiryDate).getTime() - todayMs) / 86400000)
                    : null;
                  const status =
                    daysLeft === null
                      ? { label: 'No Expiry Set', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
                      : daysLeft < 0
                        ? { label: 'Expired', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
                        : daysLeft <= 30
                          ? { label: 'Expiring ≤30d', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                          : daysLeft <= 90
                            ? { label: '31–90 Days', cls: 'bg-sky-50 text-sky-700 border-sky-200' }
                            : { label: 'Fresh', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="erp-td font-medium text-slate-900">{p.nameEn}</td>
                      <td className="erp-td font-mono text-slate-500">{p.code}</td>
                      <td className="erp-td text-right font-mono-num">{p.currentStock} {p.baseUnit}</td>
                      <td className="erp-td font-mono">{p.expiryDate ? formatBDDate(p.expiryDate, language) : '—'}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">{daysLeft === null ? '—' : daysLeft}</td>
                      <td className="erp-td">
                        <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${status.cls}`}>
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'report_ledger') {
    const selectedLogs = inventoryLogs.filter((l) => l.productId === ledgerProductId);
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'আইটেম লেজার' : 'Item Ledger'} />
        <div className="erp-card p-4 flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-700">Select Product:</label>
          <select
            value={ledgerProductId}
            onChange={(e) => setLedgerProductId(e.target.value)}
            className="erp-select max-w-sm"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameEn} ({p.currentStock} {p.baseUnit})
              </option>
            ))}
          </select>
        </div>
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">Movement</th>
                  <th className="erp-th text-right">Qty</th>
                  <th className="erp-th">Route</th>
                  <th className="erp-th">Reference / Note</th>
                  <th className="erp-th">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">No ledger movements for this item yet.</td>
                  </tr>
                ) : (
                  selectedLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="erp-td font-mono">{formatBDDate(l.date, language)}</td>
                      <td className="erp-td uppercase font-semibold text-[11px]">{String(l.type).replace(/_/g, ' ')}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">{l.qty} {l.unit}</td>
                      <td className="erp-td text-slate-600">
                        {l.warehouseFrom
                          ? `${maskLocationForNonTransferViews(l.warehouseFrom, shop.warehouses || ['Main Store'])} → `
                          : ''}
                        {maskLocationForNonTransferViews(l.warehouseTo || shop.warehouses?.[0] || 'Main Store', shop.warehouses || ['Main Store'])}
                      </td>
                      <td className="erp-td text-slate-500">{l.note}</td>
                      <td className="erp-td text-slate-600">{l.actorName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'report_transfers') {
    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'ট্রান্সফার রিপোর্ট' : 'Transfer Report'} />
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Transfer Ref</th>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">From → To</th>
                  <th className="erp-th text-right">Items</th>
                  <th className="erp-th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {locationTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">No location transfers recorded yet.</td>
                  </tr>
                ) : (
                  locationTransfers.map((tr) => {
                    const ownLocations = shop.warehouses?.length ? shop.warehouses : ['Main Store'];
                    const safeFrom = maskLocationForNonTransferViews(tr.fromLocation, ownLocations);
                    const safeTo = maskLocationForNonTransferViews(tr.toLocation, ownLocations);
                    return (
                      <tr key={tr.id}>
                        <td className="erp-td font-mono font-semibold text-slate-900">{tr.transferNumber}</td>
                        <td className="erp-td font-mono text-slate-600">{formatBDDate(tr.date, language)}</td>
                        <td className="erp-td text-slate-700">{safeFrom} → {safeTo}</td>
                        <td className="erp-td text-right font-mono-num">{tr.items.length}</td>
                        <td className="erp-td">
                          <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {String(tr.status).replace(/_/g, ' ')}
                          </span>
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
    );
  }

  if (view.kind === 'cycle_count') {
    const varianceItems = products
      .map((p) => {
        const raw = cycleCounts[p.id];
        if (raw === undefined || raw === '') return null;
        const physical = Number(raw);
        if (!Number.isFinite(physical)) return null;
        const variance = Number((physical - p.currentStock).toFixed(4));
        if (variance === 0) return null;
        return { product: p, physical, variance };
      })
      .filter((x): x is { product: typeof products[number]; physical: number; variance: number } => Boolean(x));

    const handlePostCycleCount = async () => {
      if (!session || varianceItems.length === 0) return;
      setBusy(true);
      setHubNotice('');
      try {
        const now = new Date().toISOString();
        for (const entry of varianceItems) {
          await upsertShopSubdoc(shop.id, 'products', {
            ...entry.product,
            currentStock: Math.max(0, entry.physical),
            updatedAt: now,
          });
          await upsertShopSubdoc(shop.id, 'inventoryLogs', {
            id: makeId('inv'),
            shopId: shop.id,
            type: 'adjustment',
            productId: entry.product.id,
            productName: entry.product.nameEn,
            qty: Math.abs(entry.variance),
            unit: entry.product.baseUnit,
            baseQty: Math.abs(entry.variance),
            warehouseTo: entry.product.warehouse || 'Main Store',
            note: `Cycle count adjustment (${entry.product.currentStock} → ${entry.physical})`,
            actorName: session.actorName,
            date: todayISO(),
            createdAt: now,
          });
        }
        setCycleCounts({});
        await refreshActiveShop();
        setHubNotice(`Posted ${varianceItems.length} cycle count stock adjustment(s).`);
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <BackBar title={language === 'bn' ? 'সাইকেল কাউন্ট প্ল্যান' : 'Cycle Count Plan'} />
        {hubNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
            {hubNotice}
          </div>
        )}
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">
              Physical Stock Count & Variance Sheet ({varianceItems.length} change(s))
            </span>
            <button
              type="button"
              disabled={busy || varianceItems.length === 0}
              onClick={handlePostCycleCount}
              className="erp-btn-primary py-1.5"
            >
              {busy ? 'Posting...' : `Post ${varianceItems.length} Variance Adjustment(s)`}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Product</th>
                  <th className="erp-th">SKU</th>
                  <th className="erp-th text-right">System Stock</th>
                  <th className="erp-th text-right">Physical Count</th>
                  <th className="erp-th text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const raw = cycleCounts[p.id];
                  const physical = raw === undefined || raw === '' ? null : Number(raw);
                  const variance = physical === null ? null : Number((physical - p.currentStock).toFixed(4));
                  return (
                    <tr key={p.id}>
                      <td className="erp-td font-medium text-slate-900">{p.nameEn}</td>
                      <td className="erp-td font-mono text-slate-500">{p.code}</td>
                      <td className="erp-td text-right font-mono-num">{p.currentStock} {p.baseUnit}</td>
                      <td className="erp-td text-right">
                        <input
                          type="number"
                          step="any"
                          value={raw ?? ''}
                          onChange={(e) => setCycleCounts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder={String(p.currentStock)}
                          className="w-24 px-2 py-1 text-right text-xs border border-slate-200 rounded font-mono-num"
                        />
                      </td>
                      <td className={`erp-td text-right font-mono-num font-semibold ${variance === null ? 'text-slate-400' : variance === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {variance === null ? '—' : variance > 0 ? `+${variance}` : variance}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // MAIN VAIRSA-STYLE INVENTORY MANAGEMENT HUB
  const renderSectionCard = (
    titleEn: string,
    titleBn: string,
    icon: React.ReactNode,
    badgeBg: string,
    tiles: HubTile[],
    columnsClass: string
  ) => (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            {language === 'bn' ? titleBn : titleEn}
          </h2>
          <div className="text-xs text-slate-500 mt-0.5">
            Modules Available: <span className="font-semibold text-slate-700">{tiles.length}</span>
          </div>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${badgeBg}`}>
          {icon}
        </div>
      </div>

      <div className={`grid gap-2 ${columnsClass}`}>
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            disabled={tile.disabled}
            onClick={tile.onClick}
            className={`group flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
              tile.disabled
                ? 'bg-slate-50 border-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                : 'bg-white border-slate-100 hover:border-emerald-200 hover:bg-emerald-50/40 text-slate-800'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tile.iconBg}`}>
                {tile.icon}
              </span>
              <span className="text-xs font-medium truncate">
                {language === 'bn' ? tile.labelBn : tile.labelEn}
              </span>
            </span>
            {tile.badge !== undefined && !tile.disabled && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-amber-100 text-amber-800 shrink-0">
                {tile.badge}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header matching VAIRSA Inventory Management Hub */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 tracking-tight">
            {language === 'bn' ? 'ইনভেন্টরি ম্যানেজমেন্ট' : 'Inventory Management'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Modules Available: <span className="font-semibold text-slate-700">{totalModules}</span>
          </p>
        </div>

        <div className="erp-segmented">
          {[
            { id: 'all' as const, label: language === 'bn' ? 'সকল মডিউল' : 'All Modules' },
            { id: 'reports' as const, label: language === 'bn' ? 'রিপোর্ট' : 'Reports' },
            { id: 'movements' as const, label: language === 'bn' ? 'ইনভেন্টরি মুভমেন্টস' : 'Inventory Movements' },
            { id: 'requests' as const, label: language === 'bn' ? 'রিকোয়েস্ট ও রিসিভিং' : 'Requests And Receiving' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`erp-segment-btn ${
                filter === pill.id ? 'erp-segment-active' : 'erp-segment-idle'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3-Card Hub Grid */}
      <div
        className={`grid gap-4 items-start ${
          filter === 'all' ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1 max-w-4xl'
        }`}
      >
        {(filter === 'all' || filter === 'movements') && (
          <div className={filter === 'all' ? 'xl:col-span-5' : ''}>
            {renderSectionCard(
              'Inventory Movements',
              'ইনভেন্টরি মুভমেন্টস',
              <Warehouse className="w-5 h-5 text-emerald-700" />,
              'bg-emerald-50 border border-emerald-200/70',
              movementTiles,
              'grid-cols-1 sm:grid-cols-2'
            )}
          </div>
        )}

        {(filter === 'all' || filter === 'reports') && (
          <div className={filter === 'all' ? 'xl:col-span-4' : ''}>
            {renderSectionCard(
              'Reports',
              'রিপোর্টস',
              <FileBarChart2 className="w-5 h-5 text-indigo-700" />,
              'bg-indigo-50 border border-indigo-200/70',
              reportTiles,
              'grid-cols-1'
            )}
          </div>
        )}

        {(filter === 'all' || filter === 'requests') && (
          <div className={filter === 'all' ? 'xl:col-span-3' : ''}>
            {renderSectionCard(
              'Requests And Receiving',
              'রিকোয়েস্ট ও রিসিভিং',
              <PackageOpen className="w-5 h-5 text-sky-700" />,
              'bg-sky-50 border border-sky-200/70',
              requestTiles,
              'grid-cols-1'
            )}
          </div>
        )}
      </div>
    </div>
  );
};
