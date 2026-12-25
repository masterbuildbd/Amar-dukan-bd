import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canCreateGoodsReceipt,
  canManageProcurementDocType,
  getDocumentActionPermissions,
  isDeveloperPortal,
} from './procurementPermissions';

const sampleItems = [
  {
    productId: 'p1',
    productName: 'Potato',
    qty: 100,
    orderedQty: 100,
    receivedQty: 40,
    unit: 'KG',
    baseQty: 100,
    unitPrice: 30,
    total: 3000,
  },
];

test('isDeveloperPortal detects developer session or explicit developerMode', () => {
  assert.equal(isDeveloperPortal({ portal: 'developer' }, false), true);
  assert.equal(isDeveloperPortal({ portal: 'shop' }, true), true);
  assert.equal(isDeveloperPortal({ portal: 'shop' }, false), false);
  assert.equal(isDeveloperPortal(null, false), false);
});

test('canCreateGoodsReceipt allows Developer and Shop Owner while keeping staff restricted', () => {
  assert.equal(canCreateGoodsReceipt({ portal: 'developer', role: 'Developer' }, false), true);
  assert.equal(canCreateGoodsReceipt({ portal: 'shop', role: 'Shop Owner' }, true), true);
  assert.equal(canCreateGoodsReceipt({ portal: 'shop', role: 'Shop Owner' }, false), true);
  assert.equal(canCreateGoodsReceipt({ portal: 'shop', role: 'Cashier' }, false), false);
  assert.equal(canCreateGoodsReceipt({ portal: 'shop', role: 'Manager' }, false), false);
  assert.equal(canCreateGoodsReceipt(null, false), false);
});

test('canManageProcurementDocType blocks PO, GRN, and Putaway creation for Shop Owners', () => {
  assert.equal(canManageProcurementDocType('PR', false), true);
  assert.equal(canManageProcurementDocType('PR_CASH', false), true);
  assert.equal(canManageProcurementDocType('PO', false), false);
  assert.equal(canManageProcurementDocType('GRN', false), false);
  assert.equal(canManageProcurementDocType('PENDING_PUTAWAY', false), false);

  assert.equal(canManageProcurementDocType('PO', true), true);
  assert.equal(canManageProcurementDocType('GRN', true), true);
  assert.equal(canManageProcurementDocType('PENDING_PUTAWAY', true), true);
});

test('Shop Owner gets read-only action status on open PO and cannot Putaway, Receive GR, or Cancel', () => {
  const perms = getDocumentActionPermissions(
    { type: 'PO', status: 'ordered', items: sampleItems },
    false,
    'en'
  );
  assert.equal(perms.canReceiveGr, false);
  assert.equal(perms.canStagePutaway, false);
  assert.equal(perms.canCancelDoc, false);
  assert.equal(perms.canConvertPrnToPo, false);
  assert.equal(perms.canCompletePutaway, false);
  assert.equal(perms.readOnlyStatusNote, 'Developer Only · Awaiting Putaway / GR');
});

test('Shop Owner gets partial/completed/cancelled PO action status labels cleanly', () => {
  const partial = getDocumentActionPermissions(
    { type: 'PO', status: 'partially_received', items: sampleItems },
    false,
    'en'
  );
  assert.equal(partial.readOnlyStatusNote, 'Developer Only · Partial GR (40/100)');

  const received = getDocumentActionPermissions(
    { type: 'PO', status: 'received', items: sampleItems },
    false,
    'en'
  );
  assert.equal(received.readOnlyStatusNote, 'Completed by Developer');

  const cancelled = getDocumentActionPermissions(
    { type: 'PO', status: 'cancelled', items: sampleItems },
    false,
    'en'
  );
  assert.equal(cancelled.readOnlyStatusNote, 'Cancelled by Developer');
});

test('Developer gets full PO and Putaway action capabilities', () => {
  const openPo = getDocumentActionPermissions(
    { type: 'PO', status: 'ordered', items: sampleItems },
    true,
    'en'
  );
  assert.equal(openPo.canReceiveGr, true);
  assert.equal(openPo.canStagePutaway, true);
  assert.equal(openPo.canCancelDoc, true);
  assert.equal(openPo.readOnlyStatusNote, null);

  const approvedPrn = getDocumentActionPermissions(
    { type: 'PR', status: 'approved', items: sampleItems },
    true,
    'en'
  );
  assert.equal(approvedPrn.canConvertPrnToPo, true);
  assert.equal(approvedPrn.canReceiveGr, true);
  assert.equal(approvedPrn.canCancelDoc, true);

  const pendingPutaway = getDocumentActionPermissions(
    { type: 'PENDING_PUTAWAY', status: 'pending_putaway', items: sampleItems },
    true,
    'en'
  );
  assert.equal(pendingPutaway.canCompletePutaway, true);
});

test('Cancel PRN is strictly Developer-only for both PR and PR_CASH', () => {
  const ownerPr = getDocumentActionPermissions(
    { type: 'PR', status: 'requisition', items: sampleItems },
    false,
    'en'
  );
  assert.equal(ownerPr.canCancelDoc, false);

  const ownerPrCash = getDocumentActionPermissions(
    { type: 'PR_CASH', status: 'requisition', items: sampleItems },
    false,
    'en'
  );
  assert.equal(ownerPrCash.canCancelDoc, false);

  const ownerApprovedPr = getDocumentActionPermissions(
    { type: 'PR', status: 'approved', items: sampleItems },
    false,
    'en'
  );
  assert.equal(ownerApprovedPr.canCancelDoc, false);

  const ownerCancelledPr = getDocumentActionPermissions(
    { type: 'PR', status: 'cancelled', items: sampleItems },
    false,
    'en'
  );
  assert.equal(ownerCancelledPr.canCancelDoc, false);
  assert.equal(ownerCancelledPr.readOnlyStatusNote, 'Cancelled by Developer');

  const devPr = getDocumentActionPermissions(
    { type: 'PR', status: 'requisition', items: sampleItems },
    true,
    'en'
  );
  assert.equal(devPr.canCancelDoc, true);

  const devPrCash = getDocumentActionPermissions(
    { type: 'PR_CASH', status: 'requisition', items: sampleItems },
    true,
    'en'
  );
  assert.equal(devPrCash.canCancelDoc, true);
});
