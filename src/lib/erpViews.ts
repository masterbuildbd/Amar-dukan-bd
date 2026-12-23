import { Product, PurchaseDocumentStatus } from '../types';

export function formatDDMMYYYY(isoDate?: string): string {
  if (!isoDate) return '—';
  const part = isoDate.split('T')[0];
  const bits = part.split('-');
  if (bits.length === 3) return `${bits[2]}/${bits[1]}/${bits[0]}`;
  return isoDate;
}

export function isDateInRange(isoDate: string | undefined, fromDate: string, toDate: string): boolean {
  if (!fromDate && !toDate) return true;
  if (!isoDate) return false;
  const day = isoDate.split('T')[0];
  if (fromDate && day < fromDate) return false;
  if (toDate && day > toDate) return false;
  return true;
}

export function computeGrnLeadTimeHours(poDateIso?: string, receiptDateIso?: string): number {
  if (!poDateIso || !receiptDateIso) return 0;
  const poPart = poDateIso.split('T')[0];
  const rcPart = receiptDateIso.split('T')[0];
  const poMs = Date.parse(`${poPart}T00:00:00Z`);
  const rcMs = Date.parse(`${rcPart}T00:00:00Z`);
  if (!Number.isFinite(poMs) || !Number.isFinite(rcMs)) return 0;
  const diffHours = Math.round((rcMs - poMs) / (1000 * 60 * 60));
  return Math.max(0, diffHours);
}

export interface GrnMetricRow {
  isOpen: boolean;
  leadTimeHours: number;
  supplierName: string;
}

export interface GrnSummaryMetrics {
  total: number;
  open: number;
  closed: number;
  avgLeadHours: number;
  avgLeadDays: number;
  uniqueSuppliers: number;
}

export function computeGrnSummaryMetrics(rows: GrnMetricRow[]): GrnSummaryMetrics {
  const total = rows.length;
  let open = 0;
  let closed = 0;
  let totalLeadHours = 0;
  const suppliers = new Set<string>();

  for (const row of rows) {
    if (row.isOpen) open += 1;
    else closed += 1;
    totalLeadHours += Math.max(0, row.leadTimeHours);
    const cleanedSupplier = (row.supplierName || '').trim().toLowerCase();
    if (cleanedSupplier) suppliers.add(cleanedSupplier);
  }

  const avgLeadHours = total > 0 ? Math.round(totalLeadHours / total) : 0;
  const avgLeadDays = Math.round(avgLeadHours / 24);

  return {
    total,
    open,
    closed,
    avgLeadHours,
    avgLeadDays,
    uniqueSuppliers: suppliers.size,
  };
}

export type PrnStatusTab = 'all' | 'open' | 'approved' | 'partially_ordered' | 'closed';

export function getPrnStatusTabBucket(status: PurchaseDocumentStatus): Exclude<PrnStatusTab, 'all'> {
  if (status === 'requisition') return 'open';
  if (status === 'approved') return 'approved';
  if (status === 'partially_received') return 'partially_ordered';
  return 'closed';
}

export function getPrnStatusDisplayLabel(status: PurchaseDocumentStatus, isBn = false): string {
  switch (status) {
    case 'requisition':
      return isBn ? 'খোলা (Open)' : 'Open';
    case 'approved':
      return isBn ? 'অনুমোদিত' : 'Approved';
    case 'partially_received':
      return isBn ? 'আংশিক অর্ডার' : 'Partially Ordered';
    case 'converted_to_po':
      return isBn ? 'বন্ধ (PO হয়েছে)' : 'Closed';
    case 'received':
      return isBn ? 'বন্ধ (সম্পন্ন)' : 'Closed';
    case 'cancelled':
      return isBn ? 'বাতিল' : 'Cancelled';
    default:
      return isBn ? 'বন্ধ' : 'Closed';
  }
}

export function formatTransferDisplayNo(rawNo: string | undefined, direction: 'out' | 'in', fallbackIndex: number): string {
  const prefix = direction === 'out' ? 'TRO' : 'TRI';
  const cleaned = (rawNo || '').trim();
  if (!cleaned) return `${prefix} ${String(fallbackIndex + 1).padStart(6, '0')}`;
  const digits = cleaned.match(/\d+/g)?.join('');
  if (cleaned.toUpperCase().startsWith('TRO') || cleaned.toUpperCase().startsWith('TRI')) {
    return cleaned.replace(/^([A-Za-z]+)-?/, `${prefix} `);
  }
  if (digits) return `${prefix} ${digits.slice(-6).padStart(6, '0')}`;
  return `${prefix} ${cleaned}`;
}

export function getPackingSizeLabel(product: Pick<Product, 'baseUnit' | 'unitConversions'>): string {
  const entries = Object.entries(product.unitConversions || {});
  const packEntry = entries.find(
    ([unit, factor]) => unit.toLowerCase() !== (product.baseUnit || '').toLowerCase() && factor > 1
  );
  if (packEntry) {
    return `${packEntry[1]}*${product.baseUnit}`;
  }
  return `1 ${product.baseUnit || 'unit'}`;
}
