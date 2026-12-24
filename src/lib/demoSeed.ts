import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { db, isFirestorePermissionError } from './firebase';
import { shouldUseFirestore } from './firestoreService';
import { todayISO } from './i18n';
import { hashPasswordOnServer } from './api';
import { buildTemplateCatalogProducts } from './shopCatalogTemplates';
import { localSeedIsolatedDemoShopData } from './localStore';
import {
  ActivityLog,
  AppNotification,
  Customer,
  Employee,
  Expense,
  HrRecord,
  InventoryLog,
  PaymentRecord,
  Product,
  Purchase,
  Sale,
  Shop,
  SmsLog,
  StaffMember,
  Supplier,
} from '../types';
import { DEFAULT_ROLE_PERMISSIONS } from './permissions';

export async function seedIsolatedDemoShopData(
  shopId: string,
  shopCode: string,
  shopName: string,
  ownerUid: string,
  demoHours = 24
): Promise<{ shop: Shop; demoPassword: string }> {
  if (!shouldUseFirestore()) {
    return localSeedIsolatedDemoShopData(shopId, shopCode, shopName, ownerUid, demoHours);
  }
  const now = new Date();
  const isoNow = now.toISOString();
  const today = todayISO();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const expiresAt = Date.now() + demoHours * 3600 * 1000;
  const demoPassword = `Demo@${shopCode.slice(-3)}9`;
  const passwordHash = await hashPasswordOnServer(demoPassword);

  const shop: Shop = {
    id: shopId,
    shopCode,
    name: shopName,
    ownerName: 'Demo Store Manager',
    ownerUid,
    mobile: '01711000999',
    whatsapp: '01711000999',
    email: 'demo@dokanos.local',
    address: 'House 14, Road 6, Dhanmondi, Dhaka 1205',
    description: 'Isolated Test Copy & Sample Retail Mart for feature evaluation.',
    openingHours: '09:00 AM - 10:00 PM',
    logoUrl: '/src/assets/images/default_shop_emblem_1796679892064.jpg',
    username: shopCode.toLowerCase(),
    passwordHash,
    status: 'active',
    isDemo: true,
    demoExpiresAt: expiresAt,
    subscriptionStart: today,
    subscriptionEnd: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    subscriptionStatus: 'active',
    subscriptionPlan: 'Demo Sandbox',
    businessType: 'mudi_dokan',
    invoicePrefix: `${shopCode}-INV-`,
    invoiceCounter: 2,
    invoiceHeader: `${shopName} — Quality Retail & Wholesale`,
    invoiceFooter: 'Goods once sold can be exchanged within 7 days with original receipt.',
    invoiceSignature: 'Authorized Signatory',
    invoiceTemplate: 'modern',
    currency: 'BDT',
    defaultLanguage: 'en',
    customProductFields: ['Shelf Rack', 'Origin'],
    customCustomerFields: ['Loyalty Tier'],
    customSupplierFields: ['Trade License'],
    customEmployeeFields: ['Blood Group'],
    customExpenseCategories: [
      'Shop Rent',
      'Electricity Bill',
      'Water Bill',
      'Employee Salary',
      'Transportation',
      'Food Expenses',
      'Maintenance',
      'Internet Bill',
      'Delivery Expenses',
      'Other Expenses',
    ],
    customUnits: [],
    warehouses: ['Main Store', 'Godown B'],
    totalSalesAmount: 14650,
    totalOrdersCount: 2,
    lowStockThresholdDefault: 10,
    smsAutoSchedule: true,
    createdAt: isoNow,
    updatedAt: isoNow,
  };

  try {
    await setDoc(doc(db, 'shops', shopId), shop);
    const batch = writeBatch(db);

  const suppliers: Supplier[] = [
    {
      id: 'sup_1',
      shopId,
      name: 'Abdul Karim',
      company: 'Padma Agro Traders',
      mobile: '01812000111',
      whatsapp: '01812000111',
      address: 'Moulvibazar, Chawkbazar, Dhaka',
      email: 'sales@padmaagro.example',
      openingBalance: 15000,
      totalPurchase: 42000,
      totalPaid: 35000,
      currentDue: 22000,
      createdAt: isoNow,
    },
    {
      id: 'sup_2',
      shopId,
      name: 'Mahmudul Hasan',
      company: 'Bengal Consumer Dist.',
      mobile: '01911222333',
      whatsapp: '01911222333',
      address: 'Tejgaon Industrial Area, Dhaka',
      email: 'orders@bengaldist.example',
      openingBalance: 0,
      totalPurchase: 18500,
      totalPaid: 18500,
      currentDue: 0,
      createdAt: isoNow,
    },
  ];
  suppliers.forEach((s) => batch.set(doc(db, 'shops', shopId, 'suppliers', s.id), s));

  const products: Product[] = buildTemplateCatalogProducts(
    'mudi_dokan',
    shopId,
    shopCode,
    isoNow,
    ['pos', 'inventory', 'purchases', 'barcodes'],
    'Developer (Developer)',
    'Main Store'
  );
  products.forEach((p) => batch.set(doc(db, 'shops', shopId, 'products', p.id), p));

  const customers: Customer[] = [
    {
      id: 'cust_1',
      shopId,
      customerCode: 'CUST-001',
      name: 'Rafiqul Islam',
      mobile: '01715889900',
      whatsapp: '01715889900',
      address: 'Green Road, Dhaka',
      openingBalance: 1000,
      totalPurchase: 9250,
      totalPaid: 7750,
      previousDue: 1000,
      currentDue: 2500,
      customFields: { 'Loyalty Tier': 'Gold' },
      createdAt: isoNow,
    },
    {
      id: 'cust_2',
      shopId,
      customerCode: 'CUST-002',
      name: 'Nusrat Jahan',
      mobile: '01677334455',
      whatsapp: '01677334455',
      address: 'Lalmatia Block D, Dhaka',
      openingBalance: 0,
      totalPurchase: 5400,
      totalPaid: 5400,
      previousDue: 0,
      currentDue: 0,
      customFields: { 'Loyalty Tier': 'Silver' },
      createdAt: isoNow,
    },
  ];
  customers.forEach((c) => batch.set(doc(db, 'shops', shopId, 'customers', c.id), c));

  const sales: Sale[] = [
    {
      id: 'sale_1',
      shopId,
      invoiceNumber: `${shopCode}-INV-0001`,
      customerId: 'cust_1',
      customerName: 'Rafiqul Islam',
      customerMobile: '01715889900',
      items: [
        {
          productId: 'prod_1',
          productNameEn: 'Miniket Rice Premium',
          productNameBn: 'প্রিমিয়াম মিনিকেট চাল',
          qty: 1,
          unit: 'Bag',
          baseQty: 50,
          unitPrice: 4000,
          purchaseCostTotal: 3400,
          lineTotal: 4000,
        },
        {
          productId: 'prod_2',
          productNameEn: 'Fresh Soybean Oil 1L',
          productNameBn: 'ফ্রেশ সয়াবিন তেল ১ লিটার',
          qty: 1,
          unit: 'CTN',
          baseQty: 24,
          unitPrice: 4200,
          purchaseCostTotal: 3792,
          lineTotal: 4200,
        },
      ],
      subtotal: 8200,
      discount: 200,
      vatPercent: 0,
      vatAmount: 0,
      deliveryCharge: 50,
      totalAmount: 8050,
      paidAmount: 6550,
      previousDue: 1000,
      currentDue: 2500,
      paymentMethod: 'bKash',
      paymentStatus: 'partial',
      cogsTotal: 7192,
      grossProfit: 808,
      date: today,
      cashierName: 'Demo Store Manager',
      isReturn: false,
      createdAt: isoNow,
    },
    {
      id: 'sale_2',
      shopId,
      invoiceNumber: `${shopCode}-INV-0002`,
      customerId: 'cust_2',
      customerName: 'Nusrat Jahan',
      customerMobile: '01677334455',
      items: [
        {
          productId: 'prod_1',
          productNameEn: 'Miniket Rice Premium',
          productNameBn: 'প্রিমিয়াম মিনিকেট চাল',
          qty: 30,
          unit: 'KG',
          baseQty: 30,
          unitPrice: 80,
          purchaseCostTotal: 2040,
          lineTotal: 2400,
        },
        {
          productId: 'prod_3',
          productNameEn: 'Ispahani Mirzapore Tea 400g',
          productNameBn: 'ইস্পাহানি মির্জাপুর চা ৪০০ গ্রাম',
          qty: 1,
          unit: 'Dozen',
          baseQty: 12,
          unitPrice: 2640,
          purchaseCostTotal: 2220,
          lineTotal: 2640,
        },
      ],
      subtotal: 5040,
      discount: 40,
      vatPercent: 0,
      vatAmount: 0,
      deliveryCharge: 0,
      totalAmount: 5000,
      paidAmount: 5000,
      previousDue: 0,
      currentDue: 0,
      paymentMethod: 'Cash',
      paymentStatus: 'paid',
      cogsTotal: 4260,
      grossProfit: 740,
      date: today,
      cashierName: 'Demo Store Manager',
      isReturn: false,
      createdAt: isoNow,
    },
  ];
  sales.forEach((s) => batch.set(doc(db, 'shops', shopId, 'sales', s.id), s));

  const purchases: Purchase[] = [
    {
      id: 'pur_1',
      shopId,
      referenceNo: 'GRN 000001',
      linkedPoRef: 'PO-000001',
      type: 'GRN',
      supplierId: 'sup_1',
      supplierName: 'Padma Agro Traders',
      department: 'Operation',
      items: [
        {
          productId: 'prod_1',
          productName: 'Miniket Rice Premium',
          qty: 10,
          unit: 'Bag',
          baseQty: 500,
          unitPrice: 3400,
          total: 34000,
        },
      ],
      subtotal: 34000,
      discount: 0,
      charges: 500,
      totalAmount: 34500,
      paidAmount: 27500,
      dueAmount: 7000,
      paymentMethod: 'Bank',
      status: 'received',
      date: yesterday,
      note: 'Received at Main Store via covered van',
      createdAt: isoNow,
    },
    {
      id: 'pur_2',
      shopId,
      referenceNo: 'GRN 000002',
      linkedPoRef: 'PO-000002',
      type: 'GRN',
      supplierId: 'sup_2',
      supplierName: 'Bengal Consumer Dist.',
      department: 'Operation',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: 'Main Store',
      challanNo: 'CH-DEMO-002',
      items: [
        {
          productId: 'prod_2',
          productName: 'Fresh Soybean Oil 1L',
          qty: 5,
          orderedQty: 5,
          receivedQty: 5,
          unit: 'CTN',
          baseQty: 120,
          unitPrice: 3792,
          total: 18960,
        },
      ],
      subtotal: 18960,
      discount: 0,
      charges: 0,
      totalAmount: 18960,
      paidAmount: 18960,
      dueAmount: 0,
      paymentMethod: 'Cash',
      status: 'received',
      supplierServiceRating: 5,
      date: yesterday,
      note: 'Soybean oil shipment verified and received',
      createdAt: isoNow,
    },
    {
      id: 'pur_3',
      shopId,
      referenceNo: 'GRN 000003',
      linkedPoRef: 'PO-000003',
      type: 'GRN',
      supplierId: 'sup_1',
      supplierName: 'Padma Agro Traders',
      department: 'Operation',
      warehouseFrom: 'Supplier Delivery',
      warehouseTo: 'Godown B',
      challanNo: 'CH-DEMO-003',
      items: [
        {
          productId: 'prod_1',
          productName: 'Miniket Rice Premium',
          qty: 6,
          orderedQty: 6,
          receivedQty: 6,
          unit: 'Bag',
          baseQty: 300,
          unitPrice: 3400,
          total: 20400,
        },
      ],
      subtotal: 20400,
      discount: 0,
      charges: 200,
      totalAmount: 20600,
      paidAmount: 15000,
      dueAmount: 5600,
      paymentMethod: 'Bank',
      status: 'received',
      supplierServiceRating: 4,
      date: today,
      note: 'Godown B restock batch received',
      createdAt: isoNow,
    },
  ];
  purchases.forEach((p) => batch.set(doc(db, 'shops', shopId, 'purchases', p.id), p));

  const expenses: Expense[] = [
    {
      id: 'exp_1',
      shopId,
      date: today,
      category: 'Electricity Bill',
      amount: 1450,
      description: 'Monthly DESCO showroom meter bill',
      paymentMethod: 'Nagad',
      createdAt: isoNow,
    },
  ];
  expenses.forEach((e) => batch.set(doc(db, 'shops', shopId, 'expenses', e.id), e));

  const employees: Employee[] = [
    {
      id: 'emp_1',
      shopId,
      employeeCode: 'EMP-001',
      name: 'Kamrul Hasan',
      mobile: '01755443322',
      emergencyContact: '01755000111',
      gender: 'Male',
      dob: '1997-04-12',
      presentAddress: 'Mohammadpur, Dhaka',
      permanentAddress: 'Comilla Sadar, Comilla',
      nidNumber: '19971923456789012',
      joiningDate: '2025-01-10',
      designation: 'Senior Cashier',
      department: 'Sales & POS',
      basicSalary: 18000,
      status: 'active',
      customFields: { 'Blood Group': 'O+' },
      createdAt: isoNow,
    },
  ];
  employees.forEach((emp) => batch.set(doc(db, 'shops', shopId, 'employees', emp.id), emp));

  const hrRecords: HrRecord[] = [
    {
      id: 'hr_1',
      shopId,
      recordType: 'attendance',
      employeeId: 'emp_1',
      employeeName: 'Kamrul Hasan',
      date: today,
      month: today.slice(0, 7),
      status: 'Present',
      hours: 9,
      note: 'On-time morning shift',
      createdAt: isoNow,
    },
  ];
  hrRecords.forEach((h) => batch.set(doc(db, 'shops', shopId, 'hrRecords', h.id), h));

  const payments: PaymentRecord[] = [
    {
      id: 'pay_1',
      shopId,
      ledgerType: 'customer_collection',
      partyId: 'cust_1',
      partyName: 'Rafiqul Islam',
      amount: 6550,
      method: 'bKash',
      reference: `${shopCode}-INV-0001`,
      note: 'POS initial invoice payment',
      date: today,
      createdAt: isoNow,
    },
  ];
  payments.forEach((p) => batch.set(doc(db, 'shops', shopId, 'payments', p.id), p));

  const inventoryLogs: InventoryLog[] = [
    {
      id: 'inv_1',
      shopId,
      type: 'stock_in',
      productId: 'prod_1',
      productName: 'Miniket Rice Premium',
      qty: 10,
      unit: 'Bag',
      baseQty: 500,
      warehouseTo: 'Main Store',
      note: 'GRN Opening batch',
      actorName: 'Demo Store Manager',
      date: yesterday,
      createdAt: isoNow,
    },
  ];
  inventoryLogs.forEach((l) => batch.set(doc(db, 'shops', shopId, 'inventoryLogs', l.id), l));

  const notifications: AppNotification[] = [
    {
      id: 'notif_1',
      shopId,
      type: 'low_stock',
      title: 'Low Stock Alert: Ispahani Mirzapore Tea 400g',
      message: 'Remaining stock (7 Packet) is below minimum limit (15 Packet).',
      severity: 'warning',
      read: false,
      createdAt: isoNow,
    },
  ];
  notifications.forEach((n) => batch.set(doc(db, 'shops', shopId, 'notifications', n.id), n));

  const smsLogs: SmsLog[] = [
    {
      id: 'sms_1',
      shopId,
      customerId: 'cust_1',
      customerName: 'Rafiqul Islam',
      mobile: '01715889900',
      message: `Dear Customer, you have an outstanding balance of ৳2,500 at ${shopName}. Please clear your outstanding payment. Thank you.`,
      language: 'en',
      templateName: 'Polite Balance Reminder',
      status: 'logged_sandbox',
      sentAt: isoNow,
    },
  ];
  smsLogs.forEach((s) => batch.set(doc(db, 'shops', shopId, 'smsLogs', s.id), s));

  const staffMember: StaffMember = {
    id: 'staff_cashier_1',
    shopId,
    name: 'Kamrul Hasan',
    username: `${shopCode.toLowerCase()}_cashier`,
    passwordHash,
    mobile: '01755443322',
    role: 'Cashier',
    permissions: DEFAULT_ROLE_PERMISSIONS.Cashier,
    status: 'active',
    createdAt: isoNow,
  };
  batch.set(doc(db, 'shops', shopId, 'staff', staffMember.id), staffMember);

  const activity: ActivityLog = {
    id: 'act_1',
    shopId,
    action: 'DEMO_INITIALIZED',
    module: 'System',
    actorName: 'Developer Admin',
    actorRole: 'Developer',
    details: `Isolated sample dataset provisioned for ${shopCode}`,
    timestamp: isoNow,
  };
  batch.set(doc(db, 'shops', shopId, 'activityLogs', activity.id), activity);

  await batch.commit();
  return { shop, demoPassword };
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localSeedIsolatedDemoShopData(shopId, shopCode, shopName, ownerUid, demoHours);
    }
    throw err;
  }
}
