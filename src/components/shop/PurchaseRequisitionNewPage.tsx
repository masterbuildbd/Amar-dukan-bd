import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Filter, Plus, Search, Send, X } from 'lucide-react';
import {
  ALL_SELL_AND_OPS_MODULES,
  buildReceivedCashPurchaseItems,
  computeCashPurchaseEntries,
  formatCashPurchaseItemId,
  generateNextCashPrnNumber,
} from '../../lib/cashPurchaseWorkflow';
import { getPackingSizeLabel } from '../../lib/erpViews';
import {
  executePurchaseTransaction,
  recordPlatformAuditNotification,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { formatBDT, todayISO } from '../../lib/i18n';
import { convertToBaseQty, getEffectiveUnitConversions } from '../../lib/units';
import { AppLanguage, AuthSession, Product, Purchase, PurchaseItem, Shop } from '../../types';

interface PurchaseRequisitionNewPageProps {
  shop: Shop;
  products: Product[];
  existingPurchases: Purchase[];
  session: AuthSession;
  language: AppLanguage;
  docType: 'PR' | 'PR_CASH';
  onBack: () => void;
  onCreated: (created: Purchase) => Promise<void> | void;
}

export const PurchaseRequisitionNewPage: React.FC<PurchaseRequisitionNewPageProps> = ({
  shop,
  products,
  existingPurchases,
  session,
  language,
  docType,
  onBack,
  onCreated,
}) => {
  const isCashMode = docType === 'PR_CASH';
  const warehouses = shop.warehouses?.length ? shop.warehouses : ['Main Store'];
  const today = todayISO();

  const [subject, setSubject] = useState(
    isCashMode ? '' : 'Purchase Requisition'
  );
  const [invoiceNo, setInvoiceNo] = useState('0');
  const [locationName, setLocationName] = useState(warehouses[0]);
  const [department, setDepartment] = useState('Operation');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});
  const [priceMap, setPriceMap] = useState<Record<string, string>>({});
  const [expiryMap, setExpiryMap] = useState<Record<string, string>>({});
  const [remarkMap, setRemarkMap] = useState<Record<string, string>>({});
  const [uomMap, setUomMap] = useState<Record<string, string>>({});
  const [sortQtyDesc, setSortQtyDesc] = useState(false);
  const [localAddedProducts, setLocalAddedProducts] = useState<Product[]>([]);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickAddBusy, setQuickAddBusy] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    nameEn: '',
    nameBn: '',
    category: 'General',
    baseUnit: 'PCS',
    purchasePrice: '',
    sellingPrice: '',
    initialQty: '1',
    expiryDate: today,
  });
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const allProducts = useMemo(() => {
    const existingIds = new Set(products.map((p) => p.id));
    return [...localAddedProducts.filter((p) => !existingIds.has(p.id)), ...products];
  }, [products, localAddedProducts]);

  const rows = useMemo(() => {
    const q = (isCashMode ? searchInput : appliedSearch).trim().toLowerCase();
    const filtered = allProducts.filter((p) => {
      if (!q) return true;
      return (
        p.nameEn.toLowerCase().includes(q) ||
        (p.nameBn || '').toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (p.productNumber || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
    if (!sortQtyDesc) return filtered;
    return [...filtered].sort(
      (a, b) => (Number(qtyMap[b.id]) || 0) - (Number(qtyMap[a.id]) || 0)
    );
  }, [allProducts, isCashMode, searchInput, appliedSearch, sortQtyDesc, qtyMap]);

  const cashEntries = useMemo(
    () =>
      computeCashPurchaseEntries(
        allProducts,
        qtyMap,
        priceMap,
        uomMap,
        expiryMap,
        remarkMap,
        today
      ),
    [allProducts, qtyMap, priceMap, uomMap, expiryMap, remarkMap, today]
  );

  const estimatedTotal = useMemo(
    () =>
      cashEntries.reduce((sum, entry) => {
        if (isCashMode) {
          return sum + entry.qty * entry.price;
        }
        const unitCost = entry.product.purchasePrice || 0;
        const conv = getEffectiveUnitConversions(entry.product);
        const factor = conv[entry.unit] || 1;
        return sum + entry.qty * factor * unitCost;
      }, 0),
    [cashEntries, isCashMode]
  );

  const nextAutoPrnPreview = useMemo(
    () => generateNextCashPrnNumber(existingPurchases),
    [existingPurchases]
  );

  const handleQuickAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameEn = newItemForm.nameEn.trim();
    if (!nameEn) return;
    setQuickAddBusy(true);
    setErrorMsg('');
    try {
      const id = `prod_${Date.now()}`;
      const numCode = String(allProducts.length + 1).padStart(6, '0');
      const buyPrice = Math.max(0, Number(newItemForm.purchasePrice) || 0);
      const sellPrice = Math.max(
        buyPrice,
        Number(newItemForm.sellingPrice) || (buyPrice > 0 ? Number((buyPrice * 1.15).toFixed(2)) : 0)
      );
      const newProd: Product = {
        id,
        shopId: shop.id,
        productNumber: numCode,
        nameEn,
        nameBn: newItemForm.nameBn.trim(),
        code: `CP-${numCode.slice(-4)}`,
        barcode: `${Date.now()}`.slice(-12),
        qrData: `${shop.shopCode}:CP-${numCode.slice(-4)}`,
        category: newItemForm.category.trim() || 'General',
        brand: '',
        description: 'Added via Cash Purchase',
        purchasePrice: buyPrice,
        sellingPrice: sellPrice,
        wholesalePrice: sellPrice,
        openingStock: 0,
        currentStock: 0,
        minStock: 2,
        baseUnit: newItemForm.baseUnit.trim() || 'PCS',
        unitConversions: { [newItemForm.baseUnit.trim() || 'PCS']: 1 },
        expiryDate: newItemForm.expiryDate || undefined,
        warehouse: locationName || warehouses[0],
        locationStocks: { [locationName || warehouses[0]]: 0 },
        damagedQty: 0,
        expiredQty: 0,
        returnedQty: 0,
        allowedModules: [...ALL_SELL_AND_OPS_MODULES],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'products', newProd);
      setLocalAddedProducts((prev) => [newProd, ...prev]);
      setQtyMap((prev) => ({ ...prev, [id]: newItemForm.initialQty || '1' }));
      setPriceMap((prev) => ({ ...prev, [id]: String(buyPrice) }));
      setExpiryMap((prev) => ({ ...prev, [id]: newItemForm.expiryDate || today }));
      setNewItemForm({
        nameEn: '',
        nameBn: '',
        category: 'General',
        baseUnit: 'PCS',
        purchasePrice: '',
        sellingPrice: '',
        initialQty: '1',
        expiryDate: today,
      });
      setShowQuickAdd(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create item.');
    } finally {
      setQuickAddBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (cashEntries.length === 0) {
      setErrorMsg(
        language === 'bn'
          ? 'অন্তত একটি পণ্যের Qty Requested (০-এর বেশি) লিখুন।'
          : 'Enter a Qty Requested greater than 0 for at least one item.'
      );
      return;
    }

    setBusy(true);
    try {
      const builtItems: PurchaseItem[] = isCashMode
        ? buildReceivedCashPurchaseItems(cashEntries)
        : cashEntries.map((entry, idx) => {
            const p = entry.product;
            const conv = getEffectiveUnitConversions(p);
            const baseQty = convertToBaseQty(entry.qty, entry.unit, p.baseUnit, conv);
            const factor = conv[entry.unit] || 1;
            const unitPrice = Number(((p.purchasePrice || 0) * factor).toFixed(2));
            return {
              productId: p.id,
              productName: p.nameEn,
              productNumber: p.productNumber || String(idx + 1).padStart(6, '0'),
              productCode: p.code,
              qty: entry.qty,
              orderedQty: entry.qty,
              receivedQty: 0,
              rejectedQty: 0,
              unit: entry.unit,
              baseQty,
              unitPrice,
              total: Number((entry.qty * unitPrice).toFixed(2)),
            };
          });

      const subtotal = Number(builtItems.reduce((acc, i) => acc + i.total, 0).toFixed(2));
      const refNo = isCashMode
        ? generateNextCashPrnNumber(existingPurchases)
        : `${shop.shopCode}-PRN-${String(existingPurchases.length + 1).padStart(4, '0')}`;
      const cleanedInvoice = invoiceNo.trim();
      const remarksSummary = cashEntries
        .filter((i) => i.remark)
        .map((i) => `${i.product.nameEn}: ${i.remark}`)
        .join(' | ');
      const cleanedSubject =
        subject.trim() || (isCashMode ? 'Cash Purchase' : 'Purchase Requisition');

      const noteParts = [cleanedSubject];
      if (isCashMode && cleanedInvoice && cleanedInvoice !== '0') {
        noteParts.push(`Invoice: ${cleanedInvoice}`);
      }
      if (remarksSummary) {
        noteParts.push(remarksSummary);
      }

      const payload: Omit<Purchase, 'id'> = {
        shopId: shop.id,
        referenceNo: refNo,
        type: docType,
        supplierId: '',
        supplierName: cleanedSubject,
        items: builtItems,
        subtotal,
        discount: 0,
        charges: 0,
        totalAmount: subtotal,
        paidAmount: isCashMode ? subtotal : 0,
        dueAmount: 0,
        paymentMethod: 'Cash',
        status: isCashMode ? 'received' : 'requisition',
        warehouseTo: locationName || warehouses[0],
        challanNo: isCashMode && cleanedInvoice ? cleanedInvoice : undefined,
        department: department.trim() || 'Operation',
        requestedBy: session.actorName,
        cashPrepaid: false,
        date: today,
        note: noteParts.join(' · '),
        createdAt: new Date().toISOString(),
      };

      const created = await executePurchaseTransaction(shop.id, payload, session.actorName, session.role);

      await recordPlatformAuditNotification({
        actorName: session.actorName,
        actorUsername: session.actorUsername,
        actorRole: session.role,
        shopId: shop.id,
        shopCode: shop.shopCode,
        shopName: shop.name,
        module: isCashMode ? 'Cash Purchase' : 'Purchase Requests',
        action: isCashMode ? 'PR_CASH_RECEIVED' : 'PRN_SUBMITTED',
        details: isCashMode
          ? `Cash Purchase ${refNo}${cleanedInvoice && cleanedInvoice !== '0' ? ` (Inv: ${cleanedInvoice})` : ''} received ${builtItems.length} item(s) (৳${subtotal}) to ${locationName} — synced to POS & Inventory.`
          : `New Purchase Request ${refNo} (${builtItems.length} items · ৳${subtotal}) awaiting Developer approval.`,
        changes: builtItems.map((it) => `${it.productName}: ${it.qty} ${it.unit}`),
        severity: isCashMode ? 'info' : 'warning',
      }).catch(() => {});

      await onCreated(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save purchase.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Header matching Screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="erp-btn-secondary py-1.5 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'তালিকায় ফিরুন' : 'Back'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-display font-bold text-slate-900 truncate">
              {isCashMode
                ? language === 'bn'
                  ? 'Purchase Requisition - New : নগদ ক্রয় (Cash purchases)'
                  : 'Purchase Requisition - New : Cash purchases'
                : language === 'bn'
                  ? 'পারচেজ রিকুইজিশন - নতুন'
                  : 'Purchase Requisition - New'}
            </h1>
            {isCashMode && (
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'bn'
                  ? `রিসিভ করলে অটো PRN (${nextAutoPrnPreview}) তৈরি হবে এবং আইটেমগুলো Sell (POS), Inventory ও সকল লিস্টে চলে যাবে।`
                  : `Auto-generates PRN (${nextAutoPrnPreview}) on receive and immediately adds items to POS Sell list, Inventory, Barcodes & all linked lists.`}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-700 font-mono-num shrink-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <span>
            {cashEntries.length} {language === 'bn' ? 'টি নির্বাচিত' : 'selected'} ·{' '}
            <strong className="text-slate-900">{formatBDT(estimatedTotal, language)}</strong>
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* Top Controls matching Reference Screenshot */}
      <div className="bg-[#f3f4f6] border border-slate-300 rounded-lg p-5 space-y-4">
        {isCashMode ? (
          <>
            {/* Stacked Subject & Invoice No. exactly like screenshot */}
            <div className="space-y-3 max-w-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  aria-label="Subject"
                  className="w-full h-10 px-3 text-sm bg-transparent border border-slate-400 rounded-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#1B3252] focus:bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Invoice No.
                </label>
                <input
                  type="text"
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  placeholder="0"
                  aria-label="Invoice No."
                  className="w-full h-10 px-3 text-sm font-mono-num bg-transparent border border-slate-400 rounded-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#1B3252] focus:bg-white"
                />
              </div>
            </div>

            {/* Location Name & Search row matching screenshot */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <div className="relative w-full sm:w-[320px]">
                <label className="absolute -top-2 left-2.5 px-1 bg-[#f3f4f6] text-[11px] font-medium text-slate-600 z-10">
                  Location Name
                </label>
                <select
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  aria-label="Location Name"
                  className="w-full h-10 px-3 text-sm bg-transparent border border-slate-400 rounded-sm text-slate-900 focus:outline-none focus:border-[#1B3252] focus:bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-[340px] h-10 px-3 bg-transparent border border-slate-400 rounded-sm focus-within:border-[#1B3252] focus-within:bg-white">
                <Search className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search"
                  aria-label="Search cash purchase items"
                  className="w-full text-sm bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-500"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowQuickAdd((prev) => !prev)}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold rounded-sm border border-emerald-700 text-emerald-800 bg-white hover:bg-emerald-50 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন আইটেম যোগ করুন' : 'New Item'}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Purchase Requisition"
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Department Name
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Operation"
                  className="erp-input"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div className="min-w-[220px] flex-1 max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Location Name
                </label>
                <select
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="erp-select"
                >
                  {warehouses.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-[220px] flex-1 max-w-sm">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Search
                </label>
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-[#133463]">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setAppliedSearch(searchInput);
                      }
                    }}
                    placeholder="Search item no, category, name..."
                    className="w-full text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAppliedSearch(searchInput)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#133463] hover:bg-[#0e274b] text-white transition-colors whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-200/80 hover:bg-slate-300/80 text-slate-700 transition-colors whitespace-nowrap"
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Show All</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Inline Quick Add New Item panel for Cash Purchase */}
      {isCashMode && showQuickAdd && (
        <div className="bg-white border border-emerald-300 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900">
              {language === 'bn'
                ? 'নতুন আইটেম তৈরি করুন (স্বয়ংক্রিয়ভাবে POS ও সকল লিস্টে যাবে)'
                : 'Add New Item (Automatically synced to POS Sell List, Inventory & Barcodes)'}
            </h3>
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="p-1 text-slate-500 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Item Name (EN) *"
              value={newItemForm.nameEn}
              onChange={(e) => setNewItemForm((f) => ({ ...f, nameEn: e.target.value }))}
              className="erp-input text-xs"
            />
            <input
              type="text"
              placeholder="Other Lang. Name"
              value={newItemForm.nameBn}
              onChange={(e) => setNewItemForm((f) => ({ ...f, nameBn: e.target.value }))}
              className="erp-input text-xs"
            />
            <input
              type="text"
              placeholder="Category"
              value={newItemForm.category}
              onChange={(e) => setNewItemForm((f) => ({ ...f, category: e.target.value }))}
              className="erp-input text-xs"
            />
            <input
              type="text"
              placeholder="UOM (e.g. PCS, KG)"
              value={newItemForm.baseUnit}
              onChange={(e) => setNewItemForm((f) => ({ ...f, baseUnit: e.target.value }))}
              className="erp-input text-xs"
            />
            <input
              type="number"
              min={0}
              step="any"
              placeholder="Buy Price"
              value={newItemForm.purchasePrice}
              onChange={(e) => setNewItemForm((f) => ({ ...f, purchasePrice: e.target.value }))}
              className="erp-input text-xs font-mono-num"
            />
            <input
              type="number"
              min={0}
              step="any"
              placeholder="Sell Price (POS)"
              value={newItemForm.sellingPrice}
              onChange={(e) => setNewItemForm((f) => ({ ...f, sellingPrice: e.target.value }))}
              className="erp-input text-xs font-mono-num"
            />
            <input
              type="number"
              min={1}
              step="any"
              placeholder="Initial Qty"
              value={newItemForm.initialQty}
              onChange={(e) => setNewItemForm((f) => ({ ...f, initialQty: e.target.value }))}
              className="erp-input text-xs font-mono-num"
            />
            <input
              type="date"
              value={newItemForm.expiryDate}
              onChange={(e) => setNewItemForm((f) => ({ ...f, expiryDate: e.target.value }))}
              className="erp-input text-xs font-mono-num"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="erp-btn-secondary py-1.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={quickAddBusy || !newItemForm.nameEn.trim()}
              onClick={handleQuickAddItem}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50"
            >
              {quickAddBusy ? 'Adding...' : 'Add to Cash Purchase'}
            </button>
          </div>
        </div>
      )}

      {/* Spreadsheet Item Catalog Table matching Screenshot */}
      <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-[#eef0f3] border-b border-slate-300 text-slate-800">
              <tr>
                <th className="px-2 py-2.5 font-semibold whitespace-nowrap">
                  {isCashMode ? 'Item Id' : 'Item No'}
                </th>
                <th className="px-2 py-2.5 font-semibold leading-tight max-w-[110px]">
                  Category Name
                </th>
                <th className="px-2 py-2.5 font-semibold leading-tight min-w-[125px]">
                  Item Name
                </th>
                <th className="px-2 py-2.5 font-semibold leading-tight min-w-[115px]">
                  Item Name (Other Lang.)
                </th>
                <th className="px-2 py-2.5 font-semibold leading-tight whitespace-nowrap">
                  Packing Size
                </th>
                <th className="px-2 py-2.5 font-semibold whitespace-nowrap">UOM</th>
                <th className="px-2 py-2.5 font-semibold leading-tight">
                  <button
                    type="button"
                    onClick={() => setSortQtyDesc((prev) => !prev)}
                    className="inline-flex items-center gap-1 hover:text-slate-950 whitespace-nowrap"
                  >
                    <span>Qty Requested</span>
                    <span aria-hidden="true" className="text-[11px]">
                      {sortQtyDesc ? '↓' : '↕'}
                    </span>
                  </button>
                </th>
                {isCashMode && (
                  <>
                    <th className="px-2 py-2.5 font-semibold whitespace-nowrap">Price</th>
                    <th className="px-2 py-2.5 font-semibold whitespace-nowrap">Expiry Date</th>
                  </>
                )}
                <th className="px-2 py-2.5 font-semibold whitespace-nowrap">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={isCashMode ? 10 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    {language === 'bn'
                      ? 'কোনো পণ্য পাওয়া যায়নি।'
                      : 'No matching catalog items found.'}
                  </td>
                </tr>
              ) : (
                rows.map((p, idx) => {
                  const itemNo = isCashMode
                    ? formatCashPurchaseItemId(p, idx)
                    : p.productNumber || p.code || String(idx + 1).padStart(6, '0');
                  const packSize = getPackingSizeLabel(p);
                  const convUnits = Object.keys(getEffectiveUnitConversions(p));
                  const chosenUom = uomMap[p.id] || p.baseUnit || convUnits[0] || 'PCS';
                  const hasQty = Number(qtyMap[p.id] || 0) > 0;
                  const priceValue =
                    priceMap[p.id] !== undefined
                      ? priceMap[p.id]
                      : String(p.purchasePrice ?? 0);
                  const expiryValue = expiryMap[p.id] ?? p.expiryDate ?? today;

                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        hasQty ? 'bg-emerald-50/60' : idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'
                      }`}
                    >
                      <td className="px-2 py-2 font-mono-num text-[11px] text-slate-700 whitespace-nowrap">
                        {itemNo}
                      </td>
                      <td className="px-2 py-2 text-[11px] text-slate-700 leading-snug max-w-[105px]">
                        {p.category || 'General'}
                      </td>
                      <td className="px-2 py-2 font-medium text-[11.5px] text-slate-900 leading-snug">
                        {p.nameEn}
                      </td>
                      <td className="px-2 py-2 text-[11px] text-slate-600 leading-snug">
                        {p.nameBn || '—'}
                      </td>
                      <td className="px-2 py-2 text-[11px] text-slate-700 font-mono-num whitespace-nowrap">
                        {packSize}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {convUnits.length > 1 ? (
                          <select
                            value={chosenUom}
                            onChange={(e) =>
                              setUomMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="px-1 py-1 text-[11px] border border-slate-300 rounded-sm bg-white text-slate-800 focus:outline-none focus:border-[#1B3252]"
                          >
                            {convUnits.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[11px] text-slate-700">{chosenUom}</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={qtyMap[p.id] ?? ''}
                          placeholder="0"
                          aria-label={`Qty Requested for ${p.nameEn}`}
                          onChange={(e) =>
                            setQtyMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className={`w-[66px] h-8 px-1.5 text-xs font-mono-num border rounded-[2px] bg-transparent focus:outline-none focus:bg-white focus:border-[#1B3252] ${
                            hasQty
                              ? 'border-emerald-600 font-bold text-emerald-950 bg-white'
                              : 'border-slate-500 text-slate-900'
                          }`}
                        />
                      </td>
                      {isCashMode && (
                        <>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={priceValue}
                              aria-label={`Price for ${p.nameEn}`}
                              onChange={(e) =>
                                setPriceMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-[62px] h-8 px-1.5 text-xs font-mono-num font-semibold bg-[#F5C518] border border-[#C69908] rounded-[2px] text-slate-950 focus:outline-none focus:ring-1 focus:ring-slate-900"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="date"
                              value={expiryValue}
                              aria-label={`Expiry Date for ${p.nameEn}`}
                              onChange={(e) =>
                                setExpiryMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-[122px] h-8 px-1.5 text-[11px] font-mono-num border border-slate-400 rounded-[2px] bg-transparent focus:outline-none focus:bg-white focus:border-[#1B3252]"
                            />
                          </td>
                        </>
                      )}
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={remarkMap[p.id] ?? ''}
                          placeholder="Remark..."
                          aria-label={`Remarks for ${p.nameEn}`}
                          onChange={(e) =>
                            setRemarkMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-full min-w-[92px] max-w-[140px] h-8 px-1.5 text-xs border border-slate-400 rounded-[2px] bg-transparent text-slate-800 focus:outline-none focus:bg-white focus:border-[#1B3252]"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Submit Strip */}
        <div className="px-5 py-3.5 border-t border-slate-300 bg-[#f3f4f6] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700 font-mono-num">
            {cashEntries.length > 0 ? (
              <span>
                <strong className="text-slate-950">{cashEntries.length}</strong>{' '}
                {isCashMode
                  ? language === 'bn'
                    ? `টি পণ্য রিসিভ হবে · অটো PRN: ${nextAutoPrnPreview} · মোট:`
                    : `items will be received · Auto PRN: ${nextAutoPrnPreview} · Total:`
                  : language === 'bn'
                    ? 'টি পণ্য সাবমিট হবে · আনুমানিক মোট:'
                    : 'items will be submitted · Est. Total:'}{' '}
                <strong className="text-emerald-800">{formatBDT(estimatedTotal, language)}</strong>
              </span>
            ) : (
              <span>
                {isCashMode
                  ? language === 'bn'
                    ? 'Subject ও Invoice No. লিখে প্রয়োজনীয় পণ্যের Qty Requested, Price ও Expiry Date দিন।'
                    : 'Enter Subject, Invoice No., Qty Requested, yellow Price, and Expiry Date — then Receive & Generate PRN.'
                  : language === 'bn'
                    ? 'প্রয়োজনীয় পণ্যের ঘরে Qty Requested লিখুন।'
                    : 'Enter Qty Requested on the items you need, then submit.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onBack} className="erp-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || cashEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#15803D] hover:bg-[#166534] text-white disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {busy
                  ? language === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isCashMode
                    ? language === 'bn'
                      ? 'রিসিভ ও PRN তৈরি করুন'
                      : 'Receive & Generate PRN'
                    : language === 'bn'
                      ? 'PRN সাবমিট করুন'
                      : 'Submit Purchase Requisition'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};
