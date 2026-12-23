import test from 'node:test';
import assert from 'node:assert/strict';
import { LocationTransfer } from '../types';
import {
  canCancelTransferOutInScope,
  canCreateTransferOutInScope,
  canReceiveTransferInScope,
  doesTransferMatchScope,
  filterTransfersByScope,
  getAllowedTransferStatuses,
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
    sentByRole: 'Shop Owner',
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

test('scope-specific action permissions separate dispatch, cancel, and receive strictly', () => {
  assert.equal(canCreateTransferOutInScope('out', true), true);
  assert.equal(canCreateTransferOutInScope('in', true), false);
  assert.equal(canCreateTransferOutInScope('out', false), false);

  assert.equal(canReceiveTransferInScope('in', true, 'in_transit'), true);
  assert.equal(canReceiveTransferInScope('in', true, 'partially_received'), true);
  assert.equal(canReceiveTransferInScope('in', true, 'received'), false);
  assert.equal(canReceiveTransferInScope('out', true, 'in_transit'), false);

  assert.equal(canCancelTransferOutInScope('out', true, 'in_transit'), true);
  assert.equal(canCancelTransferOutInScope('out', true, 'received'), false);
  assert.equal(canCancelTransferOutInScope('in', true, 'in_transit'), false);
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
