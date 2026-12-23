import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInboundGridRows,
  buildOutboundGridRows,
  formatQtyTwoDecimals,
  groupAcceptedInboundByTransfer,
  makeInboundRowKey,
  validateOutboundSelections,
} from './transferWorkflow';
import { LocationTransfer, Product } from '../types';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'p1',
  shopId: 's1',
  nameEn: 'Rice AAA Thailand',
  nameBn: 'থাই চাল এএএ',
  code: 'ITEM-00077',
  barcode: '12345',
  qrData: 'qr-1',
  category: '103_Dry_Rice',
  brand: '',
  description: '',
  purchasePrice: 1200,
  sellingPrice: 1400,
  wholesalePrice: 1350,
  openingStock: 50,
  currentStock: 50,
  minStock: 5,
  baseUnit: 'Bag',
  unitConversions: { Bag: 1, KG: 0.025 },
  warehouse: 'Main Store',
  locationStocks: { 'Main Store': 20, 'Bahrah Kitchen': 10 },
  damagedQty: 0,
  expiredQty: 0,
  returnedQty: 0,
  mfgDate: '2026-10-23',
  createdAt: '2026-10-23T00:00:00Z',
  updatedAt: '2026-10-23T00:00:00Z',
  ...overrides,
});

const makeTransfer = (overrides: Partial<LocationTransfer>): LocationTransfer => ({
  id: 'tr1',
  shopId: 's1',
  transferNumber: 'TRO 005057',
  senderInvoiceNo: 'TRO 005057',
  receiverInvoiceNo: 'TRI 005063',
  fromLocation: 'Bahrah Kitchen',
  toLocation: 'Asfan Kitchen',
  items: [
    {
      productId: 'p1',
      productNameEn: 'Rice AAA Thailand',
      productNameBn: 'থাই চাল এএএ',
      productCode: '77',
      receiptId: '43761',
      categoryName: '103_Dry_Rice',
      packingSize: '40kg',
      receiptDate: '2026-10-23',
      unit: 'Bag',
      baseUnit: 'Bag',
      sentQty: 20,
      sentBaseQty: 20,
      receivedQty: 0,
      receivedBaseQty: 0,
      unitCost: 1200,
      totalValue: 24000,
    },
  ],
  totalSentQty: 20,
  totalReceivedQty: 0,
  totalValue: 24000,
  status: 'in_transit',
  sentBy: 'Developer',
  sentByRole: 'developer',
  sentAt: '2026-10-23T00:00:00Z',
  date: '2026-10-23',
  createdAt: '2026-10-23T00:00:00Z',
  updatedAt: '2026-10-23T00:00:00Z',
  ...overrides,
});

test('formatQtyTwoDecimals formats numbers consistently to 2 decimals', () => {
  assert.equal(formatQtyTwoDecimals(0), '0.00');
  assert.equal(formatQtyTwoDecimals(13.7), '13.70');
  assert.equal(formatQtyTwoDecimals(20), '20.00');
  assert.equal(formatQtyTwoDecimals(undefined), '0.00');
});

test('buildOutboundGridRows computes onHand, formats fields, and filters by search & fetchOnlyFilled', () => {
  const products = [
    makeProduct({ id: 'p1', nameEn: 'Tomato Paste 6x4.5', category: '107_Dry_Sauces', code: '125', locationStocks: { 'Main Store': 13.7 } }),
    makeProduct({ id: 'p2', nameEn: 'Soft Brush', category: '701_Cleaning_Material', code: '345', locationStocks: { 'Main Store': 1 } }),
  ];

  const all = buildOutboundGridRows(products, 'Main Store', 'Main Store', '', { p1: 5 }, false);
  assert.equal(all.length, 2);
  assert.equal(all[0].onHand, 13.7);
  assert.equal(all[0].qty, 5);
  assert.equal(all[0].brandName, 'N/A');
  assert.equal(all[1].qty, 0);

  const filled = buildOutboundGridRows(products, 'Main Store', 'Main Store', '', { p1: 5 }, true);
  assert.equal(filled.length, 1);
  assert.equal(filled[0].product.id, 'p1');

  const searched = buildOutboundGridRows(products, 'Main Store', 'Main Store', 'brush', {}, false);
  assert.equal(searched.length, 1);
  assert.equal(searched[0].product.id, 'p2');
});

test('validateOutboundSelections enforces destination, distinct locations, positive qty, and on-hand limit', () => {
  const products = [makeProduct({ id: 'p1', nameEn: 'Tomato Paste', locationStocks: { 'Main Store': 5 } })];
  const rows = buildOutboundGridRows(products, 'Main Store', 'Main Store', '', { p1: 3 }, false);

  assert.equal(validateOutboundSelections(rows, 'Main Store', '').valid, false);
  assert.equal(validateOutboundSelections(rows, 'Main Store', 'Main Store').valid, false);
  assert.equal(validateOutboundSelections(buildOutboundGridRows(products, 'Main Store', 'Main Store', '', {}, false), 'Main Store', 'Godown B').valid, false);
  assert.equal(validateOutboundSelections(buildOutboundGridRows(products, 'Main Store', 'Main Store', '', { p1: 8 }, false), 'Main Store', 'Godown B').valid, false);

  const ok = validateOutboundSelections(rows, 'Main Store', 'Godown B');
  assert.equal(ok.valid, true);
  assert.equal(ok.selectedRows.length, 1);
  assert.equal(ok.selectedRows[0].qty, 3);
});

test('buildInboundGridRows and groupAcceptedInboundByTransfer handle pending items and Accepted filter', () => {
  const products = [makeProduct({})];
  const transfers = [
    makeTransfer({ id: 'tr1', status: 'in_transit' }),
    makeTransfer({ id: 'tr2', status: 'received' }),
  ];

  const key = makeInboundRowKey('tr1', 'p1');
  const pending = buildInboundGridRows(transfers, products, '', {}, false);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].receiptId, '43761');
  assert.equal(pending[0].transferredFrom, 'Bahrah Kitchen');
  assert.equal(pending[0].packingSize, '40kg');
  assert.equal(pending[0].pendingQty, 20);
  assert.equal(pending[0].accepted, false);

  const onlyAcceptedEmpty = buildInboundGridRows(transfers, products, '', {}, true);
  assert.equal(onlyAcceptedEmpty.length, 0);

  const acceptedRows = buildInboundGridRows(transfers, products, '', { [key]: true }, true);
  assert.equal(acceptedRows.length, 1);
  assert.equal(acceptedRows[0].accepted, true);

  const batches = groupAcceptedInboundByTransfer(pending, { [key]: true });
  assert.equal(batches.length, 1);
  assert.equal(batches[0].transferId, 'tr1');
  assert.deepEqual(batches[0].entries, [{ productId: 'p1', receivedQty: 20 }]);
});
