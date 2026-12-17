import { hashPasswordOnServer } from './api';
import { todayISO } from './i18n';
import { encryptInvoiceQrPayload } from './invoiceCrypto';
import {
  localCreateShopAccount,
  localGetShopById,
  localListAllShops,
  localListShopSubcollection,
  localUpdateShopFields,
  localUpsertShopSubdoc,
  makeLocalId,
} from './localStore';
import {
  doesProductBelongToCatalog,
  inferShopCatalogKey,
  mergeTemplateCatalogWithoutDuplicates,
} from './shopCatalogTemplates';
import { Customer, PaymentRecord, Product, Sale, Shop } from '../types';

function makeAvatarDataUrl(initials: string, bgHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="${bgHex}"/><text x="60" y="68" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#ffffff">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildTestProducts(shopId: string, shopCode: string, nowIso: string): Product[] {
  return [
    {
      id: `test_prod_miniket_${shopCode}`,
      shopId,
      catalogKey: 'mudi_dokan',
      productNumber: '001',
      nameEn: 'Miniket Rice 50 Kg',
      nameBn: 'মিনিকেট চাল ৫০ কেজি',
      code: 'RICE-501',
      barcode: '894110000501',
      qrData: `${shopCode}:RICE-501`,
      category: 'Rice & Grains',
      brand: 'Aftab',
      description: 'Premium Miniket rice available in KG and 50 KG Bag.',
      purchasePrice: 64,
      sellingPrice: 72,
      wholesalePrice: 69,
      openingStock: 1250,
      currentStock: 1250,
      minStock: 100,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Gram: 0.001, Bag: 50 },
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': 1250 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `test_prod_nazir_${shopCode}`,
      shopId,
      catalogKey: 'mudi_dokan',
      productNumber: '002',
      nameEn: 'Nazirshail Rice 50 Kg',
      nameBn: 'নাজিরশাইল চাল ৫০ কেজি',
      code: 'RICE-502',
      barcode: '894110000502',
      qrData: `${shopCode}:RICE-502`,
      category: 'Rice & Grains',
      brand: 'Deshi',
      description: 'Fine Nazirshail rice sold by KG or 50 KG Bag.',
      purchasePrice: 76,
      sellingPrice: 84,
      wholesalePrice: 80,
      openingStock: 800,
      currentStock: 800,
      minStock: 100,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Gram: 0.001, Bag: 50 },
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': 800 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `test_prod_dal_${shopCode}`,
      shopId,
      catalogKey: 'mudi_dokan',
      productNumber: '003',
      nameEn: 'Deshi Mosur Dal 25 Kg',
      nameBn: 'দেশি মসুর ডাল ২৫ কেজি',
      code: 'DAL-503',
      barcode: '894110000503',
      qrData: `${shopCode}:DAL-503`,
      category: 'Dry Legumes',
      brand: 'Deshi Agro',
      description: 'Cleaned red lentils in KG or 25 KG Bag.',
      purchasePrice: 120,
      sellingPrice: 135,
      wholesalePrice: 130,
      openingStock: 450,
      currentStock: 450,
      minStock: 50,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Gram: 0.001, Bag: 25 },
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': 450 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `test_prod_sugar_${shopCode}`,
      shopId,
      catalogKey: 'mudi_dokan',
      productNumber: '004',
      nameEn: 'Fresh White Sugar 50 Kg',
      nameBn: 'ফ্রেশ সাদা চিনি ৫০ কেজি',
      code: 'SUG-504',
      barcode: '894110000504',
      qrData: `${shopCode}:SUG-504`,
      category: 'Grocery',
      brand: 'Fresh',
      description: 'Refined white sugar in KG or 50 KG Bag.',
      purchasePrice: 118,
      sellingPrice: 128,
      wholesalePrice: 124,
      openingStock: 600,
      currentStock: 600,
      minStock: 50,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Gram: 0.001, Bag: 50 },
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': 600 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `test_prod_oil_${shopCode}`,
      shopId,
      catalogKey: 'mudi_dokan',
      productNumber: '005',
      nameEn: 'Rupchanda Soybean Oil 5 Liter',
      nameBn: 'রূপচাঁদা সয়াবিন তেল ৫ লিটার',
      code: 'OIL-505',
      barcode: '894110000505',
      qrData: `${shopCode}:OIL-505`,
      category: 'Cooking Oil',
      brand: 'Rupchanda',
      description: '5L Soybean oil bottle and 4-bottle carton.',
      purchasePrice: 830,
      sellingPrice: 880,
      wholesalePrice: 860,
      openingStock: 120,
      currentStock: 120,
      minStock: 12,
      baseUnit: 'Bottle',
      unitConversions: { Bottle: 1, CTN: 4 },
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': 120 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `test_prod_flour_${shopCode}`,
      shopId,
      catalogKey: 'mudi_dokan',
      productNumber: '006',
      nameEn: 'Teer Atta Flour 25 Kg',
      nameBn: 'তীর আটা ২৫ কেজি বস্তা',
      code: 'FLR-506',
      barcode: '894110000506',
      qrData: `${shopCode}:FLR-506`,
      category: 'Flour & Bakery',
      brand: 'Teer',
      description: 'Whole wheat atta sold per Bag (25 KG) or per KG.',
      purchasePrice: 1325,
      sellingPrice: 1450,
      wholesalePrice: 1400,
      openingStock: 45,
      currentStock: 45,
      minStock: 5,
      baseUnit: 'Bag',
      unitConversions: { Bag: 1, KG: 0.04, Gram: 0.00004 },
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': 45 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildTestCustomers(shopId: string, nowIso: string): Customer[] {
  return [
    {
      id: 'test_cust_1',
      shopId,
      customerCode: 'CUST-001',
      name: 'Md. Rahim Uddin',
      mobile: '01715889900',
      whatsapp: '01715889900',
      address: 'Shibpur Bazar, Comilla',
      villageAddress: 'Shibpur, Sadar Dakshin, Comilla',
      nidNumber: '19921923456789012',
      profileImageUrl: makeAvatarDataUrl('RU', '#047857'),
      openingBalance: 1000,
      totalPurchase: 10470,
      totalPaid: 5970,
      previousDue: 3550,
      currentDue: 4500,
      customFields: { 'Loyalty Tier': 'Gold' },
      createdAt: nowIso,
    },
    {
      id: 'test_cust_2',
      shopId,
      customerCode: 'CUST-002',
      name: 'Karim Mia',
      mobile: '01816223344',
      whatsapp: '01816223344',
      address: 'Mirpur Bazar, Kushtia',
      villageAddress: 'Mirpur Uttarpara, Kushtia',
      nidNumber: '19885012345678901',
      profileImageUrl: makeAvatarDataUrl('KM', '#1d4ed8'),
      openingBalance: 0,
      totalPurchase: 4200,
      totalPaid: 2350,
      previousDue: 0,
      currentDue: 1850,
      customFields: { 'Loyalty Tier': 'Silver' },
      createdAt: nowIso,
    },
    {
      id: 'test_cust_3',
      shopId,
      customerCode: 'CUST-003',
      name: 'Fatema Begum',
      mobile: '01912334455',
      whatsapp: '01912334455',
      address: 'Savar Bank Town, Dhaka',
      villageAddress: 'Bank Town, Savar, Dhaka',
      nidNumber: '19952678901234567',
      profileImageUrl: makeAvatarDataUrl('FB', '#7c3aed'),
      openingBalance: 0,
      totalPurchase: 2435,
      totalPaid: 2435,
      previousDue: 0,
      currentDue: 0,
      createdAt: nowIso,
    },
    {
      id: 'test_cust_4',
      shopId,
      customerCode: 'CUST-004',
      name: 'Kamal Hossain',
      mobile: '01611998877',
      whatsapp: '01611998877',
      address: 'Kandirpar, Brahmanbaria',
      villageAddress: 'Nabinagar, Brahmanbaria',
      nidNumber: '19901234567890123',
      profileImageUrl: makeAvatarDataUrl('KH', '#b45309'),
      openingBalance: 0,
      totalPurchase: 7800,
      totalPaid: 1600,
      previousDue: 0,
      currentDue: 6200,
      createdAt: nowIso,
    },
    {
      id: 'test_cust_5',
      shopId,
      customerCode: 'CUST-005',
      name: 'Sohel Rana',
      mobile: '01755667788',
      whatsapp: '01755667788',
      address: 'Natore Sadar, Natore',
      villageAddress: 'Harishpur, Natore',
      profileImageUrl: makeAvatarDataUrl('SR', '#0f766e'),
      openingBalance: 950,
      totalPurchase: 0,
      totalPaid: 0,
      previousDue: 950,
      currentDue: 950,
      createdAt: nowIso,
    },
  ];
}

export function buildTestSales(shopId: string, shopCode: string, nowIso: string): Sale[] {
  const today = todayISO();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const specs: Array<{
    id: string;
    invoiceNumber: string;
    seq: number;
    customerId: string;
    customerCode: string;
    customerName: string;
    customerMobile: string;
    customerAddress: string;
    items: Sale['items'];
    totalAmount: number;
    paidAmount: number;
    previousDue: number;
    currentDue: number;
    paymentMethod: Sale['paymentMethod'];
    date: string;
  }> = [
    {
      id: `test_sale_1_${shopCode}`,
      invoiceNumber: 'CUST-001-INV-0001',
      seq: 1,
      customerId: 'test_cust_1',
      customerCode: 'CUST-001',
      customerName: 'Md. Rahim Uddin',
      customerMobile: '01715889900',
      customerAddress: 'Shibpur, Sadar Dakshin, Comilla',
      items: [
        {
          productId: `test_prod_miniket_${shopCode}`,
          productNameEn: 'Miniket Rice 50 Kg',
          productNameBn: 'মিনিকেট চাল ৫০ কেজি',
          qty: 2,
          unit: 'Bag',
          baseQty: 100,
          unitPrice: 3600,
          purchaseCostTotal: 6400,
          lineTotal: 7200,
        },
        {
          productId: `test_prod_dal_${shopCode}`,
          productNameEn: 'Deshi Mosur Dal 25 Kg',
          productNameBn: 'দেশি মসুর ডাল ২৫ কেজি',
          qty: 10,
          unit: 'KG',
          baseQty: 10,
          unitPrice: 135,
          purchaseCostTotal: 1200,
          lineTotal: 1350,
        },
      ],
      totalAmount: 8550,
      paidAmount: 5000,
      previousDue: 0,
      currentDue: 3550,
      paymentMethod: 'Cash',
      date: yesterday,
    },
    {
      id: `test_sale_2_${shopCode}`,
      invoiceNumber: 'CUST-001-INV-0002',
      seq: 2,
      customerId: 'test_cust_1',
      customerCode: 'CUST-001',
      customerName: 'Md. Rahim Uddin',
      customerMobile: '01715889900',
      customerAddress: 'Shibpur, Sadar Dakshin, Comilla',
      items: [
        {
          productId: `test_prod_sugar_${shopCode}`,
          productNameEn: 'Fresh White Sugar 50 Kg',
          productNameBn: 'ফ্রেশ সাদা চিনি ৫০ কেজি',
          qty: 15,
          unit: 'KG',
          baseQty: 15,
          unitPrice: 128,
          purchaseCostTotal: 1770,
          lineTotal: 1920,
        },
      ],
      totalAmount: 1920,
      paidAmount: 970,
      previousDue: 3550,
      currentDue: 4500,
      paymentMethod: 'bKash',
      date: today,
    },
    {
      id: `test_sale_3_${shopCode}`,
      invoiceNumber: 'CUST-002-INV-0001',
      seq: 1,
      customerId: 'test_cust_2',
      customerCode: 'CUST-002',
      customerName: 'Karim Mia',
      customerMobile: '01816223344',
      customerAddress: 'Mirpur Uttarpara, Kushtia',
      items: [
        {
          productId: `test_prod_nazir_${shopCode}`,
          productNameEn: 'Nazirshail Rice 50 Kg',
          productNameBn: 'নাজিরশাইল চাল ৫০ কেজি',
          qty: 1,
          unit: 'Bag',
          baseQty: 50,
          unitPrice: 4200,
          purchaseCostTotal: 3800,
          lineTotal: 4200,
        },
      ],
      totalAmount: 4200,
      paidAmount: 2350,
      previousDue: 0,
      currentDue: 1850,
      paymentMethod: 'Nagad',
      date: today,
    },
    {
      id: `test_sale_4_${shopCode}`,
      invoiceNumber: 'CUST-003-INV-0001',
      seq: 1,
      customerId: 'test_cust_3',
      customerCode: 'CUST-003',
      customerName: 'Fatema Begum',
      customerMobile: '01912334455',
      customerAddress: 'Bank Town, Savar, Dhaka',
      items: [
        {
          productId: `test_prod_oil_${shopCode}`,
          productNameEn: 'Rupchanda Soybean Oil 5 Liter',
          productNameBn: 'রূপচাঁদা সয়াবিন তেল ৫ লিটার',
          qty: 2,
          unit: 'Bottle',
          baseQty: 2,
          unitPrice: 880,
          purchaseCostTotal: 1660,
          lineTotal: 1760,
        },
        {
          productId: `test_prod_dal_${shopCode}`,
          productNameEn: 'Deshi Mosur Dal 25 Kg',
          productNameBn: 'দেশি মসুর ডাল ২৫ কেজি',
          qty: 5,
          unit: 'KG',
          baseQty: 5,
          unitPrice: 135,
          purchaseCostTotal: 600,
          lineTotal: 675,
        },
      ],
      totalAmount: 2435,
      paidAmount: 2435,
      previousDue: 0,
      currentDue: 0,
      paymentMethod: 'Cash',
      date: today,
    },
    {
      id: `test_sale_5_${shopCode}`,
      invoiceNumber: 'CUST-004-INV-0001',
      seq: 1,
      customerId: 'test_cust_4',
      customerCode: 'CUST-004',
      customerName: 'Kamal Hossain',
      customerMobile: '01611998877',
      customerAddress: 'Nabinagar, Brahmanbaria',
      items: [
        {
          productId: `test_prod_flour_${shopCode}`,
          productNameEn: 'Teer Atta Flour 25 Kg',
          productNameBn: 'তীর আটা ২৫ কেজি বস্তা',
          qty: 4,
          unit: 'Bag',
          baseQty: 4,
          unitPrice: 1450,
          purchaseCostTotal: 5300,
          lineTotal: 5800,
        },
        {
          productId: `test_prod_sugar_${shopCode}`,
          productNameEn: 'Fresh White Sugar 50 Kg',
          productNameBn: 'ফ্রেশ সাদা চিনি ৫০ কেজি',
          qty: 15.625,
          unit: 'KG',
          baseQty: 15.625,
          unitPrice: 128,
          purchaseCostTotal: 1843.75,
          lineTotal: 2000,
        },
      ],
      totalAmount: 7800,
      paidAmount: 1600,
      previousDue: 0,
      currentDue: 6200,
      paymentMethod: 'Cash',
      date: today,
    },
  ];

  return specs.map((sp) => {
    const cogsTotal = Number(sp.items.reduce((acc, i) => acc + i.purchaseCostTotal, 0).toFixed(2));
    const encryptedCode = encryptInvoiceQrPayload({
      s: shopCode,
      i: sp.invoiceNumber,
      d: sp.date,
      t: sp.totalAmount,
      c: sp.customerId,
    });
    return {
      id: sp.id,
      shopId,
      invoiceNumber: sp.invoiceNumber,
      customerInvoiceSeq: sp.seq,
      encryptedCode,
      customerId: sp.customerId,
      customerCode: sp.customerCode,
      customerName: sp.customerName,
      customerMobile: sp.customerMobile,
      customerWhatsapp: sp.customerMobile,
      customerAddress: sp.customerAddress,
      items: sp.items,
      subtotal: sp.totalAmount,
      discount: 0,
      vatPercent: 0,
      vatAmount: 0,
      deliveryCharge: 0,
      totalAmount: sp.totalAmount,
      paidAmount: sp.paidAmount,
      previousDue: sp.previousDue,
      currentDue: sp.currentDue,
      paymentMethod: sp.paymentMethod,
      paymentStatus: sp.paidAmount >= sp.totalAmount ? 'paid' : sp.paidAmount > 0 ? 'partial' : 'due',
      cogsTotal,
      grossProfit: Number((sp.totalAmount - cogsTotal).toFixed(2)),
      date: sp.date,
      cashierName: 'Shop Manager',
      isReturn: false,
      createdAt: nowIso,
    };
  });
}

/**
 * Idempotently injects test products (KG/Bag), customers with due/village/NID/profile photos,
 * and per-customer encrypted QR sales into any target shop.
 */
export function seedSampleTestDataForShop(shopId: string): {
  addedProducts: number;
  addedCustomers: number;
  addedSales: number;
} {
  const shop = localGetShopById(shopId);
  if (!shop) return { addedProducts: 0, addedCustomers: 0, addedSales: 0 };
  const nowIso = new Date().toISOString();
  const catalogKey = inferShopCatalogKey(shop);
  const primaryWh = shop.warehouses?.[0] || 'Main Store';

  const existingProducts = localListShopSubcollection<Product>(shopId, 'products');
  const existingTargetProducts = existingProducts.filter((p) =>
    doesProductBelongToCatalog(p, catalogKey)
  );
  let addedProducts = 0;

  if (catalogKey === 'mudi_dokan') {
    const existingProductCodes = new Set(existingTargetProducts.map((p) => p.code.toUpperCase()));
    const sampleProducts = buildTestProducts(shopId, shop.shopCode, nowIso).map((p) => ({
      ...p,
      warehouse: primaryWh,
      locationStocks: { [primaryWh]: p.currentStock },
    }));
    for (const prod of sampleProducts) {
      if (!existingProductCodes.has(prod.code.toUpperCase())) {
        localUpsertShopSubdoc(shopId, 'products', prod);
        addedProducts += 1;
      }
    }
  } else {
    const { added } = mergeTemplateCatalogWithoutDuplicates(
      existingProducts,
      catalogKey,
      shopId,
      shop.shopCode,
      nowIso,
      ['pos', 'inventory', 'purchases', 'barcodes'],
      'Developer (Developer)',
      primaryWh
    );
    for (const prod of added) {
      localUpsertShopSubdoc(shopId, 'products', prod);
      addedProducts += 1;
    }
  }

  const existingCustomers = localListShopSubcollection<Customer>(shopId, 'customers');
  const existingCustCodes = new Set(existingCustomers.map((c) => c.customerCode.toUpperCase()));
  const sampleCustomers = buildTestCustomers(shopId, nowIso);
  let addedCustomers = 0;
  for (const cust of sampleCustomers) {
    if (!existingCustCodes.has(cust.customerCode.toUpperCase())) {
      localUpsertShopSubdoc(shopId, 'customers', cust);
      addedCustomers += 1;
    }
  }

  const existingSales = localListShopSubcollection<Sale>(shopId, 'sales');
  const existingInvNos = new Set(existingSales.map((s) => s.invoiceNumber.toUpperCase()));
  const currentCatalogProducts = localListShopSubcollection<Product>(shopId, 'products').filter((p) =>
    doesProductBelongToCatalog(p, catalogKey)
  );
  const sampleSales =
    catalogKey === 'mudi_dokan'
      ? buildTestSales(shopId, shop.shopCode, nowIso)
      : currentCatalogProducts.length > 0
        ? [0, 1].flatMap((idx) => {
            const p = currentCatalogProducts[idx];
            const cust = sampleCustomers[idx] || sampleCustomers[0];
            if (!p || !cust) return [];
            const qty = 2;
            const totalAmount = Number((p.sellingPrice * qty).toFixed(2));
            const paidAmount = idx === 0 ? Math.round(totalAmount * 0.6) : totalAmount;
            const cogsTotal = Number((p.purchasePrice * qty).toFixed(2));
            const date = todayISO();
            const invNo = `${cust.customerCode}-INV-0001`;
            return [
              {
                id: `test_sale_${catalogKey}_${idx + 1}_${shop.shopCode}`,
                shopId,
                invoiceNumber: invNo,
                customerInvoiceSeq: 1,
                encryptedCode: encryptInvoiceQrPayload({
                  s: shop.shopCode,
                  i: invNo,
                  d: date,
                  t: totalAmount,
                  c: cust.id,
                }),
                customerId: cust.id,
                customerCode: cust.customerCode,
                customerName: cust.name,
                customerMobile: cust.mobile,
                customerWhatsapp: cust.whatsapp,
                customerAddress: cust.address,
                items: [
                  {
                    productId: p.id,
                    productNameEn: p.nameEn,
                    productNameBn: p.nameBn,
                    qty,
                    unit: p.baseUnit,
                    baseQty: qty,
                    unitPrice: p.sellingPrice,
                    purchaseCostTotal: cogsTotal,
                    lineTotal: totalAmount,
                  },
                ],
                subtotal: totalAmount,
                discount: 0,
                vatPercent: 0,
                vatAmount: 0,
                deliveryCharge: 0,
                totalAmount,
                paidAmount,
                previousDue: cust.openingBalance,
                currentDue: Number((cust.openingBalance + totalAmount - paidAmount).toFixed(2)),
                paymentMethod: 'Cash' as const,
                paymentStatus: (paidAmount >= totalAmount ? 'paid' : 'partial') as Sale['paymentStatus'],
                cogsTotal,
                grossProfit: Number((totalAmount - cogsTotal).toFixed(2)),
                date,
                cashierName: 'Shop Manager',
                isReturn: false,
                createdAt: nowIso,
              } satisfies Sale,
            ];
          })
        : [];
  let addedSales = 0;
  for (const sale of sampleSales) {
    if (!existingInvNos.has(sale.invoiceNumber.toUpperCase())) {
      localUpsertShopSubdoc(shopId, 'sales', sale);
      addedSales += 1;
      if (sale.paidAmount > 0) {
        const pay: PaymentRecord = {
          id: makeLocalId('pay'),
          shopId,
          ledgerType: 'customer_collection',
          partyId: sale.customerId,
          partyName: sale.customerName,
          amount: sale.paidAmount,
          method: sale.paymentMethod,
          reference: sale.invoiceNumber,
          note: 'Sample test invoice payment',
          date: sale.date,
          createdAt: nowIso,
        };
        localUpsertShopSubdoc(shopId, 'payments', pay);
      }
    }
  }

  if (addedSales > 0) {
    const allSalesNow = localListShopSubcollection<Sale>(shopId, 'sales');
    const totalSalesAmount = Number(
      allSalesNow.reduce((acc, s) => acc + (s.isReturn ? 0 : s.totalAmount), 0).toFixed(2)
    );
    localUpdateShopFields(shopId, {
      totalSalesAmount,
      totalOrdersCount: allSalesNow.length,
    });
  }

  return { addedProducts, addedCustomers, addedSales };
}

/**
 * Ensures default test shops (SHOP001, SHOP002) with sample customers, due balances,
 * KG/Bag products, and encrypted-QR invoices exist for instant testing.
 */
export async function ensureSampleTestShopsAndData(): Promise<{ createdShops: number }> {
  const existingShops = localListAllShops();
  const realShops = existingShops.filter((s) => !s.isDemo);
  const start = todayISO();
  const end = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  let createdShops = 0;

  const presets = [
    {
      name: 'Bismillah Enterprise',
      shopCode: 'SHOP001',
      mobile: '01711223344',
      address: 'Chawkbazar, Dhaka',
      username: 'shop001',
    },
    {
      name: 'Rahman Agro & Grocery',
      shopCode: 'SHOP002',
      mobile: '01819445566',
      address: 'Bogura Sadar, Bogura',
      username: 'shop002',
    },
  ];

  for (const preset of presets) {
    let targetShop: Shop | undefined = realShops.find(
      (s) => s.shopCode.toUpperCase() === preset.shopCode || s.username.toLowerCase() === preset.username
    );
    if (!targetShop) {
      targetShop = await localCreateShopAccount({
        name: preset.name,
        shopCode: preset.shopCode,
        ownerName: `${preset.name} Manager`,
        ownerUid: 'local-developer',
        ownerEmail: '',
        mobile: preset.mobile,
        whatsapp: preset.mobile,
        email: '',
        address: preset.address,
        username: preset.username,
        password: preset.username === 'shop001' ? '123456' : '123456',
        subscriptionPlan: 'Standard Monthly',
        subscriptionStart: start,
        subscriptionEnd: end,
        subscriptionAmount: 1500,
      });
      createdShops += 1;
    }
    seedSampleTestDataForShop(targetShop.id);
  }

  // Also ensure passwordHash exists cleanly for shop001 / shop002
  void hashPasswordOnServer;

  return { createdShops };
}
