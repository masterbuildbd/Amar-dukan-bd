import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Download,
  Printer,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatDDMMYYYY, getPackingSizeLabel } from '../../lib/erpViews';
import { exportRowsToExcel } from '../../lib/exportUtils';
import { formatShopMoney, getShopTaxConfig } from '../../lib/countryTax';
import { formatBDDate, todayISO } from '../../lib/i18n';
import { encryptInvoiceQrPayload } from '../../lib/invoiceCrypto';
import { amountToInvoiceWords } from '../../lib/invoiceFormatting';
import { triggerPrint } from '../../lib/printUtils';
import { Product, Purchase, PurchaseDocumentType, Shop, Supplier } from '../../types';
import { PrintPortal } from '../PrintPortal';
import { InvoiceQrBlock } from './InvoiceQrBlock';
import { StandardPrintSheet } from './StandardPrintSheet';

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
  products?: Product[];
  initialLang: 'en' | 'bn';
  onClose: () => void;
}

export const CustomDocumentInvoice: React.FC<CustomDocumentInvoiceProps> = ({
  doc,
  shop,
  supplier,
  products = [],
  initialLang,
  onClose,
}) => {
  const meta = WORKFLOW_INVOICE_META[doc.type] || WORKFLOW_INVOICE_META.GRN;

  const [lang, setLang] = useState<'en' | 'bn'>(initialLang);
  const [template, setTemplate] = useState<'sheet' | 'classic' | 'modern' | 'thermal'>('sheet');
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
  const isSheet = template === 'sheet';
  const isThermal = template === 'thermal';
  const isClassic = template === 'classic';
  const shopInitial = (shop.name || 'D').trim().charAt(0).toUpperCase();
  const totalInWords = amountToInvoiceWords(doc.totalAmount, lang);

  if (isSheet) {
    const productById = new Map(products.map((p) => [p.id, p]));
    const docMetaByType: Record<
      PurchaseDocumentType,
      { title: string; noLabel: string; q1: string; q2: string }
    > = {
      PR: { title: 'Purchase Requisition', noLabel: 'PR No', q1: 'Qty Requested', q2: 'Approved' },
      PR_CASH: { title: 'Purchase Requisition', noLabel: 'PR No', q1: 'Qty Requested', q2: 'Approved' },
      PO: { title: 'Purchase Order', noLabel: 'PO No', q1: 'Qty Ordered', q2: 'Received' },
      GRN: { title: 'Goods Receipt Note', noLabel: 'GR No', q1: 'Qty Ordered', q2: 'Qty Received' },
      PENDING_PUTAWAY: { title: 'Goods Receipt Note', noLabel: 'GR No', q1: 'Qty Ordered', q2: 'Qty Received' },
      TRANSFER_OUTBOUND: { title: 'Transfer Out', noLabel: 'Transfer Out No', q1: 'Qty Sent', q2: 'Received' },
      TRANSFER_INBOUND: { title: 'Transfer In', noLabel: 'Transfer In No', q1: 'Qty Sent', q2: 'Qty Received' },
      PURCHASE: { title: 'Purchase Invoice', noLabel: 'Ref No', q1: 'Qty Ordered', q2: 'Received' },
      RETURN: { title: 'Return Outward', noLabel: 'Return No', q1: 'Qty', q2: 'Returned' },
      RETURN_OUTWARD: { title: 'Return Outward', noLabel: 'Return No', q1: 'Qty', q2: 'Returned' },
      RETURN_INWARD: { title: 'Return Inward', noLabel: 'Return No', q1: 'Qty', q2: 'Received' },
    };
    const cfg = docMetaByType[doc.type] || docMetaByType.GRN;
    const isTransfer = doc.type === 'TRANSFER_INBOUND' || doc.type === 'TRANSFER_OUTBOUND';
    const locationDisplay = isTransfer
      ? `${doc.warehouseFrom || '—'} → ${doc.warehouseTo || '—'}`
      : doc.warehouseTo || doc.warehouseFrom || shop.warehouses?.[0] || 'Main Store';
    const statusText = doc.status
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

    const sheetRows = doc.items.map((item, idx) => {
      const prod = productById.get(item.productId);
      const itemNo =
        item.productNumber || prod?.productNumber || item.productCode || prod?.code || '—';
      const itemName = item.productName || prod?.nameEn || 'Item';
      const itemNameOtherLang = prod?.nameBn || '';
      const packingSize = prod ? getPackingSizeLabel(prod) : `${item.unit || 'unit'}`;
      const uom = item.unit || prod?.baseUnit || 'Unit';
      const qtyPrimary = item.orderedQty ?? item.qty ?? 0;
      const qtySecondary =
        doc.type === 'PR' || doc.type === 'PR_CASH'
          ? doc.status === 'approved' || doc.status === 'converted_to_po' || doc.status === 'received'
            ? item.orderedQty ?? item.qty ?? 0
            : 0
          : item.receivedQty ?? (doc.type === 'GRN' || doc.type === 'PURCHASE' ? item.qty ?? 0 : 0);
      return {
        idx: idx + 1,
        itemNo,
        itemName,
        itemNameOtherLang,
        packingSize,
        uom,
        qtyPrimary,
        qtySecondary,
        remark: doc.items.length === 1 && doc.note ? doc.note : '',
      };
    });

    const subtitleParts = [
      doc.linkedPoRef && doc.type !== 'PO' ? `PO No: ${doc.linkedPoRef}` : '',
      doc.linkedPrnRef && doc.type !== 'PR' && doc.type !== 'PR_CASH' ? `PR No: ${doc.linkedPrnRef}` : '',
      !isTransfer && doc.supplierName && !doc.supplierName.startsWith('Pending')
        ? `Supplier: ${doc.supplierName}`
        : '',
    ].filter(Boolean);

    return (
      <PrintPortal>
        <div
          data-print-overlay="true"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-start justify-center p-2 sm:p-5 overflow-y-auto overflow-x-hidden print:static print:block print:overflow-visible print:bg-white print:p-0"
          onClick={onClose}
        >
          <StandardPrintSheet
            title={cfg.title}
            docNoLabel={cfg.noLabel}
            docNo={doc.referenceNo}
            date={formatDDMMYYYY(doc.date)}
            departmentName={doc.department || 'Operation'}
            locationName={locationDisplay}
            status={statusText}
            subtitleMeta={subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined}
            qtyPrimaryLabel={cfg.q1}
            qtySecondaryLabel={cfg.q2}
            rows={sheetRows}
            exportFileName={`${cfg.noLabel.replace(/\s+/g, '')}-${doc.referenceNo}`}
            onClose={onClose}
            toolbarLeft={
              <div className="erp-segmented">
                {(['sheet', 'modern', 'classic', 'thermal'] as const).map((tpl) => (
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
                    {tpl === 'sheet'
                      ? 'Print Sheet'
                      : tpl === 'thermal'
                        ? '80mm Thermal'
                        : tpl}
                  </button>
                ))}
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
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center p-3 sm:p-5 overflow-y-auto print:static print:block print:overflow-visible print:bg-white print:p-0"
    >
      <div
        data-print-card="true"
        className={`bg-white border border-slate-200 rounded-2xl shadow-2xl w-full my-4 sm:my-6 p-4 sm:p-6 space-y-5 print:shadow-none print:border-none print:rounded-none print:max-w-none print:my-0 print:p-0 ${
          isThermal ? 'max-w-md' : 'max-w-[820px]'
        }`}
      >
        {/* Modal Toolbar (Hidden on Print) */}
        <div className="space-y-3 pb-4 border-b border-slate-200 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="erp-segmented">
                {(['sheet', 'modern', 'classic', 'thermal'] as const).map((tpl) => (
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
                    {tpl === 'sheet'
                      ? 'Print Sheet'
                      : tpl === 'thermal'
                        ? '80mm Thermal'
                        : tpl}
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
                onClick={() => triggerPrint({ mode: isThermal ? 'thermal' : 'portrait' })}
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
          <div
            data-print-sheet="thermal"
            className="max-w-[320px] mx-auto font-mono text-[11px] text-slate-900 space-y-3 border border-dashed border-slate-300 bg-white px-5 py-5 print:border-none print:p-0"
          >
            <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3">
              <div className="text-sm font-bold">{shop.name}</div>
              <div className="text-[10px] text-slate-600">{shop.address}</div>
              <div className="text-[10px] text-slate-600">{shop.mobile}</div>
              <div className="pt-1.5 font-bold uppercase tracking-widest border-t border-dotted border-slate-300 mt-1.5">
                {customTitle}
              </div>
            </div>

            <div className="space-y-1 text-[10px] border-b border-dashed border-slate-400 pb-2.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Ref:</span>
                <span className="font-bold">{doc.referenceNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span>{formatBDDate(doc.date, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Party:</span>
                <span className="truncate max-w-[180px] text-right font-semibold">{customParty}</span>
              </div>
              {(doc.warehouseFrom || doc.warehouseTo) && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Route:</span>
                  <span className="truncate max-w-[180px] text-right">
                    {doc.warehouseFrom || '-'} → {doc.warehouseTo || '-'}
                  </span>
                </div>
              )}
              {challanRef && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Ref/Bin:</span>
                  <span>{challanRef}</span>
                </div>
              )}
            </div>

            <table className="w-full text-[10px]">
              <thead>
                <tr className="border-b border-dashed border-slate-400 text-left text-slate-600">
                  <th className="py-1.5 font-semibold">Item</th>
                  <th className="py-1.5 text-right font-semibold">Qty</th>
                  {showPricing && <th className="py-1.5 text-right font-semibold">Total</th>}
                </tr>
              </thead>
              <tbody>
                {doc.items.map((item, idx) => (
                  <tr key={idx} className="border-b border-dotted border-slate-200">
                    <td className="py-1.5 pr-1 font-medium">{item.productName}</td>
                    <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
                      {item.qty} {item.unit}
                    </td>
                    {showPricing && (
                      <td className="py-1.5 text-right whitespace-nowrap tabular-nums font-semibold">
                        {formatShopMoney(item.total, shop, lang)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {showPricing && (
              <div className="space-y-1 pt-2 border-t border-dashed border-slate-400 text-[11px]">
                <div className="flex justify-between font-bold text-xs">
                  <span>{lang === 'bn' ? 'সর্বমোট' : 'Total'}</span>
                  <span className="tabular-nums">{formatShopMoney(doc.totalAmount, shop, lang)}</span>
                </div>
                {doc.paidAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                    <span className="tabular-nums">{formatShopMoney(doc.paidAmount, shop, lang)}</span>
                  </div>
                )}
                {doc.dueAmount > 0 && (
                  <div className="flex justify-between font-semibold">
                    <span>{lang === 'bn' ? 'বাকি' : 'Due'}</span>
                    <span className="tabular-nums">{formatShopMoney(doc.dueAmount, shop, lang)}</span>
                  </div>
                )}
              </div>
            )}

            {showQr && <InvoiceQrBlock value={qrPayload} lang={lang} variant="thermal" />}

            {customNote && (
              <div className="text-center text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-300">
                {customNote}
              </div>
            )}
          </div>
        ) : isClassic ? (
          /* ───────── CLASSIC FORMAL LETTERHEAD DOCUMENT ───────── */
          <div className="bg-white border border-slate-800 p-1.5 print:border-slate-900">
            <div className="border border-slate-300 p-5 sm:p-8 space-y-6 text-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b-4 border-double border-slate-800">
                <div className="flex items-center gap-4 min-w-0">
                  {shop.logoUrl ? (
                    <img
                      src={shop.logoUrl}
                      alt={shop.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 object-cover border border-slate-400 p-0.5 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 border-2 border-slate-800 flex items-center justify-center font-serif-classic text-2xl font-bold text-slate-900 shrink-0">
                      {shopInitial}
                    </div>
                  )}
                  <div>
                    <h2 className="font-serif-classic text-2xl font-bold text-slate-900 leading-tight">
                      {shop.name}
                    </h2>
                    {shop.invoiceHeader && (
                      <div className="text-xs italic text-slate-600 mt-0.5">{shop.invoiceHeader}</div>
                    )}
                    <div className="text-[11px] text-slate-600 mt-1">
                      {shop.address} · {shop.mobile}
                    </div>
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div className="font-serif-classic text-lg font-bold text-slate-900">
                    {customTitle}
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-800">
                    {doc.referenceNo}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {formatBDDate(doc.date, lang)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-400 divide-y sm:divide-y-0 sm:divide-x divide-slate-400 text-xs">
                <div className="p-4 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    {lang === 'bn' ? 'সরবরাহকারী / বিভাগ' : 'Party / Department'}
                  </div>
                  <div className="font-serif-classic text-base font-bold text-slate-900">
                    {customParty}
                  </div>
                  {supplier?.mobile && (
                    <div className="font-mono text-[11px] text-slate-700">{supplier.mobile}</div>
                  )}
                  {supplier?.address && <div className="text-[11px] text-slate-600">{supplier.address}</div>}
                  {doc.department && (
                    <div className="text-[11px] text-slate-600">
                      {lang === 'bn' ? 'বিভাগ:' : 'Dept:'} {doc.department}
                      {doc.requestedBy ? ` · Req by: ${doc.requestedBy}` : ''}
                    </div>
                  )}
                  {doc.approvedBy && (
                    <div className="text-[11px] text-slate-800 font-medium">
                      {lang === 'bn' ? 'অনুমোদন:' : 'Approved By:'} {doc.approvedBy}
                    </div>
                  )}
                  {doc.receivedBy && (
                    <div className="text-[11px] text-slate-800 font-medium">
                      {lang === 'bn' ? 'গ্রহণকারী:' : 'Received By:'} {doc.receivedBy}
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-1.5 text-[11px]">
                  {doc.linkedPrnRef && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">PRN Ref:</span>
                      <span className="font-mono font-semibold text-slate-900">{doc.linkedPrnRef}</span>
                    </div>
                  )}
                  {doc.linkedPoRef && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">PO Ref:</span>
                      <span className="font-mono font-semibold text-slate-900">{doc.linkedPoRef}</span>
                    </div>
                  )}
                  {doc.linkedGrnRefs && doc.linkedGrnRefs.length > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">GRN Ref(s):</span>
                      <span className="font-mono font-semibold text-slate-900 text-right">
                        {doc.linkedGrnRefs.join(', ')}
                      </span>
                    </div>
                  )}
                  {(doc.warehouseFrom || doc.warehouseTo) && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{lang === 'bn' ? 'রুট / গুদাম:' : 'Route:'}</span>
                      <span className="font-semibold text-slate-900 text-right">
                        {doc.warehouseFrom || '—'} → {doc.warehouseTo || '—'}
                      </span>
                    </div>
                  )}
                  {doc.expectedDate && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{lang === 'bn' ? 'সম্ভাব্য তারিখ:' : 'Expected:'}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatBDDate(doc.expectedDate, lang)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{lang === 'bn' ? 'অবস্থা:' : 'Status:'}</span>
                    <span className="font-semibold capitalize text-slate-900">
                      {doc.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {showPricing && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{lang === 'bn' ? 'পেমেন্ট:' : 'Method:'}</span>
                      <span className="font-semibold text-slate-900">{doc.paymentMethod}</span>
                    </div>
                  )}
                  {challanRef && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{lang === 'bn' ? 'চালান / র‍্যাক:' : 'Challan / Bin:'}</span>
                      <span className="font-mono font-semibold text-slate-900">{challanRef}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left text-xs border border-slate-400 border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b-2 border-slate-800 text-slate-800">
                      <th className="py-2.5 px-3 font-semibold border-r border-slate-300 w-10 text-center">#</th>
                      <th className="py-2.5 px-3 font-semibold border-r border-slate-300">
                        {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Description of Goods'}
                      </th>
                      <th className="py-2.5 px-3 font-semibold border-r border-slate-300 text-right">
                        {doc.type === 'PO' ? (lang === 'bn' ? 'অর্ডার পরিমাণ' : 'Ordered') : lang === 'bn' ? 'পরিমাণ' : 'Qty'}
                      </th>
                      {hasOrderQtyCols && (
                        <th className="py-2.5 px-3 font-semibold border-r border-slate-300 text-right">
                          {lang === 'bn' ? 'গৃহীত / অর্ডার' : 'Rcvd / Ord'}
                        </th>
                      )}
                      <th className="py-2.5 px-3 font-semibold border-r border-slate-300 text-right">
                        {lang === 'bn' ? 'বেস ইউনিট' : 'Base Qty'}
                      </th>
                      {showPricing && (
                        <>
                          <th className="py-2.5 px-3 font-semibold border-r border-slate-300 text-right">
                            {lang === 'bn' ? 'একক দর' : 'Unit Cost'}
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right">
                            {lang === 'bn' ? 'মোট' : 'Amount'}
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {doc.items.map((item, i) => (
                      <tr key={i}>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-500 border-r border-slate-200">
                          {item.productNumber ? `${item.productNumber}` : i + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 border-r border-slate-200">
                          {item.productName}
                          {item.productCode && (
                            <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                              ({item.productCode})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num border-r border-slate-200 whitespace-nowrap">
                          {doc.type === 'PO' ? item.orderedQty ?? item.qty : item.qty} {item.unit}
                        </td>
                        {hasOrderQtyCols && (
                          <td className="py-2.5 px-3 text-right font-mono-num border-r border-slate-200 whitespace-nowrap">
                            {doc.type === 'PO'
                              ? `${item.receivedQty ?? 0}`
                              : `${item.qty}${item.orderedQty ? ` / ${item.orderedQty}` : ''}`}
                            {(item.rejectedQty || 0) > 0 && (
                              <span className="text-rose-700 ml-1">(-{item.rejectedQty})</span>
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right font-mono-num text-slate-500 border-r border-slate-200">
                          {item.baseQty}
                        </td>
                        {showPricing && (
                          <>
                            <td className="py-2.5 px-3 text-right font-mono-num border-r border-slate-200 whitespace-nowrap">
                              {formatShopMoney(item.unitPrice, shop, lang)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {formatShopMoney(item.total, shop, lang)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-6 pt-1">
                <div className="space-y-3.5 max-w-[340px]">
                  {showStamp && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 border border-slate-800 text-[11px] font-mono font-bold tracking-widest text-slate-900">
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{stampLabel}</span>
                    </div>
                  )}
                  {showPricing && (
                    <div className="border-t border-b border-slate-300 py-2">
                      <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                        {lang === 'bn' ? 'কথায় মোট পরিমাণ' : 'Amount in Words'}
                      </div>
                      <div className="font-serif-classic italic text-sm text-slate-900 mt-0.5 leading-snug">
                        {totalInWords}
                      </div>
                    </div>
                  )}
                  {showQr && <InvoiceQrBlock value={qrPayload} lang={lang} variant="classic" />}
                  {customNote && (
                    <div className="text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-800">{lang === 'bn' ? 'মন্তব্য:' : 'Note:'} </span>
                      {customNote}
                    </div>
                  )}
                </div>

                {showPricing && (
                  <div className="w-72 space-y-1.5 text-xs ml-auto">
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-600">{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                      <span className="font-mono-num">{formatShopMoney(doc.subtotal, shop, lang)}</span>
                    </div>
                    {doc.discount > 0 && (
                      <div className="flex justify-between py-0.5">
                        <span className="text-slate-600">{lang === 'bn' ? 'ছাড়' : 'Less: Discount'}</span>
                        <span className="font-mono-num">-{formatShopMoney(doc.discount, shop, lang)}</span>
                      </div>
                    )}
                    {(() => {
                      const taxCfg = getShopTaxConfig(shop);
                      const taxVal =
                        typeof doc.vatAmount === 'number' && doc.vatAmount > 0
                          ? doc.vatAmount
                          : taxCfg.taxRate > 0 && doc.subtotal > 0
                            ? Number((((Math.max(0, doc.subtotal - (doc.discount || 0))) * taxCfg.taxRate) / 100).toFixed(2))
                            : 0;
                      return taxVal > 0 ? (
                        <div className="flex justify-between py-0.5">
                          <span className="text-slate-600">
                            {taxCfg.taxLabel} ({taxCfg.taxRate}%)
                          </span>
                          <span className="font-mono-num">{formatShopMoney(taxVal, shop, lang)}</span>
                        </div>
                      ) : null;
                    })()}
                    {doc.charges > 0 && (
                      <div className="flex justify-between py-0.5">
                        <span className="text-slate-600">{lang === 'bn' ? 'অতিরিক্ত খরচ' : 'Charges'}</span>
                        <span className="font-mono-num">{formatShopMoney(doc.charges, shop, lang)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-sm py-2 mt-1 border-t border-slate-800 border-b-4 border-double border-b-slate-900 text-slate-900">
                      <span className="font-serif-classic tracking-wide">
                        {lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}
                      </span>
                      <span className="font-mono-num">{formatShopMoney(doc.totalAmount, shop, lang)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 text-slate-700">
                      <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid Amount'}</span>
                      <span className="font-mono-num font-semibold">{formatShopMoney(doc.paidAmount, shop, lang)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-300">
                      <span>{lang === 'bn' ? 'বাকি' : 'Balance Due'}</span>
                      <span className="font-mono-num">{formatShopMoney(doc.dueAmount, shop, lang)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-10 border-t border-slate-300 flex flex-wrap items-end justify-between gap-6 text-xs text-slate-600">
                <div className="text-center border-t border-slate-700 pt-1.5 min-w-[155px] text-[11px] font-medium text-slate-800">
                  {leftSignLabel}
                </div>
                <div className="text-center text-[11px] italic text-slate-500 max-w-xs">
                  {shop.invoiceFooter}
                </div>
                <div className="text-center border-t border-slate-700 pt-1.5 min-w-[160px] text-[11px] font-semibold text-slate-900">
                  {rightSignLabel}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ───────── MODERN ARCHITECTURAL DOCUMENT ───────── */
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-slate-900 print:overflow-visible print:border-none print:rounded-none">
            <div className="h-2 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-700" />
            <div className="p-5 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b border-slate-200">
                <div className="flex items-start gap-3.5 min-w-0">
                  {shop.logoUrl ? (
                    <img
                      src={shop.logoUrl}
                      alt={shop.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-display text-lg font-bold shrink-0">
                      {shopInitial}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-xl font-display font-bold tracking-tight text-slate-900 leading-tight">
                      {shop.name}
                    </h2>
                    {shop.invoiceHeader && (
                      <div className="text-xs font-medium text-emerald-800 mt-0.5">
                        {shop.invoiceHeader}
                      </div>
                    )}
                    <div className="text-xs text-slate-500 mt-1">
                      {shop.address} · {shop.mobile}
                    </div>
                  </div>
                </div>

                <div className="sm:text-right space-y-1 shrink-0 max-w-[280px]">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700 leading-snug">
                    {customTitle}
                  </div>
                  <div className="text-xl font-mono font-semibold text-slate-900">
                    {doc.referenceNo}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {formatBDDate(doc.date, lang)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-6 border-b border-slate-100 text-xs">
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {lang === 'bn' ? 'সরবরাহকারী / বিভাগ' : 'Party / Department'}
                  </div>
                  <div className="text-base font-display font-semibold text-slate-900">
                    {customParty}
                  </div>
                  {supplier?.mobile && <div className="font-mono text-slate-600">{supplier.mobile}</div>}
                  {supplier?.address && <div className="text-slate-500">{supplier.address}</div>}
                  {doc.department && (
                    <div className="text-slate-600">
                      {lang === 'bn' ? 'বিভাগ:' : 'Dept:'} {doc.department}
                      {doc.requestedBy ? ` · Req by: ${doc.requestedBy}` : ''}
                    </div>
                  )}
                  {doc.approvedBy && (
                    <div className="text-emerald-700 font-medium">
                      {lang === 'bn' ? 'অনুমোদন:' : 'Approved By:'} {doc.approvedBy}
                    </div>
                  )}
                  {doc.receivedBy && (
                    <div className="text-emerald-700 font-medium">
                      {lang === 'bn' ? 'গ্রহণকারী:' : 'Received By:'} {doc.receivedBy}
                    </div>
                  )}
                </div>

                <div className="sm:text-right space-y-1.5">
                  {doc.linkedPrnRef && (
                    <div>
                      <span className="text-slate-400">PRN Ref: </span>
                      <span className="font-mono font-semibold text-slate-900">{doc.linkedPrnRef}</span>
                    </div>
                  )}
                  {doc.linkedPoRef && (
                    <div>
                      <span className="text-slate-400">PO Ref: </span>
                      <span className="font-mono font-semibold text-slate-900">{doc.linkedPoRef}</span>
                    </div>
                  )}
                  {doc.linkedGrnRefs && doc.linkedGrnRefs.length > 0 && (
                    <div>
                      <span className="text-slate-400">GRN Ref(s): </span>
                      <span className="font-mono font-semibold text-emerald-700">
                        {doc.linkedGrnRefs.join(', ')}
                      </span>
                    </div>
                  )}
                  {(doc.warehouseFrom || doc.warehouseTo) && (
                    <div>
                      <span className="text-slate-400">{lang === 'bn' ? 'রুট / গুদাম:' : 'Route:'} </span>
                      <span className="font-semibold text-slate-900">
                        {doc.warehouseFrom || '—'} → {doc.warehouseTo || '—'}
                      </span>
                    </div>
                  )}
                  {doc.expectedDate && (
                    <div>
                      <span className="text-slate-400">{lang === 'bn' ? 'সম্ভাব্য তারিখ:' : 'Expected:'} </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatBDDate(doc.expectedDate, lang)}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-400">{lang === 'bn' ? 'অবস্থা:' : 'Status:'} </span>
                    <span className="font-semibold capitalize text-slate-900">
                      {doc.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {showPricing && (
                    <div>
                      <span className="text-slate-400">{lang === 'bn' ? 'পেমেন্ট:' : 'Method:'} </span>
                      <span className="font-semibold text-slate-900">{doc.paymentMethod}</span>
                    </div>
                  )}
                  {challanRef && (
                    <div>
                      <span className="text-slate-400">{lang === 'bn' ? 'চালান / র‍্যাক:' : 'Challan / Rack:'} </span>
                      <span className="font-mono font-semibold text-slate-900">{challanRef}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 print:overflow-visible print:rounded-none">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px] tracking-wide">
                      <th className="py-3 px-3.5 font-semibold w-10">#</th>
                      <th className="py-3 px-3.5 font-semibold">
                        {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description'}
                      </th>
                      <th className="py-3 px-3.5 font-semibold text-right">
                        {doc.type === 'PO' ? (lang === 'bn' ? 'অর্ডার পরিমাণ' : 'Ordered') : lang === 'bn' ? 'পরিমাণ' : 'Qty'}
                      </th>
                      {hasOrderQtyCols && (
                        <th className="py-3 px-3.5 font-semibold text-right">
                          {lang === 'bn' ? 'গৃহীত / অর্ডার' : 'Rcvd / Ord'}
                        </th>
                      )}
                      <th className="py-3 px-3.5 font-semibold text-right">
                        {lang === 'bn' ? 'বেস ইউনিট' : 'Base Qty'}
                      </th>
                      {showPricing && (
                        <>
                          <th className="py-3 px-3.5 font-semibold text-right">
                            {lang === 'bn' ? 'একক দর' : 'Unit Cost'}
                          </th>
                          <th className="py-3 px-3.5 font-semibold text-right">
                            {lang === 'bn' ? 'মোট' : 'Total'}
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doc.items.map((item, i) => (
                      <tr key={i} className="even:bg-slate-50/60">
                        <td className="py-3 px-3.5 font-mono text-slate-400">
                          {item.productNumber ? `${item.productNumber}` : String(i + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-3.5 font-medium text-slate-900">
                          {item.productName}
                          {item.productCode && (
                            <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                              ({item.productCode})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                          {doc.type === 'PO' ? item.orderedQty ?? item.qty : item.qty} {item.unit}
                        </td>
                        {hasOrderQtyCols && (
                          <td className="py-3 px-3.5 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                            {doc.type === 'PO'
                              ? `${item.receivedQty ?? 0}`
                              : `${item.qty}${item.orderedQty ? ` / ${item.orderedQty}` : ''}`}
                            {(item.rejectedQty || 0) > 0 && (
                              <span className="text-rose-600 ml-1">(-{item.rejectedQty})</span>
                            )}
                          </td>
                        )}
                        <td className="py-3 px-3.5 text-right font-mono-num text-slate-500">
                          {item.baseQty}
                        </td>
                        {showPricing && (
                          <>
                            <td className="py-3 px-3.5 text-right font-mono-num text-slate-600 whitespace-nowrap">
                              {formatShopMoney(item.unitPrice, shop, lang)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {formatShopMoney(item.total, shop, lang)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-6 pt-1">
                <div className="space-y-3.5 max-w-[340px]">
                  {showQr && <InvoiceQrBlock value={qrPayload} lang={lang} variant="modern" />}
                  {showStamp && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-300 bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-800">
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{stampLabel}</span>
                    </div>
                  )}
                  {showPricing && (
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                        {lang === 'bn' ? 'কথায় মোট পরিমাণ' : 'Amount in Words'}
                      </div>
                      <div className="text-xs italic text-slate-600 leading-relaxed">
                        {totalInWords}
                      </div>
                    </div>
                  )}
                  {customNote && (
                    <div className="text-xs text-slate-600">
                      <span className="font-medium text-slate-800">{lang === 'bn' ? 'মন্তব্য:' : 'Note:'} </span>
                      {customNote}
                    </div>
                  )}
                </div>

                {showPricing && (
                  <div className="w-72 space-y-2 text-xs ml-auto">
                    <div className="flex justify-between px-1">
                      <span className="text-slate-500">{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                      <span className="font-mono-num">{formatShopMoney(doc.subtotal, shop, lang)}</span>
                    </div>
                    {doc.discount > 0 && (
                      <div className="flex justify-between px-1">
                        <span className="text-slate-500">{lang === 'bn' ? 'ছাড়' : 'Discount'}</span>
                        <span className="font-mono-num">-{formatShopMoney(doc.discount, shop, lang)}</span>
                      </div>
                    )}
                    {(() => {
                      const taxCfg = getShopTaxConfig(shop);
                      const taxVal =
                        typeof doc.vatAmount === 'number' && doc.vatAmount > 0
                          ? doc.vatAmount
                          : taxCfg.taxRate > 0 && doc.subtotal > 0
                            ? Number((((Math.max(0, doc.subtotal - (doc.discount || 0))) * taxCfg.taxRate) / 100).toFixed(2))
                            : 0;
                      return taxVal > 0 ? (
                        <div className="flex justify-between px-1">
                          <span className="text-slate-500">
                            {taxCfg.taxLabel} ({taxCfg.taxRate}%)
                          </span>
                          <span className="font-mono-num">{formatShopMoney(taxVal, shop, lang)}</span>
                        </div>
                      ) : null;
                    })()}
                    {doc.charges > 0 && (
                      <div className="flex justify-between px-1">
                        <span className="text-slate-500">{lang === 'bn' ? 'অতিরিক্ত খরচ' : 'Charges'}</span>
                        <span className="font-mono-num">{formatShopMoney(doc.charges, shop, lang)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between bg-slate-900 text-white px-3.5 py-2.5 rounded-lg font-semibold text-sm">
                      <span>{lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}</span>
                      <span className="font-mono-num">{formatShopMoney(doc.totalAmount, shop, lang)}</span>
                    </div>
                    <div className="flex justify-between px-1 text-emerald-700 font-medium">
                      <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                      <span className="font-mono-num">{formatShopMoney(doc.paidAmount, shop, lang)}</span>
                    </div>
                    <div className="flex justify-between px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-900">
                      <span>{lang === 'bn' ? 'বাকি' : 'Balance Due'}</span>
                      <span
                        className={`font-mono-num ${
                          doc.dueAmount > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatShopMoney(doc.dueAmount, shop, lang)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-8 border-t border-slate-200 flex flex-wrap items-end justify-between gap-6 text-xs text-slate-600">
                <div className="text-center min-w-[150px]">
                  <div className="border-b border-slate-400 h-8 mb-1.5" />
                  <div className="text-[11px] font-medium text-slate-700">{leftSignLabel}</div>
                </div>
                <div className="text-center text-[11px] text-slate-400 max-w-xs">
                  {shop.invoiceFooter}
                </div>
                <div className="text-center min-w-[160px]">
                  <div className="border-b border-slate-400 h-8 mb-1.5" />
                  <div className="text-[11px] font-semibold text-slate-900">{rightSignLabel}</div>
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
