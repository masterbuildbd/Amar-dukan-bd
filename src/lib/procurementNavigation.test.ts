import assert from 'node:assert/strict';
import test from 'node:test';
import {
  doesPurchaseMatchScope,
  getAllowedDocTypesForScope,
  getDefaultCreateTypeForScope,
  resolveScopedFilter,
} from './procurementNavigation';

test('getAllowedDocTypesForScope returns strict doc types per isolated page', () => {
  assert.deepEqual(getAllowedDocTypesForScope('prn'), ['PR', 'PR_CASH']);
  assert.deepEqual(getAllowedDocTypesForScope('po'), ['PO']);
  assert.equal(getAllowedDocTypesForScope(undefined), null);
});

test('doesPurchaseMatchScope prevents cross-page leakage between PRN, PO, and GR', () => {
  assert.equal(doesPurchaseMatchScope('PR', 'prn'), true);
  assert.equal(doesPurchaseMatchScope('PR_CASH', 'prn'), true);
  assert.equal(doesPurchaseMatchScope('PO', 'prn'), false);
  assert.equal(doesPurchaseMatchScope('GRN', 'prn'), false);

  assert.equal(doesPurchaseMatchScope('PO', 'po'), true);
  assert.equal(doesPurchaseMatchScope('PR', 'po'), false);
  assert.equal(doesPurchaseMatchScope('PR_CASH', 'po'), false);
  assert.equal(doesPurchaseMatchScope('GRN', 'po'), false);

  assert.equal(doesPurchaseMatchScope('GRN', undefined), true);
  assert.equal(doesPurchaseMatchScope('PO', undefined), true);
  assert.equal(doesPurchaseMatchScope('PR', undefined), true);
});

test('resolveScopedFilter locks PRN and PO views to their own filters', () => {
  assert.equal(resolveScopedFilter('PRN_ALL', 'prn'), 'PRN_ALL');
  assert.equal(resolveScopedFilter('PR', 'prn'), 'PR');
  assert.equal(resolveScopedFilter('PR_CASH', 'prn'), 'PR_CASH');
  assert.equal(resolveScopedFilter('PO', 'prn'), 'PRN_ALL');
  assert.equal(resolveScopedFilter('GR_ALL', 'prn'), 'PRN_ALL');
  assert.equal(resolveScopedFilter('ALL', 'prn'), 'PRN_ALL');

  assert.equal(resolveScopedFilter('PO', 'po'), 'PO');
  assert.equal(resolveScopedFilter('PRN_ALL', 'po'), 'PO');
  assert.equal(resolveScopedFilter('GRN', 'po'), 'PO');
  assert.equal(resolveScopedFilter('ALL', 'po'), 'PO');

  assert.equal(resolveScopedFilter('GR_ALL', undefined), 'GR_ALL');
  assert.equal(resolveScopedFilter('ALL', undefined), 'ALL');
});

test('getDefaultCreateTypeForScope defaults new document modal to the active page', () => {
  assert.equal(getDefaultCreateTypeForScope('prn', false), 'PR');
  assert.equal(getDefaultCreateTypeForScope('prn', true), 'PR');
  assert.equal(getDefaultCreateTypeForScope('po', true), 'PO');
  assert.equal(getDefaultCreateTypeForScope(undefined, true), 'PO');
  assert.equal(getDefaultCreateTypeForScope(undefined, false), 'PR');
});
