export const STANDARD_UNITS = [
  'PCS',
  'KG',
  'Gram',
  'Liter',
  'ML',
  'Bag',
  'Box',
  'Packet',
  'CTN',
  'Dozen',
  'Bundle',
  'Bottle',
  'Meter',
  'Roll',
  'Gallon',
  'Tin',
  'Pail',
] as const;

export function getDefaultConversionsForBase(baseUnit: string): Record<string, number> {
  const map: Record<string, number> = { [baseUnit]: 1 };
  if (baseUnit === 'PCS') {
    map['Dozen'] = 12;
    map['CTN'] = 24;
    map['Box'] = 12;
  } else if (baseUnit === 'KG') {
    map['Gram'] = 0.001;
    map['Bag'] = 50;
  } else if (baseUnit === 'Bag') {
    map['KG'] = 1 / 50;
    map['Gram'] = 1 / 50000;
  } else if (baseUnit === 'Gram') {
    map['KG'] = 1000;
  } else if (baseUnit === 'Liter') {
    map['ML'] = 0.001;
    map['Bottle'] = 1;
  } else if (baseUnit === 'ML') {
    map['Liter'] = 1000;
  }
  return map;
}

/**
 * Extracts bag weight in KG from product name (e.g. "15 Kg", "25kg", "50 KG") or defaults to 50 KG.
 */
export function inferBagWeightKg(productName?: string): number {
  if (!productName) return 50;
  const match = productName.match(/(\d+(?:\.\d+)?)\s*kg/i);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0) return val;
  }
  return 50;
}

/**
 * Returns unit conversions enriched so KG products support Bag and Bag products support KG seamlessly.
 */
export function getEffectiveUnitConversions(product: {
  baseUnit: string;
  unitConversions?: Record<string, number>;
  nameEn?: string;
}): Record<string, number> {
  const base = product.baseUnit || 'PCS';
  const map: Record<string, number> = {
    [base]: 1,
    ...(product.unitConversions || {}),
  };

  if (base === 'KG') {
    if (map['Gram'] === undefined) map['Gram'] = 0.001;
    if (map['Bag'] === undefined) map['Bag'] = inferBagWeightKg(product.nameEn);
  } else if (base === 'Bag') {
    const bagKg = inferBagWeightKg(product.nameEn);
    if (map['KG'] === undefined) map['KG'] = Number((1 / bagKg).toFixed(6));
    if (map['Gram'] === undefined) map['Gram'] = Number((1 / (bagKg * 1000)).toFixed(8));
  }
  return map;
}

/**
 * Converts a quantity in `selectedUnit` into `baseUnit` quantity.
 * Example: if baseUnit is 'PCS' and CTN factor is 24, 1 CTN -> 24 PCS.
 * If baseUnit is 'KG' and Bag factor is 50, 1 Bag -> 50 KG, 0.5 KG -> 0.5 KG.
 */
export function convertToBaseQty(
  qty: number,
  selectedUnit: string,
  baseUnit: string,
  unitConversions: Record<string, number>
): number {
  if (!Number.isFinite(qty) || qty < 0) return 0;
  if (selectedUnit === baseUnit) return Number(qty.toFixed(4));
  const factor = unitConversions[selectedUnit] ?? 1;
  return Number((qty * factor).toFixed(4));
}

/**
 * Computes unit price for `selectedUnit` given the product's baseUnit price.
 * Example: if 1 KG costs ৳100, 0.5 KG -> ৳50, 1 Bag (50 KG) -> ৳5000.
 * If 1 PCS costs ৳20 and 1 CTN = 24 PCS, 1 CTN -> ৳480.
 */
export function calculatePriceForUnit(
  baseUnitPrice: number,
  selectedUnit: string,
  baseUnit: string,
  unitConversions: Record<string, number>
): number {
  if (selectedUnit === baseUnit) return Number(baseUnitPrice.toFixed(2));
  const factor = unitConversions[selectedUnit] ?? 1;
  return Number((baseUnitPrice * factor).toFixed(2));
}

export function formatStockSummary(
  currentStockInBase: number,
  baseUnit: string,
  unitConversions: Record<string, number>
): string {
  const entries = Object.entries(unitConversions).filter(
    ([unit, factor]) => unit !== baseUnit && factor > 1
  );
  if (entries.length === 0) {
    return `${Number(currentStockInBase.toFixed(2))} ${baseUnit}`;
  }
  const [packUnit, packFactor] = entries.sort((a, b) => b[1] - a[1])[0];
  const fullPacks = Math.floor(currentStockInBase / packFactor);
  const remainder = Number((currentStockInBase - fullPacks * packFactor).toFixed(2));
  if (fullPacks > 0) {
    return `${fullPacks} ${packUnit}${remainder > 0 ? ` + ${remainder} ${baseUnit}` : ''} (${Number(currentStockInBase.toFixed(2))} ${baseUnit})`;
  }
  return `${Number(currentStockInBase.toFixed(2))} ${baseUnit}`;
}
