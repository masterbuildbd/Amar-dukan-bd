import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Info, ListChecks, Star } from 'lucide-react';
import { formatDDMMYYYY } from '../../lib/erpViews';
import {
  formatPoDisplayNo,
  formatSupplierCode,
  GrnLineDraft,
} from '../../lib/grWorkflow';
import { formatBDT } from '../../lib/i18n';
import { AppLanguage, PaymentMethod, Purchase, Supplier } from '../../types';

const StarRating: React.FC<{
  value: number;
  onChange: (next: number) => void;
  size?: 'sm' | 'md';
  labelPrefix?: string;
}> = ({ value, onChange, size = 'sm', labelPrefix = 'Rate' }) => {
  const cls = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(value === star ? 0 : star)}
          className="p-0.5 hover:scale-110 transition-transform focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded"
          aria-label={`${labelPrefix} ${star} star${star > 1 ? 's' : ''}`}
        >
          <Star
            className={`${cls} ${
              star <= value
                ? 'fill-amber-400 text-amber-500'
                : 'text-amber-500/80 fill-transparent'
            }`}
          />
        </button>
      ))}
    </div>
  );
};

export interface GoodsReceiptNoteFormProps {
  sourceDoc: Purchase;
  supplier?: Supplier;
  lines: GrnLineDraft[];
  supplierServiceRating: number;
  warehouseTo: string;
  challanNo: string;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  grNote: string;
  busy: boolean;
  errorNotice: string;
  language: AppLanguage;
  onChangeLines: React.Dispatch<React.SetStateAction<GrnLineDraft[]>>;
  onChangeSupplierRating: (rating: number) => void;
  onChangeWarehouseTo: (loc: string) => void;
  onChangeChallanNo: (val: string) => void;
  onChangePaidAmount: (val: number) => void;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  onChangeGrNote: (note: string) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const GoodsReceiptNoteForm: React.FC<GoodsReceiptNoteFormProps> = ({
  sourceDoc,
  supplier,
  lines,
  supplierServiceRating,
  warehouseTo,
  challanNo,
  paidAmount,
  paymentMethod,
  grNote,
  busy,
  errorNotice,
  language,
  onChangeLines,
  onChangeSupplierRating,
  onChangeWarehouseTo,
  onChangeChallanNo,
  onChangePaidAmount,
  onChangePaymentMethod,
  onChangeGrNote,
  onBack,
  onSubmit,
}) => {
  const [showExtraDetails, setShowExtraDetails] = useState(false);

  const displayPoNo = formatPoDisplayNo(sourceDoc.linkedPoRef || sourceDoc.referenceNo, 'info');
  const displaySupCode = formatSupplierCode(supplier?.id || sourceDoc.supplierId);

  const netTotal = useMemo(
    () => lines.reduce((acc, l) => acc + Math.max(0, l.qtyReceived) * l.unitPrice, 0),
    [lines]
  );

  const handleFillAllRemaining = () => {
    onChangeLines((prev) =>
      prev.map((row) => ({
        ...row,
        qtyReceived: row.remainingQty,
        qtyReceivedText: String(row.remainingQty),
      }))
    );
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5 bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'ফিরুন' : 'Back'}</span>
          </button>
          <h1 className="text-2xl font-display font-bold text-slate-900 tracking-tight">
            New Goods Receipt Note
          </h1>
        </div>

        <button
          type="button"
          onClick={handleFillAllRemaining}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors whitespace-nowrap"
        >
          {language === 'bn' ? 'সব বাকি পরিমাণ বসান' : 'Fill All Remaining'}
        </button>
      </div>

      {errorNotice && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs font-medium text-rose-900"
        >
          {errorNotice}
        </div>
      )}

      {/* PO Information exact 2-pair bordered table matching Screenshot 3 */}
      <div className="space-y-2 max-w-3xl">
        <h2 className="text-sm font-semibold text-slate-900">PO Information</h2>
        <div className="border border-slate-300 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <tbody className="divide-y divide-slate-300">
                <tr>
                  <th className="w-36 px-3.5 py-2 text-left bg-[#F1F3F6] font-semibold text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    PO No
                  </th>
                  <td className="w-48 px-3.5 py-2 font-mono-num font-bold text-slate-900 border-r border-slate-300 whitespace-nowrap">
                    {displayPoNo}
                  </td>
                  <th className="w-36 px-3.5 py-2 text-left bg-[#F1F3F6] font-semibold text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    Supplier No
                  </th>
                  <td className="px-3.5 py-2 font-mono-num font-bold text-slate-900 whitespace-nowrap">
                    {displaySupCode}
                  </td>
                </tr>
                <tr>
                  <th className="px-3.5 py-2 text-left bg-[#F1F3F6] font-semibold text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    Date
                  </th>
                  <td className="px-3.5 py-2 font-mono-num text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    {formatDDMMYYYY(sourceDoc.date)}
                  </td>
                  <th className="px-3.5 py-2 text-left bg-[#F1F3F6] font-semibold text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    Supplier Name
                  </th>
                  <td className="px-3.5 py-2 font-medium text-slate-900">
                    {sourceDoc.supplierName || 'Assigned Supplier'}
                    {supplier?.company && supplier.company !== sourceDoc.supplierName && (
                      <div className="text-[11px] font-normal text-slate-600">{supplier.company}</div>
                    )}
                  </td>
                </tr>
                <tr>
                  <th className="px-3.5 py-2 text-left bg-[#F1F3F6] font-semibold text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    Department Name
                  </th>
                  <td className="px-3.5 py-2 text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    {sourceDoc.department || 'Operation'}
                  </td>
                  <th className="px-3.5 py-2 text-left bg-[#F1F3F6] font-semibold text-slate-800 border-r border-slate-300 whitespace-nowrap">
                    Location Name
                  </th>
                  <td className="px-2 py-1">
                    <input
                      type="text"
                      value={warehouseTo}
                      onChange={(e) => onChangeWarehouseTo(e.target.value)}
                      aria-label="Location Name"
                      required
                      className="w-full max-w-xs px-1.5 py-1 text-xs text-slate-900 border border-transparent hover:border-slate-300 focus:border-[#4B9A8C] rounded bg-transparent focus:bg-white focus:outline-none"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Supplier Service Rating + sky-blue info banner matching Screenshot 3 */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-900">Supplier Service Rating</span>
          <StarRating
            value={supplierServiceRating}
            onChange={onChangeSupplierRating}
            size="md"
            labelPrefix="Supplier service"
          />
          {supplierServiceRating > 0 && (
            <span className="text-xs font-mono-num text-slate-600">
              ({supplierServiceRating}/5)
            </span>
          )}
        </div>
        <div className="w-full max-w-4xl flex items-center gap-2.5 px-4 py-2.5 rounded-sm bg-[#EAF4FF] border border-[#CFE4FC] text-xs text-[#1E4E79]">
          <Info className="w-4 h-4 text-[#2B82C9] shrink-0" />
          <span>Note: Zero point means no evaluation!</span>
        </div>
      </div>

      {/* 15-Column Spreadsheet Receiving Table with exact full headers matching Screenshots 3 & 4 */}
      <div className="border border-slate-300 overflow-hidden rounded-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#F4F5F7] border-b border-slate-300 text-slate-800">
              <tr>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 w-10">
                  #
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Item No
                </th>
                <th className="px-3 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap min-w-[120px]">
                  Item Name
                </th>
                <th className="px-3 py-2.5 font-semibold text-center border-r border-slate-300 min-w-[110px]">
                  Item Name (Other Lang.)
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Brand Name
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Packing Size
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  UOM
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Qty Ordered
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Remaining
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Qty Received
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Expiry Date
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Supplier Lot No
                </th>
                <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Manufacture Date
                </th>
                <th className="px-3 py-2.5 font-semibold text-center border-r border-slate-300 whitespace-nowrap">
                  Quarantine
                </th>
                <th className="px-3 py-2.5 font-semibold text-center whitespace-nowrap">
                  Product Rating
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300/80">
              {lines.map((line, idx) => (
                <tr
                  key={`${line.productId}-${idx}`}
                  className="odd:bg-white even:bg-[#F7F8FA] hover:bg-sky-50/40"
                >
                  <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-600 border-r border-slate-300/80">
                    {idx + 1}
                  </td>
                  <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-700 border-r border-slate-300/80 whitespace-nowrap">
                    {line.itemNo}
                  </td>
                  <td className="px-3 py-2.5 text-center font-medium text-slate-900 border-r border-slate-300/80 whitespace-nowrap">
                    {line.itemName}
                  </td>
                  <td className="px-3 py-2.5 text-center text-slate-700 border-r border-slate-300/80 whitespace-nowrap">
                    {line.itemNameOtherLang}
                  </td>
                  <td className="px-2.5 py-2.5 text-center text-slate-600 border-r border-slate-300/80 whitespace-nowrap">
                    {line.brandName}
                  </td>
                  <td className="px-2.5 py-2.5 text-center text-slate-700 border-r border-slate-300/80 whitespace-nowrap">
                    {line.packingSize}
                  </td>
                  <td className="px-2.5 py-2.5 text-center font-mono text-slate-800 border-r border-slate-300/80 whitespace-nowrap">
                    {line.uom}
                  </td>
                  <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-900 border-r border-slate-300/80">
                    {line.orderedQty}
                  </td>
                  <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-900 border-r border-slate-300/80">
                    {line.remainingQty}
                  </td>
                  <td className="px-2 py-2 border-r border-slate-300/80">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.qtyReceivedText}
                      aria-label={`Qty received for ${line.itemName}`}
                      placeholder="0"
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
                          const parsed = raw === '' || raw === '.' ? 0 : Number(raw);
                          onChangeLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    qtyReceivedText: raw,
                                    qtyReceived: Number.isFinite(parsed) ? parsed : 0,
                                  }
                                : row
                            )
                          );
                        }
                      }}
                      className="w-16 px-2 py-1.5 text-left text-xs border border-slate-400/80 rounded-sm font-mono-num bg-white focus:border-[#4B9A8C] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-2 border-r border-slate-300/80">
                    <input
                      type="date"
                      value={line.expiryDate}
                      required={line.qtyReceived > 0}
                      aria-label={`Expiry date for ${line.itemName}`}
                      onChange={(e) =>
                        onChangeLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, expiryDate: e.target.value } : row
                          )
                        )
                      }
                      className={`w-[132px] px-2 py-1.5 text-xs border rounded-sm font-mono-num bg-white focus:outline-none focus:border-[#4B9A8C] ${
                        line.qtyReceived > 0 && !line.expiryDate
                          ? 'border-rose-400 bg-rose-50/50'
                          : 'border-slate-400/80'
                      }`}
                    />
                  </td>
                  <td className="px-2 py-2 border-r border-slate-300/80">
                    <input
                      type="text"
                      value={line.supplierLotNo}
                      aria-label={`Supplier lot number for ${line.itemName}`}
                      onChange={(e) =>
                        onChangeLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, supplierLotNo: e.target.value } : row
                          )
                        )
                      }
                      className="w-24 px-2 py-1.5 text-xs border border-slate-400/80 rounded-sm font-mono bg-white focus:outline-none focus:border-[#4B9A8C]"
                    />
                  </td>
                  <td className="px-2 py-2 border-r border-slate-300/80">
                    <input
                      type="date"
                      value={line.manufactureDate}
                      aria-label={`Manufacture date for ${line.itemName}`}
                      onChange={(e) =>
                        onChangeLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, manufactureDate: e.target.value } : row
                          )
                        )
                      }
                      className="w-[132px] px-2 py-1.5 text-xs border border-slate-400/80 rounded-sm font-mono-num bg-white focus:outline-none focus:border-[#4B9A8C]"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-center border-r border-slate-300/80">
                    <input
                      type="checkbox"
                      checked={line.quarantine}
                      aria-label={`Quarantine ${line.itemName}`}
                      onChange={(e) =>
                        onChangeLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, quarantine: e.target.checked } : row
                          )
                        )
                      }
                      className="w-4 h-4 rounded-sm border-slate-400 text-amber-600 cursor-pointer accent-amber-600"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <StarRating
                      value={line.productRating}
                      labelPrefix={`Product ${line.itemName}`}
                      onChange={(rating) =>
                        onChangeLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, productRating: rating } : row
                          )
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Action Bar matching Screenshot 4: clean emerald-teal SAVE button pinned left */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-7 py-2.5 text-xs font-bold tracking-wide uppercase rounded-sm bg-[#4B9A8C] hover:bg-[#3E8477] disabled:opacity-60 text-white transition-colors shadow-xs"
            >
              <ListChecks className="w-4 h-4" />
              <span>{busy ? 'SAVING...' : 'SAVE'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowExtraDetails((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-sm border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            >
              <span>{language === 'bn' ? 'চালান / পেমেন্ট নোট' : 'Challan & Payment Details'}</span>
              {showExtraDetails ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="text-xs font-semibold text-slate-700 font-mono-num">
            {language === 'bn' ? 'মোট রিসিভ মূল্য:' : 'Receipt Total:'}{' '}
            <span className="text-slate-900 text-sm">{formatBDT(netTotal, language)}</span>
          </div>
        </div>

        {showExtraDetails && (
          <div className="bg-slate-50 border border-slate-300 rounded-sm p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supplier Challan No.
              </label>
              <input
                type="text"
                value={challanNo}
                onChange={(e) => onChangeChallanNo(e.target.value)}
                placeholder="e.g., CH-2026-01"
                className="erp-input font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Paid Now (৳)</label>
              <input
                type="number"
                min={0}
                value={paidAmount}
                onChange={(e) => onChangePaidAmount(Number(e.target.value))}
                className="erp-input font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => onChangePaymentMethod(e.target.value as PaymentMethod)}
                className="erp-select"
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={grNote}
                onChange={(e) => onChangeGrNote(e.target.value)}
                placeholder="Inspection remarks..."
                className="erp-input"
              />
            </div>
          </div>
        )}
      </div>
    </form>
  );
};
