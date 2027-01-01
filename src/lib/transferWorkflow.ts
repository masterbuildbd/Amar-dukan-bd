import { formatDDMMYYYY, getPackingSizeLabel } from './erpViews';
import { getStockAtLocation } from './locationStock';
import { LocationTransfer, LocationTransferItem, Product } from '../types';

export interface OutboundGridRow {
  product: Product;
  receiptId: string;
  categoryName: string;
  itemNo: string;
  itemName: string;
  itemNameOtherLang: string;
  brandName: string;
  packingSize: string;
  uom: string;
  receiptDate: string;
  onHand: number;
  qty: number;
}

export interface InboundGridRow {
  key: string;
  transferId: string;
  transferNumber: string;
  item: LocationTransferItem;
  receiptId: string;
  transferredFrom: string;
  categoryName: string;
  itemNo: string;
  itemName: string;
  itemNameOtherLang: string;
  brandName: string;
  packingSize: string;
  uom: string;
  receiptDate: string;
  pendingQty: number;
  accepted: boolean;
}

function stableHashDigits(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = (Math.abs(hash) % 89999) + 10000;
  return String(num);
}

export function deriveItemReceiptId(
  product: Pick<Product, 'id' | 'code' | 'productNumber'> | undefined,
  fallbackSeed: string
): string {
  const numSource = product?.productNumber || product?.code || '';
  const digits = numSource.match(/\d+/g)?.join('') || '';
  if (digits.length >= 4 && digits.length <= 6) {
    return digits;
  }
  if (digits.length > 6) {
    return digits.slice(-5);
  }
  return stableHashDigits(product?.id || fallbackSeed);
}

export function deriveItemNo(
  product: Pick<Product, 'code' | 'productNumber'> | undefined,
  fallbackCode?: string
): string {
  const raw = (product?.productNumber || product?.code || fallbackCode || '').trim();
  const digitsOnly = raw.match(/\d+$/);
  if (digitsOnly && raw.length > 4) {
    return String(Number(digitsOnly[0]));
  }
  return raw || '—';
}

export function formatQtyTwoDecimals(value: number | undefined | null): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0.00';
  return n.toFixed(2);
}

export function buildOutboundGridRows(
  products: Product[],
  fromLocation: string,
  primaryLocation: string,
  searchQuery: string,
  qtyDrafts: Record<string, number>,
  fetchOnlyFilled: boolean
): OutboundGridRow[] {
  const q = searchQuery.trim().toLowerCase();
  const rows: OutboundGridRow[] = [];

  for (const prod of products) {
    const onHand = getStockAtLocation(prod, fromLocation, primaryLocation);
    const rawQty = Number(qtyDrafts[prod.id] ?? 0);
    const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 0;

    if (fetchOnlyFilled && qty <= 0) {
      continue;
    }

    const receiptId = deriveItemReceiptId(prod, prod.id);
    const itemNo = deriveItemNo(prod, prod.code);
    const categoryName = (prod.category || 'General').trim();
    const itemName = (prod.nameEn || '').trim();
    const itemNameOtherLang = (prod.nameBn || '').trim();
    const brandName = (prod.brand || '').trim() || 'N/A';
    const packingSize = getPackingSizeLabel(prod);
    const uom = (prod.baseUnit || 'unit').trim();
    const receiptDate = formatDDMMYYYY(prod.mfgDate || prod.updatedAt || prod.createdAt);

    if (q) {
      const hay = `${receiptId} ${categoryName} ${itemNo} ${prod.code} ${itemName} ${itemNameOtherLang} ${brandName} ${packingSize} ${uom}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    rows.push({
      product: prod,
      receiptId,
      categoryName,
      itemNo,
      itemName,
      itemNameOtherLang,
      brandName,
      packingSize,
      uom,
      receiptDate,
      onHand: Number(Math.max(0, onHand).toFixed(4)),
      qty,
    });
  }

  return rows;
}

export interface OutboundValidationResult {
  valid: boolean;
  error?: string;
  selectedRows: OutboundGridRow[];
}

export function validateOutboundSelections(
  rows: OutboundGridRow[],
  fromLocation: string,
  toLocation: string
): OutboundValidationResult {
  if (!fromLocation.trim()) {
    return { valid: false, error: 'Source location is required.', selectedRows: [] };
  }
  if (!toLocation.trim()) {
    return { valid: false, error: 'Please select a "Transferred To" location.', selectedRows: [] };
  }
  if (fromLocation.trim().toLowerCase() === toLocation.trim().toLowerCase()) {
    return {
      valid: false,
      error: 'Source and "Transferred To" locations must be different.',
      selectedRows: [],
    };
  }
  const selectedRows = rows.filter((r) => Number(r.qty) > 0);
  if (selectedRows.length === 0) {
    return {
      valid: false,
      error: 'Enter a quantity greater than 0 for at least one item.',
      selectedRows: [],
    };
  }
  for (const row of selectedRows) {
    if (row.qty > row.onHand + 0.0001) {
      return {
        valid: false,
        error: `Quantity for "${row.itemName}" (${formatQtyTwoDecimals(row.qty)}) exceeds On Hand stock (${formatQtyTwoDecimals(row.onHand)}).`,
        selectedRows: [],
      };
    }
  }
  return { valid: true, selectedRows };
}

export function makeInboundRowKey(transferId: string, productId: string): string {
  return `${transferId}::${productId}`;
}

export function buildInboundGridRows(
  transfers: LocationTransfer[],
  products: Product[],
  searchQuery: string,
  acceptedMap: Record<string, boolean>,
  fetchOnlyFilled: boolean
): InboundGridRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const q = searchQuery.trim().toLowerCase();
  const rows: InboundGridRow[] = [];

  for (const tr of transfers) {
    if (tr.status !== 'in_transit' && tr.status !== 'partially_received') {
      continue;
    }
    for (const item of tr.items) {
      const pendingQty = Number(Math.max(0, (item.sentQty || 0) - (item.receivedQty || 0)).toFixed(4));
      if (pendingQty <= 0.0001) continue;

      const key = makeInboundRowKey(tr.id, item.productId);
      const accepted = Boolean(acceptedMap[key]);
      if (fetchOnlyFilled && !accepted) {
        continue;
      }

      const prod = productById.get(item.productId);
      const receiptId =
        item.receiptId || deriveItemReceiptId(prod, `${tr.id}-${item.productId}`);
      const transferredFrom = tr.fromLocation;
      const categoryName = (item.categoryName || prod?.category || 'General').trim();
      const itemNo = deriveItemNo(prod, item.productCode);
      const itemName = (item.productNameEn || prod?.nameEn || '').trim();
      const itemNameOtherLang = (item.productNameBn || prod?.nameBn || '').trim();
      const brandName = (item.brandName || prod?.brand || '').trim();
      const packingSize = item.packingSize || (prod ? getPackingSizeLabel(prod) : `1 ${item.unit}`);
      const uom = (item.unit || item.baseUnit || 'unit').trim();
      const receiptDate = formatDDMMYYYY(item.receiptDate || tr.date);

      if (q) {
        const hay = `${receiptId} ${tr.transferNumber} ${transferredFrom} ${categoryName} ${itemNo} ${item.productCode} ${itemName} ${itemNameOtherLang} ${brandName} ${packingSize} ${uom}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      rows.push({
        key,
        transferId: tr.id,
        transferNumber: tr.transferNumber,
        item,
        receiptId,
        transferredFrom,
        categoryName,
        itemNo,
        itemName,
        itemNameOtherLang,
        brandName,
        packingSize,
        uom,
        receiptDate,
        pendingQty,
        accepted,
      });
    }
  }

  return rows;
}

export interface InboundReceiveBatch {
  transferId: string;
  entries: Array<{ productId: string; receivedQty: number; expiryDate?: string }>;
}

export function groupAcceptedInboundByTransfer(
  allPendingRows: InboundGridRow[],
  acceptedMap: Record<string, boolean>,
  expiryDateMap: Record<string, string> = {}
): InboundReceiveBatch[] {
  const byTransfer = new Map<
    string,
    Array<{ productId: string; receivedQty: number; expiryDate?: string }>
  >();

  for (const row of allPendingRows) {
    if (!acceptedMap[row.key]) continue;
    const list = byTransfer.get(row.transferId) || [];
    const exp = (expiryDateMap[row.key] || row.item.expiryDate || '').trim();
    list.push({
      productId: row.item.productId,
      receivedQty: Number((row.item.sentQty || 0).toFixed(4)),
      ...(exp ? { expiryDate: exp } : {}),
    });
    byTransfer.set(row.transferId, list);
  }

  return Array.from(byTransfer.entries()).map(([transferId, entries]) => ({
    transferId,
    entries,
  }));
}
