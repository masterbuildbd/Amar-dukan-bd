import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGrnLeadTimeHours,
  computeGrnSummaryMetrics,
  formatDDMMYYYY,
  formatTransferDisplayNo,
  getPackingSizeLabel,
  getPrnStatusTabBucket,
  isDateInRange,
} from './erpViews';

test('formatDDMMYYYY converts ISO date strings safely', () => {
  assert.equal(formatDDMMYYYY('2026-12-23'), '23/12/2026');
  assert.equal(formatDDMMYYYY('2026-12-06T10:15:00Z'), '06/12/2026');
  assert.equal(formatDDMMYYYY(''), '—');
});

test('isDateInRange handles inclusive bounds and open ranges', () => {
  assert.equal(isDateInRange('2026-12-10', '', ''), true);
  assert.equal(isDateInRange('2026-12-10', '2026-12-01', '2026-12-15'), true);
  assert.equal(isDateInRange('2026-12-10', '2026-12-10', '2026-12-10'), true);
  assert.equal(isDateInRange('2026-11-30', '2026-12-01', '2026-12-15'), false);
  assert.equal(isDateInRange('2026-12-16', '2026-12-01', '2026-12-15'), false);
});

test('computeGrnLeadTimeHours calculates non-negative hour deltas', () => {
  assert.equal(computeGrnLeadTimeHours('2026-12-06', '2026-12-06'), 0);
  assert.equal(computeGrnLeadTimeHours('2026-12-06', '2026-12-07'), 24);
  assert.equal(computeGrnLeadTimeHours('2026-12-06', '2026-12-23'), 408);
  assert.equal(computeGrnLeadTimeHours('2026-12-23', '2026-12-06'), 0);
});

test('computeGrnSummaryMetrics aggregates open, closed, avg lead time, and unique suppliers', () => {
  const metrics = computeGrnSummaryMetrics([
    { isOpen: true, leadTimeHours: 48, supplierName: 'Karim Agro' },
    { isOpen: false, leadTimeHours: 0, supplierName: 'karim agro' },
    { isOpen: false, leadTimeHours: 96, supplierName: 'Elham Vegetables' },
  ]);
  assert.deepEqual(metrics, {
    total: 3,
    open: 1,
    closed: 2,
    avgLeadHours: 48,
    avgLeadDays: 2,
    uniqueSuppliers: 2,
  });
});

test('getPrnStatusTabBucket maps statuses cleanly to tabs', () => {
  assert.equal(getPrnStatusTabBucket('requisition'), 'open');
  assert.equal(getPrnStatusTabBucket('approved'), 'approved');
  assert.equal(getPrnStatusTabBucket('partially_received'), 'partially_ordered');
  assert.equal(getPrnStatusTabBucket('converted_to_po'), 'closed');
  assert.equal(getPrnStatusTabBucket('received'), 'closed');
  assert.equal(getPrnStatusTabBucket('cancelled'), 'closed');
});

test('formatTransferDisplayNo formats TRO and TRI reference codes cleanly', () => {
  assert.equal(formatTransferDisplayNo('TRF-00057', 'out', 0), 'TRO 000057');
  assert.equal(formatTransferDisplayNo('TRF-00063', 'in', 0), 'TRI 000063');
  assert.equal(formatTransferDisplayNo('', 'out', 4), 'TRO 000005');
});

test('getPackingSizeLabel derives readable pack size from unit conversions', () => {
  assert.equal(
    getPackingSizeLabel({ baseUnit: 'KG', unitConversions: { KG: 1, Bag: 25 } }),
    '25*KG'
  );
  assert.equal(
    getPackingSizeLabel({ baseUnit: 'PCS', unitConversions: { PCS: 1 } }),
    '1 PCS'
  );
});
