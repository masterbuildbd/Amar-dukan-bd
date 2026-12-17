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
import { exportRowsToExcel } from '../../lib/exportUtils';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { encryptInvoiceQrPayload } from '../../lib/invoiceCrypto';
import { LocationTransfer, Shop } from '../../types';
import { QrCodeImg } from '../BarcodeQr';

export type TransferInvoiceCopy = 'sender' | 'receiver';

export interface TransferDocumentInvoiceProps {
  transfer: LocationTransfer;
  shop: Shop;
  initialCopy?: TransferInvoiceCopy;
  initialLang: 'en' | 'bn';
  onClose: () => void;
}

export const TransferDocumentInvoice: React.FC<TransferDocumentInvoiceProps> = ({
  transfer,
  shop,
  initialCopy = 'sender',
  initialLang,
  onClose,
}) => {
  const [copyMode, setCopyMode] = useState<TransferInvoiceCopy>(initialCopy);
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div
        className={`bg-white border border-slate-200 rounded-xl shadow-xl w-full my-6 p-5 sm:p-6 space-y-5 print:shadow-none print:border-none print:rounded-none print:max-w-none print:my-0 print:p-0 ${
          isThermal ? 'max-w-xl' : 'max-w-4xl'
        }`}
      >
        {/* Toolbar (hidden on print) */}
        <div className="space-y-3 pb-4 border-b border-slate-200 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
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
                  {lang === 'bn' ? 'প্রেরক ইনভয়েস (Sender)' : 'Sender Invoice'}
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
                  {lang === 'bn' ? 'গ্রহণকারী ইনভয়েস (Receiver)' : 'Receiver Invoice'}
                </button>
              </div>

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
            </div>

            <div className="flex flex-wrap items-center gap-2">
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

              <button type="button" onClick={handleExportExcel} className="erp-btn-secondary py-1.5 px-3">
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>

              <a
                href={`https://wa.me/?text=${shareSummary}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>

              <button type="button" onClick={() => window.print()} className="erp-btn-dark py-1.5 px-3.5">
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50"
                aria-label="Close transfer invoice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Printable Invoice Body */}
        {isThermal ? (
          <div className="max-w-[340px] mx-auto font-mono text-[11px] text-slate-900 space-y-3 border border-dashed border-slate-300 p-4 print:border-none print:p-0">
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

            {showQr && (
              <div className="flex justify-center pt-2">
                <QrCodeImg value={qrPayload} size={68} />
              </div>
            )}
          </div>
        ) : (
          <div className={`text-slate-900 space-y-5 ${isClassic ? 'border-2 border-slate-800 p-5 sm:p-6' : ''}`}>
            {/* Header */}
            <div
              className={`flex flex-wrap items-start justify-between gap-4 pb-4 ${
                isClassic ? 'border-b-2 border-slate-800' : 'border-b border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {shop.logoUrl && (
                  <img
                    src={shop.logoUrl}
                    alt={shop.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                )}
                <div>
                  <h2 className="text-lg font-display font-bold text-slate-900">{shop.name}</h2>
                  <div className="text-xs text-slate-600">{shop.address}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{shop.mobile}</div>
                </div>
              </div>

              <div className="text-right space-y-1">
                <div className="text-xs font-bold tracking-wide text-emerald-800 uppercase">
                  {heading}
                </div>
                <div className="text-base font-mono font-bold text-slate-900">{invoiceNo}</div>
                <div className="text-xs font-mono text-slate-500">
                  {lang === 'bn' ? 'ট্রান্সফার নম্বর:' : 'Transfer Ref:'} {transfer.transferNumber}
                </div>
              </div>
            </div>

            {/* Dual Party Cards: Sender & Receiver */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div
                className={`p-3.5 rounded-lg border ${
                  isSenderCopy
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  {lang === 'bn' ? 'প্রেরক লোকেশন (From — বিয়োগকৃত)' : 'Sender Location (From — Deducted)'}
                </div>
                <div className="text-sm font-bold text-slate-900">{transfer.fromLocation}</div>
                <div className="mt-1.5 space-y-0.5 text-slate-600">
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'প্রেরণকারী:' : 'Dispatched By:'}</span>{' '}
                    <span className="font-medium text-slate-800">
                      {transfer.sentBy} ({transfer.sentByRole})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'প্রেরণের তারিখ:' : 'Dispatched On:'}</span>{' '}
                    <span className="font-mono">{new Date(transfer.sentAt).toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'প্রেরক ইনভয়েস:' : 'Sender Inv:'}</span>{' '}
                    <span className="font-mono font-semibold">{transfer.senderInvoiceNo}</span>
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
                className={`p-3.5 rounded-lg border ${
                  !isSenderCopy
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  {lang === 'bn' ? 'গ্রহণকারী লোকেশন (To — রিসিভড)' : 'Receiver Location (To — Destination)'}
                </div>
                <div className="text-sm font-bold text-slate-900">{transfer.toLocation}</div>
                <div className="mt-1.5 space-y-0.5 text-slate-600">
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'গ্রহণকারী:' : 'Received By:'}</span>{' '}
                    <span className="font-medium text-slate-800">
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
                    <span className="font-mono font-semibold">{transfer.receiverInvoiceNo}</span>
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
            <table
              className={`w-full text-left text-xs ${
                isClassic ? 'border border-slate-400' : 'border-y border-slate-200'
              }`}
            >
              <thead
                className={
                  isClassic
                    ? 'bg-slate-100 border-b border-slate-400 text-slate-800'
                    : 'bg-slate-50 border-b border-slate-200 text-slate-500'
                }
              >
                <tr>
                  <th className="py-2.5 px-3 font-medium w-10">#</th>
                  <th className="py-2.5 px-3 font-medium">
                    {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description'}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {lang === 'bn' ? 'প্রেরিত (Sent)' : 'Sent Qty'}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {lang === 'bn' ? 'গৃহীত (Received)' : 'Received Qty'}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {lang === 'bn' ? 'পার্থক্য / বাকি' : 'Pending / Diff'}
                  </th>
                  <th className="py-2.5 px-3 font-medium">
                    {lang === 'bn' ? 'আইটেম অবস্থা' : 'Item Status'}
                  </th>
                  {showPricing && (
                    <th className="py-2.5 px-3 font-medium text-right">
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
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">
                          {lang === 'bn' && item.productNameBn ? item.productNameBn : item.productNameEn}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">{item.productCode}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-800">
                        {item.sentQty} {item.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-emerald-700">
                        {item.receivedQty} {item.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-amber-700">
                        {diff > 0 ? `${diff} ${item.unit}` : '0'}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium text-slate-700">{itemStatus}</td>
                      {showPricing && (
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900">
                          {formatBDT(item.totalValue, lang)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Status Stamp, QR & Totals */}
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-center gap-4">
                {showQr && (
                  <div className="p-1.5 border border-slate-200 rounded-lg bg-white">
                    <QrCodeImg value={qrPayload} size={74} />
                  </div>
                )}
                <div className="space-y-2">
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-2 text-xs font-mono font-bold tracking-wider rounded ${statusMeta.cls}`}
                  >
                    {statusMeta.icon}
                    <span>{lang === 'bn' ? statusMeta.labelBn : statusMeta.labelEn}</span>
                  </div>
                  <div className="text-xs text-slate-500 max-w-sm">
                    {isSenderCopy
                      ? lang === 'bn'
                        ? `প্রেরক কপি: ${transfer.fromLocation} থেকে স্টক বিয়োগ করা হয়েছে।`
                        : `Sender Copy: Stock was deducted from ${transfer.fromLocation} upon dispatch.`
                      : isReceived
                        ? lang === 'bn'
                          ? `গ্রহণকারী কপি: ${transfer.toLocation}-এ রিসিভ করা পণ্য সিস্টেম স্টকে যোগ হয়েছে।`
                          : `Receiver Copy: Confirmed items have been added to ${transfer.toLocation} stock.`
                        : lang === 'bn'
                          ? `গ্রহণকারী কপি: রিসিভ কনফার্ম করলে ${transfer.toLocation} স্টকে যোগ হবে।`
                          : `Receiver Copy: Items will appear in ${transfer.toLocation} once receive is confirmed.`}
                  </div>
                </div>
              </div>

              <div className="w-64 space-y-1.5 text-xs ml-auto bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'bn' ? 'মোট প্রেরিত' : 'Total Sent Qty'}</span>
                  <span className="font-mono-num font-semibold">{transfer.totalSentQty}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'bn' ? 'মোট গৃহীত' : 'Total Received Qty'}</span>
                  <span className="font-mono-num font-bold text-emerald-700">
                    {transfer.totalReceivedQty}
                  </span>
                </div>
                {showPricing && (
                  <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-slate-200">
                    <span>{lang === 'bn' ? 'মোট মূল্য' : 'Total Value'}</span>
                    <span className="font-mono-num">{formatBDT(transfer.totalValue, lang)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Dual Signature Lines */}
            <div className="pt-10 border-t border-slate-200 flex flex-wrap items-end justify-between gap-6 text-xs text-slate-600">
              <div className="text-center border-t border-slate-400 pt-1.5 min-w-[160px]">
                <div className="font-medium text-slate-800">{transfer.sentBy}</div>
                <div className="text-[11px] text-slate-500">
                  {lang === 'bn' ? 'প্রেরক স্বাক্ষর' : 'Sender / Dispatch Signature'}
                </div>
              </div>
              <div className="text-center text-[11px] text-slate-400 max-w-xs">
                {shop.invoiceFooter || 'DokanOS Multi-Location Inventory Transfer Record'}
              </div>
              <div className="text-center border-t border-slate-400 pt-1.5 min-w-[160px]">
                <div className="font-medium text-slate-800">
                  {transfer.receivedBy || (lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending Receiver')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {lang === 'bn' ? 'গ্রহণকারী স্বাক্ষর' : 'Receiver / Storekeeper Signature'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
