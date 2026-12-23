import { PurchaseDocumentType } from '../types';

export type ScopedProcurementView = 'prn' | 'po';

export type ProcurementDocFilterKey =
  | 'ALL'
  | 'PRN_ALL'
  | 'GR_ALL'
  | 'MOVEMENTS_ALL'
  | PurchaseDocumentType;

export function getAllowedDocTypesForScope(
  scope?: ScopedProcurementView
): PurchaseDocumentType[] | null {
  if (scope === 'prn') return ['PR', 'PR_CASH'];
  if (scope === 'po') return ['PO'];
  return null;
}

export function doesPurchaseMatchScope(
  type: PurchaseDocumentType,
  scope?: ScopedProcurementView
): boolean {
  if (scope === 'prn') return type === 'PR' || type === 'PR_CASH';
  if (scope === 'po') return type === 'PO';
  return true;
}

export function resolveScopedFilter(
  filter: ProcurementDocFilterKey,
  scope?: ScopedProcurementView
): ProcurementDocFilterKey {
  if (scope === 'prn') {
    return filter === 'PRN_ALL' || filter === 'PR' || filter === 'PR_CASH' ? filter : 'PRN_ALL';
  }
  if (scope === 'po') {
    return 'PO';
  }
  return filter;
}

export function getDefaultCreateTypeForScope(
  scope: ScopedProcurementView | undefined,
  isDeveloper: boolean
): PurchaseDocumentType {
  if (scope === 'prn') return 'PR';
  if (scope === 'po') return 'PO';
  return isDeveloper ? 'PO' : 'PR';
}
