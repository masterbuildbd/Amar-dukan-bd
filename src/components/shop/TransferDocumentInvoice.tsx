import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Printer,
  Share2,
  X,
  XCircle,
} from 'lucide-react';
import { formatDDMMYYYY, getPackingSizeLabel } from '../../lib/erpViews';
import { exportRowsToExcel } from '../../lib/exportUtils';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { encryptInvoiceQrPayload } from '../../lib/invoiceCrypto';
import { amountToInvoiceWords } from '../../lib/invoiceFormatting';
import { triggerPrint } from '../../lib/printUtils';
import { LocationTransfer, Product, Shop } from '../../types';
import { PrintPortal } from '../PrintPortal';
import { InvoiceQrBlock } from './InvoiceQrBlock';

export type TransferInvoiceCopy = 'sender' | 'receiver';

export interface TransferDocumentInvoiceProps {
  transfer: LocationTransfer;
  shop: Shop;
  products?: Product[];
  initialCopy?: TransferInvoiceCopy;
  initialLang: 'en' | 'bn';
  onClose: () => void;
}

export const TransferDocumentInvoice: React.FC<TransferDocumentInvoiceProps> = ({
  transfer,
  shop,
  products = [],
  initialCopy = 'sender',
  initialLang,
  onClose,
}) => {
  const [copyMode, setCopyMode] = useState<TransferInvoiceCopy>(initialCopy);
  const [viewFormat, setViewFormat] = useState<'preview' | 'invoice'>('preview');
  const [lang, setLang] = useState<'en' | 'bn'>(initialLang);
  const [template, setTemplate] = useState<'modern' | 'classic' | 'thermal'>(
    shop.invoiceTemplate === 'thermal' ? 'thermal' : shop.invoiceTemplate || 'modern'
  );
  const [showPricing, setShowPricing] = useState(true);
  const [showQr, setShowQr] = useState(true);

  const isSenderCopy = copyMode === 'sender';
  const invoiceNo = isSenderCopy ? transfer.senderInvoiceNo : transfer.receiverInvoiceNo;
  const isReceived = transfer.status === 'received' || transfer.status === 'partially_received';

  const heading = isSenderCopy
    ? lang === 'bn'
      ? 'ট্রান্সফার প্রেরক ইনভয়েস (ডিসপ্যাচ চালান)'
      : 'Sender Transfer Invoice (Dispatch Copy)'
    : lang === 'bn'
      ? 'ট্রান্সফার গ্রহণকারী ইনভয়েস (রিসিভ নোট)'
      : 'Receiver Transfer Invoice (Receipt Copy)';

  const statusMeta = (() => {
    switch (transfer.status) {
      case 'received':
        return {
          labelEn: 'RECEIVED IN FULL',
          labelBn: 'সম্পূর্ণ গৃহীত হয়েছে',
          cls: 'border-emerald-700 text-emerald-800 bg-emerald-50',
          icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        };
      case 'partially_received':
        return {
          labelEn: 'PARTIALLY RECEIVED',
          labelBn: 'আংশিক গৃহীত হয়েছে',
          cls: 'border-amber-600 text-amber-800 bg-amber-50',
          icon: <Clock className="w-3.5 h-3.5" />,
        };
      case 'cancelled':
        return {
          labelEn: 'CANCELLED / RETURNED',
          labelBn: 'বাতিল / ফেরতকৃত',
          cls: 'border-rose-600 text-rose-700 bg-rose-50',
          icon: <XCircle className="w-3.5 h-3.5" />,
        };
      default:
        return {
          labelEn: 'IN TRANSIT · NOT YET RECEIVED',
          labelBn: 'পথে আছে · এখনো গৃহীত হয়নি',
          cls: 'border-amber-600 text-amber-800 bg-amber-50',
          icon: <Clock className="w-3.5 h-3.5" />,
        };
    }
  })();

  const qrPayload = encryptInvoiceQrPayload({
    s: shop.shopCode,
    i: invoiceNo,
    d: isSenderCopy ? transfer.date : transfer.receivedDate || transfer.date,
    t: transfer.totalValue,
  });

  const handleExportExcel = () => {
    exportRowsToExcel(
      transfer.items.map((item, idx) => ({
        SL: idx + 1,
        InvoiceNo: invoiceNo,
        CopyType: isSenderCopy ? 'Sender Dispatch Invoice' : 'Receiver Receipt Invoice',
        TransferNo: transfer.transferNumber,
        FromLocation: transfer.fromLocation,
        ToLocation: transfer.toLocation,
        Status: transfer.status,
        SentBy: transfer.sentBy,
        ReceivedBy: transfer.receivedBy || 'Pending',
        ProductCode: item.productCode,
        ProductName: item.productNameEn,
        Unit: item.unit,
        SentQty: item.sentQty,
        ReceivedQty: item.receivedQty,
        PendingOrShortQty: Number(Math.max(0, item.sentQty - item.receivedQty).toFixed(4)),
        UnitCost: item.unitCost,
        TotalValue: item.totalValue,
      })),
      isSenderCopy ? 'SenderTransferInvoice' : 'ReceiverTransferInvoice',
      `${invoiceNo}-${todayISO()}`
    );
  };

  const shareSummary = encodeURIComponent(
    [
      `*${shop.name}* — ${heading}`,
      `Invoice: ${invoiceNo}`,
      `Transfer Ref: ${transfer.transferNumber}`,
      `Route: ${transfer.fromLocation} -> ${transfer.toLocation}`,
      `Status: ${statusMeta.labelEn}`,
      `Sent By: ${transfer.sentBy} (${formatBDDate(transfer.date, 'en')})`,
      transfer.receivedBy
        ? `Received By: ${transfer.receivedBy} (${formatBDDate(transfer.receivedDate || transfer.date, 'en')})`
        : 'Received By: Pending confirmation',
      `Items (${transfer.items.length}):`,
      ...transfer.items.map(
        (i) =>
          `- ${i.productNameEn}: Sent ${i.sentQty} ${i.unit}, Received ${i.receivedQty} ${i.unit}`
      ),
    ].join('\n')
  );

  const isThermal = template === 'thermal';
  const isClassic = template === 'classic';
  const shopInitial = (shop.name || 'D').trim().charAt(0).toUpperCase();
  const totalInWords = amountToInvoiceWords(transfer.totalValue, lang);

  const rawNoDigits = (isSenderCopy ? transfer.transferNumber : transfer.receiverInvoiceNo)
    .match(/\d+/g)
    ?.join('');
  const previewNo = rawNoDigits ? rawNoDigits.replace(/^0+/, '') || rawNoDigits : invoiceNo;
  const previewTitle = isSenderCopy
    ? `Transfer Outbound - No. ${previewNo} Preview`
    : `Transfer Inbound - No. ${previewNo} Preview`;
  const previewDate = formatDDMMYYYY(
    isSenderCopy ? transfer.date : transfer.receivedDate || transfer.date
  );
  const productById = new Map(products.map((p) => [p.id, p]));

  return (
    <PrintPortal>
    <div
      data-print-overlay="true"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center p-3 sm:p-5 overflow-y-auto print:static print:block print:overflow-visible print:bg-white print:p-0"
    >
      <div
        data-print-card="true"
        className={`rounded-xl shadow-2xl w-full my-4 sm:my-6 p-4 sm:p-6 space-y-4 print:bg-white print:shadow-none print:border-none print:rounded-none print:max-w-none print:my-0 print:p-0 ${
          viewFormat === 'preview'
            ? 'bg-[#f1f3f5] border border-slate-300 max-w-[1100px]'
            : `bg-white border border-slate-200 ${isThermal ? 'max-w-md' : 'max-w-[840px]'}`
        }`}
      >
        {/* Toolbar (hidden on print) */}
        <div className="space-y-3 pb-3 border-b border-slate-300/80 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="erp-segmented">
                <button
                  type="button"
                  onClick={() => setViewFormat('preview')}
                  className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
                    viewFormat === 'preview'
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => setViewFormat('invoice')}
                  className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
                    viewFormat === 'invoice'
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formal Invoice
                </button>
              </div>

              <div className="erp-segmented">
                <button
                  type="button"
                  onClick={() => setCopyMode('sender')}
                  className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
                    isSenderCopy
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'প্রেরক (Out)' : 'Outbound'}
                </button>
                <button
                  type="button"
                  onClick={() => setCopyMode('receiver')}
                  className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
                    !isSenderCopy
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'গ্রহণকারী (In)' : 'Inbound'}
                </button>
              </div>

              {viewFormat === 'invoice' && (
                <>
                  <div className="erp-segmented">
                    {(['modern', 'classic', 'thermal'] as const).map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => setTemplate(tpl)}
                        className={`px-2.5 py-1 text-xs rounded-md capitalize whitespace-nowrap transition-colors ${
                          template === tpl
                            ? 'bg-white text-slate-900 font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tpl === 'thermal' ? '80mm Thermal' : tpl}
                      </button>
                    ))}
                  </div>

                  <div className="erp-segmented">
                    <button
                      type="button"
                      onClick={() => setLang('en')}
                      className={`px-2.5 py-1 text-xs rounded-md whitespace-nowrap ${
                        lang === 'en' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setLang('bn')}
                      className={`px-2.5 py-1 text-xs rounded-md whitespace-nowrap ${
                        lang === 'bn' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      বাংলা
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewFormat === 'invoice' && (
                <>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-2">
                    <input
                      type="checkbox"
                      checked={showPricing}
                      onChange={(e) => setShowPricing(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>{lang === 'bn' ? 'মূল্য দেখান' : 'Show Value'}</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-2">
                    <input
                      type="checkbox"
                      checked={showQr}
                      onChange={(e) => setShowQr(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>QR</span>
                  </label>

                  <a
                    href={`https://wa.me/?text=${shareSummary}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </>
              )}

              <button type="button" onClick={handleExportExcel} className="erp-btn-secondary py-1.5 px-3 bg-white">
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>

              {viewFormat === 'invoice' && (
                <button
                  type="button"
                  onClick={() => triggerPrint({ mode: isThermal ? 'thermal' : 'portrait' })}
                  className="erp-btn-dark py-1.5 px-3.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                aria-label="Close transfer preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Exact Screenshot-Matched Preview Mode */}
        {viewFormat === 'preview' ? (
          <div data-print-sheet="transfer-preview" className="space-y-4">
            <h2 className="text-[20px] font-bold text-[#1f2937] tracking-tight">
              {previewTitle}
            </h2>

            {/* 2-Column Metadata Header Table */}
            <div className="overflow-x-auto max-w-[780px] border border-[#b8c2cc] bg-white">
              <table className="w-full border-collapse text-[12px] text-[#1f2937]">
                <tbody>
                  <tr className="bg-[#eef1f4]">
                    <th className="border border-[#c5ced6] px-3 py-1.5 text-left font-bold w-[36%]">
                      Department Name
                    </th>
                    <td className="border border-[#c5ced6] px-3 py-1.5 text-left">
                      Operation
                    </td>
                  </tr>
                  <tr className="bg-white">
                    <th className="border border-[#c5ced6] px-3 py-1.5 text-left font-bold">
                      Location Name
                    </th>
                    <td className="border border-[#c5ced6] px-3 py-1.5 text-left font-medium">
                      {transfer.fromLocation} =&gt; {transfer.toLocation}
                    </td>
                  </tr>
                  <tr className="bg-[#eef1f4]">
                    <th className="border border-[#c5ced6] px-3 py-1.5 text-left font-bold">
                      Date
                    </th>
                    <td className="border border-[#c5ced6] px-3 py-1.5 text-left font-mono-num">
                      {previewDate}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 8-Column Preview Items Table */}
            <div className="overflow-x-auto print:overflow-visible border border-[#b8c2cc] bg-white">
              <table className="w-full min-w-[720px] print:min-w-0 table-fixed border-collapse text-[11.5px] leading-tight text-[#1f2937]">
                <thead>
                  <tr className="bg-[#eef1f4]">
                    <th className="border border-[#c5ced6] px-2 py-2 font-bold text-center w-[4%]">#</th>
                    <th className="border border-[#c5ced6] px-2 py-2 font-bold text-center w-[15%]">
                      Category Name
                    </th>
                    <th className="border border-[#c5ced6] px-2.5 py-2 font-bold text-center w-[24%]">
                      Item Name
                    </th>
                    <th className="border border-[#c5ced6] px-2.5 py-2 font-bold text-center w-[21%]">
                      Item Name (Other Lang.)
                    </th>
                    <th className="border border-[#c5ced6] px-2 py-2 font-bold text-center w-[10%]">
                      Brand Name
                    </th>
                    <th className="border border-[#c5ced6] px-2 py-2 font-bold text-center w-[10%]">
                      Packing Size
                    </th>
                    <th className="border border-[#c5ced6] px-2 py-2 font-bold text-center w-[8%]">
                      UOM
                    </th>
                    <th className="border border-[#c5ced6] px-2 py-2 font-bold text-center w-[8%]">
                      Qty
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {transfer.items.map((item, idx) => {
                    const prod = productById.get(item.productId);
                    const categoryName = item.categoryName || prod?.category || 'General';
                    const itemName = item.productNameEn || prod?.nameEn || '—';
                    const itemNameOther = item.productNameBn || prod?.nameBn || '';
                    const brandName = item.brandName || prod?.brand || 'N/A';
                    const packingSize =
                      item.packingSize || (prod ? getPackingSizeLabel(prod) : `1 ${item.unit}`);
                    const qtyVal = isSenderCopy
                      ? item.sentQty
                      : item.receivedQty > 0
                        ? item.receivedQty
                        : item.sentQty;

                    return (
                      <tr
                        key={`${item.productId}-${idx}`}
                        className={idx % 2 === 1 ? 'bg-[#f4f6f8]' : 'bg-white'}
                      >
                        <td className="border border-[#c5ced6] px-2 py-1.5 text-center font-mono-num">
                          {idx + 1}
                        </td>
                        <td className="border border-[#c5ced6] px-2 py-1.5 text-center break-words">
                          {categoryName}
                        </td>
                        <td className="border border-[#c5ced6] px-2.5 py-1.5 text-center break-words">
                          {itemName}
                        </td>
                        <td className="border border-[#c5ced6] px-2.5 py-1.5 text-center break-words">
                          {itemNameOther}
                        </td>
                        <td className="border border-[#c5ced6] px-2 py-1.5 text-center break-words">
                          {brandName}
                        </td>
                        <td className="border border-[#c5ced6] px-2 py-1.5 text-center break-words">
                          {packingSize}
                        </td>
                        <td className="border border-[#c5ced6] px-2 py-1.5 text-center break-words">
                          {item.unit}
                        </td>
                        <td className="border border-[#c5ced6] px-2 py-1.5 text-center font-mono-num">
                          {Number(Number(qtyVal).toFixed(4))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bottom-Left PRINT & EXIT Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1 no-print">
              <button
                type="button"
                onClick={() =>
                  triggerPrint({
                    mode:
                      viewFormat === 'preview'
                        ? 'landscape'
                        : isThermal
                          ? 'thermal'
                          : 'portrait',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold uppercase tracking-wide rounded-sm bg-[#1D6FA5] hover:bg-[#165A86] text-white transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PRINT</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold uppercase tracking-wide rounded-sm bg-[#8B2635] hover:bg-[#701e2b] text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>EXIT</span>
              </button>
            </div>
          </div>
        ) : isThermal ? (
          <div
            data-print-sheet="thermal"
            className="max-w-[340px] mx-auto font-mono text-[11px] text-slate-900 space-y-3 border border-dashed border-slate-300 p-4 print:border-none print:p-0"
          >
            <div className="text-center space-y-0.5 border-b border-dashed border-slate-400 pb-2.5">
              <div className="text-sm font-bold">{shop.name}</div>
              <div className="text-[10px] text-slate-600">{shop.address}</div>
              <div className="pt-1 font-bold uppercase">{heading}</div>
              <div className="text-[10px] font-bold">{invoiceNo}</div>
            </div>

            <div className="space-y-0.5 text-[10px] border-b border-dashed border-slate-400 pb-2">
              <div className="flex justify-between">
                <span>Transfer:</span>
                <span className="font-bold">{transfer.transferNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>From:</span>
                <span className="font-bold">{transfer.fromLocation}</span>
              </div>
              <div className="flex justify-between">
                <span>To:</span>
                <span className="font-bold">{transfer.toLocation}</span>
              </div>
              <div className="flex justify-between">
                <span>Sent By:</span>
                <span>{transfer.sentBy}</span>
              </div>
              <div className="flex justify-between">
                <span>Sent Date:</span>
                <span>{formatBDDate(transfer.date, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>Status:</span>
                <span className="font-bold">{lang === 'bn' ? statusMeta.labelBn : statusMeta.labelEn}</span>
              </div>
              {transfer.receivedBy && (
                <div className="flex justify-between">
                  <span>Received By:</span>
                  <span>
                    {transfer.receivedBy} ({formatBDDate(transfer.receivedDate || transfer.date, lang)})
                  </span>
                </div>
              )}
            </div>

            <table className="w-full text-[10px]">
              <thead>
                <tr className="border-b border-dashed border-slate-400 text-left">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Sent</th>
                  <th className="py-1 text-right">Recv</th>
                </tr>
              </thead>
              <tbody>
                {transfer.items.map((item, idx) => (
                  <tr key={idx} className="border-b border-dotted border-slate-200">
                    <td className="py-1 pr-1">{item.productNameEn}</td>
                    <td className="py-1 text-right whitespace-nowrap">
                      {item.sentQty} {item.unit}
                    </td>
                    <td className="py-1 text-right whitespace-nowrap font-bold">
                      {item.receivedQty} {item.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {showPricing && (
              <div className="flex justify-between font-bold border-t border-dashed border-slate-400 pt-1.5">
                <span>{lang === 'bn' ? 'মোট মূল্য' : 'Total Stock Value'}</span>
                <span>{formatBDT(transfer.totalValue, lang)}</span>
              </div>
            )}

            {showQr && <InvoiceQrBlock value={qrPayload} lang={lang} variant="thermal" />}
          </div>
        ) : (
          <div
            className={
              isClassic
                ? 'bg-white border border-slate-800 p-1.5 print:border-slate-900'
                : 'bg-white rounded-xl border border-slate-200 overflow-hidden print:overflow-visible print:border-none print:rounded-none'
            }
          >
            {!isClassic && (
              <div className="h-2 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-700" />
            )}
            <div
              className={`text-slate-900 space-y-6 ${
                isClassic ? 'border border-slate-300 p-5 sm:p-8' : 'p-5 sm:p-8'
              }`}
            >
              {/* Header */}
              <div
                className={`flex flex-wrap items-center justify-between gap-4 pb-5 ${
                  isClassic
                    ? 'border-b-4 border-double border-slate-800'
                    : 'border-b border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {shop.logoUrl ? (
                    <img
                      src={shop.logoUrl}
                      alt={shop.name}
                      referrerPolicy="no-referrer"
                      className={`w-12 h-12 object-cover shrink-0 ${
                        isClassic
                          ? 'border border-slate-400 p-0.5 bg-white'
                          : 'rounded-xl border border-slate-200'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-12 h-12 flex items-center justify-center text-lg font-bold shrink-0 ${
                        isClassic
                          ? 'border-2 border-slate-800 font-serif-classic text-slate-900'
                          : 'rounded-xl bg-slate-900 text-white font-display'
                      }`}
                    >
                      {shopInitial}
                    </div>
                  )}
                  <div>
                    <h2
                      className={`text-xl font-bold text-slate-900 leading-tight ${
                        isClassic ? 'font-serif-classic' : 'font-display tracking-tight'
                      }`}
                    >
                      {shop.name}
                    </h2>
                    <div className="text-xs text-slate-600 mt-0.5">{shop.address}</div>
                    <div className="text-[11px] text-slate-500">{shop.mobile}</div>
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div
                    className={
                      isClassic
                        ? 'font-serif-classic text-lg font-bold text-slate-900'
                        : 'text-[11px] font-bold tracking-[0.14em] text-emerald-700 uppercase'
                    }
                  >
                    {heading}
                  </div>
                  <div className="text-lg font-mono font-semibold text-slate-900">{invoiceNo}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {lang === 'bn' ? 'ট্রান্সফার নম্বর:' : 'Transfer Ref:'} {transfer.transferNumber}
                  </div>
                </div>
              </div>

              {/* Dual Party Metadata: Sender & Receiver */}
              <div
                className={`grid grid-cols-1 md:grid-cols-2 text-xs ${
                  isClassic
                    ? 'border border-slate-400 divide-y md:divide-y-0 md:divide-x divide-slate-400'
                    : 'gap-4'
                }`}
              >
                <div
                  className={
                    isClassic
                      ? 'p-4'
                      : `p-4 rounded-xl border ${
                          isSenderCopy
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-slate-50/70 border-slate-200'
                        }`
                  }
                >
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 mb-1">
                    {lang === 'bn' ? 'প্রেরক লোকেশন (From)' : 'Sender Location (From)'}
                  </div>
                  <div className={`text-sm font-bold text-slate-900 ${isClassic ? 'font-serif-classic text-base' : ''}`}>
                    {transfer.fromLocation}
                  </div>
                  <div className="mt-1.5 space-y-0.5 text-slate-600 text-[11px]">
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'প্রেরণকারী:' : 'Dispatched By:'}</span>{' '}
                      <span className="font-medium text-slate-900">
                        {transfer.sentBy} ({transfer.sentByRole})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'প্রেরণের তারিখ:' : 'Dispatched On:'}</span>{' '}
                      <span className="font-mono">{new Date(transfer.sentAt).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'প্রেরক ইনভয়েস:' : 'Sender Inv:'}</span>{' '}
                      <span className="font-mono font-semibold text-slate-900">{transfer.senderInvoiceNo}</span>
                    </div>
                    {transfer.senderNote && (
                      <div>
                        <span className="text-slate-500">{lang === 'bn' ? 'নোট:' : 'Note:'}</span>{' '}
                        {transfer.senderNote}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={
                    isClassic
                      ? 'p-4'
                      : `p-4 rounded-xl border ${
                          !isSenderCopy
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-slate-50/70 border-slate-200'
                        }`
                  }
                >
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 mb-1">
                    {lang === 'bn' ? 'গ্রহণকারী লোকেশন (To)' : 'Receiver Location (To)'}
                  </div>
                  <div className={`text-sm font-bold text-slate-900 ${isClassic ? 'font-serif-classic text-base' : ''}`}>
                    {transfer.toLocation}
                  </div>
                  <div className="mt-1.5 space-y-0.5 text-slate-600 text-[11px]">
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'গ্রহণকারী:' : 'Received By:'}</span>{' '}
                      <span className="font-medium text-slate-900">
                        {transfer.receivedBy
                          ? `${transfer.receivedBy} (${transfer.receivedByRole || ''})`
                          : lang === 'bn'
                            ? 'এখনো গৃহীত হয়নি'
                            : 'Awaiting Confirmation'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'গ্রহণের সময়:' : 'Received On:'}</span>{' '}
                      <span className="font-mono">
                        {transfer.receivedAt ? new Date(transfer.receivedAt).toLocaleString() : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'গ্রহণকারী ইনভয়েস:' : 'Receiver Inv:'}</span>{' '}
                      <span className="font-mono font-semibold text-slate-900">{transfer.receiverInvoiceNo}</span>
                    </div>
                    {transfer.receiverNote && (
                      <div>
                        <span className="text-slate-500">{lang === 'bn' ? 'রিসিভ নোট:' : 'Receiver Note:'}</span>{' '}
                        {transfer.receiverNote}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Items Sent vs Received Table */}
              <div className={isClassic ? 'overflow-x-auto print:overflow-visible' : 'overflow-x-auto print:overflow-visible rounded-lg border border-slate-200 print:rounded-none'}>
                <table
                  className={`w-full text-left text-xs border-collapse ${
                    isClassic ? 'border border-slate-400' : ''
                  }`}
                >
                  <thead
                    className={
                      isClassic
                        ? 'bg-slate-100 border-b-2 border-slate-800 text-slate-800'
                        : 'bg-slate-900 text-white text-[11px] tracking-wide'
                    }
                  >
                    <tr>
                      <th className={`py-2.5 px-3 font-semibold w-10 ${isClassic ? 'border-r border-slate-300 text-center' : ''}`}>#</th>
                      <th className={`py-2.5 px-3 font-semibold ${isClassic ? 'border-r border-slate-300' : ''}`}>
                        {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description'}
                      </th>
                      <th className={`py-2.5 px-3 font-semibold text-right ${isClassic ? 'border-r border-slate-300' : ''}`}>
                        {lang === 'bn' ? 'প্রেরিত' : 'Sent Qty'}
                      </th>
                      <th className={`py-2.5 px-3 font-semibold text-right ${isClassic ? 'border-r border-slate-300' : ''}`}>
                        {lang === 'bn' ? 'গৃহীত' : 'Received Qty'}
                      </th>
                      <th className={`py-2.5 px-3 font-semibold text-right ${isClassic ? 'border-r border-slate-300' : ''}`}>
                        {lang === 'bn' ? 'পার্থক্য / বাকি' : 'Pending / Diff'}
                      </th>
                      <th className={`py-2.5 px-3 font-semibold ${isClassic ? 'border-r border-slate-300' : ''}`}>
                        {lang === 'bn' ? 'অবস্থা' : 'Status'}
                      </th>
                      {showPricing && (
                        <th className="py-2.5 px-3 font-semibold text-right">
                          {lang === 'bn' ? 'মূল্য' : 'Value'}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {transfer.items.map((item, idx) => {
                      const diff = Number(Math.max(0, item.sentQty - item.receivedQty).toFixed(4));
                      const itemStatus =
                        transfer.status === 'cancelled'
                          ? lang === 'bn'
                            ? 'বাতিল'
                            : 'Cancelled'
                          : item.receivedQty <= 0
                            ? lang === 'bn'
                              ? 'গৃহীত হয়নি'
                              : 'Not Received'
                            : diff <= 0.0001
                              ? lang === 'bn'
                                ? 'সম্পূর্ণ গৃহীত'
                                : 'Received'
                              : lang === 'bn'
                                ? 'আংশিক গৃহীত'
                                : 'Partial';
                      return (
                        <tr key={idx} className={isClassic ? '' : 'even:bg-slate-50/60'}>
                          <td className={`py-2.5 px-3 font-mono text-slate-400 ${isClassic ? 'border-r border-slate-200 text-center' : ''}`}>
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className={`py-2.5 px-3 ${isClassic ? 'border-r border-slate-200' : ''}`}>
                            <div className="font-medium text-slate-900">
                              {lang === 'bn' && item.productNameBn ? item.productNameBn : item.productNameEn}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">{item.productCode}</div>
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono-num text-slate-800 whitespace-nowrap ${isClassic ? 'border-r border-slate-200' : ''}`}>
                            {item.sentQty} {item.unit}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap ${isClassic ? 'border-r border-slate-200' : ''}`}>
                            {item.receivedQty} {item.unit}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono-num text-amber-700 whitespace-nowrap ${isClassic ? 'border-r border-slate-200' : ''}`}>
                            {diff > 0 ? `${diff} ${item.unit}` : '0'}
                          </td>
                          <td className={`py-2.5 px-3 text-xs font-medium text-slate-700 ${isClassic ? 'border-r border-slate-200' : ''}`}>
                            {itemStatus}
                          </td>
                          {showPricing && (
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {formatBDT(item.totalValue, lang)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Status Stamp, Clean QR & Totals */}
              <div className="flex flex-wrap items-start justify-between gap-6 pt-1">
                <div className="space-y-3.5 max-w-[360px]">
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1 border text-[11px] font-semibold tracking-wider rounded ${statusMeta.cls}`}
                  >
                    {statusMeta.icon}
                    <span>{lang === 'bn' ? statusMeta.labelBn : statusMeta.labelEn}</span>
                  </div>
                  {showQr && (
                    <InvoiceQrBlock
                      value={qrPayload}
                      lang={lang}
                      variant={isClassic ? 'classic' : 'modern'}
                    />
                  )}
                  {showPricing && (
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                        {lang === 'bn' ? 'কথায় মোট মূল্য' : 'Value in Words'}
                      </div>
                      <div className={`text-xs italic text-slate-600 leading-snug ${isClassic ? 'font-serif-classic text-sm text-slate-900' : ''}`}>
                        {totalInWords}
                      </div>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    {isSenderCopy
                      ? lang === 'bn'
                        ? `প্রেরক কপি: ${transfer.fromLocation} থেকে স্টক বিয়োগ করা হয়েছে।`
                        : `Sender Copy: Stock deducted from ${transfer.fromLocation} upon dispatch.`
                      : isReceived
                        ? lang === 'bn'
                          ? `গ্রহণকারী কপি: ${transfer.toLocation}-এ রিসিভ করা পণ্য সিস্টেম স্টকে যোগ হয়েছে।`
                          : `Receiver Copy: Confirmed items added to ${transfer.toLocation} stock.`
                        : lang === 'bn'
                          ? `গ্রহণকারী কপি: রিসিভ কনফার্ম করলে ${transfer.toLocation} স্টকে যোগ হবে।`
                          : `Receiver Copy: Items will appear in ${transfer.toLocation} once receive is confirmed.`}
                  </div>
                </div>

                <div className="w-72 space-y-2 text-xs ml-auto">
                  <div className="flex justify-between px-1">
                    <span className="text-slate-500">{lang === 'bn' ? 'মোট প্রেরিত' : 'Total Sent Qty'}</span>
                    <span className="font-mono-num font-semibold text-slate-800">{transfer.totalSentQty}</span>
                  </div>
                  <div className="flex justify-between px-1">
                    <span className="text-slate-500">{lang === 'bn' ? 'মোট গৃহীত' : 'Total Received Qty'}</span>
                    <span className="font-mono-num font-bold text-emerald-700">
                      {transfer.totalReceivedQty}
                    </span>
                  </div>
                  {showPricing && (
                    <div
                      className={
                        isClassic
                          ? 'flex justify-between font-bold text-sm py-2 mt-1 border-t border-slate-800 border-b-4 border-double border-b-slate-900 text-slate-900'
                          : 'flex items-center justify-between bg-slate-900 text-white px-3.5 py-2.5 rounded-lg font-semibold text-sm'
                      }
                    >
                      <span className={isClassic ? 'font-serif-classic tracking-wide' : ''}>
                        {lang === 'bn' ? 'মোট মূল্য' : 'Total Value'}
                      </span>
                      <span className="font-mono-num">{formatBDT(transfer.totalValue, lang)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Dual Signature Lines */}
              <div
                className={`pt-8 border-t flex flex-wrap items-end justify-between gap-6 text-xs text-slate-600 ${
                  isClassic ? 'border-slate-300' : 'border-slate-200'
                }`}
              >
                <div className="text-center min-w-[165px]">
                  <div className={`border-b h-8 mb-1.5 ${isClassic ? 'border-slate-700' : 'border-slate-400'}`} />
                  <div className="font-semibold text-slate-800">{transfer.sentBy}</div>
                  <div className="text-[11px] text-slate-500">
                    {lang === 'bn' ? 'প্রেরক স্বাক্ষর' : 'Sender / Dispatch Signature'}
                  </div>
                </div>
                <div className="text-center text-[11px] text-slate-400 max-w-xs">
                  {shop.invoiceFooter || 'DokanOS Multi-Location Inventory Transfer Record'}
                </div>
                <div className="text-center min-w-[165px]">
                  <div className={`border-b h-8 mb-1.5 ${isClassic ? 'border-slate-700' : 'border-slate-400'}`} />
                  <div className="font-semibold text-slate-800">
                    {transfer.receivedBy || (lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending Receiver')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {lang === 'bn' ? 'গ্রহণকারী স্বাক্ষর' : 'Receiver / Storekeeper Signature'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </PrintPortal>
  );
};
