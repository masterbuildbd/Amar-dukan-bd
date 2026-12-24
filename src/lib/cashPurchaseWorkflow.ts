import { convertToBaseQty, getEffectiveUnitConversions } from './units';
import { Product, Purchase, PurchaseItem } from '../types';

export type ShopModuleTag = 'pos' | 'inventory' | 'purchases' | 'barcodes';

export const ALL_SELL_AND_OPS_MODULES: ShopModuleTag[] = [
  'pos',
  'inventory',
  'purchases',
  'barcodes',
];

export function ensureAllSellAndModuleAccess(
  existingModules?: ShopModuleTag[]
): ShopModuleTag[] {
  const merged = new Set<ShopModuleTag>(existingModules || []);
  for (const mod of ALL_SELL_AND_OPS_MODULES) {
    merged.add(mod);
  }
  return Array.from(merged);
}

export function generateNextCashPrnNumber(
  existingPurchases: Array<Pick<Purchase, 'referenceNo' | 'type'>>
): string {
  let maxNum = 0;
  for (const p of existingPurchases) {
    const ref = (p.referenceNo || '').toUpperCase();
    if (!ref.includes('PRN') && p.type !== 'PR' && p.type !== 'PR_CASH') continue;
    const matches = ref.match(/\d+/g);
    if (!matches || matches.length === 0) continue;
    const lastNum = Number(matches[matches.length - 1]);
    if (Number.isFinite(lastNum) && lastNum > maxNum) {
      maxNum = lastNum;
    }
  }
  return `PRN-${String(maxNum + 1).padStart(5, '0')}`;
}

export function formatCashPurchaseItemId(
  product: Pick<Product, 'productNumber' | 'code'>,
  fallbackIndex: number
): string {
  const raw = (product.productNumber || '').trim();
  if (/^\d+$/.test(raw)) {
    return raw.padStart(6, '0');
  }
  const codeDigits = (product.code || '').match(/\d+/g)?.join('');
  if (codeDigits) {
    return codeDigits.slice(-6).padStart(6, '0');
  }
  return String(fallbackIndex + 1).padStart(6, '0');
}

export interface CashPurchaseDraftEntry {
  product: Product;
  qty: number;
  price: number;
  unit: string;
  expiryDate: string;
  remark: string;
}

export function computeCashPurchaseEntries(
  products: Product[],
  qtyMap: Record<string, string>,
  priceMap: Record<string, string>,
  uomMap: Record<string, string>,
  expiryMap: Record<string, string>,
  remarkMap: Record<string, string>,
  defaultExpiryDate: string
): CashPurchaseDraftEntry[] {
  const list: CashPurchaseDraftEntry[] = [];
  for (const p of products) {
    const qty = Number(qtyMap[p.id] || 0);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const rawPrice = priceMap[p.id];
    const unitPrice =
      rawPrice !== undefined && rawPrice !== ''
        ? Math.max(0, Number(rawPrice) || 0)
        : Math.max(0, Number(p.purchasePrice) || 0);
    const unit = uomMap[p.id] || p.baseUnit || 'PCS';
    const expiryDate = (expiryMap[p.id] || defaultExpiryDate || '').trim();
    const remark = (remarkMap[p.id] || '').trim();
    list.push({ product: p, qty, price: unitPrice, unit, expiryDate, remark });
  }
  return list;
}

export function buildReceivedCashPurchaseItems(
  entries: CashPurchaseDraftEntry[]
): PurchaseItem[] {
  return entries.map((entry, idx) => {
    const p = entry.product;
    const conv = getEffectiveUnitConversions(p);
    const baseQty = convertToBaseQty(entry.qty, entry.unit, p.baseUnit, conv);
    const unitPrice = Number(entry.price.toFixed(2));
    return {
      productId: p.id,
      productName: p.nameEn,
      productNumber: formatCashPurchaseItemId(p, idx),
      productCode: p.code,
      qty: entry.qty,
      orderedQty: entry.qty,
      receivedQty: entry.qty,
      rejectedQty: 0,
      unit: entry.unit,
      baseQty,
      unitPrice,
      total: Number((entry.qty * unitPrice).toFixed(2)),
      expiryDate: entry.expiryDate || undefined,
    };
  });
}

export function shouldCashPurchaseAffectStock(
  docType: Purchase['type'],
  status: Purchase['status']
): boolean {
  return docType === 'PR_CASH' && status === 'received';
}
