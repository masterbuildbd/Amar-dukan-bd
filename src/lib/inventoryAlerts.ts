import { LocationTransfer, Product, Purchase } from '../types';

export type ExpiryAlertLevel = 'expired' | 'critical' | 'expiring_soon' | 'ok' | 'none';

export interface ProductExpiryStatus {
  product: Product;
  expiryDate: string;
  daysLeft: number;
  level: ExpiryAlertLevel;
}

export interface ShortReceivedAlertItem {
  key: string;
  sourceRef: string;
  sourceType: string;
  productName: string;
  unit: string;
  expectedQty: number;
  receivedQty: number;
  shortQty: number;
  date: string;
}

export interface InventoryAlertSummary {
  expiredProducts: ProductExpiryStatus[];
  expiringSoonProducts: ProductExpiryStatus[];
  outOfStockProducts: Product[];
  lowStockProducts: Product[];
  shortReceivedItems: ShortReceivedAlertItem[];
  totalAlertCount: number;
}

function parseIsoDayStart(iso: string): number | null {
  const raw = (iso || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number);
  const ts = Date.UTC(y, m - 1, d);
  return Number.isNaN(ts) ? null : ts;
}

export function classifyProductExpiry(
  expiryDate: string | undefined,
  todayIso: string,
  soonThresholdDays = 30
): { level: ExpiryAlertLevel; daysLeft: number | null } {
  if (!expiryDate || !expiryDate.trim()) {
    return { level: 'none', daysLeft: null };
  }
  const expTs = parseIsoDayStart(expiryDate);
  const todayTs = parseIsoDayStart(todayIso);
  if (expTs === null || todayTs === null) {
    return { level: 'none', daysLeft: null };
  }
  const daysLeft = Math.round((expTs - todayTs) / 86400000);
  if (daysLeft < 0) {
    return { level: 'expired', daysLeft };
  }
  if (daysLeft <= 7) {
    return { level: 'critical', daysLeft };
  }
  if (daysLeft <= soonThresholdDays) {
    return { level: 'expiring_soon', daysLeft };
  }
  return { level: 'ok', daysLeft };
}

export function getExpiryLabel(daysLeft: number, lang: 'en' | 'bn' = 'en'): string {
  if (daysLeft < 0) {
    const abs = Math.abs(daysLeft);
    return lang === 'bn' ? `${abs} দিন আগে মেয়াদ শেষ` : `Expired ${abs}d ago`;
  }
  if (daysLeft === 0) {
    return lang === 'bn' ? 'আজ মেয়াদ শেষ' : 'Expires today';
  }
  return lang === 'bn' ? `${daysLeft} দিনে মেয়াদ শেষ` : `Expires in ${daysLeft}d`;
}

export function getInventoryAlertSummary(
  products: Product[],
  purchases: Purchase[],
  transfers: LocationTransfer[],
  todayIso: string,
  soonThresholdDays = 30
): InventoryAlertSummary {
  const expiredProducts: ProductExpiryStatus[] = [];
  const expiringSoonProducts: ProductExpiryStatus[] = [];
  const outOfStockProducts: Product[] = [];
  const lowStockProducts: Product[] = [];

  for (const product of products) {
    const { level, daysLeft } = classifyProductExpiry(
      product.expiryDate,
      todayIso,
      soonThresholdDays
    );
    if (product.expiryDate && daysLeft !== null) {
      if (level === 'expired') {
        expiredProducts.push({ product, expiryDate: product.expiryDate, daysLeft, level });
      } else if (level === 'critical' || level === 'expiring_soon') {
        expiringSoonProducts.push({ product, expiryDate: product.expiryDate, daysLeft, level });
      }
    }

    if (product.currentStock <= 0) {
      outOfStockProducts.push(product);
    } else if (product.currentStock <= product.minStock) {
      lowStockProducts.push(product);
    }
  }

  expiredProducts.sort((a, b) => a.daysLeft - b.daysLeft);
  expiringSoonProducts.sort((a, b) => a.daysLeft - b.daysLeft);

  const shortReceivedItems: ShortReceivedAlertItem[] = [];

  for (const doc of purchases) {
    if (doc.status !== 'partially_received' && doc.type !== 'GRN') continue;
    for (let i = 0; i < (doc.items || []).length; i++) {
      const item = doc.items[i];
      const expected = item.orderedQty ?? item.qty ?? 0;
      const received = item.receivedQty ?? 0;
      const shortQty = Number((expected - received).toFixed(4));
      if (expected > 0 && shortQty > 0.0001) {
        shortReceivedItems.push({
          key: `pur-${doc.id}-${i}`,
          sourceRef: doc.referenceNo || doc.id,
          sourceType: doc.type,
          productName: item.productName,
          unit: item.unit,
          expectedQty: expected,
          receivedQty: received,
          shortQty,
          date: doc.date,
        });
      }
    }
  }

  for (const tr of transfers) {
    if (tr.status !== 'partially_received') continue;
    for (let i = 0; i < (tr.items || []).length; i++) {
      const item = tr.items[i];
      const shortQty = Number((item.sentQty - item.receivedQty).toFixed(4));
      if (item.sentQty > 0 && shortQty > 0.0001) {
        shortReceivedItems.push({
          key: `tr-${tr.id}-${i}`,
          sourceRef: tr.transferNumber || tr.id,
          sourceType: 'TRANSFER',
          productName: item.productNameEn,
          unit: item.unit,
          expectedQty: item.sentQty,
          receivedQty: item.receivedQty,
          shortQty,
          date: tr.receivedDate || tr.date,
        });
      }
    }
  }

  const totalAlertCount =
    expiredProducts.length +
    expiringSoonProducts.length +
    outOfStockProducts.length +
    lowStockProducts.length +
    shortReceivedItems.length;

  return {
    expiredProducts,
    expiringSoonProducts,
    outOfStockProducts,
    lowStockProducts,
    shortReceivedItems,
    totalAlertCount,
  };
}
