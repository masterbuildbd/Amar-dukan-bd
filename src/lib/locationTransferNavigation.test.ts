import test from 'node:test';
import assert from 'node:assert/strict';
import { LocationTransfer } from '../types';
import {
  canCancelTransferOutInScope,
  canCreateTransferOutInScope,
  canManageLocationsInScope,
  canReceiveTransferInScope,
  doesTransferMatchScope,
  filterTransfersByScope,
  getAllowedTransferStatuses,
  getTransferReadOnlyStatusNote,
  getTransferScopeCounts,
  resolveTransferViewMode,
} from './locationTransferNavigation';

function makeTransfer(
  id: string,
  status: LocationTransfer['status'],
  totalValue = 1000
): LocationTransfer {
  return {
    id,
    shopId: 'shop-1',
    transferNumber: `TR-${id}`,
    senderInvoiceNo: `TRO-${id}`,
    receiverInvoiceNo: `TRI-${id}`,
    fromLocation: 'Main Store',
    toLocation: 'Godown B',
    items: [],
    totalSentQty: 10,
    totalReceivedQty: status === 'received' ? 10 : status === 'partially_received' ? 4 : 0,
    totalValue,
    status,
    sentBy: 'Manager',
    sentByRole: 'Developer',
    sentAt: '2026-12-23T08:00:00.000Z',
    date: '2026-12-23',
    createdAt: '2026-12-23T08:00:00.000Z',
    updatedAt: '2026-12-23T08:00:00.000Z',
  };
}

test('resolveTransferViewMode locks scoped out and in pages independently', () => {
  assert.equal(resolveTransferViewMode('out', 'in'), 'out');
  assert.equal(resolveTransferViewMode('in', 'out'), 'in');
  assert.equal(resolveTransferViewMode(undefined, 'stock'), 'stock');
  assert.equal(resolveTransferViewMode(undefined, undefined), 'out');
});

test('filterTransfersByScope hides cancelled transfers from Transfer In while keeping all on Transfer Out', () => {
  const sample = [
    makeTransfer('1', 'in_transit', 500),
    makeTransfer('2', 'partially_received', 700),
    makeTransfer('3', 'received', 1200),
    makeTransfer('4', 'cancelled', 300),
  ];

  const outRows = filterTransfersByScope(sample, 'out', 'all');
  assert.deepEqual(outRows.map((t) => t.id), ['1', '2', '3', '4']);

  const inRows = filterTransfersByScope(sample, 'in', 'all');
  assert.deepEqual(inRows.map((t) => t.id), ['1', '2', '3']);

  assert.equal(doesTransferMatchScope(sample[3], 'in', 'cancelled'), false);
  assert.equal(doesTransferMatchScope(sample[3], 'out', 'cancelled'), true);
});

test('scope-specific action permissions allow Shop Owners and Developers to operate transfers while keeping location creation Developer-only', () => {
  // Developer portal permissions
  assert.equal(canManageLocationsInScope(true, true), true);
  assert.equal(canCreateTransferOutInScope('out', true, true), true);
  assert.equal(canCreateTransferOutInScope('in', true, true), false);
  assert.equal(canCreateTransferOutInScope('out', false, true), false);

  assert.equal(canReceiveTransferInScope('in', true, 'in_transit', true), true);
  assert.equal(canReceiveTransferInScope('in', true, 'partially_received', true), true);
  assert.equal(canReceiveTransferInScope('in', true, 'received', true), false);
  assert.equal(canReceiveTransferInScope('out', true, 'in_transit', true), false);

  assert.equal(canCancelTransferOutInScope('out', true, 'in_transit', true), true);
  assert.equal(canCancelTransferOutInScope('out', true, 'received', true), false);
  assert.equal(canCancelTransferOutInScope('in', true, 'in_transit', true), false);

  // Shop Owner / authorized manager: can operate transfers, cannot add locations
  assert.equal(canManageLocationsInScope(false, true), false);
  assert.equal(canCreateTransferOutInScope('out', true, false), true);
  assert.equal(canCreateTransferOutInScope('in', true, false), false);
  assert.equal(canCreateTransferOutInScope('out', false, false), false);
  assert.equal(canReceiveTransferInScope('in', true, 'in_transit', false), true);
  assert.equal(canReceiveTransferInScope('in', true, 'partially_received', false), true);
  assert.equal(canCancelTransferOutInScope('out', true, 'in_transit', false), true);
});

test('getTransferReadOnlyStatusNote returns null when transfers are enabled for Shop Owners', () => {
  assert.equal(getTransferReadOnlyStatusNote('in_transit', true, 'en'), null);
  assert.equal(getTransferReadOnlyStatusNote('in_transit', false, 'en'), null);
  assert.equal(getTransferReadOnlyStatusNote('received', false, 'en'), null);
});

test('getAllowedTransferStatuses excludes cancelled from Transfer In', () => {
  assert.equal(getAllowedTransferStatuses('out').includes('cancelled'), true);
  assert.equal(getAllowedTransferStatuses('in').includes('cancelled'), false);
});

test('getTransferScopeCounts accurately aggregates out, pending in, received, and values', () => {
  const sample = [
    makeTransfer('1', 'in_transit', 500),
    makeTransfer('2', 'partially_received', 700),
    makeTransfer('3', 'received', 1200),
    makeTransfer('4', 'cancelled', 300),
  ];

  const counts = getTransferScopeCounts(sample);
  assert.equal(counts.totalOut, 4);
  assert.equal(counts.inTransitOut, 1);
  assert.equal(counts.partialIn, 1);
  assert.equal(counts.pendingIn, 2);
  assert.equal(counts.receivedIn, 1);
  assert.equal(counts.cancelledOut, 1);
  assert.equal(counts.totalOutValue, 2400);
  assert.equal(counts.pendingInValue, 1200);
  assert.equal(counts.receivedInValue, 1200);
});
