import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyProductExpiry,
  getExpiryLabel,
  getInventoryAlertSummary,
} from './inventoryAlerts';
import type { LocationTransfer, Product, Purchase } from '../types';

const makeProduct = (overrides: Partial<Product>): Product =>
  ({
    id: overrides.id || 'p1',
    shopId: 's1',
    code: overrides.code || 'P001',
    nameEn: overrides.nameEn || 'Milk',
    category: 'Dairy',
    baseUnit: 'pcs',
    unitConversions: [],
    purchasePrice: 50,
    sellingPrice: 70,
    currentStock: 10,
    minStock: 5,
    warehouse: 'Main Store',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  }) as Product;

test('classifies expired, critical, expiring_soon, ok, and none correctly', () => {
  const today = '2027-01-10';
  assert.deepEqual(classifyProductExpiry('2027-01-05', today), {
    level: 'expired',
    daysLeft: -5,
  });
  assert.deepEqual(classifyProductExpiry('2027-01-14', today), {
    level: 'critical',
    daysLeft: 4,
  });
  assert.deepEqual(classifyProductExpiry('2027-01-30', today), {
    level: 'expiring_soon',
    daysLeft: 20,
  });
  assert.deepEqual(classifyProductExpiry('2027-06-01', today), {
    level: 'ok',
    daysLeft: 142,
  });
  assert.deepEqual(classifyProductExpiry('', today), {
    level: 'none',
    daysLeft: null,
  });
});

test('formats human-readable expiry labels', () => {
  assert.equal(getExpiryLabel(-3, 'en'), 'Expired 3d ago');
  assert.equal(getExpiryLabel(0, 'en'), 'Expires today');
  assert.equal(getExpiryLabel(12, 'en'), 'Expires in 12d');
});

test('summarizes expired, expiring soon, out of stock, low stock, and short received items', () => {
  const today = '2027-01-10';
  const products = [
    makeProduct({ id: 'p-exp', nameEn: 'Expired Juice', expiryDate: '2027-01-01', currentStock: 8 }),
    makeProduct({ id: 'p-soon', nameEn: 'Soon Yogurt', expiryDate: '2027-01-15', currentStock: 3, minStock: 5 }),
    makeProduct({ id: 'p-out', nameEn: 'Zero Sugar', currentStock: 0, minStock: 4 }),
  ];
  const purchases = [
    {
      id: 'gr-1',
      referenceNo: 'GRN-100',
      type: 'GRN',
      status: 'partially_received',
      date: '2027-01-09',
      items: [
        {
          productId: 'p-exp',
          productName: 'Expired Juice',
          unit: 'pcs',
          qty: 10,
          orderedQty: 10,
          receivedQty: 7,
          baseQty: 10,
          unitPrice: 50,
          total: 500,
        },
      ],
    },
  ] as unknown as Purchase[];
  const transfers = [
    {
      id: 'tr-1',
      transferNumber: 'TR-50',
      status: 'partially_received',
      date: '2027-01-09',
      items: [
        {
          productId: 'p-soon',
          productNameEn: 'Soon Yogurt',
          unit: 'pcs',
          sentQty: 12,
          receivedQty: 9,
        },
      ],
    },
  ] as unknown as LocationTransfer[];

  const summary = getInventoryAlertSummary(products, purchases, transfers, today);
  assert.equal(summary.expiredProducts.length, 1);
  assert.equal(summary.expiringSoonProducts.length, 1);
  assert.equal(summary.outOfStockProducts.length, 1);
  assert.equal(summary.lowStockProducts.length, 1);
  assert.equal(summary.shortReceivedItems.length, 2);
  assert.equal(summary.totalAlertCount, 6);
});
