import { Product, Shop } from '../types';

export function getShopLocations(shop?: Shop | null, products: Product[] = []): string[] {
  const list: string[] = [];
  const addUnique = (val?: string) => {
    const trimmed = (val || '').trim();
    if (trimmed && !list.includes(trimmed)) {
      list.push(trimmed);
    }
  };

  if (shop?.warehouses && shop.warehouses.length > 0) {
    shop.warehouses.forEach(addUnique);
  } else {
    addUnique('Main Store');
  }

  for (const prod of products) {
    addUnique(prod.warehouse);
    if (prod.locationStocks) {
      Object.keys(prod.locationStocks).forEach(addUnique);
    }
  }

  return list.length > 0 ? list : ['Main Store'];
}

export function getProductLocationStocks(
  product: Product,
  fallbackLocation = 'Main Store'
): Record<string, number> {
  const primary = (product.warehouse || fallbackLocation || 'Main Store').trim();
  const raw = product.locationStocks;
  if (raw && Object.keys(raw).length > 0) {
    const out: Record<string, number> = {};
    for (const [loc, qty] of Object.entries(raw)) {
      const key = loc.trim();
      if (!key) continue;
      out[key] = Number((Number(qty) || 0).toFixed(4));
    }
    if (Object.keys(out).length > 0) {
      return out;
    }
  }
  return {
    [primary]: Number((Number(product.currentStock) || 0).toFixed(4)),
  };
}

export function getStockAtLocation(
  product: Product,
  location: string,
  fallbackLocation = 'Main Store'
): number {
  const map = getProductLocationStocks(product, fallbackLocation);
  return Number((map[location] || 0).toFixed(4));
}

export function sumLocationStocks(locationStocks: Record<string, number>): number {
  const total = Object.values(locationStocks).reduce((acc, q) => acc + (Number(q) || 0), 0);
  return Number(total.toFixed(4));
}

export function adjustLocationStockMap(
  product: Product,
  location: string,
  deltaBaseQty: number,
  fallbackLocation = 'Main Store'
): {
  locationStocks: Record<string, number>;
  currentStock: number;
  warehouse: string;
} {
  const map = getProductLocationStocks(product, fallbackLocation);
  const targetLoc = (location || product.warehouse || fallbackLocation || 'Main Store').trim();
  const currentAtLoc = map[targetLoc] || 0;
  const nextAtLoc = Number(Math.max(0, currentAtLoc + deltaBaseQty).toFixed(4));
  const nextMap: Record<string, number> = {
    ...map,
    [targetLoc]: nextAtLoc,
  };
  const nextTotal = sumLocationStocks(nextMap);
  const primaryWarehouse =
    (nextMap[product.warehouse] || 0) > 0
      ? product.warehouse
      : Object.entries(nextMap).find(([, q]) => q > 0)?.[0] || targetLoc;

  return {
    locationStocks: nextMap,
    currentStock: nextTotal,
    warehouse: primaryWarehouse,
  };
}

export function deductStockAcrossLocations(
  product: Product,
  deductBaseQty: number,
  preferredLocation?: string,
  fallbackLocation = 'Main Store'
): {
  locationStocks: Record<string, number>;
  currentStock: number;
} {
  const map = getProductLocationStocks(product, fallbackLocation);
  let remaining = Math.max(0, Number(deductBaseQty) || 0);
  const nextMap: Record<string, number> = { ...map };
  const primary = (preferredLocation || product.warehouse || fallbackLocation || 'Main Store').trim();

  const order = [primary, ...Object.keys(nextMap).filter((k) => k !== primary)];
  for (const loc of order) {
    if (remaining <= 0) break;
    const avail = Math.max(0, nextMap[loc] || 0);
    if (avail > 0) {
      const take = Math.min(avail, remaining);
      nextMap[loc] = Number((avail - take).toFixed(4));
      remaining = Number((remaining - take).toFixed(4));
    }
  }

  return {
    locationStocks: nextMap,
    currentStock: sumLocationStocks(nextMap),
  };
}

export function formatLocationStockBreakdown(
  product: Product,
  fallbackLocation = 'Main Store'
): { location: string; qty: number }[] {
  const map = getProductLocationStocks(product, fallbackLocation);
  return Object.entries(map)
    .map(([location, qty]) => ({ location, qty: Number((qty || 0).toFixed(4)) }))
    .filter((entry) => entry.qty > 0 || entry.location === (product.warehouse || fallbackLocation))
    .sort((a, b) => b.qty - a.qty);
}
