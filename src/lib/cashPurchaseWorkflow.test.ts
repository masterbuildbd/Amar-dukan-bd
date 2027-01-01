import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReceivedCashPurchaseItems,
  computeCashPurchaseEntries,
  ensureAllSellAndModuleAccess,
  formatCashPurchaseItemId,
  generateNextCashPrnNumber,
  shouldCashPurchaseAffectStock,
} from './cashPurchaseWorkflow';
import { Product } from '../types';

const sampleProduct: Product = {
  id: 'prod_1',
  shopId: 'shop_1',
  nameEn: 'Fried onions 24*400 gram',
  nameBn: 'ভাজা পেঁয়াজ ২৪*৪০০ গ্রাম',
  code: 'DRY-529',
  productNumber: '529',
  barcode: '890123456',
  qrData: 'qr',
  category: '101_Dry_Lugumes',
  brand: 'House',
  description: '',
  purchasePrice: 1200,
  sellingPrice: 1500,
  wholesalePrice: 1400,
  openingStock: 10,
  currentStock: 10,
  minStock: 2,
  baseUnit: 'Cartoon',
  unitConversions: { Cartoon: 1, PCS: 0.0417 },
  warehouse: 'Main Store',
  damagedQty: 0,
  expiredQty: 0,
  returnedQty: 0,
  allowedModules: ['purchases'],
  createdAt: '2026-12-24T00:00:00Z',
  updatedAt: '2026-12-24T00:00:00Z',
};

test('generateNextCashPrnNumber produces sequential 5-digit PRN numbers', () => {
  assert.equal(generateNextCashPrnNumber([]), 'PRN-00001');
  assert.equal(
    generateNextCashPrnNumber([
      { referenceNo: 'PRN-00911', type: 'PR' },
      { referenceNo: 'PRN-00912', type: 'PR' },
      { referenceNo: 'PO-023444', type: 'PO' },
    ]),
    'PRN-00913'
  );
  assert.equal(
    generateNextCashPrnNumber([
      { referenceNo: 'SHOP1-PRN-CASH-0012', type: 'PR_CASH' },
    ]),
    'PRN-00013'
  );
});

test('formatCashPurchaseItemId pads numeric codes to 6 digits like screenshot', () => {
  assert.equal(formatCashPurchaseItemId({ productNumber: '529', code: 'DRY-529' }, 0), '000529');
  assert.equal(formatCashPurchaseItemId({ productNumber: '', code: 'VEG-687' }, 0), '000687');
  assert.equal(formatCashPurchaseItemId({ productNumber: '', code: 'ABC' }, 4), '000005');
});

test('ensureAllSellAndModuleAccess always includes pos, inventory, purchases, and barcodes', () => {
  const mods = ensureAllSellAndModuleAccess(['purchases']);
  assert.ok(mods.includes('pos'));
  assert.ok(mods.includes('inventory'));
  assert.ok(mods.includes('purchases'));
  assert.ok(mods.includes('barcodes'));
  assert.equal(mods.length, 4);
});

test('computeCashPurchaseEntries and buildReceivedCashPurchaseItems capture yellow price, qty, expiry, and receivedQty', () => {
  const entries = computeCashPurchaseEntries(
    [sampleProduct],
    { prod_1: '3' },
    { prod_1: '1350' },
    { prod_1: 'Cartoon' },
    { prod_1: '2027-06-30' },
    { prod_1: 'Fresh cash lot' },
    '2026-12-24'
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].price, 1350);
  assert.equal(entries[0].qty, 3);
  assert.equal(entries[0].expiryDate, '2027-06-30');

  const items = buildReceivedCashPurchaseItems(entries);
  assert.equal(items.length, 1);
  assert.equal(items[0].productNumber, '000529');
  assert.equal(items[0].orderedQty, 3);
  assert.equal(items[0].receivedQty, 3);
  assert.equal(items[0].unitPrice, 1350);
  assert.equal(items[0].total, 4050);
  assert.equal(items[0].expiryDate, '2027-06-30');
});

test('shouldCashPurchaseAffectStock returns true only for received PR_CASH documents', () => {
  assert.equal(shouldCashPurchaseAffectStock('PR_CASH', 'received'), true);
  assert.equal(shouldCashPurchaseAffectStock('PR_CASH', 'requisition'), false);
  assert.equal(shouldCashPurchaseAffectStock('PR', 'received'), false);
});

test('computeCashPurchaseEntries leaves unit price at 0 when price is not manually entered', () => {
  const entries = computeCashPurchaseEntries(
    [sampleProduct],
    { prod_1: '5' },
    {},
    { prod_1: 'Cartoon' },
    {},
    {},
    '2026-12-24'
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].price, 0);
  const items = buildReceivedCashPurchaseItems(entries);
  assert.equal(items[0].unitPrice, 0);
  assert.equal(items[0].total, 0);
});
