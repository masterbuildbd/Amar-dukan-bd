import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  buildPrApprovalTracking,
  formatDDMMYYYY,
  formatPrDisplayNo,
  getPackingSizeLabel,
  getPrApprovedQty,
  getPrnStatusDisplayLabel,
} from '../../lib/erpViews';
import { exportRowsToExcel } from '../../lib/exportUtils';
import { triggerPrint } from '../../lib/printUtils';
import { AppLanguage, Product, Purchase, Shop, Supplier } from '../../types';
import { PrintPortal } from '../PrintPortal';
import { CustomDocumentInvoice } from './CustomDocumentInvoice';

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
        const itemNameOtherLang = prod?.nameBn || '—';
        const packingSize = prod ? getPackingSizeLabel(prod) : `1 ${item.unit || 'unit'}`;
        const uom = item.unit || prod?.baseUnit || 'Unit';
        const qtyRequested = item.orderedQty ?? item.qty ?? 0;
        const approvedQty = getPrApprovedQty(doc.status, item);
        const remark = doc.note && doc.items.length === 1 && !/^PRN|^Purchase Requisition/i.test(doc.note)
          ? doc.note
          : '';
        return {
          idx: idx + 1,
          itemNo,
          itemName,
          itemNameOtherLang,
          packingSize,
          uom,
          qtyRequested,
          approvedQty,
          remark,
        };
      }),
    [doc.items, doc.note, doc.status, products]
  );

  const trackingRows = useMemo(() => buildPrApprovalTracking(doc), [doc]);

  const handleExportExcel = () => {
    exportRowsToExcel(
      itemRows.map((r) => ({
        '#': r.idx,
        'Item No': r.itemNo,
        'Item Name': r.itemName,
        'Item Name (Other Lang.)': r.itemNameOtherLang,
        'Packing Size': r.packingSize,
        UOM: r.uom,
        'Qty Requested': r.qtyRequested,
        Approved: r.approvedQty,
        Remark: r.remark,
      })),
      'Purchase Requisition',
      displayPrNo.replace(/\s+/g, '-')
    );
  };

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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-xs overflow-y-auto print:static print:overflow-visible print:p-0 print:bg-white print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pr-detail-title"
      onClick={onClose}
    >
      <div
        data-print-card="true"
        className="relative w-full max-w-[1160px] rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden print:overflow-visible print:border-0 print:shadow-none print:rounded-none my-auto print:my-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle no-print switcher toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-50 border-b border-slate-200 no-print">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('requisition')}
              className="px-2.5 py-1 rounded-md font-semibold bg-slate-900 text-white"
            >
              Requisition View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('invoice')}
              className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900"
            >
              Formal Invoice
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close purchase requisition preview"
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Exact Purchase Requisition Print Sheet matching reference screenshot */}
        <div data-print-sheet="pr-detail" className="p-6 sm:p-8 space-y-6 bg-white">
          <h2
            id="pr-detail-title"
            className="text-3xl font-display font-bold text-[#1C2536] tracking-tight"
          >
            Purchase Requisition
          </h2>

          {/* 5-Column Horizontal Metadata Strip */}
          <div className="overflow-x-auto print:overflow-visible border-b border-slate-300 pb-4">
            <div className="grid grid-cols-5 gap-4 min-w-[680px] print:min-w-0 text-xs">
              <div>
                <div className="font-bold text-slate-900 mb-1.5">PR No</div>
                <div className="font-mono-num font-semibold text-slate-900">{displayPrNo}</div>
              </div>
              <div>
                <div className="font-bold text-slate-900 mb-1.5">Date</div>
                <div className="font-mono-num text-slate-800">{formatDDMMYYYY(doc.date)}</div>
              </div>
              <div>
                <div className="font-bold text-slate-900 mb-1.5">Department Name</div>
                <div className="text-slate-800">{departmentName}</div>
              </div>
              <div>
                <div className="font-bold text-slate-900 mb-1.5">Location Name</div>
                <div className="text-slate-800">{locationName}</div>
              </div>
              <div>
                <div className="font-bold text-slate-900 mb-1.5">Status</div>
                <div className="text-slate-800 font-medium">{statusLabel}</div>
              </div>
            </div>
          </div>

          {/* 9-Column Item Table */}
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-xs border-collapse min-w-[780px] print:min-w-0">
              <thead>
                <tr className="border-b border-slate-400 text-slate-900">
                  <th className="py-2.5 pr-3 text-left font-bold w-10">#</th>
                  <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">Item No</th>
                  <th className="py-2.5 px-3 text-left font-bold">Item Name</th>
                  <th className="py-2.5 px-3 text-left font-bold">Item Name (Other Lang.)</th>
                  <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">Packing Size</th>
                  <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">UOM</th>
                  <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">Qty Requested</th>
                  <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">Approved</th>
                  <th className="py-2.5 pl-3 text-left font-bold">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                {itemRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-slate-500">
                      No items in this purchase requisition.
                    </td>
                  </tr>
                ) : (
                  itemRows.map((row) => (
                    <tr key={`${row.itemNo}-${row.idx}`} className="bg-white">
                      <td className="py-3 pr-3 font-mono-num text-slate-700">{row.idx}</td>
                      <td className="py-3 px-3 font-mono-num text-slate-800 whitespace-nowrap">
                        {row.itemNo}
                      </td>
                      <td className="py-3 px-3 text-slate-900 font-medium">{row.itemName}</td>
                      <td className="py-3 px-3 text-slate-700">{row.itemNameOtherLang}</td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {row.packingSize}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{row.uom}</td>
                      <td className="py-3 px-3 font-mono-num text-slate-900">{row.qtyRequested}</td>
                      <td className="py-3 px-3 font-mono-num text-slate-900">{row.approvedQty}</td>
                      <td className="py-3 pl-3 text-slate-600">{row.remark}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Approval Tracking Section */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xl font-display font-semibold text-slate-700 tracking-tight">
              Approval Tracking
            </h3>
            <div className="overflow-x-auto print:overflow-visible max-w-4xl print:max-w-none">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-400 text-slate-900">
                    <th className="py-2 pr-4 text-left font-bold w-12">#</th>
                    <th className="py-2 px-4 text-left font-bold whitespace-nowrap">
                      Action Date/Time
                    </th>
                    <th className="py-2 px-4 text-left font-bold whitespace-nowrap">Action</th>
                    <th className="py-2 pl-4 text-left font-bold whitespace-nowrap">User Name</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                  {trackingRows.map((row) => (
                    <tr key={`${row.action}-${row.idx}`} className="bg-white">
                      <td className="py-2.5 pr-4 font-mono-num text-slate-700">{row.idx}</td>
                      <td className="py-2.5 px-4 font-mono-num text-slate-800 whitespace-nowrap">
                        {row.dateTime}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{row.action}</td>
                      <td className="py-2.5 pl-4 text-slate-800">{row.userName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exact bottom-left PRINT + EXIT buttons matching reference */}
          <div className="flex items-center gap-2 pt-3 no-print">
            <button
              type="button"
              onClick={() => triggerPrint({ mode: 'landscape' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#1D6FA5] hover:bg-[#165A86] text-white text-xs font-bold tracking-wide uppercase transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PRINT</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#8E2430] hover:bg-[#731C26] text-white text-xs font-bold tracking-wide uppercase transition-colors shadow-xs"
            >
              <X className="w-3.5 h-3.5" />
              <span>EXIT</span>
            </button>
          </div>
        </div>
      </div>
    </div>
    </PrintPortal>
  );
};
