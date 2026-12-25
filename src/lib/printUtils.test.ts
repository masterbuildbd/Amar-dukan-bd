import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPrintPageConfig } from './printUtils';

test('buildPrintPageConfig returns A4 portrait by default', () => {
  const cfg = buildPrintPageConfig();
  assert.equal(cfg.bodyAttr, 'portrait');
  assert.match(cfg.cssRule, /A4 portrait/);
  assert.match(cfg.cssRule, /margin:\s*8mm/);
});

test('buildPrintPageConfig returns A4 landscape for wide ERP tables', () => {
  const cfg = buildPrintPageConfig('landscape');
  assert.equal(cfg.bodyAttr, 'landscape');
  assert.match(cfg.cssRule, /A4 landscape/);
  assert.match(cfg.cssRule, /margin:\s*7mm/);
});

test('buildPrintPageConfig returns 80mm thermal roll dimensions', () => {
  const cfg = buildPrintPageConfig('thermal');
  assert.equal(cfg.bodyAttr, 'thermal');
  assert.match(cfg.cssRule, /80mm auto/);
  assert.match(cfg.cssRule, /margin:\s*2mm/);
});

test('buildPrintPageConfig returns compact margins for barcode thermal labels', () => {
  const cfg = buildPrintPageConfig('barcode-thermal');
  assert.equal(cfg.bodyAttr, 'barcode-thermal');
  assert.match(cfg.cssRule, /size:\s*auto/);
  assert.match(cfg.cssRule, /margin:\s*2mm/);
});
