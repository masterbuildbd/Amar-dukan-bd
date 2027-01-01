import React, { useEffect, useMemo, useState } from 'react';
import { Download, PackageCheck, Printer, Star, X } from 'lucide-react';
import { formatDDMMYYYY, getPackingSizeLabel } from '../../lib/erpViews';
import { exportRowsToExcel } from '../../lib/exportUtils';
import {
  deriveGrItemReceiptId,
  formatGrDetailNo,
  formatGrnDateTime,
  formatGrnUomLabel,
  formatPoDisplayNo,
  formatSupplierCode,
  getGrnQcStatusLabel,
} from '../../lib/grWorkflow';
import { triggerPrint } from '../../lib/printUtils';
import { AppLanguage, Product, Purchase, Shop, Supplier } from '../../types';
import { PrintPortal } from '../PrintPortal';
import { CustomDocumentInvoice } from './CustomDocumentInvoice';
import { StandardPrintSheet } from './StandardPrintSheet';

interface GoodsReceiptDetailViewProps {
  doc: Purchase;
  sourceDoc?: Purchase;
  shop: Shop;
  products: Product[];
  supplier?: Supplier;
  isOpen: boolean;
  defaultLocation: string;
  initialLang: AppLanguage;
  canReceive?: boolean;
  onReceiveNow?: (doc: Purchase) => void;
  onClose: () => void;
}

const StarDisplay: React.FC<{ rating: number; size?: 'sm' | 'md' }> = ({
  rating,
  size = 'sm',
}) => {
  const cls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <span className="inline-flex items-center gap-0.5 align-middle" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${cls} ${
            star <= rating
              ? 'fill-amber-400 text-amber-500'
              : 'fill-transparent text-amber-400/70'
          }`}
        />
      ))}
    </span>
  );
};

export const GoodsReceiptDetailView: React.FC<GoodsReceiptDetailViewProps> = ({
  doc,
  sourceDoc,
  shop,
  products,
  supplier,
  isOpen,
  defaultLocation,
  initialLang,
  canReceive = false,
  onReceiveNow,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'sheet' | 'detail' | 'invoice'>('sheet');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const rawGrNo = doc.type === 'GRN' ? doc.referenceNo : doc.linkedGrnRefs?.[0] || '';
  const grDetailNo = rawGrNo ? formatGrDetailNo(rawGrNo) : 'Pending';
  const rawPoNo = doc.linkedPoRef || sourceDoc?.referenceNo || doc.referenceNo;
  const displayPoNo = formatPoDisplayNo(rawPoNo, 'info');
  const displaySupplierNo = formatSupplierCode(supplier?.id || doc.supplierId);
  const receiptDate =
    doc.type === 'GRN'
      ? doc.date
      : doc.status === 'received'
        ? doc.updatedAt || doc.date
        : doc.date;
  const locationName = doc.warehouseTo || defaultLocation || 'Main Store';
  const departmentName = doc.department || 'Operation';
  const statusLabel = isOpen ? 'Open' : 'Closed';
  const supplierSecondary =
    supplier?.company && supplier.company.trim() !== (doc.supplierName || '').trim()
      ? supplier.company.trim()
      : '';

  const rows = useMemo(
    () =>
      (doc.items || []).map((item, idx) => {
        const prod = products.find((p) => p.id === item.productId);
        const itemReceiptId = deriveGrItemReceiptId(rawGrNo || doc.id, idx);
        const itemNo =
          item.productNumber || prod?.productNumber || item.productCode || prod?.code || '—';
        const itemName = item.productName || prod?.nameEn || 'Item';
        const itemNameOtherLang = prod?.nameBn || '—';
        const brandName = prod?.brand?.trim() ? prod.brand.trim() : 'N/A';
        const packingSize = item.unit || prod?.baseUnit || 'pcs';
        const uom = formatGrnUomLabel(item.unit || prod?.baseUnit);
        const qtyReceived =
          doc.type === 'GRN' ? (item.receivedQty ?? item.qty ?? 0) : (item.receivedQty ?? 0);
        const expiryDate = formatGrnDateTime(item.expiryDate);
        const supplierLotNo = item.supplierLotNo || '';
        const manufactureDate = item.manufactureDate ? formatGrnDateTime(item.manufactureDate) : '';
        const qcStatus = getGrnQcStatusLabel(item);
        const productRating = item.productRating ?? 0;

        return {
          idx: idx + 1,
          itemReceiptId,
          itemNo,
          itemName,
          itemNameOtherLang,
          brandName,
          packingSize,
          uom,
          qtyReceived,
          expiryDate,
          supplierLotNo,
          manufactureDate,
          qcStatus,
          productRating,
        };
      }),
    [doc.id, doc.items, doc.type, products, rawGrNo]
  );

  const handleExportExcel = () => {
    exportRowsToExcel(
      rows.map((r) => ({
        '#': r.idx,
        'Item Receipt Id': r.itemReceiptId,
        'Item No': r.itemNo,
        'Item Name': r.itemName,
        'Item Name (Other Lang.)': r.itemNameOtherLang,
        'Brand Name': r.brandName,
        'Packing Size': r.packingSize,
        UOM: r.uom,
        'Qty Received': r.qtyReceived,
        'Expiry Date': r.expiryDate,
        'Supplier Lot No': r.supplierLotNo,
        'Manufacture Date': r.manufactureDate,
        'QC Status': r.qcStatus,
        'Product Rating': r.productRating,
      })),
      'GRN Detail',
      `GRN-${grDetailNo}`
    );
  };

  if (viewMode === 'invoice') {
    return (
      <>
        <div className="fixed top-3 left-3 z-[60] no-print">
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 shadow-md hover:bg-slate-50"
          >
            ← GR Print Sheet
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

  if (viewMode === 'sheet') {
    const grSheetRows = (doc.items || []).map((item, idx) => {
      const prod = products.find((p) => p.id === item.productId);
      const itemNo =
        item.productNumber || prod?.productNumber || item.productCode || prod?.code || '—';
      const itemName = item.productName || prod?.nameEn || 'Item';
      const itemNameOtherLang = prod?.nameBn || '';
      const packingSize = prod ? getPackingSizeLabel(prod) : `${item.unit || 'unit'}`;
      const uom = formatGrnUomLabel(item.unit || prod?.baseUnit);
      const qtyOrd = item.orderedQty ?? item.qty ?? 0;
      const qtyRcvd =
        doc.type === 'GRN' ? (item.receivedQty ?? item.qty ?? 0) : (item.receivedQty ?? 0);
      const qcLabel = getGrnQcStatusLabel(item);
      return {
        idx: idx + 1,
        itemNo,
        itemName,
        itemNameOtherLang,
        packingSize,
        uom,
        qtyPrimary: qtyOrd,
        qtySecondary: qtyRcvd,
        remark: qcLabel === 'Quarantine' ? qcLabel : '',
      };
    });

    return (
      <PrintPortal>
        <div
          data-print-overlay="true"
          className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-5 bg-slate-900/50 backdrop-blur-xs overflow-y-auto overflow-x-hidden print:static print:overflow-visible print:p-0 print:bg-white print:block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="grn-sheet-title"
          onClick={onClose}
        >
          <StandardPrintSheet
            titleId="grn-sheet-title"
            title="Goods Receipt Note"
            docNoLabel="GR No"
            docNo={grDetailNo}
            date={formatDDMMYYYY(receiptDate)}
            departmentName={departmentName}
            locationName={locationName}
            status={statusLabel}
            subtitleMeta={
              displayPoNo || doc.supplierName
                ? [
                    displayPoNo ? `PO No: ${displayPoNo}` : '',
                    doc.supplierName ? `Supplier: ${doc.supplierName}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : undefined
            }
            qtyPrimaryLabel="Qty Ordered"
            qtySecondaryLabel="Qty Received"
            rows={grSheetRows}
            emptyMessage="No items recorded for this goods receipt."
            exportFileName={`GRN-${grDetailNo}`}
            onClose={onClose}
            toolbarLeft={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('sheet')}
                    className="px-2.5 py-1 rounded-md font-semibold bg-slate-900 text-white"
                  >
                    Print Sheet
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('detail')}
                    className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900"
                  >
                    QC Detail
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('invoice')}
                    className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900"
                  >
                    Formal Invoice
                  </button>
                </div>
                {canReceive && isOpen && doc.type !== 'GRN' && onReceiveNow && (
                  <button
                    type="button"
                    onClick={() => onReceiveNow(doc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>Receive Goods (GRN)</span>
                  </button>
                )}
              </div>
            }
          />
        </div>
      </PrintPortal>
    );
  }

  return (
    <PrintPortal>
    <div
      data-print-overlay="true"
      className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-5 bg-slate-900/50 backdrop-blur-xs overflow-y-auto overflow-x-hidden print:static print:overflow-visible print:p-0 print:bg-white print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grn-detail-title"
      onClick={onClose}
    >
      <div
        data-print-card="true"
        className="relative w-full max-w-[1380px] rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden print:overflow-visible print:border-0 print:shadow-none print:rounded-none my-auto print:my-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle no-print switcher toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-50 border-b border-slate-200 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('sheet')}
                className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900"
              >
                Print Sheet
              </button>
              <button
                type="button"
                onClick={() => setViewMode('detail')}
                className="px-2.5 py-1 rounded-md font-semibold bg-slate-900 text-white"
              >
                QC Detail
              </button>
              <button
                type="button"
                onClick={() => setViewMode('invoice')}
                className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900"
              >
                Formal Invoice
              </button>
            </div>

            {canReceive && isOpen && doc.type !== 'GRN' && onReceiveNow && (
              <button
                type="button"
                onClick={() => onReceiveNow(doc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>Receive Goods (GRN)</span>
              </button>
            )}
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
              aria-label="Close GRN detail"
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Exact Vairsa Goods Receipt Note (GRN) Detail Sheet */}
        <div data-print-sheet="grn-detail" className="p-5 sm:p-7 space-y-5 bg-white">
          <div className="space-y-2.5">
            <h2
              id="grn-detail-title"
              className="text-2xl font-display font-bold text-[#1C2536] underline underline-offset-4 decoration-slate-700/80 tracking-tight"
            >
              Goods Receipt Note (GRN) Detail
            </h2>
            <div className="text-sm font-semibold text-slate-900 font-mono-num">
              GR NO: {grDetailNo}
            </div>
          </div>

          {/* 4-row alternating striped 2-pair metadata table */}
          <div className="border-y border-slate-200 overflow-x-auto print:overflow-visible">
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="bg-[#EEF1F5] border-b border-slate-200">
                  <th className="w-[14%] px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    PO No
                  </th>
                  <td className="w-[34%] px-3 py-2 font-mono-num font-bold text-slate-900 whitespace-nowrap">
                    {displayPoNo}
                  </td>
                  <th className="w-[14%] px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    Supplier No
                  </th>
                  <td className="w-[38%] px-3 py-2 font-mono-num font-bold text-slate-900 whitespace-nowrap">
                    {displaySupplierNo}
                  </td>
                </tr>
                <tr className="bg-white border-b border-slate-200">
                  <th className="px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    Receipt Date
                  </th>
                  <td className="px-3 py-2 font-mono-num text-slate-800 whitespace-nowrap">
                    {formatDDMMYYYY(receiptDate)}
                  </td>
                  <th className="px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    Supplier Name
                  </th>
                  <td className="px-3 py-2 text-slate-900">
                    <div className="font-medium leading-snug">
                      {doc.supplierName || 'Assigned Supplier'}
                    </div>
                    {supplierSecondary && (
                      <div className="text-[11px] text-slate-600 leading-snug">
                        {supplierSecondary}
                      </div>
                    )}
                  </td>
                </tr>
                <tr className="bg-[#EEF1F5] border-b border-slate-200">
                  <th className="px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    Department Name
                  </th>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                    {departmentName}
                  </td>
                  <th className="px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    Location Name
                  </th>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                    {locationName}
                  </td>
                </tr>
                <tr className="bg-white">
                  <th className="px-3 py-2 text-left font-bold text-slate-900 whitespace-nowrap">
                    Status
                  </th>
                  <td className="px-3 py-2 text-slate-800 font-medium whitespace-nowrap">
                    {statusLabel}
                  </td>
                  <th className="px-3 py-2 text-left" aria-hidden="true" />
                  <td className="px-3 py-2" aria-hidden="true" />
                </tr>
              </tbody>
            </table>
          </div>

          {/* Supplier Service Rating row */}
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-semibold text-slate-800">Supplier Service Rating</span>
            <StarDisplay rating={doc.supplierServiceRating ?? 0} size="md" />
          </div>

          {/* 14-Column GRN Detail Items Table */}
          <div className="overflow-x-auto print:overflow-visible border border-slate-200">
            <table className="w-full text-[11px] border-collapse">
              <thead className="bg-[#F5F6F8] border-b border-slate-200 text-slate-900">
                <tr>
                  <th className="px-2 py-2.5 font-bold text-center w-8">#</th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    Item Receipt Id
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    Item No
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight min-w-[110px]">
                    Item Name
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight min-w-[100px]">
                    Item Name (Other Lang.)
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    Brand Name
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight min-w-[82px]">
                    Packing Size
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    UOM
                  </th>
                  <th className="px-2 py-2.5 font-bold text-center leading-tight">
                    Qty Received
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight min-w-[92px]">
                    Expiry Date
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    Supplier Lot No
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    Manufacture Date
                  </th>
                  <th className="px-2 py-2.5 font-bold text-left leading-tight">
                    QC Status
                  </th>
                  <th className="px-2 py-2.5 font-bold text-center leading-tight whitespace-nowrap">
                    Product Rating
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-8 text-center text-slate-500">
                      No items recorded for this goods receipt.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={`${row.itemReceiptId}-${row.idx}`}
                      className="odd:bg-white even:bg-[#F7F8FA] hover:bg-sky-50/40"
                    >
                      <td className="px-2 py-2.5 text-center font-mono-num text-slate-600">
                        {row.idx}
                      </td>
                      <td className="px-2 py-2.5 font-mono-num text-slate-700 whitespace-nowrap">
                        {row.itemReceiptId}
                      </td>
                      <td className="px-2 py-2.5 font-mono-num text-slate-700 whitespace-nowrap">
                        {row.itemNo}
                      </td>
                      <td className="px-2 py-2.5 font-medium text-slate-900">
                        {row.itemName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-700">
                        {row.itemNameOtherLang}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600 whitespace-nowrap">
                        {row.brandName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-700">
                        {row.packingSize}
                      </td>
                      <td className="px-2 py-2.5 text-slate-700 whitespace-nowrap">
                        {row.uom}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono-num font-semibold text-slate-900">
                        {row.qtyReceived}
                      </td>
                      <td className="px-2 py-2.5 font-mono-num text-slate-700 leading-snug">
                        {row.expiryDate || ''}
                      </td>
                      <td className="px-2 py-2.5 font-mono text-slate-700">
                        {row.supplierLotNo}
                      </td>
                      <td className="px-2 py-2.5 font-mono-num text-slate-700 leading-snug">
                        {row.manufactureDate}
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <span
                          className={
                            row.qcStatus === 'Quarantine'
                              ? 'font-semibold text-amber-700'
                              : 'text-slate-700'
                          }
                        >
                          {row.qcStatus}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-center whitespace-nowrap">
                        <StarDisplay rating={row.productRating} size="sm" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Exact bottom-left PRINT + EXIT buttons matching reference */}
          <div className="flex items-center gap-2 pt-1 no-print">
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
