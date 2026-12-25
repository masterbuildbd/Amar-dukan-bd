import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  FilterX,
  LogOut,
  MousePointerClick,
  Paperclip,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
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
import {
  AppLanguage,
  AuthSession,
  Product,
  Purchase,
  PurchaseAttachment,
  PurchaseItem,
  Shop,
} from '../../types';

const MAX_ATTACHMENT_FILES = 10;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_ATTACHMENT_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

function formatCashSummaryNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const fixed = safe.toFixed(2);
  return safe < 10 ? fixed.padStart(5, '0') : fixed;
}

function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function createCompactImageDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(undefined);
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (!rawUrl || !file.type.startsWith('image/')) {
        resolve(undefined);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(undefined);
      img.onload = () => {
        try {
          const maxDim = 480;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(undefined);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        } catch {
          resolve(undefined);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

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
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(0);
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
  const [attachments, setAttachments] = useState<PurchaseAttachment[]>([]);
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allProducts = useMemo(() => {
    const existingIds = new Set(products.map((p) => p.id));
    return [...localAddedProducts.filter((p) => !existingIds.has(p.id)), ...products];
  }, [products, localAddedProducts]);

  const rows = useMemo(() => {
    const q = (isCashMode ? searchInput : appliedSearch).trim().toLowerCase();
    const filtered = allProducts.filter((p) => {
      if (!q) return true;
      return (
        (p.nameEn || '').toLowerCase().includes(q) ||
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

  const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));

  useEffect(() => {
    setPage((prev) => Math.min(prev, Math.max(0, totalPages - 1)));
  }, [totalPages]);

  const pagedRows = useMemo(() => {
    const start = page * rowsPerPage;
    return rows.slice(start, start + rowsPerPage);
  }, [rows, page, rowsPerPage]);

  const pageRangeStart = rows.length === 0 ? 0 : page * rowsPerPage + 1;
  const pageRangeEnd = Math.min(rows.length, (page + 1) * rowsPerPage);
  const hasAppliedSearch = Boolean(appliedSearch.trim());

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

  const vatAmount = 0;
  const cashGrandTotal = Number((estimatedTotal + vatAmount).toFixed(2));

  const nextAutoPrnPreview = useMemo(
    () => generateNextCashPrnNumber(existingPurchases),
    [existingPurchases]
  );

  const handleAddAttachmentFiles = async (fileList: FileList | File[]) => {
    setErrorMsg('');
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots = MAX_ATTACHMENT_FILES - attachments.length;
    if (remainingSlots <= 0) {
      setErrorMsg(
        `Maximum ${MAX_ATTACHMENT_FILES} files allowed.`
      );
      return;
    }

    const accepted: PurchaseAttachment[] = [];
    const rejectedMessages: string[] = [];

    for (const file of incoming.slice(0, remainingSlots)) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const validExt = ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'pdf';
      if (!ALLOWED_ATTACHMENT_TYPES.has(file.type) && !validExt) {
        rejectedMessages.push(`${file.name}: only JPG, PNG, or PDF allowed.`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        rejectedMessages.push(`${file.name}: exceeds 5 MB limit.`);
        continue;
      }
      const dataUrl =
        file.type.startsWith('image/') || ext === 'jpg' || ext === 'jpeg' || ext === 'png'
          ? await createCompactImageDataUrl(file)
          : undefined;
      accepted.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'),
        sizeBytes: file.size,
        dataUrl,
        uploadedAt: new Date().toISOString(),
      });
    }

    if (incoming.length > remainingSlots) {
      rejectedMessages.push(`Only ${MAX_ATTACHMENT_FILES} files can be attached.`);
    }
    if (accepted.length > 0) {
      setAttachments((prev) => [...prev, ...accepted]);
    }
    if (rejectedMessages.length > 0) {
      setErrorMsg(rejectedMessages.join(' '));
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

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
        vatAmount: isCashMode ? vatAmount : undefined,
        totalAmount: isCashMode ? Number((subtotal + vatAmount).toFixed(2)) : subtotal,
        paidAmount: isCashMode ? Number((subtotal + vatAmount).toFixed(2)) : 0,
        dueAmount: 0,
        paymentMethod: 'Cash',
        paymentVerified: isCashMode ? paymentVerified : undefined,
        attachments: isCashMode && attachments.length > 0 ? attachments : undefined,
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

  if (!isCashMode) {
    return (
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-[4px] border border-slate-200 bg-white shadow-xs px-5 sm:px-7 py-6 space-y-5">
          {/* Heading */}
          <h1 className="text-[22px] sm:text-[24px] font-medium text-[#2c3035] tracking-tight leading-tight">
            Purchase Requisition - New
          </h1>

          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-[3px] bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          {/* Subject Field */}
          <div className="max-w-[270px]">
            <label
              htmlFor="prn-subject-input"
              className="block text-[12px] font-medium text-slate-600 mb-1.5"
            >
              Subject
            </label>
            <input
              id="prn-subject-input"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Purchase Requisition"
              aria-label="Subject"
              className="w-full h-[40px] px-3 text-[13px] bg-white border border-slate-300 rounded-[4px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B739E]"
              required
            />
          </div>

          {/* Location Name + Search + SEARCH + SHOW ALL */}
          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <div className="relative w-full sm:w-[340px]">
              <label
                htmlFor="prn-location-select"
                className="absolute -top-2 left-2.5 px-1 bg-white text-[11px] font-medium text-slate-500 z-10 pointer-events-none"
              >
                Location Name
              </label>
              <select
                id="prn-location-select"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                aria-label="Location Name"
                className="w-full h-[44px] px-3 text-[14px] bg-white border border-slate-300 rounded-[4px] text-slate-900 focus:outline-none focus:border-[#0B739E] cursor-pointer"
              >
                {warehouses.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setAppliedSearch(searchInput);
                  setPage(0);
                }
              }}
              placeholder="Search"
              aria-label="Search purchase requisition items"
              className="w-full sm:w-[220px] h-[44px] px-3.5 text-[13px] bg-white border border-slate-300 rounded-[4px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B739E]"
            />

            <button
              type="button"
              onClick={() => {
                setAppliedSearch(searchInput);
                setPage(0);
              }}
              className="inline-flex items-center gap-1.5 h-[40px] px-4 text-[12px] font-semibold tracking-wide uppercase rounded-[3px] bg-[#0B739E] hover:bg-[#085E82] text-white transition-colors shadow-xs whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>SEARCH</span>
            </button>

            <button
              type="button"
              disabled={!hasAppliedSearch}
              onClick={() => {
                setSearchInput('');
                setAppliedSearch('');
                setPage(0);
              }}
              className={`inline-flex items-center gap-1.5 h-[40px] px-4 text-[12px] font-semibold tracking-wide uppercase rounded-[3px] transition-colors whitespace-nowrap ${
                hasAppliedSearch
                  ? 'bg-slate-600 hover:bg-slate-700 text-white shadow-xs cursor-pointer'
                  : 'bg-[#DFDFDF] text-[#9E9E9E] cursor-not-allowed'
              }`}
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>SHOW ALL</span>
            </button>
          </div>

          {/* Elevated Inner Table Card matching Screenshot 1 & 2 */}
          <div className="rounded-[4px] border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead className="bg-white border-b border-slate-200 text-slate-800">
                  <tr>
                    <th className="px-3.5 py-3 font-medium leading-snug whitespace-nowrap w-[86px]">
                      Item
                      <br />
                      No
                    </th>
                    <th className="px-3.5 py-3 font-medium leading-snug whitespace-nowrap min-w-[130px]">
                      Category
                      <br />
                      Name
                    </th>
                    <th className="px-3.5 py-3 font-medium leading-snug min-w-[160px]">
                      Item Name
                    </th>
                    <th className="px-3.5 py-3 font-medium leading-snug min-w-[160px]">
                      Item Name (Other
                      <br />
                      Lang.)
                    </th>
                    <th className="px-3.5 py-3 font-medium leading-snug whitespace-nowrap w-[95px]">
                      Packing
                      <br />
                      Size
                    </th>
                    <th className="px-3.5 py-3 font-medium whitespace-nowrap w-[82px]">UOM</th>
                    <th className="px-3.5 py-3 font-medium leading-snug w-[124px]">
                      <button
                        type="button"
                        onClick={() => setSortQtyDesc((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 hover:text-slate-950 text-left"
                      >
                        <span className="leading-snug">
                          Qty
                          <br />
                          Requested
                        </span>
                        {sortQtyDesc ? (
                          <ArrowDown className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        ) : (
                          <ArrowUp className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        )}
                      </button>
                    </th>
                    <th className="px-3.5 py-3 font-medium whitespace-nowrap min-w-[210px]">
                      Remark
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-500 text-xs">
                        {language === 'bn'
                          ? 'কোনো পণ্য পাওয়া যায়নি।'
                          : 'No matching catalog items found.'}
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((p, idx) => {
                      const itemNo = formatCashPurchaseItemId(p, page * rowsPerPage + idx);
                      const packSize = getPackingSizeLabel(p);
                      const convUnits = Object.keys(getEffectiveUnitConversions(p));
                      const chosenUom = uomMap[p.id] || p.baseUnit || convUnits[0] || 'PCS';
                      const hasQty = Number(qtyMap[p.id] || 0) > 0;

                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors ${
                            hasQty ? 'bg-emerald-50/45' : 'bg-white hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="px-3.5 py-3 font-mono-num text-[12.5px] text-slate-800 whitespace-nowrap">
                            {itemNo}
                          </td>
                          <td className="px-3.5 py-3 text-[12.5px] text-slate-700 leading-snug">
                            {p.category || 'General'}
                          </td>
                          <td className="px-3.5 py-3 text-[13px] text-slate-900 leading-snug">
                            {p.nameEn}
                          </td>
                          <td
                            dir="auto"
                            className="px-3.5 py-3 text-[12.5px] text-slate-700 leading-snug"
                          >
                            {p.nameBn || '—'}
                          </td>
                          <td className="px-3.5 py-3 text-[12.5px] text-slate-700 font-mono-num whitespace-nowrap">
                            {packSize}
                          </td>
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            {convUnits.length > 1 ? (
                              <select
                                value={chosenUom}
                                onChange={(e) =>
                                  setUomMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                aria-label={`UOM for ${p.nameEn}`}
                                className="px-1 py-0.5 text-[12.5px] border border-transparent hover:border-slate-300 rounded-[2px] bg-transparent text-slate-800 focus:outline-none focus:border-[#0B739E] focus:bg-white cursor-pointer"
                              >
                                {convUnits.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-[12.5px] text-slate-800">{chosenUom}</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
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
                              className={`w-[100px] h-[30px] px-2 text-[13px] text-center font-mono-num bg-[#FAFCE1] border rounded-[1px] text-slate-900 placeholder:text-slate-700 focus:outline-none focus:border-[#0B739E] focus:ring-1 focus:ring-[#0B739E]/30 ${
                                hasQty ? 'border-emerald-600 font-semibold' : 'border-[#C5C7AE]'
                              }`}
                            />
                          </td>
                          <td className="px-3.5 py-2.5">
                            <input
                              type="text"
                              value={remarkMap[p.id] ?? ''}
                              aria-label={`Remark for ${p.nameEn}`}
                              onChange={(e) =>
                                setRemarkMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-full min-w-[180px] h-[30px] px-2.5 text-[13px] bg-[#FAFCE1] border border-[#C5C7AE] rounded-[1px] text-slate-900 focus:outline-none focus:border-[#0B739E] focus:ring-1 focus:ring-[#0B739E]/30"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer matching Screenshot 2 */}
            <div className="border-t border-slate-200 px-4 py-3 flex flex-wrap items-center justify-end gap-5 text-[13px] text-slate-700 bg-white">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={rowsPerPage}
                  aria-label="Rows per page"
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setPage(0);
                  }}
                  className="bg-transparent text-slate-900 font-medium pr-1 py-0.5 focus:outline-none cursor-pointer"
                >
                  {[10, 25, 50, 100].map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <span className="font-mono-num text-slate-800 whitespace-nowrap">
                {pageRangeStart}-{pageRangeEnd} of {rows.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage(0)}
                  aria-label="First page"
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  aria-label="Previous page"
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((prev) => Math.min(totalPages - 1, prev + 1))}
                  aria-label="Next page"
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage(totalPages - 1)}
                  aria-label="Last page"
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom-left SAVE & EXIT buttons matching Screenshot 2 */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-[3px] bg-[#4B8B5C] hover:bg-[#3F784E] text-white text-[12px] font-bold tracking-wide uppercase shadow-sm disabled:opacity-60 transition-colors"
            >
              <MousePointerClick className="w-4 h-4" />
              <span>{busy ? 'SAVING...' : 'SAVE'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-[3px] bg-[#C8431B] hover:bg-[#AD3815] text-white text-[12px] font-bold tracking-wide uppercase shadow-sm transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>EXIT</span>
            </button>
          </div>
          {cashEntries.length > 0 && (
            <span className="text-xs font-mono-num text-slate-600">
              {cashEntries.length} item(s) selected · Est. {formatBDT(estimatedTotal, language)}
            </span>
          )}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-[4px] border border-slate-200 bg-white shadow-xs px-5 sm:px-7 py-6 space-y-5">
        {/* Heading Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[22px] sm:text-[24px] font-medium text-[#2c3035] tracking-tight leading-tight">
            Purchase Requisition - New : <span dir="rtl">مشتريات نقدية</span> Cash purchases
          </h1>
          <button
            type="button"
            onClick={() => setShowQuickAdd((prev) => !prev)}
            className="inline-flex items-center gap-1.5 h-[34px] px-3 text-xs font-medium rounded-[4px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'নতুন আইটেম' : 'New Item'}</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-[4px] bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900"
          >
            {errorMsg}
          </div>
        )}

        {/* Stacked Subject & Invoice No. Fields */}
        <div className="space-y-3 max-w-[330px]">
          <div>
            <label
              htmlFor="cash-subject-input"
              className="block text-[12px] font-medium text-slate-600 mb-1"
            >
              Subject
            </label>
            <input
              id="cash-subject-input"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              aria-label="Subject"
              className="w-full h-[40px] px-3 text-[13px] bg-white border border-slate-300 rounded-[4px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B739E]"
              required
            />
          </div>
          <div>
            <label
              htmlFor="cash-invoice-input"
              className="block text-[12px] font-medium text-slate-600 mb-1"
            >
              Invoice No.
            </label>
            <input
              id="cash-invoice-input"
              type="text"
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="0"
              aria-label="Invoice No."
              className="w-full h-[40px] px-3 text-[13px] font-mono-num bg-white border border-slate-300 rounded-[4px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B739E]"
            />
          </div>
        </div>

        {/* Location Name + Search Bar */}
        <div className="flex flex-wrap items-center gap-4 pt-2">
          <div className="relative w-full sm:w-[440px]">
            <label
              htmlFor="cash-location-select"
              className="absolute -top-2 left-2.5 px-1 bg-white text-[11px] font-medium text-slate-500 z-10 pointer-events-none"
            >
              Location Name
            </label>
            <select
              id="cash-location-select"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              aria-label="Location Name"
              className="w-full h-[44px] px-3 text-[14px] bg-white border border-slate-300 rounded-[4px] text-slate-900 focus:outline-none focus:border-[#0B739E] cursor-pointer"
            >
              {warehouses.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-[340px] h-[44px] px-3 bg-white border border-slate-300 rounded-[4px] focus-within:border-[#0B739E]">
            <Search className="w-4 h-4 text-[#4338CA] shrink-0" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(0);
              }}
              placeholder="Search"
              aria-label="Search cash purchase items"
              className="w-full text-[13px] bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* Optional Quick Add New Item Panel */}
        {showQuickAdd && (
          <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-4 space-y-3">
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
                className="erp-input text-xs bg-white"
              />
              <input
                type="text"
                placeholder="Other Lang. Name"
                value={newItemForm.nameBn}
                onChange={(e) => setNewItemForm((f) => ({ ...f, nameBn: e.target.value }))}
                className="erp-input text-xs bg-white"
              />
              <input
                type="text"
                placeholder="Category"
                value={newItemForm.category}
                onChange={(e) => setNewItemForm((f) => ({ ...f, category: e.target.value }))}
                className="erp-input text-xs bg-white"
              />
              <input
                type="text"
                placeholder="UOM (e.g. PCS, KG)"
                value={newItemForm.baseUnit}
                onChange={(e) => setNewItemForm((f) => ({ ...f, baseUnit: e.target.value }))}
                className="erp-input text-xs bg-white"
              />
              <input
                type="number"
                min={0}
                step="any"
                placeholder="Buy Price"
                value={newItemForm.purchasePrice}
                onChange={(e) => setNewItemForm((f) => ({ ...f, purchasePrice: e.target.value }))}
                className="erp-input text-xs font-mono-num bg-white"
              />
              <input
                type="number"
                min={0}
                step="any"
                placeholder="Sell Price (POS)"
                value={newItemForm.sellingPrice}
                onChange={(e) => setNewItemForm((f) => ({ ...f, sellingPrice: e.target.value }))}
                className="erp-input text-xs font-mono-num bg-white"
              />
              <input
                type="number"
                min={1}
                step="any"
                placeholder="Initial Qty"
                value={newItemForm.initialQty}
                onChange={(e) => setNewItemForm((f) => ({ ...f, initialQty: e.target.value }))}
                className="erp-input text-xs font-mono-num bg-white"
              />
              <input
                type="date"
                value={newItemForm.expiryDate}
                onChange={(e) => setNewItemForm((f) => ({ ...f, expiryDate: e.target.value }))}
                className="erp-input text-xs font-mono-num bg-white"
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
                className="px-3.5 py-1.5 text-xs font-semibold rounded-[3px] bg-[#0B739E] hover:bg-[#085E82] text-white disabled:opacity-50"
              >
                {quickAddBusy ? 'Adding...' : 'Add to Cash Purchase'}
              </button>
            </div>
          </div>
        )}

        {/* Elevated Cash Purchase Table Card */}
        <div className="rounded-[4px] border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px] border-collapse">
              <thead className="bg-white border-b border-slate-200 text-slate-800">
                <tr>
                  <th className="px-3 py-3 font-medium whitespace-nowrap w-[84px]">Item No</th>
                  <th className="px-3 py-3 font-medium leading-snug min-w-[110px]">
                    Category
                    <br />
                    Name
                  </th>
                  <th className="px-3 py-3 font-medium leading-snug min-w-[180px]">Item Name</th>
                  <th className="px-3 py-3 font-medium leading-snug min-w-[170px]">
                    Item Name (Other Lang.)
                  </th>
                  <th className="px-3 py-3 font-medium leading-snug whitespace-nowrap min-w-[96px]">
                    Packing Size
                  </th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap w-[72px]">UOM</th>
                  <th className="px-3 py-3 font-medium leading-snug w-[112px]">
                    <button
                      type="button"
                      onClick={() => setSortQtyDesc((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 hover:text-slate-950 text-left"
                    >
                      <span className="leading-snug">
                        Qty
                        <br />
                        Requested
                      </span>
                      {sortQtyDesc ? (
                        <ArrowDown className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                      ) : (
                        <ArrowUp className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                      )}
                    </button>
                  </th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap w-[84px]">Price</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap w-[142px]">
                    Expiry Date
                  </th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap min-w-[165px]">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center text-slate-500 text-xs">
                      {language === 'bn'
                        ? 'কোনো পণ্য পাওয়া যায়নি।'
                        : 'No matching catalog items found.'}
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((p, idx) => {
                    const itemNo = formatCashPurchaseItemId(p, page * rowsPerPage + idx);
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
                          hasQty ? 'bg-emerald-50/45' : 'bg-white hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono-num text-[12px] text-slate-800 whitespace-nowrap">
                          {itemNo}
                        </td>
                        <td className="px-3 py-2.5 text-[12px] text-slate-700 leading-snug">
                          {p.category || 'General'}
                        </td>
                        <td
                          dir="auto"
                          className="px-3 py-2.5 text-[12.5px] text-slate-900 leading-snug"
                        >
                          {p.nameEn}
                        </td>
                        <td
                          dir="auto"
                          className="px-3 py-2.5 text-[12px] text-slate-700 leading-snug"
                        >
                          {p.nameBn || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[12px] text-slate-700 font-mono-num whitespace-nowrap">
                          {packSize}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {convUnits.length > 1 ? (
                            <select
                              value={chosenUom}
                              onChange={(e) =>
                                setUomMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              aria-label={`UOM for ${p.nameEn}`}
                              className="px-1 py-0.5 text-[12px] border border-transparent hover:border-slate-300 rounded-[2px] bg-transparent text-slate-800 focus:outline-none focus:border-[#0B739E] focus:bg-white cursor-pointer"
                            >
                              {convUnits.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[12px] text-slate-800">{chosenUom}</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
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
                            className={`w-[96px] h-[34px] px-2 text-[12.5px] font-mono-num bg-[#DFF2E1] border rounded-[1px] text-slate-900 placeholder:text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600/40 ${
                              hasQty ? 'border-emerald-800 font-semibold' : 'border-[#2E7D32]'
                            }`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={priceValue}
                            aria-label={`Price for ${p.nameEn}`}
                            onChange={(e) =>
                              setPriceMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-[62px] h-[28px] px-1.5 text-[12px] font-mono-num bg-[#FFFF00] border border-[#9E9B00] rounded-[1px] text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-700"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="date"
                            value={expiryValue}
                            aria-label={`Expiry Date for ${p.nameEn}`}
                            onChange={(e) =>
                              setExpiryMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-[128px] h-[28px] px-1.5 text-[11.5px] font-mono-num bg-[#FCF9DC] border border-[#BDB998] rounded-[1px] text-slate-900 focus:outline-none focus:border-[#0B739E]"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={remarkMap[p.id] ?? ''}
                            aria-label={`Remark for ${p.nameEn}`}
                            onChange={(e) =>
                              setRemarkMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-full min-w-[140px] h-[28px] px-2 text-[12px] bg-[#FCF9DC] border border-[#BDB998] rounded-[1px] text-slate-900 focus:outline-none focus:border-[#0B739E]"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="border-t border-slate-200 px-4 py-3 flex flex-wrap items-center justify-end gap-5 text-[13px] text-slate-700 bg-white">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                aria-label="Rows per page"
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(0);
                }}
                className="bg-transparent text-slate-900 font-medium pr-1 py-0.5 focus:outline-none cursor-pointer"
              >
                {[10, 25, 50, 100].map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <span className="font-mono-num text-slate-800 whitespace-nowrap">
              {pageRangeStart}-{pageRangeEnd} of {rows.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage(0)}
                aria-label="First page"
                className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                aria-label="Previous page"
                className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((prev) => Math.min(totalPages - 1, prev + 1))}
                aria-label="Next page"
                className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage(totalPages - 1)}
                aria-label="Last page"
                className="p-1.5 rounded hover:bg-slate-100 text-slate-700 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Inline Amount | VAT | Total Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-[15px] font-mono-num">
            <span className="font-semibold text-slate-900">
              Amount: <span className="text-[#0000EE]">{formatCashSummaryNumber(estimatedTotal)}</span>
              <span className="ml-2 font-normal text-slate-400">|</span>
            </span>
            <span className="font-semibold text-slate-900">
              VAT: <span className="text-[#0000EE]">{formatCashSummaryNumber(vatAmount)}</span>
              <span className="ml-2 font-normal text-slate-400">|</span>
            </span>
            <span className="font-semibold text-slate-900">
              Total: <span className="text-[#0000EE]">{formatCashSummaryNumber(cashGrandTotal)}</span>
              <span className="ml-2 font-normal text-slate-400">|</span>
            </span>
          </div>
          <span className="text-xs font-mono-num text-slate-500">
            Auto PRN: <strong className="text-slate-700">{nextAutoPrnPreview}</strong>
            {cashEntries.length > 0 ? ` · ${cashEntries.length} item(s)` : ''}
          </span>
        </div>

        {/* Invoice & Receipt Photos Upload Card */}
        <div className="rounded-[10px] border border-[#90CAF9] bg-white px-5 py-4 space-y-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1976D2]">
              <Paperclip className="w-4 h-4 text-slate-500 shrink-0" />
              <span>Invoice &amp; Receipt Photos</span>
            </div>
            <p className="text-[12px] text-slate-500">
              Max 5 MB per file — Max 10 files — JPG, PNG, PDF
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                void handleAddAttachmentFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
              if (e.dataTransfer.files) {
                void handleAddAttachmentFiles(e.dataTransfer.files);
              }
            }}
            className={`w-full min-h-[112px] rounded-[8px] border-2 border-dashed flex flex-col items-center justify-center gap-1.5 px-4 py-6 transition-colors cursor-pointer ${
              isDraggingFiles
                ? 'border-[#1976D2] bg-sky-50'
                : 'border-[#82C4F8] bg-white hover:bg-sky-50/40'
            }`}
          >
            <Camera className="w-7 h-7 text-[#6CBCF7]" />
            <span className="text-[13px] font-medium text-slate-600">
              Click to add invoice photo
            </span>
            {attachments.length > 0 && (
              <span className="text-[11px] font-mono-num text-slate-400">
                {attachments.length} / {MAX_ATTACHMENT_FILES} attached
              </span>
            )}
          </button>

          {attachments.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 pt-1">
              {attachments.map((att) => {
                const isImage = att.mimeType.startsWith('image/') && att.dataUrl;
                return (
                  <div
                    key={att.id}
                    className="relative group rounded-[6px] border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
                  >
                    <div className="h-20 bg-white flex items-center justify-center overflow-hidden border-b border-slate-100">
                      {isImage ? (
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-500">
                          <FileText className="w-6 h-6 text-[#1976D2]" />
                          <span className="text-[10px] font-semibold uppercase">PDF</span>
                        </div>
                      )}
                    </div>
                    <div className="px-2 py-1.5 min-w-0">
                      <div className="text-[11px] font-medium text-slate-800 truncate" title={att.name}>
                        {att.name}
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-500">
                        {formatAttachmentSize(att.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(att.id)}
                      aria-label={`Remove ${att.name}`}
                      className="absolute top-1 right-1 p-1 rounded bg-white/90 text-rose-600 border border-slate-200 hover:bg-rose-50 shadow-xs"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Payment Verification Checkbox */}
      <div className="px-1 pt-2">
        <label className="inline-flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={paymentVerified}
            onChange={(e) => setPaymentVerified(e.target.checked)}
            className="w-4 h-4 rounded-[2px] border-2 border-slate-600 accent-[#4B8B5C] cursor-pointer"
          />
          <span className="text-[14px] font-medium text-slate-800">
            Payment has been verified
          </span>
        </label>
      </div>

      {/* Bottom-left SAVE & EXIT Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-[3px] bg-[#4B8B5C] hover:bg-[#3F784E] text-white text-[12px] font-bold tracking-wide uppercase shadow-sm disabled:opacity-60 transition-colors"
          >
            <MousePointerClick className="w-4 h-4" />
            <span>{busy ? 'SAVING...' : 'SAVE'}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-[3px] bg-[#C8431B] hover:bg-[#AD3815] text-white text-[12px] font-bold tracking-wide uppercase shadow-sm transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>EXIT</span>
          </button>
        </div>
        {cashEntries.length > 0 && (
          <span className="text-xs font-mono-num text-slate-600">
            {cashEntries.length} item(s) ready · Auto PRN {nextAutoPrnPreview} · Total{' '}
            {formatBDT(cashGrandTotal, language)}
          </span>
        )}
      </div>
    </form>
  );
};
