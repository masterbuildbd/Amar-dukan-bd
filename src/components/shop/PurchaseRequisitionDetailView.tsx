import React, { useEffect, useMemo, useState } from 'react';
import {
  buildPrApprovalTracking,
  formatDDMMYYYY,
  formatPrDisplayNo,
  getPackingSizeLabel,
  getPrApprovedQty,
  getPrnStatusDisplayLabel,
} from '../../lib/erpViews';
import { AppLanguage, Product, Purchase, Shop, Supplier } from '../../types';
import { PrintPortal } from '../PrintPortal';
import { CustomDocumentInvoice } from './CustomDocumentInvoice';
import { StandardPrintSheet } from './StandardPrintSheet';

interface PurchaseRequisitionDetailViewProps {
  doc: Purchase;
  shop: Shop;
  products: Product[];
  supplier?: Supplier;
  defaultLocation: string;
  initialLang: AppLanguage;
  onClose: () => void;
}

export const PurchaseRequisitionDetailView: React.FC<PurchaseRequisitionDetailViewProps> = ({
  doc,
  shop,
  products,
  supplier,
  defaultLocation,
  initialLang,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'requisition' | 'invoice'>('requisition');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const displayPrNo = formatPrDisplayNo(doc.linkedPrnRef || doc.referenceNo);
  const statusLabel = getPrnStatusDisplayLabel(doc.status, false);
  const departmentName = doc.department || 'Operation';
  const locationName = doc.warehouseTo || defaultLocation || 'Main Store';

  const itemRows = useMemo(
    () =>
      (doc.items || []).map((item, idx) => {
        const prod = products.find((p) => p.id === item.productId);
        const itemNo =
          item.productNumber || prod?.productNumber || item.productCode || prod?.code || '—';
        const itemName = item.productName || prod?.nameEn || 'Item';
        const itemNameOtherLang = prod?.nameBn || '';
        const packingSize = prod ? getPackingSizeLabel(prod) : `${item.unit || 'unit'}`;
        const uom = item.unit || prod?.baseUnit || 'Unit';
        const qtyRequested = item.orderedQty ?? item.qty ?? 0;
        const approvedQty = getPrApprovedQty(doc.status, item);
        const remark =
          doc.note && doc.items.length === 1 && !/^PRN|^Purchase Requisition/i.test(doc.note)
            ? doc.note
            : '';
        return {
          idx: idx + 1,
          itemNo,
          itemName,
          itemNameOtherLang,
          packingSize,
          uom,
          qtyPrimary: qtyRequested,
          qtySecondary: approvedQty,
          remark,
        };
      }),
    [doc.items, doc.note, doc.status, products]
  );

  const trackingRows = useMemo(() => buildPrApprovalTracking(doc), [doc]);

  if (viewMode === 'invoice') {
    return (
      <>
        <div className="fixed top-3 left-3 z-[60] no-print">
          <button
            type="button"
            onClick={() => setViewMode('requisition')}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 shadow-md hover:bg-slate-50"
          >
            ← Purchase Requisition View
          </button>
        </div>
        <CustomDocumentInvoice
          doc={doc}
          shop={shop}
          supplier={supplier}
          products={products}
          initialLang={initialLang}
          onClose={onClose}
        />
      </>
    );
  }

  return (
    <PrintPortal>
      <div
        data-print-overlay="true"
        className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-5 bg-slate-900/50 backdrop-blur-xs overflow-y-auto overflow-x-hidden print:static print:overflow-visible print:p-0 print:bg-white print:block"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pr-detail-title"
        onClick={onClose}
      >
        <StandardPrintSheet
          titleId="pr-detail-title"
          title="Purchase Requisition"
          docNoLabel="PR No"
          docNo={displayPrNo}
          date={formatDDMMYYYY(doc.date)}
          departmentName={departmentName}
          locationName={locationName}
          status={statusLabel}
          qtyPrimaryLabel="Qty Requested"
          qtySecondaryLabel="Approved"
          rows={itemRows}
          trackingRows={trackingRows}
          emptyMessage="No items in this purchase requisition."
          exportFileName={displayPrNo}
          onClose={onClose}
          toolbarLeft={
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('requisition')}
                className="px-2.5 py-1 rounded-md font-semibold bg-slate-900 text-white"
              >
                Print Sheet
              </button>
              <button
                type="button"
                onClick={() => setViewMode('invoice')}
                className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900"
              >
                Formal Invoice
              </button>
            </div>
          }
        />
      </div>
    </PrintPortal>
  );
};
