import { Product, Purchase, PurchaseItem } from '../types';

export interface GrnLineDraft {
  productId: string;
  itemNo: string;
  itemName: string;
  itemNameOtherLang: string;
  brandName: string;
  packingSize: string;
  uom: string;
  orderedQty: number;
  alreadyReceivedQty: number;
  remainingQty: number;
  qtyReceivedText: string;
  qtyReceived: number;
  unitPrice: number;
  expiryDate: string;
  supplierLotNo: string;
  manufactureDate: string;
  quarantine: boolean;
  productRating: number;
}

export function getItemRemainingQty(item: Pick<PurchaseItem, 'orderedQty' | 'qty' | 'receivedQty'>): number {
  const ordered = item.orderedQty ?? item.qty ?? 0;
  const received = item.receivedQty ?? 0;
  return Math.max(0, Number((ordered - received).toFixed(4)));
}

export function isEligibleSourceDocForGr(doc: Pick<Purchase, 'type' | 'status' | 'items'>): boolean {
  const isOpenPo =
    doc.type === 'PO' && (doc.status === 'ordered' || doc.status === 'partially_received');
  const isApprovedPrn =
    (doc.type === 'PR' || doc.type === 'PR_CASH') &&
    (doc.status === 'approved' || doc.status === 'partially_received');
  if (!isOpenPo && !isApprovedPrn) return false;
  if (!doc.items || doc.items.length === 0) return false;
  return doc.items.some((item) => getItemRemainingQty(item) > 0);
}

export function getEligibleSourceDocsForGr(purchases: Purchase[]): Purchase[] {
  return [...purchases]
    .filter((doc) => isEligibleSourceDocForGr(doc))
    .sort((a, b) => {
      const aIsPo = a.type === 'PO' ? 0 : 1;
      const bIsPo = b.type === 'PO' ? 0 : 1;
      if (aIsPo !== bIsPo) return aIsPo - bIsPo;
      return (
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    });
}

export function formatPoDisplayNo(refNo: string | undefined, variant: 'picker' | 'info' = 'picker'): string {
  const cleaned = (refNo || '').trim();
  if (!cleaned) return '—';
  if (variant === 'info') {
    const poMatch = cleaned.match(/(\d{3,})$/);
    if (cleaned.toUpperCase().startsWith('PON ')) return cleaned;
    if (cleaned.toUpperCase().startsWith('PO-')) return cleaned.replace(/^PO-/i, 'PON ');
    if (cleaned.toUpperCase().startsWith('PO ')) return cleaned.replace(/^PO\s+/i, 'PON ');
    if (poMatch) return `PON ${poMatch[1]}`;
    return cleaned;
  }
  return cleaned;
}

export function formatPoTableNo(refNo: string | undefined): string {
  const cleaned = (refNo || '').trim();
  if (!cleaned) return '—';
  const match = cleaned.match(/^PO[-\s]+(\d+)$/i);
  if (match) return match[1];
  return cleaned;
}

export function splitGrNoParts(refNo: string | undefined): { prefix: string; number: string } | null {
  const cleaned = (refNo || '').trim();
  if (!cleaned || cleaned === '—') return null;
  const grnMatch = cleaned.match(/^GRN[-\s]+(\S+)$/i);
  if (grnMatch) {
    return { prefix: 'GRN', number: grnMatch[1] };
  }
  // Legacy demo fallback where a GRN record had a PO-style code
  const legacyDigits = cleaned.match(/(\d{4,})$/);
  if (legacyDigits && /-PO-/i.test(cleaned)) {
    return { prefix: 'GRN', number: legacyDigits[1].padStart(6, '0') };
  }
  return { prefix: '', number: cleaned };
}

export function formatGrDisplayNo(refNo: string | undefined): string {
  const parts = splitGrNoParts(refNo);
  if (!parts) return '—';
  return parts.prefix ? `${parts.prefix} ${parts.number}` : parts.number;
}

export function formatSupplierCode(supplierId: string | undefined, fallbackIndex = 1): string {
  const cleaned = (supplierId || '').trim();
  if (!cleaned) return `SPL ${String(fallbackIndex).padStart(6, '0')}`;
  const digits = cleaned.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase();
  return `SPL ${digits.padStart(6, '0')}`;
}

export function getGrSourceStatusLabel(
  doc: Pick<Purchase, 'type' | 'status'>,
  lang: 'en' | 'bn' = 'en'
): string {
  if (doc.status === 'partially_received') {
    return lang === 'bn' ? 'আংশিক রিসিভড' : 'Partially Received';
  }
  if (doc.type === 'PO' && doc.status === 'ordered') {
    return lang === 'bn' ? 'নিশ্চিত (Confirmed)' : 'Confirmed';
  }
  if ((doc.type === 'PR' || doc.type === 'PR_CASH') && doc.status === 'approved') {
    return lang === 'bn' ? 'অনুমোদিত (Approved)' : 'Approved';
  }
  return doc.status;
}

export function isGrnDashboardRowOpen(
  doc: Pick<Purchase, 'type' | 'status'>,
  sourceDoc?: Pick<Purchase, 'status'>
): boolean {
  if (doc.type === 'GRN') {
    // Mirrors ERP behavior where a GRN tied to a partially received PO stays Open until PO is closed
    return sourceDoc ? sourceDoc.status === 'partially_received' || sourceDoc.status === 'ordered' : false;
  }
  return (
    (doc.type === 'PO' && (doc.status === 'ordered' || doc.status === 'partially_received')) ||
    ((doc.type === 'PR' || doc.type === 'PR_CASH') &&
      (doc.status === 'approved' || doc.status === 'partially_received'))
  );
}

export function buildGrnLineDrafts(
  sourceDoc: Purchase,
  products: Product[],
  defaultExpiryDate: string
): GrnLineDraft[] {
  return sourceDoc.items.map((item) => {
    const prod = products.find((p) => p.id === item.productId);
    const ordered = item.orderedQty ?? item.qty ?? 0;
    const already = item.receivedQty ?? 0;
    const remaining = Math.max(0, Number((ordered - already).toFixed(4)));
    const uom = (item.unit || prod?.baseUnit || 'unit').toUpperCase();
    const packingSize = item.unit || prod?.baseUnit || 'unit';

    return {
      productId: item.productId,
      itemNo: item.productNumber || prod?.productNumber || item.productCode || prod?.code || '—',
      itemName: item.productName || prod?.nameEn || 'Item',
      itemNameOtherLang: prod?.nameBn || '—',
      brandName: prod?.brand?.trim() ? prod.brand : 'N/A',
      packingSize: packingSize.toLowerCase(),
      uom,
      orderedQty: ordered,
      alreadyReceivedQty: already,
      remainingQty: remaining,
      qtyReceivedText: '0',
      qtyReceived: 0,
      unitPrice: item.unitPrice,
      expiryDate: defaultExpiryDate,
      supplierLotNo: '',
      manufactureDate: '',
      quarantine: false,
      productRating: 0,
    };
  });
}

export interface GrnValidationResult {
  valid: boolean;
  receivingLines: GrnLineDraft[];
  errorMessageEn: string;
  errorMessageBn: string;
}

export function validateGrnLines(lines: GrnLineDraft[]): GrnValidationResult {
  const receivingLines = lines.filter((l) => l.qtyReceived > 0);
  if (receivingLines.length === 0) {
    return {
      valid: false,
      receivingLines: [],
      errorMessageEn: 'Please enter Qty Received greater than 0 for at least one item.',
      errorMessageBn: 'অন্তত একটি পণ্যের Qty Received ০-এর বেশি লিখুন।',
    };
  }

  const missingExpiry = receivingLines.filter((l) => !l.expiryDate.trim());
  if (missingExpiry.length > 0) {
    const names = missingExpiry.map((m) => m.itemName).join(', ');
    return {
      valid: false,
      receivingLines,
      errorMessageEn: `Expiry Date is required for every received item. Missing for: ${names}`,
      errorMessageBn: `প্রতিটি রিসিভ করা পণ্যের Expiry Date দেওয়া বাধ্যতামূলক। বাকি আছে: ${names}`,
    };
  }

  const invalidRating = receivingLines.find((l) => l.productRating < 0 || l.productRating > 5);
  if (invalidRating) {
    return {
      valid: false,
      receivingLines,
      errorMessageEn: 'Product rating must be between 0 and 5 stars.',
      errorMessageBn: 'পণ্যের রেটিং ০ থেকে ৫ স্টারের মধ্যে হতে হবে।',
    };
  }

  return {
    valid: true,
    receivingLines,
    errorMessageEn: '',
    errorMessageBn: '',
  };
}

export function getDeliveryHoursTone(hours: number): 'instant' | 'normal' | 'delayed' {
  if (hours <= 0) return 'instant';
  if (hours >= 240) return 'delayed';
  return 'normal';
}

export function formatGrDetailNo(refNo: string | undefined): string {
  const parts = splitGrNoParts(refNo);
  if (!parts || !parts.number) return '—';
  return /^\d+$/.test(parts.number) ? parts.number.padStart(6, '0') : parts.number;
}

export function formatGrnDateTime(isoDate: string | undefined): string {
  const raw = (isoDate || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, yyyy, mm, dd] = match;
    return `${mm}/${dd}/${yyyy} 12:00 AM`;
  }
  const slashMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slashMatch) {
    const [, dd, mm, yyyy] = slashMatch;
    return `${mm}/${dd}/${yyyy} 12:00 AM`;
  }
  return raw;
}

export function formatGrnUomLabel(unit: string | undefined): string {
  const cleaned = (unit || '').trim();
  if (!cleaned) return 'Unit';
  const lower = cleaned.toLowerCase();
  if (lower === 'pcs' || lower === 'pc' || lower === 'piece' || lower === 'pieces') return 'Piece';
  if (lower === 'kg' || lower === 'kgs') return 'Kg';
  if (lower === 'g' || lower === 'gm') return 'Gram';
  if (lower === 'l' || lower === 'ltr' || lower === 'liter') return 'Liter';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

export function deriveGrItemReceiptId(docRefOrId: string | undefined, index: number): string {
  const cleaned = (docRefOrId || '').trim();
  let hash = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    hash = (hash * 31 + cleaned.charCodeAt(i)) % 90000;
  }
  const base = 10000 + Math.abs(hash % 80000);
  return String(base + index);
}

export function getGrnQcStatusLabel(item: Pick<PurchaseItem, 'quarantine'>): 'Released' | 'Quarantine' {
  return item.quarantine ? 'Quarantine' : 'Released';
}

