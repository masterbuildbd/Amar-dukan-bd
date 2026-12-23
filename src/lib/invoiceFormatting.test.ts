import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amountToInvoiceWords,
  formatInvoicePaymentStatus,
  getQrVerificationCopy,
  numberToWordsSouthAsianEn,
} from './invoiceFormatting';

test('numberToWordsSouthAsianEn handles zero, hundreds, thousands, lakh, and crore', () => {
  assert.equal(numberToWordsSouthAsianEn(0), 'Zero');
  assert.equal(numberToWordsSouthAsianEn(19), 'Nineteen');
  assert.equal(numberToWordsSouthAsianEn(245), 'Two Hundred Forty Five');
  assert.equal(numberToWordsSouthAsianEn(12500), 'Twelve Thousand Five Hundred');
  assert.equal(numberToWordsSouthAsianEn(150000), 'One Lakh Fifty Thousand');
  assert.equal(numberToWordsSouthAsianEn(20304050), 'Two Crore Three Lakh Four Thousand Fifty');
});

test('amountToInvoiceWords formats Taka and Poisha properly and handles rounding carry', () => {
  assert.equal(amountToInvoiceWords(1250, 'en'), 'One Thousand Two Hundred Fifty Taka Only');
  assert.equal(amountToInvoiceWords(100.5, 'en'), 'One Hundred Taka and Fifty Poisha Only');
  assert.equal(amountToInvoiceWords(99.999, 'en'), 'One Hundred Taka Only');
  assert.equal(amountToInvoiceWords(12500, 'bn'), '12,500 টাকা মাত্র');
  assert.equal(amountToInvoiceWords(-50, 'en'), 'Zero Taka Only');
});

test('formatInvoicePaymentStatus returns clear human labels with non-color cues', () => {
  assert.equal(formatInvoicePaymentStatus('paid', 'en').label, 'Paid in Full');
  assert.equal(formatInvoicePaymentStatus('partial', 'en').label, 'Partially Paid');
  assert.equal(formatInvoicePaymentStatus('due', 'bn').label, 'বাকি');
  assert.equal(formatInvoicePaymentStatus('cancelled', 'en').label, 'Cancelled');
});

test('getQrVerificationCopy never contains raw encrypted code prefixes', () => {
  const en = getQrVerificationCopy('en');
  const bn = getQrVerificationCopy('bn');
  for (const val of [en.title, en.subtitle, en.thermalCaption, bn.title, bn.subtitle, bn.thermalCaption]) {
    assert.equal(val.includes('DOKAN-ENC'), false);
    assert.ok(val.length > 0);
  }
});
