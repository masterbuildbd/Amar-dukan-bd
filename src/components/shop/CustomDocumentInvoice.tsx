import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Download,
  Printer,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { exportRowsToExcel } from '../../lib/exportUtils';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { encryptInvoiceQrPayload } from '../../lib/invoiceCrypto';
import { Purchase, PurchaseDocumentType, Shop, Supplier } from '../../types';
import { QrCodeImg } from '../BarcodeQr';

interface WorkflowInvoiceMeta {
  titleEn: string;
  titleBn: string;
  stampEn: string;
  stampBn: string;
  leftSignEn: string;
  leftSignBn: string;
  rightSignEn: string;
  rightSignBn: string;
  defaultShowPricing: boolean;
}

const WORKFLOW_INVOICE_META: Record<PurchaseDocumentType, WorkflowInvoiceMeta> = {
  PENDING_PUTAWAY: {
    titleEn: 'Putaway Slip & Bin Allocation',
    titleBn: 'পুটঅ্যাওয়ে স্লিপ ও র‍্যাক বরাদ্দ',
    stampEn: 'PENDING PUTAWAY',
    stampBn: 'পুটঅ্যাওয়ে অপেক্ষমাণ',
    leftSignEn: 'Receiving Officer',
    leftSignBn: 'রিসিভিং অফিসার',
    rightSignEn: 'Warehouse Keeper',
    rightSignBn: 'ওয়্যারহাউস ইনচার্জ',
    defaultShowPricing: false,
  },
  GRN: {
    titleEn: 'Goods Receipt Note (GR / GRN)',
    titleBn: 'গুডস রিসিপ্ট নোট (GR / জিআরএন)',
    stampEn: 'GOODS RECEIVED (GR)',
    stampBn: 'পণ্য গৃহীত (GR)',
    leftSignEn: 'Quality & Store Check',
    leftSignBn: 'মান যাচাই ও স্টোর',
    rightSignEn: 'Authorized Signatory',
    rightSignBn: 'অনুমোদিত স্বাক্ষর',
    defaultShowPricing: true,
  },
  PR: {
    titleEn: 'Purchase Requisition Note (PRN)',
    titleBn: 'পারচেজ রিকুইজিশন নোট (PRN)',
    stampEn: 'PRN REQUISITION',
    stampBn: 'PRN রিকুইজিশন',
    leftSignEn: 'Requested By',
    leftSignBn: 'আবেদনকারী',
    rightSignEn: 'Approved By',
    rightSignBn: 'অনুমোদনকারী',
    defaultShowPricing: true,
  },
  PR_CASH: {
    titleEn: 'Cash Purchase Requisition Note (Cash PRN)',
    titleBn: 'নগদ পারচেজ রিকুইজিশন নোট (Cash PRN)',
    stampEn: 'CASH PRN',
    stampBn: 'নগদ PRN',
    leftSignEn: 'Cashier / Buyer',
    leftSignBn: 'ক্যাশিয়ার / ক্রেতা',
    rightSignEn: 'Accounts Approval',
    rightSignBn: 'হিসাব অনুমোদন',
    defaultShowPricing: true,
  },
  RETURN_OUTWARD: {
    titleEn: 'Return Outward / Debit Note',
    titleBn: 'রিটার্ন আউটওয়ার্ড / ডেবিট নোট',
    stampEn: 'RETURN OUTWARD',
    stampBn: 'রিটার্ন আউটওয়ার্ড',
    leftSignEn: 'Dispatched By',
    leftSignBn: 'প্রেরণকারী',
    rightSignEn: 'Supplier / Receiver',
    rightSignBn: 'সরবরাহকারী / গ্রহণকারী',
    defaultShowPricing: true,
  },
  RETURN: {
    titleEn: 'Return Outward / Debit Note',
    titleBn: 'রিটার্ন আউটওয়ার্ড / ডেবিট নোট',
    stampEn: 'RETURN OUTWARD',
    stampBn: 'রিটার্ন আউটওয়ার্ড',
    leftSignEn: 'Dispatched By',
    leftSignBn: 'প্রেরণকারী',
    rightSignEn: 'Supplier / Receiver',
    rightSignBn: 'সরবরাহকারী / গ্রহণকারী',
    defaultShowPricing: true,
  },
  RETURN_INWARD: {
    titleEn: 'Return Inward / Credit Note',
    titleBn: 'রিটার্ন ইনওয়ার্ড / ক্রেডিট নোট',
    stampEn: 'RETURN INWARD',
    stampBn: 'রিটার্ন ইনওয়ার্ড',
    leftSignEn: 'Inspected By',
    leftSignBn: 'পরিদর্শক',
    rightSignEn: 'Store Keeper',
    rightSignBn: 'স্টোর কিপার',
    defaultShowPricing: true,
  },
  TRANSFER_INBOUND: {
    titleEn: 'Transfer Inbound Challan',
    titleBn: 'ট্রান্সফার ইনবাউন্ড চালান',
    stampEn: 'TRANSFER INBOUND',
    stampBn: 'ট্রান্সফার ইনবাউন্ড',
    leftSignEn: 'Origin Dispatch',
    leftSignBn: 'উৎস প্রেরক',
    rightSignEn: 'Receiving Store',
    rightSignBn: 'গ্রহণকারী স্টোর',
    defaultShowPricing: true,
  },
  TRANSFER_OUTBOUND: {
    titleEn: 'Transfer Outbound Challan',
    titleBn: 'ট্রান্সফার আউটবাউন্ড চালান',
    stampEn: 'TRANSFER OUTBOUND',
    stampBn: 'ট্রান্সফার আউটবাউন্ড',
    leftSignEn: 'Issued By',
    leftSignBn: 'ইস্যুকারী',
    rightSignEn: 'Carrier / Receiver',
    rightSignBn: 'বাহক / গ্রহণকারী',
    defaultShowPricing: true,
  },
  PURCHASE: {
    titleEn: 'Supplier Purchase Invoice',
    titleBn: 'সরবরাহকারী ক্রয় ইনভয়েস',
    stampEn: 'PURCHASE SETTLED',
    stampBn: 'ক্রয় সম্পন্ন',
    leftSignEn: 'Prepared By',
    leftSignBn: 'প্রস্তুতকারী',
    rightSignEn: 'Authorized Signatory',
    rightSignBn: 'অনুমোদিত স্বাক্ষর',
    defaultShowPricing: true,
  },
  PO: {
    titleEn: 'Purchase Order (PO)',
    titleBn: 'পারচেজ অর্ডার',
    stampEn: 'PURCHASE ORDER',
    stampBn: 'পারচেজ অর্ডার',
    leftSignEn: 'Procurement Officer',
    leftSignBn: 'ক্রয় কর্মকর্তা',
    rightSignEn: 'Authorized Signatory',
    rightSignBn: 'অনুমোদিত স্বাক্ষর',
    defaultShowPricing: true,
  },
};

export interface CustomDocumentInvoiceProps {
  doc: Purchase;
  shop: Shop;
  supplier?: Supplier;
  initialLang: 'en' | 'bn';
  onClose: () => void;
}

export const CustomDocumentInvoice: React.FC<CustomDocumentInvoiceProps> = ({
  doc,
  shop,
  supplier,
  initialLang,
  onClose,
}) => {
  const meta = WORKFLOW_INVOICE_META[doc.type] || WORKFLOW_INVOICE_META.GRN;

  const [lang, setLang] = useState<'en' | 'bn'>(initialLang);
  const [template, setTemplate] = useState<'classic' | 'modern' | 'thermal'>(
    shop.invoiceTemplate || 'modern'
  );
  const [showCustomize, setShowCustomize] = useState(false);

  const [customTitle, setCustomTitle] = useState(
    initialLang === 'bn' ? meta.titleBn : meta.titleEn
  );
  const [customParty, setCustomParty] = useState(doc.supplierName);
  const [challanRef, setChallanRef] = useState(doc.challanNo || '');
  const [customNote, setCustomNote] = useState(doc.note || shop.invoiceFooter || '');
  const [customSignatory, setCustomSignatory] = useState(
    shop.invoiceSignature || (initialLang === 'bn' ? meta.rightSignBn : meta.rightSignEn)
  );
  const [showPricing, setShowPricing] = useState(meta.defaultShowPricing);
  const [showQr, setShowQr] = useState(true);
  const [showStamp, setShowStamp] = useState(true);

  const hasOrderQtyCols = doc.items.some(
    (item) =>
      item.orderedQty !== undefined ||
      item.receivedQty !== undefined ||
      (item.rejectedQty || 0) > 0
  );

  useEffect(() => {
    setCustomTitle(lang === 'bn' ? meta.titleBn : meta.titleEn);
  }, [lang, meta.titleBn, meta.titleEn]);

  const stampLabel = lang === 'bn' ? meta.stampBn : meta.stampEn;
  const leftSignLabel = lang === 'bn' ? meta.leftSignBn : meta.leftSignEn;
  const rightSignLabel = customSignatory || (lang === 'bn' ? meta.rightSignBn : meta.rightSignEn);

  const whatsappText = encodeURIComponent(
    [
      `*${shop.name}*`,
      `${customTitle}`,
      `Ref: ${doc.referenceNo}`,
      `Date: ${doc.date}`,
      `Party/Route: ${customParty}`,
      doc.warehouseFrom || doc.warehouseTo
        ? `Route: ${doc.warehouseFrom || '-'} -> ${doc.warehouseTo || '-'}`
        : '',
      `Items: ${doc.items.length}`,
      showPricing ? `Total: ৳${doc.totalAmount.toFixed(2)}` : '',
      showPricing && doc.paidAmount > 0 ? `Paid: ৳${doc.paidAmount.toFixed(2)}` : '',
      showPricing && doc.dueAmount > 0 ? `Due: ৳${doc.dueAmount.toFixed(2)}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  );
  const cleanedMobile = (supplier?.whatsapp || supplier?.mobile || '').replace(/[^\d]/g, '');
  const waMobile =
    cleanedMobile.startsWith('01') && cleanedMobile.length === 11
      ? `88${cleanedMobile}`
      : cleanedMobile;

  const handleExportSingleExcel = () => {
    exportRowsToExcel(
      doc.items.map((item, idx) => ({
        SL: idx + 1,
        Reference: doc.referenceNo,
        DocumentType: customTitle,
        Date: doc.date,
        PartyOrRoute: customParty,
        Product: item.productName,
        Qty: item.qty,
        Unit: item.unit,
        BaseQty: item.baseQty,
        UnitPrice: showPricing ? item.unitPrice : '',
        Total: showPricing ? item.total : '',
      })),
      doc.type,
      `${doc.referenceNo}-${todayISO()}`
    );
  };

  const qrPayload = encryptInvoiceQrPayload({
    s: shop.shopCode,
    i: doc.referenceNo,
    d: doc.date,
    t: doc.totalAmount,
  });
  const isThermal = template === 'thermal';
  const isClassic = template === 'classic';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div
        className={`bg-white border border-slate-200 rounded-xl shadow-xl w-full my-6 p-5 sm:p-6 space-y-5 print:shadow-none print:border-none print:rounded-none print:max-w-none print:my-0 print:p-0 ${
          isThermal ? 'max-w-xl' : 'max-w-3xl'
        }`}
      >
        {/* Modal Toolbar (Hidden on Print) */}
        <div className="space-y-3 pb-4 border-b border-slate-200 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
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
                  English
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
              <button
                type="button"
                onClick={() => setShowCustomize((v) => !v)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap ${
                  showCustomize
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Customize</span>
              </button>

              <button
                type="button"
                onClick={handleExportSingleExcel}
                className="erp-btn-secondary py-1.5 px-3"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>

              {waMobile && (
                <a
                  href={`https://wa.me/${waMobile}?text=${whatsappText}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="erp-btn-dark py-1.5 px-3.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50"
                aria-label="Close invoice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Invoice Customizer Drawer */}
          {showCustomize && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Custom Invoice Fields & Print Options
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Document Heading
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Party / Department
                  </label>
                  <input
                    type="text"
                    value={customParty}
                    onChange={(e) => setCustomParty(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Challan / Rack / Vehicle No.
                  </label>
                  <input
                    type="text"
                    value={challanRef}
                    onChange={(e) => setChallanRef(e.target.value)}
                    placeholder="e.g. Rack B-04 / Truck 12"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Signatory Label
                  </label>
                  <input
                    type="text"
                    value={customSignatory}
                    onChange={(e) => setCustomSignatory(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Custom note or terms..."
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                />
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPricing}
                      onChange={(e) => setShowPricing(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Show Price & Totals</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showQr}
                      onChange={(e) => setShowQr(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>QR Verify</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStamp}
                      onChange={(e) => setShowStamp(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Status Stamp</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Printable Document Body */}
        {isThermal ? (
          <div className="max-w-[320px] mx-auto font-mono text-[11px] text-slate-900 space-y-3 border border-dashed border-slate-300 p-4 print:border-none print:p-0">
            <div className="text-center space-y-0.5 border-b border-dashed border-slate-400 pb-2.5">
              <div className="text-sm font-bold">{shop.name}</div>
              <div className="text-[10px] text-slate-600">{shop.address}</div>
              <div className="text-[10px] text-slate-600">{shop.mobile}</div>
              <div className="pt-1 font-bold uppercase tracking-wide">{customTitle}</div>
            </div>

            <div className="space-y-0.5 text-[10px] border-b border-dashed border-slate-400 pb-2">
              <div className="flex justify-between">
                <span>Ref:</span>
                <span className="font-bold">{doc.referenceNo}</span>
              </div>
              <div className="flex justify-between">
                <span>Date:</span>
                <span>{formatBDDate(doc.date, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>Party:</span>
                <span className="truncate max-w-[180px] text-right">{customParty}</span>
              </div>
              {(doc.warehouseFrom || doc.warehouseTo) && (
                <div className="flex justify-between">
                  <span>Route:</span>
                  <span className="truncate max-w-[180px] text-right">
                    {doc.warehouseFrom || '-'} → {doc.warehouseTo || '-'}
                  </span>
                </div>
              )}
              {challanRef && (
                <div className="flex justify-between">
                  <span>Ref/Bin:</span>
                  <span>{challanRef}</span>
                </div>
              )}
            </div>

            <table className="w-full text-[10px]">
              <thead>
                <tr className="border-b border-dashed border-slate-400 text-left">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Qty</th>
                  {showPricing && <th className="py-1 text-right">Total</th>}
                </tr>
              </thead>
              <tbody>
                {doc.items.map((item, idx) => (
                  <tr key={idx} className="border-b border-dotted border-slate-200">
                    <td className="py-1 pr-1">{item.productName}</td>
                    <td className="py-1 text-right whitespace-nowrap">
                      {item.qty} {item.unit}
                    </td>
                    {showPricing && (
                      <td className="py-1 text-right whitespace-nowrap">
                        {formatBDT(item.total, lang)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {showPricing && (
              <div className="space-y-0.5 pt-1 border-t border-dashed border-slate-400 text-[11px]">
                <div className="flex justify-between font-bold">
                  <span>{lang === 'bn' ? 'সর্বমোট' : 'Total'}</span>
                  <span>{formatBDT(doc.totalAmount, lang)}</span>
                </div>
                {doc.paidAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                    <span>{formatBDT(doc.paidAmount, lang)}</span>
                  </div>
                )}
                {doc.dueAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'bn' ? 'বাকি' : 'Due'}</span>
                    <span>{formatBDT(doc.dueAmount, lang)}</span>
                  </div>
                )}
              </div>
            )}

            {showQr && (
              <div className="flex justify-center pt-2">
                <QrCodeImg value={qrPayload} size={68} />
              </div>
            )}

            {customNote && (
              <div className="text-center text-[10px] text-slate-600 pt-1">{customNote}</div>
            )}
          </div>
        ) : (
          <div
            className={`text-slate-900 space-y-5 ${
              isClassic ? 'border-2 border-slate-800 p-5 sm:p-6' : ''
            }`}
          >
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
                  {shop.invoiceHeader && (
                    <div className="text-xs text-slate-600">{shop.invoiceHeader}</div>
                  )}
                  <div className="text-xs text-slate-500 mt-0.5">
                    {shop.address} · {shop.mobile}
                  </div>
                </div>
              </div>

              <div className="text-right space-y-1">
                <div className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
                  {customTitle}
                </div>
                <div className="text-base font-mono font-bold text-slate-900">
                  {doc.referenceNo}
                </div>
                <div className="text-xs font-mono text-slate-500">
                  {lang === 'bn' ? 'তারিখ:' : 'Date:'} {formatBDDate(doc.date, lang)}
                </div>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs p-3.5 rounded-lg ${
                isClassic
                  ? 'border border-slate-400 bg-white rounded-none'
                  : 'bg-slate-50 border border-slate-200'
              }`}
            >
              <div className="space-y-1">
                <div className="text-slate-500">
                  {lang === 'bn' ? 'সরবরাহকারী / বিভাগ' : 'Party / Department'}
                </div>
                <div className="font-semibold text-sm text-slate-900">{customParty}</div>
                {supplier?.mobile && (
                  <div className="font-mono text-slate-600">{supplier.mobile}</div>
                )}
                {supplier?.address && <div className="text-slate-500">{supplier.address}</div>}
                {doc.department && (
                  <div className="text-slate-600">
                    {lang === 'bn' ? 'বিভাগ:' : 'Dept:'} {doc.department}
                    {doc.requestedBy ? ` · Req by: ${doc.requestedBy}` : ''}
                  </div>
                )}
                {doc.approvedBy && (
                  <div className="text-emerald-700">
                    {lang === 'bn' ? 'অনুমোদন:' : 'Approved By:'} {doc.approvedBy}
                  </div>
                )}
                {doc.receivedBy && (
                  <div className="text-emerald-700">
                    {lang === 'bn' ? 'গ্রহণকারী:' : 'Received By:'} {doc.receivedBy}
                  </div>
                )}
              </div>

              <div className="sm:text-right space-y-1">
                {doc.linkedPrnRef && (
                  <div>
                    <span className="text-slate-500">PRN Ref: </span>
                    <span className="font-mono font-semibold text-sky-700">{doc.linkedPrnRef}</span>
                  </div>
                )}
                {doc.linkedPoRef && (
                  <div>
                    <span className="text-slate-500">PO Ref: </span>
                    <span className="font-mono font-semibold text-indigo-700">{doc.linkedPoRef}</span>
                  </div>
                )}
                {doc.linkedGrnRefs && doc.linkedGrnRefs.length > 0 && (
                  <div>
                    <span className="text-slate-500">GRN Ref(s): </span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {doc.linkedGrnRefs.join(', ')}
                    </span>
                  </div>
                )}
                {(doc.warehouseFrom || doc.warehouseTo) && (
                  <div>
                    <span className="text-slate-500">
                      {lang === 'bn' ? 'রুট / গুদাম:' : 'Warehouse Route:'}{' '}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {doc.warehouseFrom || '—'} → {doc.warehouseTo || '—'}
                    </span>
                  </div>
                )}
                {doc.expectedDate && (
                  <div>
                    <span className="text-slate-500">
                      {lang === 'bn' ? 'সম্ভাব্য তারিখ:' : 'Expected Date:'}{' '}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatBDDate(doc.expectedDate, lang)}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'অবস্থা:' : 'Status:'}{' '}
                  </span>
                  <span className="font-semibold capitalize text-slate-900">
                    {doc.status.replace(/_/g, ' ')}
                  </span>
                </div>
                {showPricing && (
                  <div>
                    <span className="text-slate-500">
                      {lang === 'bn' ? 'পেমেন্ট:' : 'Method:'}{' '}
                    </span>
                    <span className="font-semibold text-slate-900">{doc.paymentMethod}</span>
                  </div>
                )}
                {challanRef && (
                  <div>
                    <span className="text-slate-500">
                      {lang === 'bn' ? 'চালান / র‍্যাক:' : 'Challan / Rack:'}{' '}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">{challanRef}</span>
                  </div>
                )}
              </div>
            </div>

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
                  <th className="py-2.5 px-3 font-medium w-12">#</th>
                  <th className="py-2.5 px-3 font-medium">
                    {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description'}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {doc.type === 'PO'
                      ? lang === 'bn'
                        ? 'অর্ডার পরিমাণ'
                        : 'Ordered'
                      : lang === 'bn'
                        ? 'পরিমাণ'
                        : 'Qty'}
                  </th>
                  {hasOrderQtyCols && (
                    <th className="py-2.5 px-3 font-medium text-right">
                      {lang === 'bn' ? 'গৃহীত / বাতিল' : 'Rcvd / Rej'}
                    </th>
                  )}
                  <th className="py-2.5 px-3 font-medium text-right">
                    {lang === 'bn' ? 'বেস ইউনিট' : 'Base Qty'}
                  </th>
                  {showPricing && (
                    <>
                      <th className="py-2.5 px-3 font-medium text-right">
                        {lang === 'bn' ? 'একক দর' : 'Unit Cost'}
                      </th>
                      <th className="py-2.5 px-3 font-medium text-right">
                        {lang === 'bn' ? 'মোট' : 'Total'}
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {doc.items.map((item, i) => (
                  <tr key={i}>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {item.productNumber ? `#${item.productNumber}` : i + 1}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {item.productName}
                      {item.productCode && (
                        <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                          ({item.productCode})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {doc.type === 'PO' ? item.orderedQty ?? item.qty : item.qty} {item.unit}
                    </td>
                    {hasOrderQtyCols && (
                      <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                        {doc.type === 'PO'
                          ? `${item.receivedQty ?? 0}`
                          : `${item.qty}${item.orderedQty ? ` / ${item.orderedQty}` : ''}`}
                        {(item.rejectedQty || 0) > 0 && (
                          <span className="text-rose-600 ml-1">(-{item.rejectedQty})</span>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-500">
                      {item.baseQty}
                    </td>
                    {showPricing && (
                      <>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {formatBDT(item.unitPrice, lang)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900">
                          {formatBDT(item.total, lang)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-center gap-4">
                {showQr && (
                  <div className="p-1.5 border border-slate-200 rounded-lg bg-white">
                    <QrCodeImg value={qrPayload} size={74} />
                  </div>
                )}
                <div className="space-y-2">
                  {showStamp && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 border-2 border-slate-800 text-xs font-mono font-bold tracking-wider text-slate-900">
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{stampLabel}</span>
                    </div>
                  )}
                  {customNote && (
                    <div className="text-xs text-slate-600 max-w-xs">
                      <span className="font-medium text-slate-700">
                        {lang === 'bn' ? 'মন্তব্য:' : 'Note:'}{' '}
                      </span>
                      {customNote}
                    </div>
                  )}
                </div>
              </div>

              {showPricing && (
                <div className="w-64 space-y-1.5 text-xs ml-auto">
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}
                    </span>
                    <span className="font-mono-num">{formatBDT(doc.subtotal, lang)}</span>
                  </div>
                  {doc.discount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        {lang === 'bn' ? 'ছাড়' : 'Discount'}
                      </span>
                      <span className="font-mono-num">-{formatBDT(doc.discount, lang)}</span>
                    </div>
                  )}
                  {doc.charges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">
                        {lang === 'bn' ? 'অতিরিক্ত খরচ' : 'Charges'}
                      </span>
                      <span className="font-mono-num">{formatBDT(doc.charges, lang)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-slate-300">
                    <span>{lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}</span>
                    <span className="font-mono-num">{formatBDT(doc.totalAmount, lang)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                    <span className="font-mono-num">{formatBDT(doc.paidAmount, lang)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-amber-700">
                    <span>{lang === 'bn' ? 'বাকি' : 'Balance Due'}</span>
                    <span className="font-mono-num">{formatBDT(doc.dueAmount, lang)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-10 border-t border-slate-200 flex flex-wrap items-end justify-between gap-6 text-xs text-slate-600">
              <div className="text-center border-t border-slate-400 pt-1.5 min-w-[140px]">
                {leftSignLabel}
              </div>
              <div className="text-center text-[11px] text-slate-400 max-w-xs">
                {shop.invoiceFooter}
              </div>
              <div className="text-center border-t border-slate-400 pt-1.5 min-w-[140px] font-medium text-slate-800">
                {rightSignLabel}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
