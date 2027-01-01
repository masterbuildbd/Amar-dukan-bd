import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SUPPORTED_COUNTRIES,
  calculateTaxAmount,
  formatShopMoney,
  getCountryTaxConfig,
  getShopTaxConfig,
} from './countryTax';

test('includes all 9 requested countries with exact tax rules', () => {
  assert.equal(SUPPORTED_COUNTRIES.length, 9);
  const byCode = new Map(SUPPORTED_COUNTRIES.map((c) => [c.code, c]));
  assert.equal(byCode.get('BD')?.taxRate, 15);
  assert.equal(byCode.get('BD')?.taxLabel, 'VAT');
  assert.equal(byCode.get('IN')?.taxRate, 18);
  assert.equal(byCode.get('IN')?.taxLabel, 'GST');
  assert.equal(byCode.get('PK')?.taxRate, 18);
  assert.equal(byCode.get('SA')?.taxRate, 15);
  assert.equal(byCode.get('SA')?.taxLabel, 'VAT');
  assert.equal(byCode.get('AE')?.taxRate, 5);
  assert.equal(byCode.get('QA')?.taxRate, 0);
  assert.equal(byCode.get('KW')?.taxRate, 0);
  assert.equal(byCode.get('OM')?.taxRate, 5);
  assert.equal(byCode.get('UG')?.taxRate, 18);
});

test('resolves alternate spellings cleanly', () => {
  assert.equal(getCountryTaxConfig('United State Arab Emirates').code, 'AE');
  assert.equal(getCountryTaxConfig('Qater').code, 'QA');
  assert.equal(getCountryTaxConfig('Indian').code, 'IN');
  assert.equal(getCountryTaxConfig('Saudi Arabia').taxRate, 15);
});

test('applies shop tax override and formats shop currency', () => {
  const shop = {
    countryCode: 'SA',
    taxRate: 15,
    taxLabel: 'VAT',
    currency: 'SAR',
    currencySymbol: 'SAR',
  };
  const cfg = getShopTaxConfig(shop);
  assert.equal(cfg.taxRate, 15);
  assert.equal(cfg.taxLabel, 'VAT');
  assert.equal(calculateTaxAmount(200, cfg.taxRate), 30);
  assert.ok(formatShopMoney(100, shop, 'en').includes('SAR'));
  assert.ok(formatShopMoney(100, shop, 'en').includes('100'));
});
