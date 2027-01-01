import { hashPasswordOnServer } from './api';
import {
  ensureAllSellAndModuleAccess,
  shouldCashPurchaseAffectStock,
} from './cashPurchaseWorkflow';
import { todayISO } from './i18n';
import { encryptInvoiceQrPayload } from './invoiceCrypto';
import { DEFAULT_ROLE_PERMISSIONS } from './permissions';
import {
  buildTemplateCatalogProducts,
  doesProductBelongToCatalog,
  inferShopCatalogKey,
  mergeTemplateCatalogWithoutDuplicates,
  resolveProductCatalogKey,
} from './shopCatalogTemplates';
import {
  ALL_SHOP_MODULE_KEYS,
  DEFAULT_PRODUCT_PERMISSIONS,
} from './shopModules';
import {
  assertDeveloperPortalAllowed,
  assertShopReadAllowed,
  assertShopRecordMatchesTenant,
  assertShopWriteAllowed,
  canSessionAccessShop,
  listTransferPeerShopDirectory,
  maskLocationForNonTransferViews,
  readActiveAuthSession,
  sanitizeShopPatchForSession,
  TenantIsolationError,
  TransferPeerShop,
} from './tenantSecurity';
import {
  adjustLocationStockMap,
  deductStockAcrossLocations,
  getStockAtLocation,
} from './locationStock';
import {
  ActivityLog,
  AppNotification,
  AuthSession,
  Customer,
  Employee,
  Expense,
  HrRecord,
  InventoryLog,
  LocationTransfer,
  LocationTransferItem,
  PaymentRecord,
  PlatformAdminUser,
  PlatformAuditNotification,
  PlatformConfig,
  Product,
  ProductPermissions,
  Purchase,
  Sale,
  Shop,
  ShopCatalogKey,
  ShopModelType,
  ShopModuleKey,
  SmsLog,
  StaffMember,
  SubscriptionRecord,
  Supplier,
} from '../types';

const KEYS = {
  PLATFORM_CONFIG: 'dokanos_local_platform_config',
  PLATFORM_USERS: 'dokanos_local_platform_users',
  PLATFORM_NOTIFICATIONS: 'dokanos_local_platform_notifications',
  SHOPS: 'dokanos_local_shops',
  SUBSCRIPTIONS: 'dokanos_local_subscriptions',
  SESSION: 'dokanos_active_session',
  sub: (shopId: string, subcollection: string) => `dokanos_local_sub_${shopId}_${subcollection}`,
};

export const DEFAULT_DEV_USERNAME = 'developer';
export const DEFAULT_DEV_PASSWORD_HASH =
  '43e3aeb34f92a8b9ab32df1be0e7094d:cb3606f1ca048e7a716041cad4870dd594051a717ebce55bfb831e5a88906eee3b7534318d96b3ace68f37b37d4f26a8e64815586451ee596543989dd47082c5';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function makeLocalId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getStoredSession(): AuthSession | null {
  return readJson<AuthSession | null>(KEYS.SESSION, null);
}

export function saveStoredSession(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(KEYS.SESSION);
  } else {
    writeJson(KEYS.SESSION, session);
  }
}

export function localGetPlatformConfigForAuth(): PlatformConfig {
  const existing = readJson<PlatformConfig | null>(KEYS.PLATFORM_CONFIG, null);
  if (existing && existing.developerUsername && existing.developerPasswordHash) {
    return existing;
  }
  const now = new Date().toISOString();
  const created: PlatformConfig = {
    id: 'developer_settings',
    platformName: existing?.platformName || 'DokanOS Multi-Shop SaaS',
    developerName: existing?.developerName || 'Platform Administrator',
    developerEmail: existing?.developerEmail || 'developer@dokanos.local',
    developerUsername:
      existing?.developerUsername && existing.developerUsername !== 'devadmin'
        ? existing.developerUsername
        : DEFAULT_DEV_USERNAME,
    developerPasswordHash: existing?.developerPasswordHash || DEFAULT_DEV_PASSWORD_HASH,
    supportMobile: existing?.supportMobile || '01700000000',
    defaultDemoHours: existing?.defaultDemoHours || 24,
    lastBackupAt: existing?.lastBackupAt,
    notificationsEnabled: existing?.notificationsEnabled ?? true,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  writeJson(KEYS.PLATFORM_CONFIG, created);
  return created;
}

export function localGetPlatformConfig(): PlatformConfig {
  assertDeveloperPortalAllowed();
  return localGetPlatformConfigForAuth();
}

export function localSavePlatformConfig(config: Omit<PlatformConfig, 'id'> | PlatformConfig): PlatformConfig {
  assertDeveloperPortalAllowed();
  const current = localGetPlatformConfigForAuth();
  const updated: PlatformConfig = {
    ...current,
    ...config,
    id: 'developer_settings',
    updatedAt: new Date().toISOString(),
  };
  writeJson(KEYS.PLATFORM_CONFIG, updated);
  return updated;
}

export function localListAllShopsForAuth(): Shop[] {
  const shops = readJson<Shop[]>(KEYS.SHOPS, []);
  return [...shops].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function localListAllShops(): Shop[] {
  assertDeveloperPortalAllowed();
  const session = readActiveAuthSession();
  const sorted = localListAllShopsForAuth();
  if (!session) return sorted;
  return sorted.filter((s) => canSessionAccessShop(session, s.id));
}

export function localGetShopById(shopId: string): Shop | null {
  assertShopReadAllowed(shopId);
  const shops = readJson<Shop[]>(KEYS.SHOPS, []);
  return shops.find((s) => s.id === shopId) || null;
}

/**
 * Returns ONLY { id, name } of other active shops for Transfer Out / Transfer In selection.
 * Excludes all sensitive shop data (owner, phone, email, address, stock, sales, customers, etc.).
 */
export function localListTransferPeerShops(currentShopId: string): TransferPeerShop[] {
  assertShopReadAllowed(currentShopId);
  const shops = readJson<Shop[]>(KEYS.SHOPS, []);
  return listTransferPeerShopDirectory(shops, currentShopId);
}

export function localSaveShops(shops: Shop[]): void {
  assertDeveloperPortalAllowed();
  writeJson(KEYS.SHOPS, shops);
}

export function localListSubscriptions(): SubscriptionRecord[] {
  assertDeveloperPortalAllowed();
  const session = readActiveAuthSession();
  const subs = readJson<SubscriptionRecord[]>(KEYS.SUBSCRIPTIONS, []);
  const sorted = [...subs].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  if (!session) return sorted;
  return sorted.filter((sub) => canSessionAccessShop(session, sub.shopId));
}

export function localCreateSubscriptionRecord(sub: Omit<SubscriptionRecord, 'id'>): SubscriptionRecord {
  assertDeveloperPortalAllowed();
  const record: SubscriptionRecord = { ...sub, id: makeLocalId('sub') };
  const existing = readJson<SubscriptionRecord[]>(KEYS.SUBSCRIPTIONS, []);
  writeJson(KEYS.SUBSCRIPTIONS, [record, ...existing]);
  return record;
}

export async function localCreateShopAccount(input: {
  name: string;
  shopCode: string;
  ownerName: string;
  ownerUid: string;
  ownerEmail?: string;
  mobile: string;
  whatsapp: string;
  email: string;
  address: string;
  username: string;
  password: string;
  subscriptionPlan: string;
  subscriptionStart: string;
  subscriptionEnd: string;
  subscriptionAmount: number;
  isDemo?: boolean;
  shopModel?: ShopModelType;
  businessType?: ShopCatalogKey;
  enabledModules?: ShopModuleKey[];
  productPermissions?: ProductPermissions;
  countryCode?: string;
  countryName?: string;
  currency?: string;
  currencySymbol?: string;
  taxLabel?: string;
  taxRate?: number;
}): Promise<Shop> {
  assertDeveloperPortalAllowed();
  const shopId = makeLocalId(input.isDemo ? 'demo' : 'shop');
  const passwordHash = await hashPasswordOnServer(input.password);
  const now = new Date().toISOString();
  const shopCode = input.shopCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const resolvedBusinessType: ShopCatalogKey =
    input.businessType ||
    inferShopCatalogKey({ name: input.name, shopModel: input.shopModel });

  const shop: Shop = {
    id: shopId,
    shopCode,
    name: input.name.trim(),
    ownerName: input.ownerName.trim(),
    ownerUid: input.ownerUid || 'local-developer',
    ownerEmail: input.ownerEmail?.trim() || '',
    mobile: input.mobile.trim(),
    whatsapp: input.whatsapp.trim() || input.mobile.trim(),
    email: input.email.trim(),
    address: input.address.trim(),
    description: '',
    openingHours: '09:00 AM - 10:00 PM',
    logoUrl: '/src/assets/images/default_shop_emblem_1796679892064.jpg',
    username: input.username.trim().toLowerCase(),
    passwordHash,
    status: 'active',
    isDemo: Boolean(input.isDemo),
    demoExpiresAt: input.isDemo ? Date.now() + 24 * 3600 * 1000 : null,
    subscriptionStart: input.subscriptionStart,
    subscriptionEnd: input.subscriptionEnd,
    subscriptionStatus: 'active',
    subscriptionPlan: input.subscriptionPlan,
    shopModel: input.shopModel || 'Full ERP',
    businessType: resolvedBusinessType,
    enabledModules: input.enabledModules?.length ? input.enabledModules : [...ALL_SHOP_MODULE_KEYS],
    productPermissions: input.productPermissions || { ...DEFAULT_PRODUCT_PERMISSIONS },
    invoicePrefix: `${shopCode}-INV-`,
    invoiceCounter: 0,
    invoiceHeader: `${input.name.trim()}`,
    invoiceFooter: 'Thank you for your business.',
    invoiceSignature: input.ownerName.trim(),
    invoiceTemplate: 'modern',
    currency: input.currency || 'BDT',
    currencySymbol: input.currencySymbol || '৳',
    countryCode: input.countryCode || 'BD',
    countryName: input.countryName || 'Bangladesh',
    taxLabel: input.taxLabel || 'VAT',
    taxRate: typeof input.taxRate === 'number' ? input.taxRate : 15,
    defaultLanguage: 'en',
    customProductFields: [],
    customCustomerFields: [],
    customSupplierFields: [],
    customEmployeeFields: [],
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
    warehouses: ['Main Store'],
    totalSalesAmount: 0,
    totalOrdersCount: 0,
    lowStockThresholdDefault: 10,
    smsAutoSchedule: false,
    createdAt: now,
    updatedAt: now,
  };

  const shops = readJson<Shop[]>(KEYS.SHOPS, []);
  localSaveShops([shop, ...shops]);
  writeJson(
    KEYS.sub(shopId, 'products'),
    buildTemplateCatalogProducts(
      resolvedBusinessType,
      shopId,
      shopCode,
      now,
      undefined,
      undefined,
      shop.warehouses[0] || 'Main Store'
    )
  );
  localStorage.setItem(`dokanos_synced_pdf_v2_${shopId}`, '1');
  localStorage.setItem(`dokanos_catalog_clean_v5_${shopId}`, '1');

  if (!input.isDemo) {
    localCreateSubscriptionRecord({
      shopId,
      shopName: shop.name,
      plan: input.subscriptionPlan,
      amount: input.subscriptionAmount,
      startDate: input.subscriptionStart,
      endDate: input.subscriptionEnd,
      status: 'active',
      paymentMethod: 'Bank',
      note: 'Initial shop registration',
      createdAt: now,
    });
  }

  return shop;
}

export function localUpdateShopFields(shopId: string, patch: Partial<Shop>): void {
  assertShopWriteAllowed(shopId);
  const safePatch = sanitizeShopPatchForSession(patch);
  const shops = readJson<Shop[]>(KEYS.SHOPS, []);
  const next = shops.map((s) =>
    s.id === shopId
      ? {
          ...s,
          ...safePatch,
          id: s.id,
          updatedAt: new Date().toISOString(),
        }
      : s
  );
  writeJson(KEYS.SHOPS, next);
}

const SUBCOLLECTIONS = [
  'staff',
  'products',
  'inventoryLogs',
  'locationTransfers',
  'suppliers',
  'purchases',
  'customers',
  'sales',
  'payments',
  'expenses',
  'employees',
  'hrRecords',
  'smsLogs',
  'notifications',
  'activityLogs',
];

export function localDeleteShopAccount(shopId: string): void {
  assertDeveloperPortalAllowed();
  for (const sub of SUBCOLLECTIONS) {
    localStorage.removeItem(KEYS.sub(shopId, sub));
  }
  const shops = readJson<Shop[]>(KEYS.SHOPS, []);
  localSaveShops(shops.filter((s) => s.id !== shopId));
}

export function localListStaffForAuth(shopId: string): StaffMember[] {
  return readJson<StaffMember[]>(KEYS.sub(shopId, 'staff'), []).filter(
    (st) => !st.shopId || st.shopId === shopId
  );
}

export function localListShopSubcollection<T extends { id: string; shopId?: string }>(
  shopId: string,
  subcollection: string
): T[] {
  assertShopReadAllowed(shopId);
  const list = readJson<T[]>(KEYS.sub(shopId, subcollection), []).filter(
    (item) => !item.shopId || item.shopId === shopId
  );
  if (subcollection === 'products' && !localStorage.getItem('dokanos_cleaned_grc_v1')) {
    const cleaned = list.filter((item) => !item.id.startsWith('grc_prod_'));
    if (cleaned.length !== list.length) {
      writeJson(KEYS.sub(shopId, subcollection), cleaned);
    }
    localStorage.setItem('dokanos_cleaned_grc_v1', '1');
    return cleaned;
  }
  return list;
}

export function localUpsertShopSubdoc<T extends { id: string; shopId: string }>(
  shopId: string,
  subcollection: string,
  record: T
): T {
  assertShopWriteAllowed(shopId);
  const scopedRecord = assertShopRecordMatchesTenant(shopId, record);
  const list = localListShopSubcollection<T>(shopId, subcollection);
  const idx = list.findIndex((item) => item.id === scopedRecord.id);
  let finalRecord = scopedRecord;
  if (subcollection === 'staff' && idx >= 0) {
    const existingStaff = list[idx] as unknown as StaffMember;
    const incomingStaff = scopedRecord as unknown as StaffMember;
    if (!incomingStaff.passwordHash && existingStaff.passwordHash) {
      finalRecord = { ...scopedRecord, passwordHash: existingStaff.passwordHash };
    }
  }
  const next = idx >= 0 ? list.map((item, i) => (i === idx ? finalRecord : item)) : [finalRecord, ...list];
  writeJson(KEYS.sub(shopId, subcollection), next);
  return finalRecord;
}

export function localDeleteShopSubdoc(shopId: string, subcollection: string, docId: string): void {
  assertShopWriteAllowed(shopId);
  const list = localListShopSubcollection<{ id: string }>(shopId, subcollection);
  writeJson(
    KEYS.sub(shopId, subcollection),
    list.filter((item) => item.id !== docId)
  );
}

export function localLogShopActivity(
  shopId: string,
  action: string,
  module: string,
  actorName: string,
  actorRole: string,
  details: string,
  targetId?: string
): void {
  const entry: ActivityLog = {
    id: makeLocalId('act'),
    shopId,
    action,
    module,
    actorName,
    actorRole,
    ...(targetId ? { targetId } : {}),
    details,
    timestamp: new Date().toISOString(),
  };
  localUpsertShopSubdoc(shopId, 'activityLogs', entry);
}

export function localExecutePosSaleTransaction(
  shopId: string,
  salePayload: Omit<Sale, 'id' | 'invoiceNumber'>,
  actorName: string,
  actorRole: string
): Sale {
  assertShopWriteAllowed(shopId);
  const scopedPayload = assertShopRecordMatchesTenant(shopId, salePayload);
  const shop = localGetShopById(shopId);
  if (!shop) throw new Error('Shop not found');

  const existingSales = localListShopSubcollection<Sale>(shopId, 'sales');
  const isRegisteredCustomer = Boolean(scopedPayload.customerId && scopedPayload.customerId !== 'walkin');

  let invoiceNumber = '';
  let customerInvoiceSeq: number | undefined;
  let nextShopCounter = shop.invoiceCounter || 0;

  if (isRegisteredCustomer) {
    const custSales = existingSales.filter((s) => s.customerId === scopedPayload.customerId);
    const maxSeq = custSales.reduce((max, s) => {
      if (typeof s.customerInvoiceSeq === 'number') return Math.max(max, s.customerInvoiceSeq);
      const m = s.invoiceNumber.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    customerInvoiceSeq = Math.max(maxSeq, custSales.length) + 1;
    const custPrefix = (scopedPayload.customerCode || 'CUST')
      .replace(/[^A-Za-z0-9-]/g, '')
      .toUpperCase();
    invoiceNumber = `${custPrefix}-INV-${String(customerInvoiceSeq).padStart(4, '0')}`;
  } else {
    nextShopCounter = (shop.invoiceCounter || 0) + 1;
    const padded = String(nextShopCounter).padStart(4, '0');
    invoiceNumber = `${shop.invoicePrefix || `${shop.shopCode}-INV-`}${padded}`;
  }

  const encryptedCode = encryptInvoiceQrPayload({
    s: shop.shopCode,
    i: invoiceNumber,
    d: scopedPayload.date,
    t: scopedPayload.totalAmount,
    c: scopedPayload.customerId,
  });

  const saleId = makeLocalId('sale');
  const sale: Sale = {
    ...scopedPayload,
    id: saleId,
    invoiceNumber,
    ...(customerInvoiceSeq !== undefined ? { customerInvoiceSeq } : {}),
    encryptedCode,
  };
  localUpsertShopSubdoc(shopId, 'sales', sale);

  localUpdateShopFields(shopId, {
    invoiceCounter: nextShopCounter,
    totalSalesAmount: Number(((shop.totalSalesAmount || 0) + scopedPayload.totalAmount).toFixed(2)),
    totalOrdersCount: (shop.totalOrdersCount || 0) + 1,
  });

  const products = localListShopSubcollection<Product>(shopId, 'products');
  scopedPayload.items.forEach((item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) return;
    const stockState = scopedPayload.isReturn
      ? adjustLocationStockMap(prod, prod.warehouse || 'Main Store', item.baseQty)
      : deductStockAcrossLocations(prod, item.baseQty, prod.warehouse || 'Main Store');
    const nextStock = stockState.currentStock;
    localUpsertShopSubdoc(shopId, 'products', {
      ...prod,
      currentStock: nextStock,
      locationStocks: stockState.locationStocks,
      returnedQty: scopedPayload.isReturn ? (prod.returnedQty || 0) + item.baseQty : prod.returnedQty || 0,
      updatedAt: new Date().toISOString(),
    });

    const invLog: InventoryLog = {
      id: makeLocalId('inv'),
      shopId,
      type: scopedPayload.isReturn ? 'returned' : 'stock_out',
      productId: prod.id,
      productName: prod.nameEn,
      qty: item.qty,
      unit: item.unit,
      baseQty: item.baseQty,
      warehouseFrom: prod.warehouse,
      note: `Invoice ${invoiceNumber}`,
      actorName,
      date: scopedPayload.date,
      createdAt: new Date().toISOString(),
    };
    localUpsertShopSubdoc(shopId, 'inventoryLogs', invLog);

    if (nextStock <= prod.minStock && !scopedPayload.isReturn) {
      const notif: AppNotification = {
        id: makeLocalId('notif'),
        shopId,
        type: 'low_stock',
        title: `Low Stock: ${prod.nameEn}`,
        message: `Stock dropped to ${nextStock} ${prod.baseUnit} (min: ${prod.minStock} ${prod.baseUnit}).`,
        severity: nextStock <= 0 ? 'critical' : 'warning',
        read: false,
        createdAt: new Date().toISOString(),
      };
      localUpsertShopSubdoc(shopId, 'notifications', notif);
    }
  });

  if (scopedPayload.customerId && scopedPayload.customerId !== 'walkin') {
    const customers = localListShopSubcollection<Customer>(shopId, 'customers');
    const cust = customers.find((c) => c.id === scopedPayload.customerId);
    if (cust) {
      localUpsertShopSubdoc(shopId, 'customers', {
        ...cust,
        totalPurchase: Number((cust.totalPurchase + scopedPayload.totalAmount).toFixed(2)),
        totalPaid: Number((cust.totalPaid + scopedPayload.paidAmount).toFixed(2)),
        previousDue: cust.currentDue,
        currentDue: scopedPayload.currentDue,
      });
    }
  }

  if (scopedPayload.paidAmount > 0) {
    const pay: PaymentRecord = {
      id: makeLocalId('pay'),
      shopId,
      ledgerType: 'customer_collection',
      partyId: scopedPayload.customerId,
      partyName: scopedPayload.customerName,
      amount: scopedPayload.paidAmount,
      method: scopedPayload.paymentMethod,
      reference: invoiceNumber,
      note: 'POS invoice payment',
      date: scopedPayload.date,
      createdAt: new Date().toISOString(),
    };
    localUpsertShopSubdoc(shopId, 'payments', pay);
  }

  localLogShopActivity(
    shopId,
    scopedPayload.isReturn ? 'SALE_RETURN' : 'SALE_CREATED',
    'POS',
    actorName,
    actorRole,
    `${invoiceNumber} · Total ৳${scopedPayload.totalAmount} · Paid ৳${scopedPayload.paidAmount}`,
    saleId
  );

  return sale;
}

function mapPurchaseToInventoryLogType(type: Purchase['type']): InventoryLog['type'] {
  switch (type) {
    case 'GRN':
      return 'grn';
    case 'PENDING_PUTAWAY':
      return 'pending_putaway';
    case 'PR':
    case 'PO':
      return 'requisition';
    case 'PR_CASH':
      return 'pr_cash';
    case 'RETURN':
    case 'RETURN_OUTWARD':
      return 'return_outward';
    case 'RETURN_INWARD':
      return 'return_inward';
    case 'TRANSFER_INBOUND':
      return 'transfer_inbound';
    case 'TRANSFER_OUTBOUND':
      return 'transfer_outbound';
    default:
      return 'stock_in';
  }
}

export function localExecutePurchaseTransaction(
  shopId: string,
  purchasePayload: Omit<Purchase, 'id'>,
  actorName: string,
  actorRole: string
): Purchase {
  assertShopWriteAllowed(shopId);
  const scopedPayload = assertShopRecordMatchesTenant(shopId, purchasePayload);
  const purchaseId = makeLocalId('pur');
  const t = scopedPayload.type;
  const isCashReceived = shouldCashPurchaseAffectStock(t, scopedPayload.status);
  const normalizedItems = scopedPayload.items.map((item) =>
    t === 'PO' || t === 'PR' || t === 'PR_CASH'
      ? {
          ...item,
          orderedQty: item.orderedQty ?? item.qty,
          receivedQty: isCashReceived ? item.receivedQty ?? item.qty : item.receivedQty ?? 0,
          rejectedQty: item.rejectedQty ?? 0,
        }
      : item
  );
  const purchase: Purchase = {
    ...scopedPayload,
    id: purchaseId,
    items: normalizedItems,
  };
  localUpsertShopSubdoc(shopId, 'purchases', purchase);

  const isPending =
    !isCashReceived &&
    (t === 'PO' ||
      t === 'PR' ||
      t === 'PR_CASH' ||
      t === 'PENDING_PUTAWAY' ||
      scopedPayload.status === 'pending_putaway' ||
      scopedPayload.status === 'requisition' ||
      scopedPayload.status === 'approved' ||
      scopedPayload.status === 'ordered' ||
      scopedPayload.status === 'partially_received' ||
      scopedPayload.status === 'converted_to_po' ||
      scopedPayload.status === 'cancelled');
  const isInbound =
    !isPending &&
    (t === 'PURCHASE' ||
      t === 'GRN' ||
      t === 'RETURN_INWARD' ||
      t === 'TRANSFER_INBOUND' ||
      isCashReceived);
  const isOutbound =
    !isPending && (t === 'RETURN' || t === 'RETURN_OUTWARD' || t === 'TRANSFER_OUTBOUND');
  const affectsStock = isInbound || isOutbound;
  const products = localListShopSubcollection<Product>(shopId, 'products');

  normalizedItems.forEach((item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) return;

    if (affectsStock) {
      const targetLoc =
        t === 'TRANSFER_INBOUND' || t === 'GRN' || t === 'PURCHASE' || isCashReceived
          ? scopedPayload.warehouseTo || prod.warehouse || 'Main Store'
          : scopedPayload.warehouseFrom || prod.warehouse || 'Main Store';
      const stockState = isOutbound
        ? deductStockAcrossLocations(prod, item.baseQty, targetLoc)
        : adjustLocationStockMap(prod, targetLoc, item.baseQty);
      const nextStock = stockState.currentStock;
      const nextWarehouse =
        t === 'TRANSFER_INBOUND' || t === 'GRN' || t === 'PURCHASE' || isCashReceived
          ? scopedPayload.warehouseTo || prod.warehouse
          : prod.warehouse;

      localUpsertShopSubdoc(shopId, 'products', {
        ...prod,
        currentStock: nextStock,
        locationStocks: stockState.locationStocks,
        warehouse: nextWarehouse,
        returnedQty:
          t === 'RETURN_INWARD' ? (prod.returnedQty || 0) + item.baseQty : prod.returnedQty || 0,
        purchasePrice:
          item.baseQty > 0 &&
          (t === 'PURCHASE' || t === 'GRN' || isCashReceived) &&
          item.unitPrice > 0
            ? Number((item.unitPrice / (item.baseQty / (item.qty || 1))).toFixed(2))
            : prod.purchasePrice,
        ...(isCashReceived
          ? {
              allowedModules: ensureAllSellAndModuleAccess(prod.allowedModules),
              ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}),
            }
          : {}),
        updatedAt: new Date().toISOString(),
      });
    }

    const invLog: InventoryLog = {
      id: makeLocalId('inv'),
      shopId,
      type: mapPurchaseToInventoryLogType(t),
      productId: prod.id,
      productName: prod.nameEn,
      qty: item.qty,
      unit: item.unit,
      baseQty: item.baseQty,
      warehouseFrom: scopedPayload.warehouseFrom || (isOutbound ? prod.warehouse : undefined),
      warehouseTo: scopedPayload.warehouseTo || (isInbound ? prod.warehouse : undefined),
      note: `${t} ${scopedPayload.referenceNo}${scopedPayload.note ? ` · ${scopedPayload.note}` : ''}`,
      actorName,
      date: scopedPayload.date,
      createdAt: new Date().toISOString(),
    };
    localUpsertShopSubdoc(shopId, 'inventoryLogs', invLog);
  });

  const isSupplierPurchaseDoc =
    Boolean(scopedPayload.supplierId) &&
    (t === 'PURCHASE' || t === 'GRN' || t === 'RETURN' || t === 'RETURN_OUTWARD');
  if (isSupplierPurchaseDoc) {
    const suppliers = localListShopSubcollection<Supplier>(shopId, 'suppliers');
    const sup = suppliers.find((s) => s.id === scopedPayload.supplierId);
    if (sup) {
      const mult = t === 'RETURN' || t === 'RETURN_OUTWARD' ? -1 : 1;
      localUpsertShopSubdoc(shopId, 'suppliers', {
        ...sup,
        totalPurchase: Number((sup.totalPurchase + mult * scopedPayload.totalAmount).toFixed(2)),
        totalPaid: Number((sup.totalPaid + mult * scopedPayload.paidAmount).toFixed(2)),
        currentDue: Number((sup.currentDue + mult * scopedPayload.dueAmount).toFixed(2)),
      });
    }
  }

  if (
    scopedPayload.paidAmount > 0 &&
    !scopedPayload.cashPrepaid &&
    (t === 'PURCHASE' || t === 'GRN' || t === 'PR_CASH')
  ) {
    const pay: PaymentRecord = {
      id: makeLocalId('pay'),
      shopId,
      ledgerType: scopedPayload.supplierId ? 'supplier_payment' : 'cash_out',
      partyId: scopedPayload.supplierId || undefined,
      partyName: scopedPayload.supplierName || 'Cash Purchase',
      amount: scopedPayload.paidAmount,
      method: t === 'PR_CASH' ? 'Cash' : scopedPayload.paymentMethod,
      reference: scopedPayload.referenceNo,
      note: `${t} payment`,
      date: scopedPayload.date,
      createdAt: new Date().toISOString(),
    };
    localUpsertShopSubdoc(shopId, 'payments', pay);
  }

  localLogShopActivity(
    shopId,
    `WORKFLOW_${t}`,
    'Purchases',
    actorName,
    actorRole,
    `${scopedPayload.referenceNo} · ${scopedPayload.supplierName} · ৳${scopedPayload.totalAmount}`,
    purchaseId
  );

  return purchase;
}

export function localConvertPrnToPoTransaction(
  shopId: string,
  prnId: string,
  poPayload: Omit<Purchase, 'id'>,
  actorName: string,
  actorRole: string
): Purchase {
  assertShopWriteAllowed(shopId);
  const purchases = localListShopSubcollection<Purchase>(shopId, 'purchases');
  const prn = purchases.find((p) => p.id === prnId);
  if (!prn) throw new Error('PRN document not found');

  const createdPo = localExecutePurchaseTransaction(
    shopId,
    {
      ...poPayload,
      type: 'PO',
      status: 'ordered',
      sourceDocId: prn.id,
      sourceRefNo: prn.referenceNo,
      sourceType: prn.type,
      linkedPrnRef: prn.referenceNo,
      cashPrepaid: prn.type === 'PR_CASH' || prn.cashPrepaid,
    },
    actorName,
    actorRole
  );

  localUpsertShopSubdoc(shopId, 'purchases', {
    ...prn,
    status: 'converted_to_po',
    linkedPoRef: createdPo.referenceNo,
    updatedAt: new Date().toISOString(),
  });

  localLogShopActivity(
    shopId,
    'PRN_CONVERTED_TO_PO',
    'Purchases',
    actorName,
    actorRole,
    `Converted PRN ${prn.referenceNo} into PO ${createdPo.referenceNo}`,
    createdPo.id
  );

  return createdPo;
}

function applyGrnQuantitiesToSource(source: Purchase, grnDoc: Purchase): Purchase {
  const nextItems = source.items.map((srcItem) => {
    const matched = grnDoc.items.find(
      (gi) => gi.productId === srcItem.productId && gi.unit === srcItem.unit
    );
    if (!matched) return srcItem;
    const prevRcv = srcItem.receivedQty ?? 0;
    const prevRej = srcItem.rejectedQty ?? 0;
    return {
      ...srcItem,
      orderedQty: srcItem.orderedQty ?? srcItem.qty,
      receivedQty: Number((prevRcv + matched.qty).toFixed(4)),
      rejectedQty: Number((prevRej + (matched.rejectedQty || 0)).toFixed(4)),
    };
  });

  const allDone = nextItems.every(
    (item) => (item.receivedQty || 0) + (item.rejectedQty || 0) + 0.0001 >= (item.orderedQty ?? item.qty)
  );
  const prevRefs = source.linkedGrnRefs || [];
  const nextRefs = prevRefs.includes(grnDoc.referenceNo)
    ? prevRefs
    : [...prevRefs, grnDoc.referenceNo];

  return {
    ...source,
    items: nextItems,
    linkedGrnRefs: nextRefs,
    linkedPoRef: grnDoc.linkedPoRef || source.linkedPoRef,
    status: allDone ? 'received' : 'partially_received',
    updatedAt: new Date().toISOString(),
  };
}

export function localExecuteGrnFromSourceTransaction(
  shopId: string,
  sourceDocId: string,
  grnPayload: Omit<Purchase, 'id'>,
  actorName: string,
  actorRole: string
): Purchase {
  assertShopWriteAllowed(shopId);
  const purchases = localListShopSubcollection<Purchase>(shopId, 'purchases');
  const source = purchases.find((p) => p.id === sourceDocId);
  if (!source) throw new Error('Source PO/PRN document not found');

  const isPutaway = grnPayload.type === 'PENDING_PUTAWAY';
  const created = localExecutePurchaseTransaction(
    shopId,
    {
      ...grnPayload,
      sourceDocId: source.id,
      sourceRefNo: source.referenceNo,
      sourceType: source.type,
      linkedPrnRef:
        source.linkedPrnRef ||
        (source.type === 'PR' || source.type === 'PR_CASH' ? source.referenceNo : undefined),
      linkedPoRef:
        grnPayload.linkedPoRef ||
        (source.type === 'PO' ? source.referenceNo : source.linkedPoRef),
      receivedBy: actorName,
      cashPrepaid:
        Boolean(source.cashPrepaid) ||
        source.type === 'PR_CASH' ||
        Boolean(grnPayload.cashPrepaid),
    },
    actorName,
    actorRole
  );

  if (!isPutaway) {
    const prods = localListShopSubcollection<Product>(shopId, 'products');
    created.items.forEach((item) => {
      if (!item.expiryDate) return;
      const prod = prods.find((p) => p.id === item.productId);
      if (prod) {
        localUpsertShopSubdoc(shopId, 'products', {
          ...prod,
          expiryDate: item.expiryDate,
          updatedAt: new Date().toISOString(),
        });
      }
    });
  }

  if (isPutaway) {
    const prevRefs = source.linkedGrnRefs || [];
    localUpsertShopSubdoc(shopId, 'purchases', {
      ...source,
      linkedGrnRefs: prevRefs.includes(created.referenceNo)
        ? prevRefs
        : [...prevRefs, created.referenceNo],
      status: 'pending_putaway',
      updatedAt: new Date().toISOString(),
    });
  } else {
    const updatedSource = applyGrnQuantitiesToSource(source, created);
    localUpsertShopSubdoc(shopId, 'purchases', updatedSource);
  }

  return created;
}

export function localUpdatePurchaseDocStatusTransaction(
  shopId: string,
  docId: string,
  nextStatus: Purchase['status'],
  actorName: string,
  actorRole: string,
  extraNote?: string
): Purchase {
  assertShopWriteAllowed(shopId);
  const purchases = localListShopSubcollection<Purchase>(shopId, 'purchases');
  const existing = purchases.find((p) => p.id === docId);
  if (!existing) throw new Error('Document not found');
  if (
    nextStatus === 'cancelled' &&
    (existing.type === 'PR' || existing.type === 'PR_CASH' || existing.type === 'PO')
  ) {
    const activeSession = readActiveAuthSession();
    if (activeSession && activeSession.portal !== 'developer') {
      throw new TenantIsolationError(
        'Only the Developer can cancel PRNs or Purchase Orders.'
      );
    }
  }
  const now = new Date().toISOString();
  const updated: Purchase = {
    ...existing,
    status: nextStatus,
    ...(nextStatus === 'approved' ? { approvedBy: actorName, approvedAt: now } : {}),
    ...(extraNote?.trim()
      ? { note: existing.note ? `${existing.note} · ${extraNote.trim()}` : extraNote.trim() }
      : {}),
    updatedAt: now,
  };
  localUpsertShopSubdoc(shopId, 'purchases', updated);
  localLogShopActivity(
    shopId,
    `DOC_STATUS_${nextStatus.toUpperCase()}`,
    'Purchases',
    actorName,
    actorRole,
    `${existing.referenceNo} (${existing.type}) marked ${nextStatus}`,
    docId
  );
  return updated;
}

export function localCompletePendingPutawayTransaction(
  shopId: string,
  purchaseId: string,
  actorName: string,
  actorRole: string,
  targetWarehouse?: string
): Purchase {
  assertShopWriteAllowed(shopId);
  const purchases = localListShopSubcollection<Purchase>(shopId, 'purchases');
  const existing = purchases.find((p) => p.id === purchaseId);
  if (!existing) throw new Error('Putaway record not found');

  const now = new Date().toISOString();
  const destWarehouse = targetWarehouse || existing.warehouseTo || 'Main Store';
  const updated: Purchase = {
    ...existing,
    type: 'GRN',
    status: 'received',
    warehouseTo: destWarehouse,
    putawayCompletedAt: now,
    receivedBy: existing.receivedBy || actorName,
    note: `${existing.note ? `${existing.note} · ` : ''}Putaway completed (${destWarehouse})`,
    updatedAt: now,
  };
  localUpsertShopSubdoc(shopId, 'purchases', updated);

  if (existing.sourceDocId) {
    const source = purchases.find((p) => p.id === existing.sourceDocId);
    if (source) {
      localUpsertShopSubdoc(shopId, 'purchases', applyGrnQuantitiesToSource(source, updated));
    }
  }

  const products = localListShopSubcollection<Product>(shopId, 'products');
  existing.items.forEach((item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) return;
    const stockState = adjustLocationStockMap(prod, destWarehouse, item.baseQty);
    localUpsertShopSubdoc(shopId, 'products', {
      ...prod,
      currentStock: stockState.currentStock,
      locationStocks: stockState.locationStocks,
      warehouse: destWarehouse,
      purchasePrice:
        item.baseQty > 0 && item.unitPrice > 0
          ? Number((item.unitPrice / (item.baseQty / (item.qty || 1))).toFixed(2))
          : prod.purchasePrice,
      updatedAt: now,
    });

    const invLog: InventoryLog = {
      id: makeLocalId('inv'),
      shopId,
      type: 'grn',
      productId: prod.id,
      productName: prod.nameEn,
      qty: item.qty,
      unit: item.unit,
      baseQty: item.baseQty,
      warehouseFrom: existing.warehouseFrom || 'Receiving Bay',
      warehouseTo: destWarehouse,
      note: `Putaway Completed · ${existing.referenceNo}`,
      actorName,
      date: todayISO(),
      createdAt: now,
    };
    localUpsertShopSubdoc(shopId, 'inventoryLogs', invLog);
  });

  if (existing.supplierId) {
    const suppliers = localListShopSubcollection<Supplier>(shopId, 'suppliers');
    const sup = suppliers.find((s) => s.id === existing.supplierId);
    if (sup) {
      localUpsertShopSubdoc(shopId, 'suppliers', {
        ...sup,
        totalPurchase: Number((sup.totalPurchase + existing.totalAmount).toFixed(2)),
        totalPaid: Number((sup.totalPaid + existing.paidAmount).toFixed(2)),
        currentDue: Number((sup.currentDue + existing.dueAmount).toFixed(2)),
      });
    }
  }

  localLogShopActivity(
    shopId,
    'PUTAWAY_COMPLETED',
    'Inventory',
    actorName,
    actorRole,
    `Completed putaway for ${existing.referenceNo} into ${destWarehouse}`,
    purchaseId
  );

  return updated;
}

export function localLoadFullShopSnapshot(shopId: string) {
  assertShopReadAllowed(shopId);
  const shop = localGetShopById(shopId);
  let products = localListShopSubcollection<Product>(shopId, 'products');
  const syncKey = `dokanos_synced_pdf_v2_${shopId}`;
  const cleanKey = `dokanos_catalog_clean_v5_${shopId}`;
  if (shop && !localStorage.getItem(cleanKey)) {
    const catalogKey = inferShopCatalogKey(shop);
    const taggedAndCleaned = products
      .filter((p) => {
        const id = p.id || '';
        return id !== 'prod_1' && id !== 'prod_2' && id !== 'prod_3' && !id.startsWith('grc_prod_');
      })
      .map((p) => {
        const resolved = resolveProductCatalogKey(p) || catalogKey;
        return p.catalogKey === resolved ? p : { ...p, catalogKey: resolved };
      });
    const hasCurrentSystemProducts = taggedAndCleaned.some((p) =>
      doesProductBelongToCatalog(p, catalogKey)
    );
    const mergedProducts = hasCurrentSystemProducts
      ? taggedAndCleaned
      : mergeTemplateCatalogWithoutDuplicates(
          taggedAndCleaned,
          catalogKey,
          shopId,
          shop.shopCode,
          undefined,
          ['pos', 'inventory', 'purchases', 'barcodes'],
          'Developer (Developer)',
          shop.warehouses?.[0] || 'Main Store'
        ).merged;
    const perSystemCounters: Record<string, number> = {};
    const numberedProducts = mergedProducts.map((p) => {
      const k = p.catalogKey || catalogKey;
      perSystemCounters[k] = (perSystemCounters[k] || 0) + 1;
      if (p.productNumber && p.productNumber.trim()) {
        return p;
      }
      return {
        ...p,
        productNumber: String(perSystemCounters[k]).padStart(3, '0'),
      };
    });
    products = numberedProducts;
    writeJson(KEYS.sub(shopId, 'products'), products);
    localStorage.setItem(syncKey, '1');
    localStorage.setItem(cleanKey, '1');
  }

  return {
    shop,
    products,
    inventoryLogs: localListShopSubcollection<InventoryLog>(shopId, 'inventoryLogs'),
    locationTransfers: localListShopSubcollection<LocationTransfer>(shopId, 'locationTransfers'),
    suppliers: localListShopSubcollection<Supplier>(shopId, 'suppliers'),
    purchases: localListShopSubcollection<Purchase>(shopId, 'purchases'),
    customers: localListShopSubcollection<Customer>(shopId, 'customers'),
    sales: localListShopSubcollection<Sale>(shopId, 'sales'),
    payments: localListShopSubcollection<PaymentRecord>(shopId, 'payments'),
    expenses: localListShopSubcollection<Expense>(shopId, 'expenses'),
    employees: localListShopSubcollection<Employee>(shopId, 'employees'),
    hrRecords: localListShopSubcollection<HrRecord>(shopId, 'hrRecords'),
    smsLogs: localListShopSubcollection<SmsLog>(shopId, 'smsLogs'),
    notifications: localListShopSubcollection<AppNotification>(shopId, 'notifications'),
    staff: localListShopSubcollection<StaffMember>(shopId, 'staff'),
    activityLogs: localListShopSubcollection<ActivityLog>(shopId, 'activityLogs'),
  };
}

export function localCreateLocationTransferTransaction(
  shopId: string,
  input: {
    fromLocation: string;
    toLocation: string;
    items: LocationTransferItem[];
    senderNote?: string;
    date?: string;
  },
  actorName: string,
  actorRole: string
): LocationTransfer {
  assertShopWriteAllowed(shopId);
  const shop = localGetShopById(shopId);
  if (!shop) throw new Error('Shop not found');

  const fromLoc = input.fromLocation.trim();
  const toLoc = input.toLocation.trim();
  if (!fromLoc || !toLoc) throw new Error('Both source and destination locations are required.');
  if (fromLoc === toLoc) throw new Error('Source and destination locations must be different.');
  if (!input.items.length) throw new Error('Add at least one item to transfer.');

  const products = localListShopSubcollection<Product>(shopId, 'products');
  for (const item of input.items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) throw new Error(`Product "${item.productNameEn}" not found.`);
    if (item.sentBaseQty <= 0) throw new Error(`Transfer quantity for "${item.productNameEn}" must be positive.`);
    const availableAtSource = getStockAtLocation(prod, fromLoc, shop.warehouses?.[0] || 'Main Store');
    if (availableAtSource + 0.0001 < item.sentBaseQty) {
      throw new Error(
        `Insufficient stock at ${fromLoc} for "${item.productNameEn}". Available: ${availableAtSource} ${prod.baseUnit}, Requested: ${item.sentBaseQty} ${prod.baseUnit}.`
      );
    }
  }

  const existingTransfers = localListShopSubcollection<LocationTransfer>(shopId, 'locationTransfers');
  const seq = String(existingTransfers.length + 1).padStart(4, '0');
  const now = new Date().toISOString();
  const dateStr = input.date || todayISO();
  const transferNumber = `${shop.shopCode}-TRF-${seq}`;
  const senderInvoiceNo = `${shop.shopCode}-TRF-OUT-${seq}`;
  const receiverInvoiceNo = `${shop.shopCode}-TRF-IN-${seq}`;

  const transferId = makeLocalId('trf');
  const normalizedItems: LocationTransferItem[] = input.items.map((item) => ({
    ...item,
    receivedQty: 0,
    receivedBaseQty: 0,
  }));

  const transfer: LocationTransfer = {
    id: transferId,
    shopId,
    transferNumber,
    senderInvoiceNo,
    receiverInvoiceNo,
    fromLocation: fromLoc,
    toLocation: toLoc,
    items: normalizedItems,
    totalSentQty: Number(normalizedItems.reduce((acc, i) => acc + i.sentQty, 0).toFixed(4)),
    totalReceivedQty: 0,
    totalValue: Number(normalizedItems.reduce((acc, i) => acc + i.totalValue, 0).toFixed(2)),
    status: 'in_transit',
    sentBy: actorName,
    sentByRole: actorRole,
    sentAt: now,
    date: dateStr,
    senderNote: input.senderNote?.trim() || '',
    createdAt: now,
    updatedAt: now,
  };

  const ownLocations = shop.warehouses?.length ? shop.warehouses : ['Main Store'];
  const safeFromLog = maskLocationForNonTransferViews(fromLoc, ownLocations);
  const safeToLog = maskLocationForNonTransferViews(toLoc, ownLocations);

  // Immediately deduct from sender's location & on-hand stock (destination does NOT get stock until received)
  normalizedItems.forEach((item) => {
    const prod = localListShopSubcollection<Product>(shopId, 'products').find(
      (p) => p.id === item.productId
    );
    if (!prod) return;
    const stockState = adjustLocationStockMap(prod, fromLoc, -item.sentBaseQty);
    localUpsertShopSubdoc(shopId, 'products', {
      ...prod,
      currentStock: stockState.currentStock,
      locationStocks: stockState.locationStocks,
      warehouse: stockState.warehouse,
      updatedAt: now,
    });

    const invLog: InventoryLog = {
      id: makeLocalId('inv'),
      shopId,
      type: 'transfer_outbound',
      productId: prod.id,
      productName: prod.nameEn,
      qty: item.sentQty,
      unit: item.unit,
      baseQty: item.sentBaseQty,
      warehouseFrom: safeFromLog,
      warehouseTo: safeToLog,
      note: `Transfer Dispatched (${transferNumber}) · In Transit${input.senderNote ? ` · ${input.senderNote.trim()}` : ''}`,
      actorName,
      date: dateStr,
      createdAt: now,
    };
    localUpsertShopSubdoc(shopId, 'inventoryLogs', invLog);
  });

  localUpsertShopSubdoc(shopId, 'locationTransfers', transfer);

  const notif: AppNotification = {
    id: makeLocalId('notif'),
    shopId,
    type: 'transfer',
    title: `Transfer Dispatched: ${transferNumber}`,
    message: `${normalizedItems.length} item(s) sent from ${safeFromLog} to ${safeToLog} by ${actorName}. Pending receive at ${safeToLog}.`,
    severity: 'info',
    read: false,
    createdAt: now,
  };
  localUpsertShopSubdoc(shopId, 'notifications', notif);

  localLogShopActivity(
    shopId,
    'TRANSFER_DISPATCHED',
    'Inventory',
    actorName,
    actorRole,
    `${transferNumber} (${safeFromLog} → ${safeToLog}) · ${normalizedItems.length} item(s) deducted from ${safeFromLog}`,
    transferId
  );

  return transfer;
}

export function localReceiveLocationTransferTransaction(
  shopId: string,
  transferId: string,
  receivedEntries: { productId: string; receivedQty: number; expiryDate?: string }[],
  receiverNote: string,
  actorName: string,
  actorRole: string
): LocationTransfer {
  assertShopWriteAllowed(shopId);
  const transfers = localListShopSubcollection<LocationTransfer>(shopId, 'locationTransfers');
  const existing = transfers.find((t) => t.id === transferId);
  if (!existing) throw new Error('Transfer record not found.');
  if (existing.status === 'received' || existing.status === 'cancelled') {
    throw new Error(`This transfer is already ${existing.status}.`);
  }

  const now = new Date().toISOString();
  const recvDate = todayISO();
  const shop = localGetShopById(shopId);
  const ownLocations = shop?.warehouses?.length ? shop.warehouses : ['Main Store'];
  const safeFromLog = maskLocationForNonTransferViews(existing.fromLocation, ownLocations);
  const safeToLog = maskLocationForNonTransferViews(existing.toLocation, ownLocations);
  const isInternalDestination = ownLocations.some(
    (loc) => loc.trim().toLowerCase() === existing.toLocation.trim().toLowerCase()
  );
  // Keep external peer shop names completely out of product.locationStocks
  const stockTargetLocation = isInternalDestination ? existing.toLocation : ownLocations[0];
  const products = localListShopSubcollection<Product>(shopId, 'products');

  const updatedItems: LocationTransferItem[] = existing.items.map((item) => {
    const entry = receivedEntries.find((r) => r.productId === item.productId);
    const prevRecvQty = Number(item.receivedQty) || 0;
    const targetRecvQty = entry
      ? Math.min(item.sentQty, Math.max(prevRecvQty, Number(entry.receivedQty) || 0))
      : receivedEntries.length > 0
        ? prevRecvQty
        : item.sentQty;
    const ratio = item.sentQty > 0 ? item.sentBaseQty / item.sentQty : 1;
    const targetRecvBaseQty = Number((targetRecvQty * ratio).toFixed(4));
    const deltaBaseQty = Number((targetRecvBaseQty - (item.receivedBaseQty || 0)).toFixed(4));
    const deltaQty = Number((targetRecvQty - prevRecvQty).toFixed(4));

    const cleanedExpiry = (entry?.expiryDate || item.expiryDate || '').trim();
    if (deltaBaseQty > 0) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod) {
        const stockState = adjustLocationStockMap(prod, stockTargetLocation, deltaBaseQty);
        localUpsertShopSubdoc(shopId, 'products', {
          ...prod,
          currentStock: stockState.currentStock,
          locationStocks: stockState.locationStocks,
          ...(cleanedExpiry ? { expiryDate: cleanedExpiry } : {}),
          updatedAt: now,
        });

        const invLog: InventoryLog = {
          id: makeLocalId('inv'),
          shopId,
          type: 'transfer_inbound',
          productId: prod.id,
          productName: prod.nameEn,
          qty: deltaQty,
          unit: item.unit,
          baseQty: deltaBaseQty,
          warehouseFrom: safeFromLog,
          warehouseTo: safeToLog,
          note: `Transfer Received (${existing.transferNumber})${cleanedExpiry ? ` · Exp: ${cleanedExpiry}` : ''}${receiverNote.trim() ? ` · ${receiverNote.trim()}` : ''}`,
          actorName,
          date: recvDate,
          createdAt: now,
        };
        localUpsertShopSubdoc(shopId, 'inventoryLogs', invLog);
      }
    }

    return {
      ...item,
      receivedQty: Number(targetRecvQty.toFixed(4)),
      receivedBaseQty: targetRecvBaseQty,
      ...(cleanedExpiry ? { expiryDate: cleanedExpiry } : {}),
    };
  });

  const allReceived = updatedItems.every((i) => i.receivedQty + 0.0001 >= i.sentQty);
  const nextStatus = allReceived ? 'received' : 'partially_received';
  const totalReceivedQty = Number(updatedItems.reduce((acc, i) => acc + i.receivedQty, 0).toFixed(4));

  const updated: LocationTransfer = {
    ...existing,
    items: updatedItems,
    totalReceivedQty,
    status: nextStatus,
    receivedBy: actorName,
    receivedByRole: actorRole,
    receivedAt: now,
    receivedDate: recvDate,
    receiverNote: receiverNote.trim() || existing.receiverNote || '',
    updatedAt: now,
  };

  localUpsertShopSubdoc(shopId, 'locationTransfers', updated);

  const notif: AppNotification = {
    id: makeLocalId('notif'),
    shopId,
    type: 'transfer',
    title:
      nextStatus === 'received'
        ? `Transfer Received: ${existing.transferNumber}`
        : `Partial Transfer Received: ${existing.transferNumber}`,
    message: `${safeToLog} received ${totalReceivedQty}/${existing.totalSentQty} units from ${safeFromLog} (by ${actorName}).`,
    severity: nextStatus === 'received' ? 'info' : 'warning',
    read: false,
    createdAt: now,
  };
  localUpsertShopSubdoc(shopId, 'notifications', notif);

  localLogShopActivity(
    shopId,
    nextStatus === 'received' ? 'TRANSFER_RECEIVED' : 'TRANSFER_PARTIAL_RECEIVED',
    'Inventory',
    actorName,
    actorRole,
    `${existing.transferNumber} received at ${safeToLog} (${totalReceivedQty}/${existing.totalSentQty})`,
    transferId
  );

  return updated;
}

export function localCancelLocationTransferTransaction(
  shopId: string,
  transferId: string,
  actorName: string,
  actorRole: string,
  reason = ''
): LocationTransfer {
  assertShopWriteAllowed(shopId);
  const transfers = localListShopSubcollection<LocationTransfer>(shopId, 'locationTransfers');
  const existing = transfers.find((t) => t.id === transferId);
  if (!existing) throw new Error('Transfer record not found.');
  if (existing.status !== 'in_transit') {
    throw new Error('Only unreceived in-transit transfers can be cancelled.');
  }

  const now = new Date().toISOString();
  const cancelDate = todayISO();
  const shop = localGetShopById(shopId);
  const ownLocations = shop?.warehouses?.length ? shop.warehouses : ['Main Store'];
  const safeFromLog = maskLocationForNonTransferViews(existing.fromLocation, ownLocations);
  const safeToLog = maskLocationForNonTransferViews(existing.toLocation, ownLocations);
  const products = localListShopSubcollection<Product>(shopId, 'products');

  existing.items.forEach((item) => {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) return;
    const stockState = adjustLocationStockMap(prod, existing.fromLocation, item.sentBaseQty);
    localUpsertShopSubdoc(shopId, 'products', {
      ...prod,
      currentStock: stockState.currentStock,
      locationStocks: stockState.locationStocks,
      updatedAt: now,
    });

    const invLog: InventoryLog = {
      id: makeLocalId('inv'),
      shopId,
      type: 'transfer_inbound',
      productId: prod.id,
      productName: prod.nameEn,
      qty: item.sentQty,
      unit: item.unit,
      baseQty: item.sentBaseQty,
      warehouseFrom: safeToLog,
      warehouseTo: safeFromLog,
      note: `Transfer Cancelled (${existing.transferNumber}) · Returned to ${safeFromLog}${reason ? ` · ${reason}` : ''}`,
      actorName,
      date: cancelDate,
      createdAt: now,
    };
    localUpsertShopSubdoc(shopId, 'inventoryLogs', invLog);
  });

  const updated: LocationTransfer = {
    ...existing,
    status: 'cancelled',
    cancelledBy: actorName,
    cancelledAt: now,
    receiverNote: reason || existing.receiverNote,
    updatedAt: now,
  };
  localUpsertShopSubdoc(shopId, 'locationTransfers', updated);

  localLogShopActivity(
    shopId,
    'TRANSFER_CANCELLED',
    'Inventory',
    actorName,
    actorRole,
    `Cancelled ${existing.transferNumber}; stock returned to ${safeFromLog}`,
    transferId
  );

  return updated;
}

export async function localSeedIsolatedDemoShopData(
  shopId: string,
  shopCode: string,
  shopName: string,
  ownerUid: string,
  demoHours = 24
): Promise<{ shop: Shop; demoPassword: string }> {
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
    ownerUid: ownerUid || 'local-demo',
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
    invoiceCounter: 1,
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
    totalSalesAmount: 295.16,
    totalOrdersCount: 1,
    lowStockThresholdDefault: 10,
    smsAutoSchedule: true,
    createdAt: isoNow,
    updatedAt: isoNow,
  };

  const existingShops = readJson<Shop[]>(KEYS.SHOPS, []);
  const filtered = existingShops.filter((s) => s.id !== shopId);
  localSaveShops([shop, ...filtered]);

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
  writeJson(KEYS.sub(shopId, 'suppliers'), suppliers);

  const products: Product[] = buildTemplateCatalogProducts(
    'mudi_dokan',
    shopId,
    shopCode,
    isoNow,
    ['pos', 'inventory', 'purchases', 'barcodes'],
    'Developer (Developer)',
    'Main Store'
  );
  writeJson(KEYS.sub(shopId, 'products'), products);
  localStorage.setItem(`dokanos_synced_pdf_v2_${shopId}`, '1');
  localStorage.setItem(`dokanos_catalog_clean_v5_${shopId}`, '1');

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
  writeJson(KEYS.sub(shopId, 'customers'), customers);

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
          productId: 'cat_mudi_dokan_md-101',
          productNameEn: 'Miniket Rice Premium (50 Kg)',
          productNameBn: 'মিনিকেট চাল প্রিমিয়াম (৫০ কেজি)',
          qty: 2,
          unit: 'KG',
          baseQty: 2,
          unitPrice: 75,
          purchaseCostTotal: 136,
          lineTotal: 150,
        },
        {
          productId: 'cat_mudi_dokan_md-134',
          productNameEn: 'Radhuni Coriander Powder 200g',
          productNameBn: 'রাঁধুনী ধনিয়া গুঁড়া ২০০ গ্রাম',
          qty: 1,
          unit: 'Packet',
          baseQty: 1,
          unitPrice: 88,
          purchaseCostTotal: 74,
          lineTotal: 88,
        },
      ],
      subtotal: 238,
      discount: 0,
      vatPercent: 0,
      vatAmount: 0,
      deliveryCharge: 0,
      totalAmount: 238,
      paidAmount: 238,
      previousDue: 0,
      currentDue: 0,
      paymentMethod: 'Cash',
      paymentStatus: 'paid',
      cogsTotal: 210,
      grossProfit: 28,
      date: today,
      cashierName: 'Demo Store Manager',
      isReturn: false,
      createdAt: isoNow,
    },
  ];
  writeJson(KEYS.sub(shopId, 'sales'), sales);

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
          productId: 'cat_mudi_dokan_md-101',
          productName: 'Miniket Rice Premium (50 Kg)',
          qty: 50,
          unit: 'KG',
          baseQty: 50,
          unitPrice: 68,
          total: 3400,
        },
      ],
      subtotal: 3400,
      discount: 0,
      charges: 0,
      totalAmount: 3400,
      paidAmount: 3400,
      dueAmount: 0,
      paymentMethod: 'Bank',
      status: 'received',
      date: yesterday,
      note: 'Opening stock received at Main Store',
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
          productId: 'cat_mudi_dokan_md-102',
          productName: 'Soybean Oil 1L',
          qty: 24,
          orderedQty: 24,
          receivedQty: 24,
          unit: 'PCS',
          baseQty: 24,
          unitPrice: 158,
          total: 3792,
        },
      ],
      subtotal: 3792,
      discount: 0,
      charges: 0,
      totalAmount: 3792,
      paidAmount: 3792,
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
          productId: 'cat_mudi_dokan_md-101',
          productName: 'Miniket Rice Premium (50 Kg)',
          qty: 100,
          orderedQty: 100,
          receivedQty: 100,
          unit: 'KG',
          baseQty: 100,
          unitPrice: 68,
          total: 6800,
        },
      ],
      subtotal: 6800,
      discount: 0,
      charges: 0,
      totalAmount: 6800,
      paidAmount: 5000,
      dueAmount: 1800,
      paymentMethod: 'Bank',
      status: 'received',
      supplierServiceRating: 4,
      date: today,
      note: 'Godown B restock batch received',
      createdAt: isoNow,
    },
  ];
  writeJson(KEYS.sub(shopId, 'purchases'), purchases);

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
  writeJson(KEYS.sub(shopId, 'expenses'), expenses);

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
  writeJson(KEYS.sub(shopId, 'employees'), employees);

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
  writeJson(KEYS.sub(shopId, 'hrRecords'), hrRecords);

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
  writeJson(KEYS.sub(shopId, 'payments'), payments);

  const inventoryLogs: InventoryLog[] = [
    {
      id: 'inv_1',
      shopId,
      type: 'stock_in',
      productId: 'cat_mudi_dokan_md-101',
      productName: 'Miniket Rice Premium (50 Kg)',
      qty: 50,
      unit: 'KG',
      baseQty: 50,
      warehouseTo: 'Main Store',
      note: 'GRN Opening batch',
      actorName: 'Demo Store Manager',
      date: yesterday,
      createdAt: isoNow,
    },
  ];
  writeJson(KEYS.sub(shopId, 'inventoryLogs'), inventoryLogs);

  const notifications: AppNotification[] = [
    {
      id: 'notif_1',
      shopId,
      type: 'low_stock',
      title: 'Low Stock Alert: Ispahani Mirzapore Tea 400g',
      message: 'Remaining stock is below minimum limit in Main Store.',
      severity: 'warning',
      read: false,
      createdAt: isoNow,
    },
  ];
  writeJson(KEYS.sub(shopId, 'notifications'), notifications);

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
  writeJson(KEYS.sub(shopId, 'smsLogs'), smsLogs);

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
  writeJson(KEYS.sub(shopId, 'staff'), [staffMember]);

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
  writeJson(KEYS.sub(shopId, 'activityLogs'), [activity]);

  return { shop, demoPassword };
}

export function localListPlatformUsersForAuth(): PlatformAdminUser[] {
  const list = readJson<PlatformAdminUser[]>(KEYS.PLATFORM_USERS, []);
  return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function localListPlatformUsers(): PlatformAdminUser[] {
  assertDeveloperPortalAllowed();
  return localListPlatformUsersForAuth();
}

export function localUpsertPlatformUser(user: PlatformAdminUser): PlatformAdminUser {
  assertDeveloperPortalAllowed();
  const list = localListPlatformUsersForAuth();
  const idx = list.findIndex((u) => u.id === user.id);
  const existing = idx >= 0 ? list[idx] : undefined;
  const finalUser: PlatformAdminUser =
    !user.passwordHash && existing?.passwordHash
      ? { ...user, passwordHash: existing.passwordHash }
      : user;
  const next = idx >= 0 ? list.map((u, i) => (i === idx ? finalUser : u)) : [finalUser, ...list];
  writeJson(KEYS.PLATFORM_USERS, next);
  return finalUser;
}

export function localDeletePlatformUser(userId: string): void {
  assertDeveloperPortalAllowed();
  const list = localListPlatformUsersForAuth();
  writeJson(
    KEYS.PLATFORM_USERS,
    list.filter((u) => u.id !== userId)
  );
}

export function localListPlatformNotifications(): PlatformAuditNotification[] {
  assertDeveloperPortalAllowed();
  const list = readJson<PlatformAuditNotification[]>(KEYS.PLATFORM_NOTIFICATIONS, []);
  return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function localRecordPlatformAuditNotification(
  entry: Omit<PlatformAuditNotification, 'id' | 'createdAt' | 'read'>
): PlatformAuditNotification {
  const session = readActiveAuthSession();
  if (session?.portal === 'shop' && entry.shopId && entry.shopId !== session.shopId) {
    assertShopWriteAllowed(entry.shopId);
  }
  const record: PlatformAuditNotification = {
    ...entry,
    id: makeLocalId('pnotif'),
    read: false,
    createdAt: new Date().toISOString(),
  };
  const existing = readJson<PlatformAuditNotification[]>(KEYS.PLATFORM_NOTIFICATIONS, []);
  writeJson(KEYS.PLATFORM_NOTIFICATIONS, [record, ...existing].slice(0, 300));
  return record;
}

export function localMarkPlatformNotificationRead(notifId: string): void {
  assertDeveloperPortalAllowed();
  const existing = localListPlatformNotifications();
  writeJson(
    KEYS.PLATFORM_NOTIFICATIONS,
    existing.map((n) => (n.id === notifId ? { ...n, read: true } : n))
  );
}

export function localMarkAllPlatformNotificationsRead(): void {
  assertDeveloperPortalAllowed();
  const existing = localListPlatformNotifications();
  writeJson(
    KEYS.PLATFORM_NOTIFICATIONS,
    existing.map((n) => ({ ...n, read: true }))
  );
}

