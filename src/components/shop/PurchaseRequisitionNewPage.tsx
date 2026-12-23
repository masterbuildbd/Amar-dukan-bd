import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Filter, Search, Send } from 'lucide-react';
import { getPackingSizeLabel } from '../../lib/erpViews';
import { executePurchaseTransaction, recordPlatformAuditNotification } from '../../lib/firestoreService';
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
  const warehouses = shop.warehouses?.length ? shop.warehouses : ['Main Store'];
  const [subject, setSubject] = useState(
    docType === 'PR_CASH' ? 'Cash Purchase Requisition' : 'Purchase Requisition'
  );
  const [locationName, setLocationName] = useState(warehouses[0]);
  const [department, setDepartment] = useState('Operation');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});
  const [remarkMap, setRemarkMap] = useState<Record<string, string>>({});
  const [uomMap, setUomMap] = useState<Record<string, string>>({});
  const [sortQtyDesc, setSortQtyDesc] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const rows = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    const filtered = products.filter((p) => {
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
  }, [products, appliedSearch, sortQtyDesc, qtyMap]);

  const selectedItems = useMemo(() => {
    const list: { product: Product; qty: number; unit: string; remark: string }[] = [];
    for (const p of products) {
      const qty = Number(qtyMap[p.id] || 0);
      if (qty > 0 && Number.isFinite(qty)) {
        list.push({
          product: p,
          qty,
          unit: uomMap[p.id] || p.baseUnit || 'PCS',
          remark: (remarkMap[p.id] || '').trim(),
        });
      }
    }
    return list;
  }, [products, qtyMap, uomMap, remarkMap]);

  const estimatedTotal = useMemo(
    () =>
      selectedItems.reduce((sum, entry) => {
        const unitCost = entry.product.purchasePrice || 0;
        const conv = getEffectiveUnitConversions(entry.product);
        const factor = conv[entry.unit] || 1;
        return sum + entry.qty * factor * unitCost;
      }, 0),
    [selectedItems]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedItems.length === 0) {
      setErrorMsg(
        language === 'bn'
          ? 'অন্তত একটি পণ্যের Qty Requested (০-এর বেশি) লিখুন।'
          : 'Enter a Qty Requested greater than 0 for at least one item.'
      );
      return;
    }

    setBusy(true);
    try {
      const builtItems: PurchaseItem[] = selectedItems.map((entry, idx) => {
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
      const prefix = docType === 'PR_CASH' ? 'PRN-CASH' : 'PRN';
      const refNo = `${shop.shopCode}-${prefix}-${String(existingPurchases.length + 1).padStart(4, '0')}`;
      const remarksSummary = selectedItems
        .filter((i) => i.remark)
        .map((i) => `${i.product.nameEn}: ${i.remark}`)
        .join(' | ');
      const cleanedSubject = subject.trim() || (docType === 'PR_CASH' ? 'Cash Purchase Requisition' : 'Purchase Requisition');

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
        paidAmount: docType === 'PR_CASH' ? subtotal : 0,
        dueAmount: 0,
        paymentMethod: 'Cash',
        status: 'requisition',
        warehouseTo: locationName || warehouses[0],
        department: department.trim() || 'Operation',
        requestedBy: session.actorName,
        cashPrepaid: docType === 'PR_CASH',
        date: todayISO(),
        note: remarksSummary ? `${cleanedSubject} · ${remarksSummary}` : cleanedSubject,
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
        module: 'Purchase Requests',
        action: 'PRN_SUBMITTED',
        details: `New Purchase Request ${refNo} (${builtItems.length} items · ৳${subtotal}) awaiting Developer approval.`,
        changes: builtItems.map((it) => `${it.productName}: ${it.qty} ${it.unit}`),
        severity: 'warning',
      }).catch(() => {});

      await onCreated(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit requisition.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="erp-btn-secondary py-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'তালিকায় ফিরুন' : 'Back to List'}</span>
          </button>
          <div>
            <h1 className="text-xl font-display font-bold text-slate-900">
              {docType === 'PR_CASH'
                ? language === 'bn'
                  ? 'নগদ পারচেজ রিকুইজিশন - নতুন'
                  : 'Purchase Requisition (Cash) - New'
                : language === 'bn'
                  ? 'পারচেজ রিকুইজিশন - নতুন'
                  : 'Purchase Requisition - New'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <span className="font-mono-num">
            {selectedItems.length} {language === 'bn' ? 'টি পণ্য নির্বাচিত' : 'items selected'} ·{' '}
            {formatBDT(estimatedTotal, language)}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* Subject & Filter Bar matching Screenshot */}
      <div className="erp-card p-5 space-y-4">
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
      </div>

      {/* Spreadsheet Item Catalog Table matching Screenshot */}
      <div className="erp-card overflow-hidden">
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Item No</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight">Category</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight">Item Name</th>
                <th className="px-2.5 py-2.5 font-semibold leading-tight">Other Lang.</th>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Pack</th>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">UOM</th>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setSortQtyDesc((prev) => !prev)}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Qty Req.</span>
                    <span aria-hidden="true" className="text-[10px]">
                      {sortQtyDesc ? '↓' : '↕'}
                    </span>
                  </button>
                </th>
                <th className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    {language === 'bn'
                      ? 'কোনো পণ্য পাওয়া যায়নি।'
                      : 'No matching catalog items found.'}
                  </td>
                </tr>
              ) : (
                rows.map((p, idx) => {
                  const itemNo = p.productNumber || p.code || String(idx + 1).padStart(6, '0');
                  const packSize = getPackingSizeLabel(p);
                  const convUnits = Object.keys(getEffectiveUnitConversions(p));
                  const chosenUom = uomMap[p.id] || p.baseUnit || convUnits[0] || 'PCS';
                  const hasQty = Number(qtyMap[p.id] || 0) > 0;
                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        hasQty ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-2.5 py-2 font-mono-num text-slate-600 whitespace-nowrap">
                        {itemNo}
                      </td>
                      <td className="px-2.5 py-2 text-slate-600 max-w-[115px] truncate">
                        {p.category || 'General'}
                      </td>
                      <td className="px-2.5 py-2 font-medium text-slate-900 max-w-[190px] leading-snug">
                        {p.nameEn}
                      </td>
                      <td className="px-2.5 py-2 text-slate-600 max-w-[170px] leading-snug">
                        {p.nameBn || '—'}
                      </td>
                      <td className="px-2.5 py-2 text-slate-600 font-mono-num whitespace-nowrap">
                        {packSize}
                      </td>
                      <td className="px-2.5 py-2 whitespace-nowrap">
                        {convUnits.length > 1 ? (
                          <select
                            value={chosenUom}
                            onChange={(e) =>
                              setUomMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="px-1.5 py-1 text-xs border border-slate-200 rounded bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                          >
                            {convUnits.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-700">{chosenUom}</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={qtyMap[p.id] ?? ''}
                          placeholder="0"
                          onChange={(e) =>
                            setQtyMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className={`w-[72px] px-2 py-1 text-center text-xs font-mono-num border rounded bg-white focus:outline-none focus:border-emerald-600 ${
                            hasQty ? 'border-emerald-500 font-semibold text-emerald-900' : 'border-slate-300 text-slate-800'
                          }`}
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={remarkMap[p.id] ?? ''}
                          placeholder="Note..."
                          onChange={(e) =>
                            setRemarkMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-full min-w-[110px] max-w-[160px] px-2 py-1 text-xs border border-slate-300 rounded bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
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
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 font-mono-num">
            {selectedItems.length > 0 ? (
              <span>
                <strong className="text-slate-900">{selectedItems.length}</strong>{' '}
                {language === 'bn' ? 'টি পণ্য সাবমিট হবে · আনুমানিক মোট:' : 'items will be submitted · Est. Total:'}{' '}
                <strong className="text-emerald-800">{formatBDT(estimatedTotal, language)}</strong>
              </span>
            ) : (
              <span>
                {language === 'bn'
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
              disabled={busy || selectedItems.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] hover:bg-[#0D5F59] text-white disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {busy
                  ? language === 'bn'
                    ? 'সাবমিট হচ্ছে...'
                    : 'Submitting...'
                  : docType === 'PR_CASH'
                    ? language === 'bn'
                      ? 'ক্যাশ PRN সাবমিট করুন'
                      : 'Submit Cash PRN'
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
