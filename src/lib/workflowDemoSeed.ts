import { upsertShopSubdoc } from './firestoreService';
import {
  HrRecord,
  LocationTransfer,
  Product,
  Purchase,
  PurchaseItem,
  Shop,
  Supplier,
} from '../types';

export interface SeedWorkflowResult {
  suppliersAdded: number;
  productsAdded: number;
  purchasesAdded: number;
  transfersAdded: number;
  hrAdded: number;
}

export async function seedFullWorkflowDemoData(params: {
  shop: Shop;
  existingProducts: Product[];
  existingSuppliers: Supplier[];
  existingPurchases: Purchase[];
  existingTransfers: LocationTransfer[];
  existingHrRecords: HrRecord[];
  actorName: string;
  actorRole: string;
}): Promise<SeedWorkflowResult> {
  const {
    shop,
    existingProducts,
    existingSuppliers,
    existingPurchases,
    existingTransfers,
    existingHrRecords,
    actorName,
    actorRole,
  } = params;

  const nowIso = new Date().toISOString();
  const warehouses = shop.warehouses?.length ? shop.warehouses : ['Main Store', 'Asfan Kitchen'];
  const primaryLoc = warehouses[0] || 'Main Store';
  const secondaryLoc = warehouses[1] || 'Asfan Kitchen';

  let suppliersAdded = 0;
  let productsAdded = 0;
  let purchasesAdded = 0;
  let transfersAdded = 0;
  let hrAdded = 0;

  // 1. Suppliers
  const sup1Id = `demo_sup_grn_${shop.id}`;
  const sup1Name = 'Elham [Abu Rashid] Vegetable';
  const sup2Id = `demo_sup_grn_2_${shop.id}`;
  const sup2Name = 'Karim Agro & Fresh Supply';

  const demoSuppliers: Supplier[] = [
    {
      id: sup1Id,
      shopId: shop.id,
      name: sup1Name,
      company: 'Abu Rashid Fresh Vegetables LLC',
      mobile: '01700000174',
      whatsapp: '01700000174',
      address: 'Wholesale Vegetable Market',
      email: 'supply@aburashid.example',
      openingBalance: 0,
      totalPurchase: 0,
      totalPaid: 0,
      currentDue: 0,
      createdAt: nowIso,
    },
    {
      id: sup2Id,
      shopId: shop.id,
      name: sup2Name,
      company: 'Karim Agro Trading',
      mobile: '01800000210',
      whatsapp: '01800000210',
      address: 'Karwan Bazar Wholesale Hub',
      email: 'karim@agro.example',
      openingBalance: 0,
      totalPurchase: 0,
      totalPaid: 0,
      currentDue: 0,
      createdAt: nowIso,
    },
  ];

  for (const sup of demoSuppliers) {
    if (!existingSuppliers.some((s) => s.id === sup.id)) {
      await upsertShopSubdoc(shop.id, 'suppliers', sup);
      suppliersAdded++;
    }
  }

  // 2. Products matching VAIRSA screenshot
  const demoProducts: Product[] = [
    {
      id: `demo_prod_203_${shop.id}`,
      shopId: shop.id,
      productNumber: '203',
      nameEn: 'Potato',
      nameBn: 'আলু',
      code: 'VEG-203',
      barcode: '894120000203',
      qrData: `${shop.shopCode}:VEG-203`,
      category: 'Vegetables',
      brand: 'N/A',
      description: 'Fresh wholesale potato (KG).',
      purchasePrice: 38,
      sellingPrice: 48,
      wholesalePrice: 42,
      openingStock: 120,
      currentStock: 120,
      minStock: 50,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Bag: 50 },
      warehouse: primaryLoc,
      locationStocks: { [primaryLoc]: 120 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_prod_200_${shop.id}`,
      shopId: shop.id,
      productNumber: '200',
      nameEn: 'Onion',
      nameBn: 'পেঁয়াজ',
      code: 'VEG-200',
      barcode: '894120000200',
      qrData: `${shop.shopCode}:VEG-200`,
      category: 'Vegetables',
      brand: 'N/A',
      description: 'Fresh red onion (KG).',
      purchasePrice: 68,
      sellingPrice: 82,
      wholesalePrice: 74,
      openingStock: 90,
      currentStock: 90,
      minStock: 40,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Bag: 40 },
      warehouse: primaryLoc,
      locationStocks: { [primaryLoc]: 90 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_prod_202_${shop.id}`,
      shopId: shop.id,
      productNumber: '202',
      nameEn: 'Tomato',
      nameBn: 'টমেটো',
      code: 'VEG-202',
      barcode: '894120000202',
      qrData: `${shop.shopCode}:VEG-202`,
      category: 'Vegetables',
      brand: 'N/A',
      description: 'Fresh ripe tomato (KG).',
      purchasePrice: 55,
      sellingPrice: 70,
      wholesalePrice: 62,
      openingStock: 60,
      currentStock: 60,
      minStock: 30,
      baseUnit: 'KG',
      unitConversions: { KG: 1, Crate: 20 },
      warehouse: primaryLoc,
      locationStocks: { [primaryLoc]: 60 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_prod_206_${shop.id}`,
      shopId: shop.id,
      productNumber: '206',
      nameEn: 'Kosa / Marrow',
      nameBn: 'ধুন্দল / কোসা',
      code: 'VEG-206',
      barcode: '894120000206',
      qrData: `${shop.shopCode}:VEG-206`,
      category: 'Vegetables',
      brand: 'N/A',
      description: 'Fresh green kosa / marrow (KG).',
      purchasePrice: 45,
      sellingPrice: 60,
      wholesalePrice: 52,
      openingStock: 40,
      currentStock: 40,
      minStock: 20,
      baseUnit: 'KG',
      unitConversions: { KG: 1 },
      warehouse: primaryLoc,
      locationStocks: { [primaryLoc]: 40 },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  for (const prod of demoProducts) {
    if (!existingProducts.some((p) => p.id === prod.id)) {
      await upsertShopSubdoc(shop.id, 'products', prod);
      productsAdded++;
    }
  }

  const makeItem = (
    prod: Product,
    orderedQty: number,
    receivedQty = 0,
    extra?: Partial<PurchaseItem>
  ): PurchaseItem => ({
    productId: prod.id,
    productName: prod.nameEn,
    productNumber: prod.productNumber,
    productCode: prod.code,
    qty: receivedQty > 0 ? receivedQty : orderedQty,
    orderedQty,
    receivedQty,
    rejectedQty: 0,
    unit: prod.baseUnit,
    baseQty: receivedQty > 0 ? receivedQty : orderedQty,
    unitPrice: prod.purchasePrice,
    total: Number(((receivedQty > 0 ? receivedQty : orderedQty) * prod.purchasePrice).toFixed(2)),
    ...extra,
  });

  // 3. PRN + Confirmed POs + Completed GRN
  const purchaseSeeds: Purchase[] = [
    // PRN waiting for Developer approval
    {
      id: `demo_prn_00912_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'PRN-00912',
      type: 'PR',
      supplierId: '',
      supplierName: 'Pending Developer Assignment',
      items: [makeItem(demoProducts[0], 200), makeItem(demoProducts[1], 150)],
      subtotal: 200 * 38 + 150 * 68,
      discount: 0,
      charges: 0,
      totalAmount: 200 * 38 + 150 * 68,
      paidAmount: 0,
      dueAmount: 0,
      paymentMethod: 'Cash',
      status: 'requisition',
      warehouseTo: primaryLoc,
      department: 'Operation',
      date: '2026-12-14',
      note: 'Demo PRN awaiting Developer approval & supplier assignment',
      createdAt: nowIso,
    },
    // PRN approved with supplier assigned (ready for GRN)
    {
      id: `demo_prn_00911_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'PRN-00911',
      type: 'PR',
      supplierId: sup1Id,
      supplierName: sup1Name,
      items: [makeItem(demoProducts[2], 120), makeItem(demoProducts[3], 60)],
      subtotal: 120 * 55 + 60 * 45,
      discount: 0,
      charges: 0,
      totalAmount: 120 * 55 + 60 * 45,
      paidAmount: 0,
      dueAmount: 0,
      paymentMethod: 'Cash',
      status: 'approved',
      warehouseTo: secondaryLoc,
      department: 'Operation',
      date: '2026-12-13',
      note: 'Demo approved PRN ready to receive via GRN',
      createdAt: nowIso,
    },
    // Confirmed POs matching VAIRSA screenshot 1
    ...[
      {
        id: `demo_po_023444_${shop.id}`,
        ref: 'PO-023444',
        date: '2026-12-13',
        supId: sup1Id,
        supName: sup1Name,
        items: [
          makeItem(demoProducts[0], 700),
          makeItem(demoProducts[1], 430),
          makeItem(demoProducts[2], 400),
          makeItem(demoProducts[3], 120),
        ],
      },
      {
        id: `demo_po_023437_${shop.id}`,
        ref: 'PO-023437',
        date: '2026-12-06',
        supId: sup1Id,
        supName: sup1Name,
        items: [makeItem(demoProducts[0], 350), makeItem(demoProducts[2], 180)],
      },
      {
        id: `demo_po_023434_${shop.id}`,
        ref: 'PO-023434',
        date: '2026-12-06',
        supId: sup2Id,
        supName: sup2Name,
        items: [makeItem(demoProducts[1], 250), makeItem(demoProducts[3], 90)],
      },
      {
        id: `demo_po_023387_${shop.id}`,
        ref: 'PO-023387',
        date: '2026-11-29',
        supId: sup1Id,
        supName: sup1Name,
        items: [
          makeItem(demoProducts[0], 500),
          makeItem(demoProducts[1], 200),
          makeItem(demoProducts[2], 150),
        ],
      },
      {
        id: `demo_po_023370_${shop.id}`,
        ref: 'PO-023370',
        date: '2026-11-23',
        supId: sup2Id,
        supName: sup2Name,
        items: [makeItem(demoProducts[2], 300), makeItem(demoProducts[3], 100)],
      },
    ].map((po) => {
      const subtotal = po.items.reduce((s, i) => s + i.total, 0);
      return {
        id: po.id,
        shopId: shop.id,
        referenceNo: po.ref,
        linkedPoRef: po.ref,
        type: 'PO' as const,
        supplierId: po.supId,
        supplierName: po.supName,
        items: po.items,
        subtotal,
        discount: 0,
        charges: 0,
        totalAmount: subtotal,
        paidAmount: 0,
        dueAmount: subtotal,
        paymentMethod: 'Cash' as const,
        status: 'ordered' as const,
        warehouseTo: secondaryLoc,
        department: 'Operation',
        date: po.date,
        note: 'Demo confirmed PO for GRN testing',
        createdAt: nowIso,
      };
    }),
    // Completed GRN example
    {
      id: `demo_grn_01001_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'GRN-01001',
      linkedPoRef: 'PO-023355',
      type: 'GRN',
      supplierId: sup1Id,
      supplierName: sup1Name,
      items: [
        makeItem(demoProducts[0], 200, 200, {
          expiryDate: '2027-01-30',
          supplierLotNo: 'LOT-2612-A',
          manufactureDate: '2026-12-01',
          productRating: 5,
        }),
        makeItem(demoProducts[1], 100, 100, {
          expiryDate: '2027-02-15',
          supplierLotNo: 'LOT-2612-B',
          manufactureDate: '2026-12-02',
          productRating: 4,
        }),
      ],
      subtotal: 200 * 38 + 100 * 68,
      discount: 0,
      charges: 0,
      totalAmount: 200 * 38 + 100 * 68,
      paidAmount: 14400,
      dueAmount: 0,
      paymentMethod: 'Bank',
      status: 'received',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: secondaryLoc,
      challanNo: 'CH-2026-088',
      department: 'Operation',
      date: '2026-12-10',
      supplierServiceRating: 5,
      note: 'Demo completed Goods Receipt Note with lot & expiry tracking',
      createdAt: nowIso,
    },
    {
      id: `demo_grn_01002_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'GRN-01002',
      linkedPoRef: 'PO-023350',
      type: 'GRN',
      supplierId: sup2Id,
      supplierName: sup2Name,
      items: [
        makeItem(demoProducts[2], 180, 180, {
          expiryDate: '2027-01-12',
          supplierLotNo: 'LOT-2612-C',
          manufactureDate: '2026-12-03',
          productRating: 5,
        }),
        makeItem(demoProducts[3], 80, 80, {
          expiryDate: '2027-01-20',
          supplierLotNo: 'LOT-2612-D',
          manufactureDate: '2026-12-04',
          productRating: 4,
        }),
      ],
      subtotal: 180 * 55 + 80 * 45,
      discount: 0,
      charges: 0,
      totalAmount: 180 * 55 + 80 * 45,
      paidAmount: 13500,
      dueAmount: 0,
      paymentMethod: 'Cash',
      status: 'received',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: primaryLoc,
      challanNo: 'CH-2026-091',
      department: 'Operation',
      date: '2026-12-08',
      supplierServiceRating: 4,
      note: 'Demo tomato & marrow batch received at main store',
      createdAt: nowIso,
    },
    {
      id: `demo_grn_01003_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'GRN-01003',
      linkedPoRef: 'PO-023342',
      type: 'GRN',
      supplierId: sup1Id,
      supplierName: sup1Name,
      items: [
        makeItem(demoProducts[0], 300, 300, {
          expiryDate: '2027-03-05',
          supplierLotNo: 'LOT-2612-E',
          manufactureDate: '2026-11-28',
          productRating: 4,
        }),
        makeItem(demoProducts[2], 140, 140, {
          expiryDate: '2027-01-18',
          supplierLotNo: 'LOT-2612-F',
          manufactureDate: '2026-12-01',
          productRating: 5,
        }),
      ],
      subtotal: 300 * 38 + 140 * 55,
      discount: 0,
      charges: 0,
      totalAmount: 300 * 38 + 140 * 55,
      paidAmount: 15000,
      dueAmount: 4100,
      paymentMethod: 'Bank',
      status: 'received',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: secondaryLoc,
      challanNo: 'CH-2026-094',
      department: 'Operation',
      date: '2026-12-04',
      supplierServiceRating: 5,
      note: 'Demo wholesale vegetable receipt with partial balance due',
      createdAt: nowIso,
    },
    {
      id: `demo_grn_01004_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'GRN-01004',
      linkedPoRef: 'PO-023328',
      type: 'GRN',
      supplierId: sup2Id,
      supplierName: sup2Name,
      items: [
        makeItem(demoProducts[1], 160, 160, {
          expiryDate: '2027-02-28',
          supplierLotNo: 'LOT-2611-K',
          manufactureDate: '2026-11-22',
          productRating: 5,
        }),
      ],
      subtotal: 160 * 68,
      discount: 0,
      charges: 0,
      totalAmount: 160 * 68,
      paidAmount: 10880,
      dueAmount: 0,
      paymentMethod: 'bKash',
      status: 'received',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: primaryLoc,
      challanNo: 'CH-2026-097',
      department: 'Operation',
      date: '2026-11-27',
      supplierServiceRating: 4,
      note: 'Demo red onion GRN settled via bKash',
      createdAt: nowIso,
    },
    {
      id: `demo_grn_01005_${shop.id}`,
      shopId: shop.id,
      referenceNo: 'GRN-01005',
      linkedPoRef: 'PO-023315',
      type: 'GRN',
      supplierId: sup1Id,
      supplierName: sup1Name,
      items: [
        makeItem(demoProducts[0], 250, 250, {
          expiryDate: '2027-02-10',
          supplierLotNo: 'LOT-2611-M',
          manufactureDate: '2026-11-18',
          productRating: 5,
        }),
        makeItem(demoProducts[1], 90, 90, {
          expiryDate: '2027-02-12',
          supplierLotNo: 'LOT-2611-N',
          manufactureDate: '2026-11-19',
          productRating: 4,
        }),
        makeItem(demoProducts[3], 50, 50, {
          expiryDate: '2027-01-05',
          supplierLotNo: 'LOT-2611-P',
          manufactureDate: '2026-11-20',
          productRating: 5,
        }),
      ],
      subtotal: 250 * 38 + 90 * 68 + 50 * 45,
      discount: 0,
      charges: 0,
      totalAmount: 250 * 38 + 90 * 68 + 50 * 45,
      paidAmount: 17870,
      dueAmount: 0,
      paymentMethod: 'Bank',
      status: 'received',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: secondaryLoc,
      challanNo: 'CH-2026-099',
      department: 'Operation',
      date: '2026-11-21',
      supplierServiceRating: 5,
      note: 'Demo multi-item fresh produce receipt',
      createdAt: nowIso,
    },
  ];

  for (const doc of purchaseSeeds) {
    if (!existingPurchases.some((p) => p.id === doc.id)) {
      await upsertShopSubdoc(shop.id, 'purchases', doc);
      purchasesAdded++;
    }
  }

  // 4. Demo In-Transit Location Transfer
  const transferId = `demo_tr_001_${shop.id}`;
  if (!existingTransfers.some((t) => t.id === transferId)) {
    const trDoc: LocationTransfer = {
      id: transferId,
      shopId: shop.id,
      transferNumber: 'TRF-001',
      senderInvoiceNo: `SND-${shop.shopCode}-001`,
      receiverInvoiceNo: `RCV-${shop.shopCode}-001`,
      fromLocation: primaryLoc,
      toLocation: secondaryLoc,
      items: [
        {
          productId: demoProducts[0].id,
          productNameEn: demoProducts[0].nameEn,
          productNameBn: demoProducts[0].nameBn,
          productCode: demoProducts[0].code,
          unit: 'KG',
          baseUnit: 'KG',
          sentQty: 40,
          sentBaseQty: 40,
          receivedQty: 0,
          receivedBaseQty: 0,
          unitCost: 38,
          totalValue: 40 * 38,
        },
        {
          productId: demoProducts[2].id,
          productNameEn: demoProducts[2].nameEn,
          productNameBn: demoProducts[2].nameBn,
          productCode: demoProducts[2].code,
          unit: 'KG',
          baseUnit: 'KG',
          sentQty: 25,
          sentBaseQty: 25,
          receivedQty: 0,
          receivedBaseQty: 0,
          unitCost: 55,
          totalValue: 25 * 55,
        },
      ],
      totalSentQty: 65,
      totalReceivedQty: 0,
      totalValue: 40 * 38 + 25 * 55,
      status: 'in_transit',
      sentBy: actorName,
      sentByRole: actorRole,
      sentAt: nowIso,
      date: '2026-12-14',
      senderNote: 'Demo transfer from Main Store to Kitchen/Branch',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertShopSubdoc(shop.id, 'locationTransfers', trDoc);
    transfersAdded++;
  }

  // 5. Demo HR Records
  const hrSeeds: HrRecord[] = [
    {
      id: `demo_hr_att_1_${shop.id}`,
      shopId: shop.id,
      recordType: 'attendance',
      employeeId: `demo_emp_1_${shop.id}`,
      employeeName: 'Md. Rahim Uddin',
      date: '2026-12-14',
      month: '2026-12',
      status: 'Present',
      hours: 8,
      note: 'On time morning shift',
      createdAt: nowIso,
    },
    {
      id: `demo_hr_leave_1_${shop.id}`,
      shopId: shop.id,
      recordType: 'leave',
      employeeId: `demo_emp_2_${shop.id}`,
      employeeName: 'Karim Hasan',
      date: '2026-12-13',
      month: '2026-12',
      status: 'Approved',
      note: '1 day casual leave (demo)',
      createdAt: nowIso,
    },
    {
      id: `demo_hr_ot_1_${shop.id}`,
      shopId: shop.id,
      recordType: 'overtime',
      employeeId: `demo_emp_1_${shop.id}`,
      employeeName: 'Md. Rahim Uddin',
      date: '2026-12-12',
      month: '2026-12',
      status: 'Approved',
      hours: 3,
      amount: 450,
      note: 'Evening delivery unloading overtime',
      createdAt: nowIso,
    },
    {
      id: `demo_hr_sal_1_${shop.id}`,
      shopId: shop.id,
      recordType: 'salary',
      employeeId: `demo_emp_1_${shop.id}`,
      employeeName: 'Md. Rahim Uddin',
      date: '2026-12-05',
      month: '2026-11',
      status: 'Paid',
      amount: 18500,
      paymentMethod: 'Bank',
      note: 'November 2026 monthly salary (demo)',
      createdAt: nowIso,
    },
  ];

  for (const hr of hrSeeds) {
    if (!existingHrRecords.some((r) => r.id === hr.id)) {
      await upsertShopSubdoc(shop.id, 'hrRecords', hr);
      hrAdded++;
    }
  }

  return {
    suppliersAdded,
    productsAdded,
    purchasesAdded,
    transfersAdded,
    hrAdded,
  };
}
