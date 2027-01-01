import { AppLanguage, Shop } from '../types';

export interface CountryTaxConfig {
  code: string;
  name: string;
  currencyCode: string;
  currencySymbol: string;
  taxLabel: 'VAT' | 'GST' | 'Sales Tax' | 'Tax';
  taxRate: number;
  note: string;
}

export const SUPPORTED_COUNTRIES: CountryTaxConfig[] = [
  {
    code: 'BD',
    name: 'Bangladesh',
    currencyCode: 'BDT',
    currencySymbol: '৳',
    taxLabel: 'VAT',
    taxRate: 15,
    note: 'Standard VAT 15% (BDT)',
  },
  {
    code: 'IN',
    name: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    taxLabel: 'GST',
    taxRate: 18,
    note: 'Standard GST 18% (INR)',
  },
  {
    code: 'PK',
    name: 'Pakistan',
    currencyCode: 'PKR',
    currencySymbol: 'Rs',
    taxLabel: 'Sales Tax',
    taxRate: 18,
    note: 'Standard Sales Tax 18% (PKR)',
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    currencyCode: 'SAR',
    currencySymbol: 'SAR',
    taxLabel: 'VAT',
    taxRate: 15,
    note: 'Standard ZATCA VAT 15% (SAR)',
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    currencyCode: 'AED',
    currencySymbol: 'AED',
    taxLabel: 'VAT',
    taxRate: 5,
    note: 'Standard FTA VAT 5% (AED)',
  },
  {
    code: 'QA',
    name: 'Qatar',
    currencyCode: 'QAR',
    currencySymbol: 'QAR',
    taxLabel: 'Tax',
    taxRate: 0,
    note: 'Standard VAT 0% (QAR)',
  },
  {
    code: 'KW',
    name: 'Kuwait',
    currencyCode: 'KWD',
    currencySymbol: 'KWD',
    taxLabel: 'Tax',
    taxRate: 0,
    note: 'Standard VAT 0% (KWD)',
  },
  {
    code: 'OM',
    name: 'Oman',
    currencyCode: 'OMR',
    currencySymbol: 'OMR',
    taxLabel: 'VAT',
    taxRate: 5,
    note: 'Standard VAT 5% (OMR)',
  },
  {
    code: 'UG',
    name: 'Uganda',
    currencyCode: 'UGX',
    currencySymbol: 'UGX',
    taxLabel: 'VAT',
    taxRate: 18,
    note: 'Standard URA VAT 18% (UGX)',
  },
];

export const DEFAULT_COUNTRY_TAX = SUPPORTED_COUNTRIES[0]; // Bangladesh

export function getCountryTaxConfig(countryCodeOrName?: string | null): CountryTaxConfig {
  const raw = (countryCodeOrName || '').trim().toLowerCase();
  if (!raw) return DEFAULT_COUNTRY_TAX;
  const exact = SUPPORTED_COUNTRIES.find(
    (c) => c.code.toLowerCase() === raw || c.name.toLowerCase() === raw
  );
  if (exact) return exact;
  // Handle alternate spellings like "United State Arab Emirates" or "Qater" or "Indian"
  if (raw.includes('emirates') || raw === 'uae') {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'AE')!;
  }
  if (raw.includes('qatar') || raw.includes('qater')) {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'QA')!;
  }
  if (raw.includes('india')) {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'IN')!;
  }
  if (raw.includes('saudi') || raw === 'ksa') {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'SA')!;
  }
  if (raw.includes('pakistan')) {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'PK')!;
  }
  if (raw.includes('kuwait')) {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'KW')!;
  }
  if (raw.includes('oman')) {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'OM')!;
  }
  if (raw.includes('uganda')) {
    return SUPPORTED_COUNTRIES.find((c) => c.code === 'UG')!;
  }
  return DEFAULT_COUNTRY_TAX;
}

export interface ShopTaxSummary {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  taxLabel: 'VAT' | 'GST' | 'Sales Tax' | 'Tax';
  taxRate: number;
}

export function getShopTaxConfig(
  shop?: Partial<
    Pick<Shop, 'countryCode' | 'countryName' | 'currency' | 'currencySymbol' | 'taxLabel' | 'taxRate'>
  > | null
): ShopTaxSummary {
  const base = getCountryTaxConfig(shop?.countryCode || shop?.countryName);
  const currencyCode = (shop?.currency || base.currencyCode).trim() || base.currencyCode;
  const matchedByCurrency =
    !shop?.countryCode && !shop?.countryName
      ? SUPPORTED_COUNTRIES.find((c) => c.currencyCode.toUpperCase() === currencyCode.toUpperCase())
      : undefined;
  const resolved = matchedByCurrency || base;
  const taxRate =
    typeof shop?.taxRate === 'number' && Number.isFinite(shop.taxRate) && shop.taxRate >= 0
      ? shop.taxRate
      : resolved.taxRate;

  return {
    countryCode: shop?.countryCode || resolved.code,
    countryName: shop?.countryName || resolved.name,
    currencyCode: shop?.currency || resolved.currencyCode,
    currencySymbol: shop?.currencySymbol || resolved.currencySymbol,
    taxLabel: (shop?.taxLabel as ShopTaxSummary['taxLabel']) || resolved.taxLabel,
    taxRate,
  };
}

export function calculateTaxAmount(taxableAmount: number, taxRate: number): number {
  const safeBase = Number.isFinite(taxableAmount) ? Math.max(0, taxableAmount) : 0;
  const safeRate = Number.isFinite(taxRate) ? Math.max(0, taxRate) : 0;
  return Number(((safeBase * safeRate) / 100).toFixed(2));
}

export function formatShopMoney(
  amount: number,
  shop?: Partial<
    Pick<Shop, 'countryCode' | 'countryName' | 'currency' | 'currencySymbol' | 'taxLabel' | 'taxRate'>
  > | null,
  lang: AppLanguage = 'en'
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const cfg = getShopTaxConfig(shop);
  const formatted = new Intl.NumberFormat(lang === 'bn' && cfg.currencyCode === 'BDT' ? 'bn-BD' : 'en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: cfg.currencyCode === 'KWD' || cfg.currencyCode === 'OMR' ? 3 : 2,
  }).format(safe);

  // Prefix compact symbols directly (৳, ₹) and separate ISO currency codes with a space (SAR 150)
  return cfg.currencySymbol.length === 1
    ? `${cfg.currencySymbol}${formatted}`
    : `${cfg.currencySymbol} ${formatted}`;
}
