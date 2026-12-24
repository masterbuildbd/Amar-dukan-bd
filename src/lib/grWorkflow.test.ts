import assert from 'node:assert/strict';
import test from 'node:test';
import { Purchase, Product } from '../types';
import {
  buildGrnLineDrafts,
  deriveGrItemReceiptId,
  formatGrDetailNo,
  formatGrnDateTime,
  formatGrnUomLabel,
  formatPoDisplayNo,
  formatPoTableNo,
  formatSupplierCode,
  getDeliveryHoursTone,
  getEligibleSourceDocsForGr,
  getGrnQcStatusLabel,
  getGrSourceStatusLabel,
  getItemRemainingQty,
  isGrnDashboardRowOpen,
  splitGrNoParts,
  validateGrnLines,
} from './grWorkflow';

const makePurchase = (overrides: Partial<Purchase>): Purchase => ({
  id: 'pur-1',
  shopId: 'shop-1',
  referenceNo: 'PO-023545',
  type: 'PO',
  supplierId: 'sup-001174',
  supplierName: 'Riham Vegetable',
  items: [
    {
      productId: 'p1',
      productName: 'Potato',
      qty: 700,
      orderedQty: 700,
      receivedQty: 0,
      unit: 'KG',
      baseQty: 700,
      unitPrice: 30,
      total: 21000,
    },
  ],
  subtotal: 21000,
  discount: 0,
  charges: 0,
  totalAmount: 21000,
  paidAmount: 0,
  dueAmount: 21000,
  paymentMethod: 'Cash',
  status: 'ordered',
  date: '2026-12-20',
  note: '',
  createdAt: '2026-12-20T10:00:00Z',
  ...overrides,
});

const sampleProduct: Product = {
  id: 'p1',
  shopId: 'shop-1',
  productNumber: '203',
  nameEn: 'Potato',
  nameBn: 'আলু',
  code: 'POT-203',
  barcode: '203',
  qrData: '203',
  category: 'Vegetables',
  brand: '',
  description: '',
  purchasePrice: 30,
  sellingPrice: 40,
  wholesalePrice: 35,
  openingStock: 0,
  currentStock: 0,
  minStock: 10,
  baseUnit: 'kg',
  unitConversions: { kg: 1 },
  warehouse: 'Asfan Kitchen',
  damagedQty: 0,
  expiredQty: 0,
  returnedQty: 0,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

test('getEligibleSourceDocsForGr keeps only open POs and approved PRNs with remaining qty', () => {
  const openPo = makePurchase({ id: 'po-1', referenceNo: 'PO-023545', date: '2026-12-20' });
  const partialPo = makePurchase({
    id: 'po-2',
    referenceNo: 'PO-023437',
    status: 'partially_received',
    date: '2026-12-06',
    items: [{ ...openPo.items[0], receivedQty: 200 }],
  });
  const closedPo = makePurchase({
    id: 'po-3',
    referenceNo: 'PO-023100',
    status: 'received',
    items: [{ ...openPo.items[0], receivedQty: 700 }],
  });
  const zeroRemPo = makePurchase({
    id: 'po-4',
    referenceNo: 'PO-023101',
    status: 'partially_received',
    items: [{ ...openPo.items[0], receivedQty: 700 }],
  });
  const approvedPrn = makePurchase({ id: 'pr-1', type: 'PR', status: 'approved', date: '2026-12-21' });
  const pendingPrn = makePurchase({ id: 'pr-2', type: 'PR', status: 'requisition' });

  const result = getEligibleSourceDocsForGr([openPo, partialPo, closedPo, zeroRemPo, approvedPrn, pendingPrn]);
  assert.deepEqual(
    result.map((d) => d.id),
    ['po-1', 'po-2', 'pr-1']
  );
  assert.equal(getItemRemainingQty(partialPo.items[0]), 500);
});

test('formatPoDisplayNo, formatPoTableNo, splitGrNoParts, and formatSupplierCode match screenshot format', () => {
  assert.equal(formatPoDisplayNo('PO-023545', 'picker'), 'PO-023545');
  assert.equal(formatPoDisplayNo('PO-023545', 'info'), 'PON 023545');
  assert.equal(formatPoDisplayNo('PO 023545', 'info'), 'PON 023545');
  assert.equal(formatPoTableNo('PO-023437'), '023437');
  assert.equal(formatPoTableNo('PRN-00911'), 'PRN-00911');
  assert.deepEqual(splitGrNoParts('GRN 019591'), { prefix: 'GRN', number: '019591' });
  assert.deepEqual(splitGrNoParts('GRN-01001'), { prefix: 'GRN', number: '01001' });
  assert.deepEqual(splitGrNoParts('DEMO001-PO-0001'), { prefix: 'GRN', number: '000001' });
  assert.equal(formatSupplierCode('sup-001174'), 'SPL 001174');
  assert.equal(formatSupplierCode(undefined, 7), 'SPL 000007');
});

test('status helpers classify confirmed POs and partial GRNs accurately', () => {
  assert.equal(getGrSourceStatusLabel({ type: 'PO', status: 'ordered' }, 'en'), 'Confirmed');
  assert.equal(getGrSourceStatusLabel({ type: 'PO', status: 'partially_received' }, 'en'), 'Partially Received');
  assert.equal(getGrSourceStatusLabel({ type: 'PR', status: 'approved' }, 'en'), 'Approved');

  assert.equal(isGrnDashboardRowOpen({ type: 'GRN', status: 'received' }, { status: 'partially_received' }), true);
  assert.equal(isGrnDashboardRowOpen({ type: 'GRN', status: 'received' }, { status: 'received' }), false);
  assert.equal(isGrnDashboardRowOpen({ type: 'GRN', status: 'received' }, undefined), false);
});

test('buildGrnLineDrafts defaults qtyReceived to 0 and expiryDate to today', () => {
  const po = makePurchase({});
  const drafts = buildGrnLineDrafts(po, [sampleProduct], '2026-12-23');
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].itemNo, '203');
  assert.equal(drafts[0].itemNameOtherLang, 'আলু');
  assert.equal(drafts[0].brandName, 'N/A');
  assert.equal(drafts[0].uom, 'KG');
  assert.equal(drafts[0].packingSize, 'kg');
  assert.equal(drafts[0].orderedQty, 700);
  assert.equal(drafts[0].remainingQty, 700);
  assert.equal(drafts[0].qtyReceived, 0);
  assert.equal(drafts[0].qtyReceivedText, '0');
  assert.equal(drafts[0].expiryDate, '2026-12-23');
  assert.equal(drafts[0].quarantine, false);
  assert.equal(drafts[0].productRating, 0);
});

test('validateGrnLines rejects zero total qty or missing expiry date and accepts valid receipt', () => {
  const po = makePurchase({});
  const drafts = buildGrnLineDrafts(po, [sampleProduct], '2026-12-23');

  const zeroResult = validateGrnLines(drafts);
  assert.equal(zeroResult.valid, false);

  const missingExpiryResult = validateGrnLines([
    { ...drafts[0], qtyReceived: 120, qtyReceivedText: '120', expiryDate: '' },
  ]);
  assert.equal(missingExpiryResult.valid, false);

  const okResult = validateGrnLines([
    { ...drafts[0], qtyReceived: 120, qtyReceivedText: '120', expiryDate: '2026-12-30', productRating: 4 },
  ]);
  assert.equal(okResult.valid, true);
  assert.equal(okResult.receivingLines.length, 1);
});

test('getDeliveryHoursTone classifies instant, normal, and delayed receipt times', () => {
  assert.equal(getDeliveryHoursTone(0), 'instant');
  assert.equal(getDeliveryHoursTone(48), 'normal');
  assert.equal(getDeliveryHoursTone(422), 'delayed');
});

test('GRN detail formatters match the Goods Receipt Note Detail screen format', () => {
  assert.equal(formatGrDetailNo('GRN 019601'), '019601');
  assert.equal(formatGrDetailNo('GRN-12'), '000012');
  assert.equal(formatGrDetailNo(undefined), '—');
  assert.equal(formatGrnDateTime('2026-12-27'), '12/27/2026 12:00 AM');
  assert.equal(formatGrnDateTime('27/12/2026'), '12/27/2026 12:00 AM');
  assert.equal(formatGrnDateTime(''), '');
  assert.equal(formatGrnUomLabel('pcs'), 'Piece');
  assert.equal(formatGrnUomLabel('BAG'), 'Bag');
  assert.equal(formatGrnUomLabel('KG'), 'Kg');
  assert.equal(getGrnQcStatusLabel({ quarantine: false }), 'Released');
  assert.equal(getGrnQcStatusLabel({ quarantine: true }), 'Quarantine');

  const id0 = deriveGrItemReceiptId('GRN 019601', 0);
  const id1 = deriveGrItemReceiptId('GRN 019601', 1);
  assert.equal(id0.length, 5);
  assert.equal(Number(id1) - Number(id0), 1);
});
