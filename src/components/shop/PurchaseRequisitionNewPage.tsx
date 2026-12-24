import React, { useMemo, useState } from 'react';
import { ArrowLeft, Filter, Plus, Search, Send, X } from 'lucide-react';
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
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});
  const [priceMap, setPriceMap] = useState<Record<string, string>>({});
  const [expiryMap, setExpiryMap] = useState<Record<string, string>>({});
  const [remarkMap, setRemarkMap] = useState<Record<string, string>>({});
  const [uomMap, setUomMap] = useState<Record<string, string>>({});
  const [sortQtyDesc, setSortQtyDesc] = useState(true);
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
    return [...filtered].sort((a, b) => {
      const qa = Number(qtyMap[a.id]) || 0;
      const qb = Number(qtyMap[b.id]) || 0;
      if (qb !== qa) return qb - qa;
      return 0;
    });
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

  const handleQuickAddItem = async () => {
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
        department: 'Operation',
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
    <form
      onSubmit={handleSubmit}
      className="bg-[#f2f2f2] -mx-4 sm:-mx-6 -my-4 sm:-my-6 px-5 sm:px-7 py-5 min-h-[calc(100vh-110px)] flex flex-col"
    >
      {/* Top Title Row — exact clean flat style from reference screenshots */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-[22px] font-semibold tracking-tight text-[#2b2d30] leading-tight">
          {isCashMode
            ? language === 'bn'
              ? 'Purchase Requisition - New : নগদ ক্রয় Cash purchases'
              : 'Purchase Requisition - New : Cash purchases'
            : language === 'bn'
              ? 'Purchase Requisition - New'
              : 'Purchase Requisition - New'}
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {isCashMode && (
            <button
              type="button"
              onClick={() => setShowQuickAdd((prev) => !prev)}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-[3px] border border-[#b5bbc4] bg-white text-[#2b2d30] hover:bg-slate-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'নতুন আইটেম' : 'New Item'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-[3px] border border-[#b5bbc4] bg-white text-[#2b2d30] hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'ফিরুন' : 'Back'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 px-3 py-2 rounded-[3px] bg-rose-50 border border-rose-300 text-xs font-medium text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* Top Fields — flush on #f2f2f2 canvas, NO inner card box */}
      {isCashMode ? (
        <div className="space-y-4 mb-6">
          <div className="space-y-3 max-w-[330px]">
            <div>
              <label className="block text-[12px] font-normal text-[#4b5563] mb-1">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                aria-label="Subject"
                className="w-full h-[38px] px-3 text-[13px] bg-transparent border border-[#9aa0a6] rounded-[3px] text-[#202124] placeholder:text-[#70757a] focus:outline-none focus:border-[#153E75]"
                required
              />
            </div>
            <div>
              <label className="block text-[12px] font-normal text-[#4b5563] mb-1">
                Invoice No.
              </label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="0"
                aria-label="Invoice No."
                className="w-full h-[38px] px-3 text-[13px] font-mono-num bg-transparent border border-[#9aa0a6] rounded-[3px] text-[#202124] placeholder:text-[#70757a] focus:outline-none focus:border-[#153E75]"
              />
            </div>
          </div>

          {/* Location Name & Search row matching Cash Purchase screenshot */}
          <div className="flex flex-wrap items-center gap-6 pt-3">
            <div className="relative w-full sm:w-[360px]">
              <label className="absolute -top-2 left-2.5 px-1 bg-[#f2f2f2] text-[11px] font-normal text-[#6b7280] z-10 pointer-events-none">
                Location Name
              </label>
              <select
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                aria-label="Location Name"
                className="w-full h-[42px] px-3 text-[14px] bg-transparent border border-[#b0b5bc] rounded-[3px] text-[#202124] focus:outline-none focus:border-[#153E75]"
              >
                {warehouses.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-[270px] h-[42px] px-3 bg-transparent border border-[#b0b5bc] rounded-[3px] focus-within:border-[#153E75]">
              <Search className="w-4 h-4 text-[#6b7280] shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search"
                aria-label="Search cash purchase items"
                className="w-full text-[13px] bg-transparent focus:outline-none text-[#202124] placeholder:text-[#80868b]"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5 mb-6">
          {/* Standard PRN: Single Subject input matching Vairsa screenshot */}
          <div className="max-w-[330px]">
            <label className="block text-[12px] font-normal text-[#4b5563] mb-1">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Purchase Requisition"
              aria-label="Subject"
              className="w-full h-[38px] px-3 text-[13px] bg-transparent border border-[#9aa0a6] rounded-[3px] text-[#202124] placeholder:text-[#70757a] focus:outline-none focus:border-[#153E75]"
              required
            />
          </div>

          {/* Standard PRN: Location Name + Search + SEARCH + SHOW ALL */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <div className="relative w-full sm:w-[360px]">
              <label className="absolute -top-2 left-2.5 px-1 bg-[#f2f2f2] text-[11px] font-normal text-[#6b7280] z-10 pointer-events-none">
                Location Name
              </label>
              <select
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                aria-label="Location Name"
                className="w-full h-[42px] px-3 text-[14px] bg-transparent border border-[#b0b5bc] rounded-[3px] text-[#202124] focus:outline-none focus:border-[#153E75]"
              >
                {warehouses.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full sm:w-[270px]">
              <label className="absolute -top-2 left-2.5 px-1 bg-[#f2f2f2] text-[11px] font-normal text-[#6b7280] z-10 pointer-events-none">
                Search
              </label>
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
                placeholder="Search"
                aria-label="Search purchase requisition items"
                className="w-full h-[42px] px-3 text-[13px] bg-transparent border border-[#b0b5bc] rounded-[3px] text-[#202124] placeholder:text-[#9ca3af] focus:outline-none focus:border-[#153E75]"
              />
            </div>

            <button
              type="button"
              onClick={() => setAppliedSearch(searchInput)}
              className="inline-flex items-center gap-1.5 h-[42px] px-4 text-[12px] font-semibold tracking-wide uppercase rounded-[3px] bg-[#0F3C78] hover:bg-[#0B2D5C] text-white transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>SEARCH</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setAppliedSearch('');
              }}
              className="inline-flex items-center gap-1.5 h-[42px] px-4 text-[12px] font-semibold tracking-wide uppercase rounded-[3px] bg-[#E2E6EC] hover:bg-[#D5DBE3] text-[#7A8494] transition-colors whitespace-nowrap"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>SHOW ALL</span>
            </button>
          </div>
        </div>
      )}

      {/* Optional Inline Quick Add New Item panel for Cash Purchase */}
      {isCashMode && showQuickAdd && (
        <div className="mb-4 bg-white border border-[#b5bbc4] rounded-[3px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900">
              {language === 'bn'
                ? 'নতুন আইটেম তৈরি করুন (POS, Inventory ও সকল লিস্টে যুক্ত হবে)'
                : 'Add New Item (Syncs directly to POS Sell List, Inventory & Barcodes)'}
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
              className="px-3.5 py-1.5 text-xs font-semibold rounded-[3px] bg-[#0F3C78] hover:bg-[#0B2D5C] text-white disabled:opacity-50"
            >
              {quickAddBusy ? 'Adding...' : 'Add to Cash Purchase'}
            </button>
          </div>
        </div>
      )}

      {/* Flush Spreadsheet Table directly on #f2f2f2 canvas — exact screenshot match */}
      <div className="flex-1 overflow-x-auto">
        <table className="w-full text-left text-[12px] border-collapse">
          <thead className="sticky top-0 z-10 bg-[#f2f2f2] border-b border-[#d4d8df] text-[#3c4043]">
            <tr>
              <th className="px-2 py-2.5 font-medium whitespace-nowrap">
                {isCashMode ? 'Item Id' : 'Item No'}
              </th>
              <th className="px-2 py-2.5 font-medium leading-tight max-w-[115px]">
                Category Name
              </th>
              <th className="px-2 py-2.5 font-medium leading-tight min-w-[125px]">
                Item Name
              </th>
              <th className="px-2 py-2.5 font-medium leading-tight min-w-[115px]">
                Item Name (Other Lang.)
              </th>
              <th className="px-2 py-2.5 font-medium leading-tight whitespace-nowrap">
                Packing Size
              </th>
              <th className="px-2 py-2.5 font-medium whitespace-nowrap">UOM</th>
              <th className="px-2 py-2.5 font-medium leading-tight">
                <button
                  type="button"
                  onClick={() => setSortQtyDesc((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 hover:text-slate-950 text-left"
                >
                  <span className="leading-tight">
                    Qty
                    <br />
                    Requested
                  </span>
                  <span aria-hidden="true" className="text-[12px] text-[#3c4043]">
                    {sortQtyDesc ? '↓' : '↑'}
                  </span>
                </button>
              </th>
              {isCashMode && (
                <>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">Price</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">Expiry Date</th>
                </>
              )}
              <th className="px-2 py-2.5 font-medium whitespace-nowrap">
                {isCashMode ? 'Remarks' : 'Remark'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dcdfe4]">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={isCashMode ? 10 : 8}
                  className="px-4 py-12 text-center text-[#5f6368]"
                >
                  {language === 'bn'
                    ? 'কোনো পণ্য পাওয়া যায়নি।'
                    : 'No matching catalog items found.'}
                </td>
              </tr>
            ) : (
              rows.map((p, idx) => {
                const itemNo = formatCashPurchaseItemId(p, idx);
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
                      hasQty ? 'bg-[#e7f4ea]' : 'bg-transparent hover:bg-[#e9ecef]/60'
                    }`}
                  >
                    <td className="px-2 py-2.5 font-mono-num text-[11.5px] text-[#3c4043] whitespace-nowrap">
                      {itemNo}
                    </td>
                    <td className="px-2 py-2.5 text-[11.5px] text-[#3c4043] leading-snug max-w-[115px]">
                      {p.category || 'General'}
                    </td>
                    <td className="px-2 py-2.5 text-[12px] text-[#202124] leading-snug">
                      {p.nameEn}
                    </td>
                    <td className="px-2 py-2.5 text-[11.5px] text-[#3c4043] leading-snug">
                      {p.nameBn || '—'}
                    </td>
                    <td className="px-2 py-2.5 text-[11.5px] text-[#3c4043] font-mono-num whitespace-nowrap">
                      {packSize}
                    </td>
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      {convUnits.length > 1 ? (
                        <select
                          value={chosenUom}
                          onChange={(e) =>
                            setUomMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          aria-label={`UOM for ${p.nameEn}`}
                          className="px-1 py-0.5 text-[11.5px] border border-transparent hover:border-[#b0b5bc] rounded-[2px] bg-transparent text-[#202124] focus:outline-none focus:border-[#153E75] focus:bg-white cursor-pointer"
                        >
                          {convUnits.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11.5px] text-[#202124]">{chosenUom}</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5">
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
                        className={
                          isCashMode
                            ? `w-[82px] h-[34px] px-2 text-[12px] font-mono-num bg-transparent border rounded-[1px] focus:outline-none focus:bg-white focus:border-[#153E75] ${
                                hasQty
                                  ? 'border-emerald-700 font-semibold text-emerald-950 bg-white'
                                  : 'border-[#6f7782] text-[#202124] placeholder:text-[#202124]'
                              }`
                            : `w-[88px] h-[34px] px-2 text-[12px] text-center font-mono-num bg-transparent border rounded-[2px] focus:outline-none focus:bg-white focus:border-[#153E75] ${
                                hasQty
                                  ? 'border-emerald-700 font-semibold text-emerald-950 bg-white'
                                  : 'border-[#b8bec8] text-[#202124] placeholder:text-[#202124]'
                              }`
                        }
                      />
                    </td>
                    {isCashMode && (
                      <>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={priceValue}
                            aria-label={`Price for ${p.nameEn}`}
                            onChange={(e) =>
                              setPriceMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-[62px] h-[28px] px-1.5 text-[11.5px] font-mono-num bg-[#F2C900] border border-[#8A7200] rounded-[1px] text-[#1a1a1a] focus:outline-none focus:ring-1 focus:ring-[#202124]"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="date"
                            value={expiryValue}
                            aria-label={`Expiry Date for ${p.nameEn}`}
                            onChange={(e) =>
                              setExpiryMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-[120px] h-[28px] px-1.5 text-[11px] font-mono-num bg-transparent border border-[#b0b5bc] rounded-[1px] text-[#202124] focus:outline-none focus:bg-white focus:border-[#153E75]"
                          />
                        </td>
                      </>
                    )}
                    <td className="px-2 py-2.5">
                      <input
                        type="text"
                        value={remarkMap[p.id] ?? ''}
                        placeholder={isCashMode ? '' : ''}
                        aria-label={`Remarks for ${p.nameEn}`}
                        onChange={(e) =>
                          setRemarkMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className={
                          isCashMode
                            ? 'w-full min-w-[90px] max-w-[140px] h-[28px] px-2 text-[11.5px] bg-transparent border border-[#b0b5bc] rounded-[1px] text-[#202124] focus:outline-none focus:bg-white focus:border-[#153E75]'
                            : 'w-full min-w-[140px] h-[34px] px-2 text-[12px] bg-transparent border border-[#b8bec8] rounded-[2px] text-[#202124] focus:outline-none focus:bg-white focus:border-[#153E75]'
                        }
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Clean Sticky Bottom Submit Bar */}
      <div className="sticky bottom-0 mt-4 pt-3 pb-1 border-t border-[#d4d8df] bg-[#f2f2f2] flex flex-wrap items-center justify-between gap-3">
        <div className="text-[12px] text-[#4b5563] font-mono-num">
          {cashEntries.length > 0 ? (
            <span>
              <strong className="text-[#202124]">{cashEntries.length}</strong>{' '}
              {isCashMode
                ? language === 'bn'
                  ? `টি পণ্য রিসিভ হবে · অটো PRN: ${nextAutoPrnPreview} · মোট:`
                  : `item(s) · Auto PRN: ${nextAutoPrnPreview} · Total:`
                : language === 'bn'
                  ? 'টি পণ্য রিকুইজিশনে · আনুমানিক মোট:'
                  : 'item(s) · Est. Total:'}{' '}
              <strong className="text-[#0F3C78]">{formatBDT(estimatedTotal, language)}</strong>
            </span>
          ) : (
            <span>
              {isCashMode
                ? language === 'bn'
                  ? `অটো PRN: ${nextAutoPrnPreview} — রিসিভ করলে আইটেম POS Sell list, Inventory ও সকল লিস্টে চলে যাবে।`
                  : `Auto PRN: ${nextAutoPrnPreview} — Received items sync immediately to POS Sell list, Inventory & all lists.`
                : language === 'bn'
                  ? 'প্রয়োজনীয় পণ্যের ঘরে Qty Requested লিখে সাবমিট করুন।'
                  : 'Enter Qty Requested on the items you need, then submit.'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="h-[36px] px-4 text-[12px] font-medium rounded-[3px] border border-[#b0b5bc] bg-white text-[#202124] hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || cashEntries.length === 0}
            className={`inline-flex items-center gap-1.5 h-[36px] px-4 text-[12px] font-semibold rounded-[3px] text-white disabled:opacity-50 transition-colors whitespace-nowrap ${
              isCashMode
                ? 'bg-[#15803D] hover:bg-[#166534]'
                : 'bg-[#0F3C78] hover:bg-[#0B2D5C]'
            }`}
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
                    ? 'সাবমিট করুন'
                    : 'Submit Purchase Requisition'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
};
