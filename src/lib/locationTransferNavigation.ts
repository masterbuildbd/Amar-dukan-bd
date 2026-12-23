import { LocationTransfer, LocationTransferStatus } from '../types';

export type TransferPageScope = 'combined' | 'out' | 'in';

export type TransferViewMode = 'out' | 'in' | 'stock';

export interface TransferScopeCounts {
  totalOut: number;
  inTransitOut: number;
  pendingIn: number;
  partialIn: number;
  receivedIn: number;
  cancelledOut: number;
  totalOutValue: number;
  pendingInValue: number;
  receivedInValue: number;
}

export function resolveTransferViewMode(
  scopedView?: 'out' | 'in',
  initialViewMode?: TransferViewMode
): TransferViewMode {
  if (scopedView === 'out') return 'out';
  if (scopedView === 'in') return 'in';
  return initialViewMode || 'out';
}

export function getAllowedTransferStatuses(
  scope: TransferPageScope
): Array<'all' | LocationTransferStatus> {
  if (scope === 'in') {
    return ['all', 'in_transit', 'partially_received', 'received'];
  }
  return ['all', 'in_transit', 'partially_received', 'received', 'cancelled'];
}

export function doesTransferMatchScope(
  transfer: Pick<LocationTransfer, 'status'>,
  scope: TransferPageScope,
  statusFilter: 'all' | LocationTransferStatus
): boolean {
  if (scope === 'in' && transfer.status === 'cancelled') {
    return false;
  }
  if (statusFilter !== 'all' && transfer.status !== statusFilter) {
    return false;
  }
  return true;
}

export function filterTransfersByScope(
  transfers: LocationTransfer[],
  scope: TransferPageScope,
  statusFilter: 'all' | LocationTransferStatus = 'all'
): LocationTransfer[] {
  return transfers.filter((tr) => doesTransferMatchScope(tr, scope, statusFilter));
}

export function canManageLocationsInScope(
  isDeveloper: boolean,
  canManageInventory: boolean
): boolean {
  return Boolean(isDeveloper && canManageInventory);
}

export function canCreateTransferOutInScope(
  scope: TransferPageScope,
  canManageInventory: boolean,
  isDeveloper = true
): boolean {
  if (!isDeveloper || !canManageInventory) return false;
  return scope !== 'in';
}

export function canReceiveTransferInScope(
  scope: TransferPageScope,
  canManageInventory: boolean,
  status: LocationTransferStatus,
  isDeveloper = true
): boolean {
  if (!isDeveloper || !canManageInventory) return false;
  if (scope === 'out') return false;
  return status === 'in_transit' || status === 'partially_received';
}

export function canCancelTransferOutInScope(
  scope: TransferPageScope,
  canManageInventory: boolean,
  status: LocationTransferStatus,
  isDeveloper = true
): boolean {
  if (!isDeveloper || !canManageInventory) return false;
  if (scope === 'in') return false;
  return status === 'in_transit';
}

export function getTransferReadOnlyStatusNote(
  status: LocationTransferStatus,
  isDeveloper: boolean,
  lang: 'en' | 'bn' = 'en'
): string | null {
  if (isDeveloper) return null;
  if (status === 'received') {
    return lang === 'bn' ? 'ডেভেলপার কর্তৃক গৃহীত' : 'Received by Developer';
  }
  if (status === 'partially_received') {
    return lang === 'bn' ? 'ডেভেলপার · আংশিক গৃহীত' : 'Developer Only · Partial Receive';
  }
  if (status === 'cancelled') {
    return lang === 'bn' ? 'ডেভেলপার কর্তৃক বাতিল' : 'Cancelled by Developer';
  }
  return lang === 'bn' ? 'ডেভেলপার অ্যাকশন বাকি · পথে' : 'Developer Only · In Transit';
}

export function getTransferScopeCounts(transfers: LocationTransfer[]): TransferScopeCounts {
  let inTransitOut = 0;
  let partialIn = 0;
  let receivedIn = 0;
  let cancelledOut = 0;
  let totalOutValue = 0;
  let pendingInValue = 0;
  let receivedInValue = 0;

  for (const tr of transfers) {
    const val = Number(tr.totalValue) || 0;
    if (tr.status !== 'cancelled') {
      totalOutValue += val;
    }
    if (tr.status === 'in_transit') {
      inTransitOut += 1;
      pendingInValue += val;
    } else if (tr.status === 'partially_received') {
      partialIn += 1;
      pendingInValue += val;
    } else if (tr.status === 'received') {
      receivedIn += 1;
      receivedInValue += val;
    } else if (tr.status === 'cancelled') {
      cancelledOut += 1;
    }
  }

  return {
    totalOut: transfers.length,
    inTransitOut,
    pendingIn: inTransitOut + partialIn,
    partialIn,
    receivedIn,
    cancelledOut,
    totalOutValue: Number(totalOutValue.toFixed(2)),
    pendingInValue: Number(pendingInValue.toFixed(2)),
    receivedInValue: Number(receivedInValue.toFixed(2)),
  };
}
