import React from 'react';
import { Download, Printer, X } from 'lucide-react';
import { exportRowsToExcel } from '../../lib/exportUtils';
import { triggerPrint } from '../../lib/printUtils';

export interface StandardPrintItemRow {
  idx: number;
  itemNo: string;
  itemName: string;
  itemNameOtherLang: string;
  packingSize: string;
  uom: string;
  qtyPrimary: number | string;
  qtySecondary: number | string;
  remark: string;
}

export interface StandardPrintTrackingRow {
  idx: number;
  dateTime: string;
  action: string;
  userName: string;
}

export interface StandardPrintSheetProps {
  title: string;
  docNoLabel: string;
  docNo: string;
  date: string;
  departmentName: string;
  locationName: string;
  status: string;
  subtitleMeta?: string;
  qtyPrimaryLabel: string;
  qtySecondaryLabel: string;
  rows: StandardPrintItemRow[];
  trackingRows?: StandardPrintTrackingRow[];
  emptyMessage?: string;
  exportFileName?: string;
  /** Optional custom toolbar rendered above the sheet (hidden during print). */
  toolbarLeft?: React.ReactNode;
  toolbarRightExtra?: React.ReactNode;
  onClose?: () => void;
  showBottomActions?: boolean;
  /** When true, wraps only the pure white printable sheet without outer modal chrome (used inside parent modals). */
  embedded?: boolean;
  titleId?: string;
}

/**
 * Unified A4 Portrait document sheet matching the exact minimalist horizontal-rule
 * layout across Purchase Requisition (PRN), Purchase Order (PO), Goods Receipt (GR),
 * Transfer Out, and Transfer In.
 */
export const StandardPrintSheet: React.FC<StandardPrintSheetProps> = ({
  title,
  docNoLabel,
  docNo,
  date,
  departmentName,
  locationName,
  status,
  subtitleMeta,
  qtyPrimaryLabel,
  qtySecondaryLabel,
  rows,
  trackingRows,
  emptyMessage = 'No items found on this document.',
  exportFileName,
  toolbarLeft,
  toolbarRightExtra,
  onClose,
  showBottomActions = true,
  embedded = false,
  titleId,
}) => {
  const handleExportExcel = () => {
    exportRowsToExcel(
      rows.map((r) => ({
        '#': r.idx,
        'Item No': r.itemNo,
        'Item Name': r.itemName,
        'Item Name (Other Lang.)': r.itemNameOtherLang,
        'Packing Size': r.packingSize,
        UOM: r.uom,
        [qtyPrimaryLabel]: r.qtyPrimary,
        [qtySecondaryLabel]: r.qtySecondary,
        Remark: r.remark,
      })),
      title.slice(0, 31),
      (exportFileName || docNo || 'document').replace(/[^a-zA-Z0-9_-]+/g, '-')
    );
  };

  const sheetContent = (
    <div
      data-print-sheet="standard-doc"
      className="bg-white text-[#111827] w-full max-w-[900px] mx-auto px-6 py-7 sm:px-10 sm:py-9 print:max-w-none print:mx-0 print:px-0 print:py-0 space-y-5"
    >
      {/* Clean bold top-left document title */}
      <div className="space-y-1">
        <h2
          id={titleId}
          className="text-[24px] sm:text-[26px] print:text-[20px] font-bold text-[#111827] tracking-tight leading-tight"
        >
          {title}
        </h2>
        {subtitleMeta && (
          <div className="text-[11px] text-[#4b5563] leading-snug">{subtitleMeta}</div>
        )}
      </div>

      {/* Exact 5-column horizontal metadata strip with thin horizontal rules */}
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[600px] print:min-w-0 border-collapse text-[11.5px] print:text-[10px]">
          <thead>
            <tr className="border-b border-[#111827] text-[#111827]">
              <th className="py-1.5 pr-3 text-left font-bold whitespace-nowrap w-[18%]">
                {docNoLabel}
              </th>
              <th className="py-1.5 px-3 text-left font-bold whitespace-nowrap w-[14%]">
                Date
              </th>
              <th className="py-1.5 px-3 text-left font-bold w-[22%]">
                Department Name
              </th>
              <th className="py-1.5 px-3 text-left font-bold w-[30%]">
                Location Name
              </th>
              <th className="py-1.5 pl-3 text-left font-bold whitespace-nowrap w-[16%]">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[#94a3b8]">
              <td className="py-2 pr-3 font-bold font-mono-num text-[#111827] whitespace-nowrap align-top">
                {docNo}
              </td>
              <td className="py-2 px-3 font-mono-num text-[#1f2937] whitespace-nowrap align-top">
                {date}
              </td>
              <td className="py-2 px-3 text-[#1f2937] align-top">
                {departmentName || 'Operation'}
              </td>
              <td className="py-2 px-3 text-[#1f2937] align-top">
                {locationName || 'Main Store'}
              </td>
              <td className="py-2 pl-3 font-semibold text-[#111827] whitespace-nowrap align-top">
                {status}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Exact 9-column horizontal-ruled items table (no vertical grid lines, pure white rows) */}
      <div className="overflow-x-auto print:overflow-visible pt-1">
        <table className="w-full min-w-[680px] print:min-w-0 border-collapse text-[11px] print:text-[9.5px] leading-snug">
          <thead className="print:table-header-group">
            <tr className="border-b border-[#111827] text-[#111827]">
              <th className="py-2 pr-2 text-left font-bold align-bottom w-[4%]">#</th>
              <th className="py-2 px-2 text-left font-bold align-bottom whitespace-nowrap w-[11%]">
                Item No
              </th>
              <th className="py-2 px-2 text-left font-bold align-bottom w-[21%]">
                Item Name
              </th>
              <th className="py-2 px-2 text-left font-bold align-bottom w-[18%]">
                Item Name (Other Lang.)
              </th>
              <th className="py-2 px-2 text-left font-bold align-bottom w-[11%]">
                Packing Size
              </th>
              <th className="py-2 px-2 text-left font-bold align-bottom whitespace-nowrap w-[7%]">
                UOM
              </th>
              <th className="py-2 px-2 text-right font-bold align-bottom whitespace-nowrap w-[10%]">
                {qtyPrimaryLabel}
              </th>
              <th className="py-2 px-2 text-right font-bold align-bottom whitespace-nowrap w-[9%]">
                {qtySecondaryLabel}
              </th>
              <th className="py-2 pl-2 text-left font-bold align-bottom w-[9%]">
                Remark
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="border-b border-[#e5e7eb]">
                <td colSpan={9} className="py-8 text-center text-[#6b7280]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={`${row.itemNo}-${row.idx}`}
                  className="border-b border-[#e5e7eb] break-inside-avoid print:break-inside-avoid"
                >
                  <td className="py-2 pr-2 font-mono-num text-[#374151] align-top">
                    {row.idx}
                  </td>
                  <td className="py-2 px-2 font-mono-num text-[#1f2937] whitespace-nowrap align-top">
                    {row.itemNo}
                  </td>
                  <td className="py-2 px-2 text-[#111827] font-medium align-top break-words">
                    {row.itemName}
                  </td>
                  <td
                    dir="auto"
                    className="py-2 px-2 text-[#374151] align-top break-words"
                  >
                    {row.itemNameOtherLang || ''}
                  </td>
                  <td className="py-2 px-2 text-[#374151] align-top whitespace-nowrap">
                    {row.packingSize}
                  </td>
                  <td className="py-2 px-2 text-[#374151] align-top whitespace-nowrap">
                    {row.uom}
                  </td>
                  <td className="py-2 px-2 text-right font-mono-num text-[#111827] align-top whitespace-nowrap">
                    {row.qtyPrimary}
                  </td>
                  <td className="py-2 px-2 text-right font-mono-num text-[#111827] align-top whitespace-nowrap">
                    {row.qtySecondary}
                  </td>
                  <td className="py-2 pl-2 text-[#4b5563] align-top break-words">
                    {row.remark || ''}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Optional compact Approval / Activity Tracking section */}
      {trackingRows && trackingRows.length > 0 && (
        <div className="space-y-2 pt-3 break-inside-avoid print:break-inside-avoid">
          <h3 className="text-[14px] print:text-[12px] font-bold text-[#111827] tracking-tight">
            Approval Tracking
          </h3>
          <div className="overflow-x-auto print:overflow-visible max-w-[700px] print:max-w-none">
            <table className="w-full border-collapse text-[11px] print:text-[9.5px]">
              <thead>
                <tr className="border-b border-[#111827] text-[#111827]">
                  <th className="py-1.5 pr-3 text-left font-bold w-10">#</th>
                  <th className="py-1.5 px-3 text-left font-bold whitespace-nowrap">
                    Action Date/Time
                  </th>
                  <th className="py-1.5 px-3 text-left font-bold">Action</th>
                  <th className="py-1.5 pl-3 text-left font-bold whitespace-nowrap">
                    User Name
                  </th>
                </tr>
              </thead>
              <tbody>
                {trackingRows.map((tr) => (
                  <tr
                    key={`${tr.action}-${tr.idx}`}
                    className="border-b border-[#e5e7eb]"
                  >
                    <td className="py-1.5 pr-3 font-mono-num text-[#374151]">{tr.idx}</td>
                    <td className="py-1.5 px-3 font-mono-num text-[#1f2937] whitespace-nowrap">
                      {tr.dateTime}
                    </td>
                    <td className="py-1.5 px-3 text-[#1f2937]">{tr.action}</td>
                    <td className="py-1.5 pl-3 text-[#1f2937]">{tr.userName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bottom-left PRINT & EXIT buttons (hidden on print) */}
      {showBottomActions && (
        <div className="flex flex-wrap items-center gap-2 pt-3 no-print">
          <button
            type="button"
            onClick={() => triggerPrint({ mode: 'portrait' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#1D6FA5] hover:bg-[#165A86] text-white text-xs font-bold tracking-wide uppercase transition-colors shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PRINT</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#8E2430] hover:bg-[#731C26] text-white text-xs font-bold tracking-wide uppercase transition-colors shadow-xs"
            >
              <X className="w-3.5 h-3.5" />
              <span>EXIT</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return sheetContent;
  }

  return (
    <div
      data-print-card="true"
      className="relative w-full max-w-[960px] rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden print:overflow-visible print:border-0 print:shadow-none print:rounded-none print:max-w-none my-auto print:my-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top toolbar (hidden on print) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-50 border-b border-slate-200 no-print">
        <div className="flex flex-wrap items-center gap-2">{toolbarLeft}</div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbarRightExtra}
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
            onClick={() => triggerPrint({ mode: 'portrait' })}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1D6FA5] hover:bg-[#165A86] text-white text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {sheetContent}
    </div>
  );
};
