import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isFirestorePermissionError, OperationType } from './firebase';
import { hashPasswordOnServer } from './api';
import {
  ensureAllSellAndModuleAccess,
  shouldCashPurchaseAffectStock,
} from './cashPurchaseWorkflow';
import { todayISO } from './i18n';
import { encryptInvoiceQrPayload } from './invoiceCrypto';
import {
  adjustLocationStockMap,
  deductStockAcrossLocations,
  getStockAtLocation,
} from './locationStock';
import {
  localCancelLocationTransferTransaction,
  localCompletePendingPutawayTransaction,
  localConvertPrnToPoTransaction,
  localCreateLocationTransferTransaction,
  localCreateShopAccount,
  localCreateSubscriptionRecord,
  localDeletePlatformUser,
  localDeleteShopAccount,
  localDeleteShopSubdoc,
  localExecuteGrnFromSourceTransaction,
  localExecutePosSaleTransaction,
  localExecutePurchaseTransaction,
  localGetPlatformConfig,
  localGetShopById,
  localListAllShops,
  localListPlatformNotifications,
  localListPlatformUsers,
  localListShopSubcollection,
  localListSubscriptions,
  localLoadFullShopSnapshot,
  localMarkAllPlatformNotificationsRead,
  localMarkPlatformNotificationRead,
  localReceiveLocationTransferTransaction,
  localRecordPlatformAuditNotification,
  localSavePlatformConfig,
  localUpdatePurchaseDocStatusTransaction,
  localUpdateShopFields,
  localUpsertPlatformUser,
  localUpsertShopSubdoc,
} from './localStore';
import {
  ALL_SHOP_MODULE_KEYS,
  DEFAULT_PRODUCT_PERMISSIONS,
} from './shopModules';
import { buildTemplateCatalogProducts, inferShopCatalogKey } from './shopCatalogTemplates';
import {
  assertDeveloperPortalAllowed,
  assertShopReadAllowed,
  assertShopRecordMatchesTenant,
  assertShopWriteAllowed,
  canSessionAccessShop,
  maskLocationForNonTransferViews,
  readActiveAuthSession,
  sanitizeShopPatchForSession,
  TenantIsolationError,
} from './tenantSecurity';
import {
  ActivityLog,
  AppNotification,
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

let firebaseSyncEnabled = false;

export function setFirebaseSyncEnabled(enabled: boolean): void {
  firebaseSyncEnabled = enabled;
}

export function shouldUseFirestore(): boolean {
  return firebaseSyncEnabled && Boolean(auth.currentUser && auth.currentUser.emailVerified);
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function getPlatformConfig(): Promise<PlatformConfig | null> {
  assertDeveloperPortalAllowed();
  if (!shouldUseFirestore()) {
    return localGetPlatformConfig();
  }
  const path = 'platformConfig/developer_settings';
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'developer_settings'));
    return snap.exists() ? (snap.data() as PlatformConfig) : null;
  } catch (err) {
    if (isFirestorePermissionError(err)) return localGetPlatformConfig();
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function savePlatformConfig(config: Omit<PlatformConfig, 'id'>): Promise<void> {
  assertDeveloperPortalAllowed();
  if (!shouldUseFirestore()) {
    localSavePlatformConfig(config);
    return;
  }
  const path = 'platformConfig/developer_settings';
  try {
    const payload = stripUndefined({ ...config, updatedAt: new Date().toISOString() });
    await setDoc(doc(db, 'platformConfig', 'developer_settings'), payload, { merge: true });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      localSavePlatformConfig(config);
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listAllShopsForDeveloper(): Promise<Shop[]> {
  assertDeveloperPortalAllowed();
  const session = readActiveAuthSession();
  if (!shouldUseFirestore()) {
    return localListAllShops();
  }
  const path = 'shops';
  try {
    const q = query(collection(db, 'shops'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => ({ ...(d.data() as Shop), id: d.id }));
    return session ? all.filter((s) => canSessionAccessShop(session, s.id)) : all;
  } catch (err) {
    if (isFirestorePermissionError(err)) return localListAllShops();
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listMyOwnedShops(uid: string): Promise<Shop[]> {
  if (!shouldUseFirestore()) {
    const session = readActiveAuthSession();
    if (session?.portal === 'shop' && session.shopId) {
      const own = localGetShopById(session.shopId);
      return own ? [own] : [];
    }
    return localListAllShops()
      .filter((s) => s.ownerUid === uid && (!session || canSessionAccessShop(session, s.id)));
  }
  const path = 'shops';
  try {
    const q = query(collection(db, 'shops'), where('ownerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Shop), id: d.id }));
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      const session = readActiveAuthSession();
      if (session?.portal === 'shop' && session.shopId) {
        const own = localGetShopById(session.shopId);
        return own ? [own] : [];
      }
      return localListAllShops().filter((s) => s.ownerUid === uid);
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getShopById(shopId: string): Promise<Shop | null> {
  assertShopReadAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localGetShopById(shopId);
  }
  const path = `shops/${shopId}`;
  try {
    const snap = await getDoc(doc(db, 'shops', shopId));
    return snap.exists() ? ({ ...(snap.data() as Shop), id: snap.id }) : null;
  } catch (err) {
    if (isFirestorePermissionError(err)) return localGetShopById(shopId);
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createShopAccount(
  input: {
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
  }
): Promise<Shop> {
  assertDeveloperPortalAllowed();
  if (!shouldUseFirestore()) {
    return localCreateShopAccount(input);
  }
  const shopId = makeId(input.isDemo ? 'demo' : 'shop');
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
    ownerUid: input.ownerUid,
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

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', shopId), stripUndefined(shop));
    if (!input.isDemo) {
      const subId = makeId('sub');
      const sub: SubscriptionRecord = {
        id: subId,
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
      };
      batch.set(doc(db, 'subscriptions', subId), stripUndefined(sub));
    }
    await batch.commit();

    const catalogProducts = buildTemplateCatalogProducts(
      resolvedBusinessType,
      shopId,
      shopCode,
      now,
      undefined,
      undefined,
      shop.warehouses[0] || 'Main Store'
    );
    const CHUNK_SIZE = 400;
    for (let i = 0; i < catalogProducts.length; i += CHUNK_SIZE) {
      const productBatch = writeBatch(db);
      for (const product of catalogProducts.slice(i, i + CHUNK_SIZE)) {
        productBatch.set(doc(db, 'shops', shopId, 'products', product.id), stripUndefined(product));
      }
      await productBatch.commit();
    }

    return shop;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localCreateShopAccount(input);
    }
    handleFirestoreError(err, OperationType.CREATE, `shops/${shopId}`);
  }
}

export async function updateShopFields(shopId: string, patch: Partial<Shop>): Promise<void> {
  assertShopWriteAllowed(shopId);
  const safePatch = sanitizeShopPatchForSession(patch);
  if (!shouldUseFirestore()) {
    localUpdateShopFields(shopId, safePatch);
    return;
  }
  const path = `shops/${shopId}`;
  try {
    await updateDoc(
      doc(db, 'shops', shopId),
      stripUndefined({
        ...safePatch,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      localUpdateShopFields(shopId, safePatch);
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteShopAccount(shopId: string): Promise<void> {
  assertDeveloperPortalAllowed();
  if (!shouldUseFirestore()) {
    localDeleteShopAccount(shopId);
    return;
  }
  const path = `shops/${shopId}`;
  try {
    const subcollections = [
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
    for (const sub of subcollections) {
      const snap = await getDocs(query(collection(db, 'shops', shopId, sub), limit(500)));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'shops', shopId));
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      localDeleteShopAccount(shopId);
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listSubscriptions(): Promise<SubscriptionRecord[]> {
  assertDeveloperPortalAllowed();
  const session = readActiveAuthSession();
  if (!shouldUseFirestore()) {
    return localListSubscriptions();
  }
  const path = 'subscriptions';
  try {
    const q = query(collection(db, 'subscriptions'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => ({ ...(d.data() as SubscriptionRecord), id: d.id }));
    return session ? all.filter((sub) => canSessionAccessShop(session, sub.shopId)) : all;
  } catch (err) {
    if (isFirestorePermissionError(err)) return localListSubscriptions();
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSubscriptionRecord(sub: Omit<SubscriptionRecord, 'id'>): Promise<SubscriptionRecord> {
  assertDeveloperPortalAllowed();
  if (!shouldUseFirestore()) {
    return localCreateSubscriptionRecord(sub);
  }
  const id = makeId('sub');
  const record: SubscriptionRecord = stripUndefined({ ...sub, id });
  try {
    await setDoc(doc(db, 'subscriptions', id), record);
    return record;
  } catch (err) {
    if (isFirestorePermissionError(err)) return localCreateSubscriptionRecord(sub);
    handleFirestoreError(err, OperationType.CREATE, `subscriptions/${id}`);
  }
}

export async function listShopSubcollection<T extends { id: string; shopId?: string }>(
  shopId: string,
  subcollection: string,
  maxDocs = 250
): Promise<T[]> {
  assertShopReadAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localListShopSubcollection<T>(shopId, subcollection).slice(0, maxDocs);
  }
  const path = `shops/${shopId}/${subcollection}`;
  try {
    const q = query(collection(db, 'shops', shopId, subcollection), where('shopId', '==', shopId), limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localListShopSubcollection<T>(shopId, subcollection).slice(0, maxDocs);
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertShopSubdoc<T extends { id: string; shopId: string }>(
  shopId: string,
  subcollection: string,
  record: T
): Promise<T> {
  assertShopWriteAllowed(shopId);
  const scopedRecord = assertShopRecordMatchesTenant(shopId, record);
  if (!shouldUseFirestore()) {
    return localUpsertShopSubdoc(shopId, subcollection, stripUndefined(scopedRecord));
  }
  const path = `shops/${shopId}/${subcollection}/${scopedRecord.id}`;
  const cleanRecord = stripUndefined(scopedRecord);
  try {
    await setDoc(doc(db, 'shops', shopId, subcollection, scopedRecord.id), cleanRecord, { merge: true });
    return cleanRecord;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localUpsertShopSubdoc(shopId, subcollection, cleanRecord);
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteShopSubdoc(shopId: string, subcollection: string, docId: string): Promise<void> {
  assertShopWriteAllowed(shopId);
  if (!shouldUseFirestore()) {
    localDeleteShopSubdoc(shopId, subcollection, docId);
    return;
  }
  const path = `shops/${shopId}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'shops', shopId, subcollection, docId));
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      localDeleteShopSubdoc(shopId, subcollection, docId);
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function logShopActivity(
  shopId: string,
  action: string,
  module: string,
  actorName: string,
  actorRole: string,
  details: string,
  targetId?: string
): Promise<void> {
  const id = makeId('act');
  const entry: ActivityLog = {
    id,
    shopId,
    action,
    module,
    actorName,
    actorRole,
    ...(targetId ? { targetId } : {}),
    details,
    timestamp: new Date().toISOString(),
  };
  await upsertShopSubdoc(shopId, 'activityLogs', entry);
}

/**
 * Atomic POS Sale checkout:
 * - Increments shop.invoiceCounter transactionally to guarantee per-shop unique invoice numbers.
 * - Deducts stock in base units for each sold item.
 * - Updates customer totals & due balances.
 * - Creates PaymentRecord if paidAmount > 0.
 * - Generates low-stock notification when a product crosses below minStock.
 */
export async function executePosSaleTransaction(
  shopId: string,
  salePayload: Omit<Sale, 'id' | 'invoiceNumber'>,
  actorName: string,
  actorRole: string
): Promise<Sale> {
  assertShopWriteAllowed(shopId);
  salePayload = assertShopRecordMatchesTenant(shopId, salePayload);
  if (!shouldUseFirestore()) {
    return localExecutePosSaleTransaction(shopId, salePayload, actorName, actorRole);
  }
  const saleId = makeId('sale');
  const shopRef = doc(db, 'shops', shopId);
  const path = `shops/${shopId}/sales/${saleId}`;

  try {
    let customerPriorCount = 0;
    const isRegisteredCustomer = Boolean(salePayload.customerId && salePayload.customerId !== 'walkin');
    if (isRegisteredCustomer) {
      const priorSnap = await getDocs(
        query(collection(db, 'shops', shopId, 'sales'), where('customerId', '==', salePayload.customerId), limit(500))
      );
      customerPriorCount = priorSnap.docs.reduce((max, d) => {
        const s = d.data() as Sale;
        if (typeof s.customerInvoiceSeq === 'number') return Math.max(max, s.customerInvoiceSeq);
        const m = (s.invoiceNumber || '').match(/(\d+)$/);
        return m ? Math.max(max, Number(m[1])) : max;
      }, priorSnap.size);
    }

    const createdSale = await runTransaction(db, async (tx) => {
      const shopSnap = await tx.get(shopRef);
      if (!shopSnap.exists()) throw new Error('Shop not found');
      const shopData = shopSnap.data() as Shop;

      let invoiceNumber = '';
      let customerInvoiceSeq: number | undefined;
      let nextShopCounter = shopData.invoiceCounter || 0;

      if (isRegisteredCustomer) {
        customerInvoiceSeq = customerPriorCount + 1;
        const custPrefix = (salePayload.customerCode || 'CUST')
          .replace(/[^A-Za-z0-9-]/g, '')
          .toUpperCase();
        invoiceNumber = `${custPrefix}-INV-${String(customerInvoiceSeq).padStart(4, '0')}`;
      } else {
        nextShopCounter = (shopData.invoiceCounter || 0) + 1;
        const padded = String(nextShopCounter).padStart(4, '0');
        invoiceNumber = `${shopData.invoicePrefix || `${shopData.shopCode}-INV-`}${padded}`;
      }

      const encryptedCode = encryptInvoiceQrPayload({
        s: shopData.shopCode,
        i: invoiceNumber,
        d: salePayload.date,
        t: salePayload.totalAmount,
        c: salePayload.customerId,
      });

      // Read all referenced products & optional customer before writes
      const productSnaps = await Promise.all(
        salePayload.items.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );

      let customerSnap = null;
      if (isRegisteredCustomer) {
        customerSnap = await tx.get(doc(db, 'shops', shopId, 'customers', salePayload.customerId));
      }

      // Now perform writes
      const sale: Sale = stripUndefined({
        ...salePayload,
        id: saleId,
        invoiceNumber,
        ...(customerInvoiceSeq !== undefined ? { customerInvoiceSeq } : {}),
        encryptedCode,
      });
      tx.set(doc(db, 'shops', shopId, 'sales', saleId), sale);

      tx.update(shopRef, {
        invoiceCounter: nextShopCounter,
        totalSalesAmount: Number(((shopData.totalSalesAmount || 0) + salePayload.totalAmount).toFixed(2)),
        totalOrdersCount: (shopData.totalOrdersCount || 0) + 1,
        updatedAt: new Date().toISOString(),
      });

      salePayload.items.forEach((item, idx) => {
        const pSnap = productSnaps[idx];
        if (!pSnap.exists()) return;
        const prod = pSnap.data() as Product;
        const stockState = salePayload.isReturn
          ? adjustLocationStockMap(prod, prod.warehouse || 'Main Store', item.baseQty)
          : deductStockAcrossLocations(prod, item.baseQty, prod.warehouse || 'Main Store');
        const nextStock = stockState.currentStock;
        tx.update(pSnap.ref, {
          currentStock: nextStock,
          locationStocks: stockState.locationStocks,
          returnedQty: salePayload.isReturn ? (prod.returnedQty || 0) + item.baseQty : prod.returnedQty || 0,
          updatedAt: new Date().toISOString(),
        });

        const logId = makeId('inv');
        const invLog: InventoryLog = stripUndefined({
          id: logId,
          shopId,
          type: salePayload.isReturn ? 'returned' : 'stock_out',
          productId: prod.id,
          productName: prod.nameEn,
          qty: item.qty,
          unit: item.unit,
          baseQty: item.baseQty,
          warehouseFrom: prod.warehouse,
          note: `Invoice ${invoiceNumber}`,
          actorName,
          date: salePayload.date,
          createdAt: new Date().toISOString(),
        });
        tx.set(doc(db, 'shops', shopId, 'inventoryLogs', logId), invLog);

        if (nextStock <= prod.minStock && !salePayload.isReturn) {
          const notifId = makeId('notif');
          const notif: AppNotification = {
            id: notifId,
            shopId,
            type: 'low_stock',
            title: `Low Stock: ${prod.nameEn}`,
            message: `Stock dropped to ${nextStock} ${prod.baseUnit} (min: ${prod.minStock} ${prod.baseUnit}).`,
            severity: nextStock <= 0 ? 'critical' : 'warning',
            read: false,
            createdAt: new Date().toISOString(),
          };
          tx.set(doc(db, 'shops', shopId, 'notifications', notifId), notif);
        }
      });

      if (customerSnap && customerSnap.exists()) {
        const cust = customerSnap.data() as Customer;
        tx.update(customerSnap.ref, {
          totalPurchase: Number((cust.totalPurchase + salePayload.totalAmount).toFixed(2)),
          totalPaid: Number((cust.totalPaid + salePayload.paidAmount).toFixed(2)),
          previousDue: cust.currentDue,
          currentDue: salePayload.currentDue,
        });
      }

      if (salePayload.paidAmount > 0) {
        const payId = makeId('pay');
        const pay: PaymentRecord = stripUndefined({
          id: payId,
          shopId,
          ledgerType: 'customer_collection',
          partyId: salePayload.customerId,
          partyName: salePayload.customerName,
          amount: salePayload.paidAmount,
          method: salePayload.paymentMethod,
          reference: invoiceNumber,
          note: 'POS invoice payment',
          date: salePayload.date,
          createdAt: new Date().toISOString(),
        });
        tx.set(doc(db, 'shops', shopId, 'payments', payId), pay);
      }

      const actId = makeId('act');
      const act: ActivityLog = {
        id: actId,
        shopId,
        action: salePayload.isReturn ? 'SALE_RETURN' : 'SALE_CREATED',
        module: 'POS',
        actorName,
        actorRole,
        targetId: saleId,
        details: `${invoiceNumber} · Total ৳${salePayload.totalAmount} · Paid ৳${salePayload.paidAmount}`,
        timestamp: new Date().toISOString(),
      };
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), act);

      return sale;
    });

    return createdSale;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localExecutePosSaleTransaction(shopId, salePayload, actorName, actorRole);
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

function mapPurchaseLogType(type: Purchase['type']): InventoryLog['type'] {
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

export async function executePurchaseTransaction(
  shopId: string,
  purchasePayload: Omit<Purchase, 'id'>,
  actorName: string,
  actorRole: string
): Promise<Purchase> {
  assertShopWriteAllowed(shopId);
  purchasePayload = assertShopRecordMatchesTenant(shopId, purchasePayload);
  if (!shouldUseFirestore()) {
    return localExecutePurchaseTransaction(shopId, purchasePayload, actorName, actorRole);
  }
  const purchaseId = makeId('pur');
  const path = `shops/${shopId}/purchases/${purchaseId}`;

  const t = purchasePayload.type;
  const isCashReceived = shouldCashPurchaseAffectStock(t, purchasePayload.status);
  const normalizedItems = purchasePayload.items.map((item) =>
    t === 'PO' || t === 'PR' || t === 'PR_CASH'
      ? {
          ...item,
          orderedQty: item.orderedQty ?? item.qty,
          receivedQty: isCashReceived ? item.receivedQty ?? item.qty : item.receivedQty ?? 0,
          rejectedQty: item.rejectedQty ?? 0,
        }
      : item
  );
  const isPending =
    !isCashReceived &&
    (t === 'PO' ||
      t === 'PR' ||
      t === 'PR_CASH' ||
      t === 'PENDING_PUTAWAY' ||
      purchasePayload.status === 'pending_putaway' ||
      purchasePayload.status === 'requisition' ||
      purchasePayload.status === 'approved' ||
      purchasePayload.status === 'ordered' ||
      purchasePayload.status === 'partially_received' ||
      purchasePayload.status === 'converted_to_po' ||
      purchasePayload.status === 'cancelled');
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

  try {
    return await runTransaction(db, async (tx) => {
      const productSnaps = await Promise.all(
        normalizedItems.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );
      const supplierRef = purchasePayload.supplierId
        ? doc(db, 'shops', shopId, 'suppliers', purchasePayload.supplierId)
        : null;
      const supplierSnap = supplierRef ? await tx.get(supplierRef) : null;

      const purchase: Purchase = stripUndefined({
        ...purchasePayload,
        items: normalizedItems,
        id: purchaseId,
      });
      tx.set(doc(db, 'shops', shopId, 'purchases', purchaseId), purchase);

      normalizedItems.forEach((item, idx) => {
        const pSnap = productSnaps[idx];
        if (!pSnap.exists()) return;
        const prod = pSnap.data() as Product;

        if (affectsStock) {
          const targetLoc =
            t === 'TRANSFER_INBOUND' || t === 'GRN' || t === 'PURCHASE' || isCashReceived
              ? purchasePayload.warehouseTo || prod.warehouse || 'Main Store'
              : purchasePayload.warehouseFrom || prod.warehouse || 'Main Store';
          const stockState = isOutbound
            ? deductStockAcrossLocations(prod, item.baseQty, targetLoc)
            : adjustLocationStockMap(prod, targetLoc, item.baseQty);
          const nextStock = stockState.currentStock;
          const nextWarehouse =
            t === 'TRANSFER_INBOUND' || t === 'GRN' || t === 'PURCHASE' || isCashReceived
              ? purchasePayload.warehouseTo || prod.warehouse
              : prod.warehouse;

          const updatePayload: Partial<Product> = {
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
            updatedAt: new Date().toISOString(),
          };
          if (isCashReceived) {
            updatePayload.allowedModules = ensureAllSellAndModuleAccess(prod.allowedModules);
            if (item.expiryDate) {
              updatePayload.expiryDate = item.expiryDate;
            }
          }
          tx.update(pSnap.ref, stripUndefined(updatePayload));
        }

        const invId = makeId('inv');
        const invLog: InventoryLog = stripUndefined({
          id: invId,
          shopId,
          type: mapPurchaseLogType(t),
          productId: prod.id,
          productName: prod.nameEn,
          qty: item.qty,
          unit: item.unit,
          baseQty: item.baseQty,
          warehouseFrom: purchasePayload.warehouseFrom || (isOutbound ? prod.warehouse : undefined),
          warehouseTo: purchasePayload.warehouseTo || (isInbound ? prod.warehouse : undefined),
          note: `${t} ${purchasePayload.referenceNo}${purchasePayload.note ? ` · ${purchasePayload.note}` : ''}`,
          actorName,
          date: purchasePayload.date,
          createdAt: new Date().toISOString(),
        });
        tx.set(doc(db, 'shops', shopId, 'inventoryLogs', invId), invLog);
      });

      const isSupplierDoc =
        Boolean(purchasePayload.supplierId) &&
        (t === 'PURCHASE' || t === 'GRN' || t === 'RETURN' || t === 'RETURN_OUTWARD');
      if (isSupplierDoc && supplierRef && supplierSnap && supplierSnap.exists()) {
        const sup = supplierSnap.data() as Supplier;
        const mult = t === 'RETURN' || t === 'RETURN_OUTWARD' ? -1 : 1;
        tx.update(supplierRef, {
          totalPurchase: Number((sup.totalPurchase + mult * purchasePayload.totalAmount).toFixed(2)),
          totalPaid: Number((sup.totalPaid + mult * purchasePayload.paidAmount).toFixed(2)),
          currentDue: Number((sup.currentDue + mult * purchasePayload.dueAmount).toFixed(2)),
        });
      }

      if (
        purchasePayload.paidAmount > 0 &&
        !purchasePayload.cashPrepaid &&
        (t === 'PURCHASE' || t === 'GRN' || t === 'PR_CASH')
      ) {
        const payId = makeId('pay');
        const pay: PaymentRecord = stripUndefined({
          id: payId,
          shopId,
          ledgerType: purchasePayload.supplierId ? 'supplier_payment' : 'cash_out',
          partyId: purchasePayload.supplierId || undefined,
          partyName: purchasePayload.supplierName || 'Cash Purchase',
          amount: purchasePayload.paidAmount,
          method: t === 'PR_CASH' ? 'Cash' : purchasePayload.paymentMethod,
          reference: purchasePayload.referenceNo,
          note: `${t} payment`,
          date: purchasePayload.date,
          createdAt: new Date().toISOString(),
        });
        tx.set(doc(db, 'shops', shopId, 'payments', payId), pay);
      }

      const actId = makeId('act');
      const act: ActivityLog = {
        id: actId,
        shopId,
        action: `WORKFLOW_${t}`,
        module: 'Purchases',
        actorName,
        actorRole,
        targetId: purchaseId,
        details: `${purchasePayload.referenceNo} · ${purchasePayload.supplierName} · ৳${purchasePayload.totalAmount}`,
        timestamp: new Date().toISOString(),
      };
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), act);

      return purchase;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localExecutePurchaseTransaction(shopId, purchasePayload, actorName, actorRole);
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function convertPrnToPoTransaction(
  shopId: string,
  prnId: string,
  poPayload: Omit<Purchase, 'id'>,
  actorName: string,
  actorRole: string
): Promise<Purchase> {
  assertShopWriteAllowed(shopId);
  poPayload = assertShopRecordMatchesTenant(shopId, poPayload);
  if (!shouldUseFirestore()) {
    return localConvertPrnToPoTransaction(shopId, prnId, poPayload, actorName, actorRole);
  }
  const prnRef = doc(db, 'shops', shopId, 'purchases', prnId);
  const poId = makeId('pur');
  const poRef = doc(db, 'shops', shopId, 'purchases', poId);

  try {
    return await runTransaction(db, async (tx) => {
      const prnSnap = await tx.get(prnRef);
      if (!prnSnap.exists()) throw new Error('PRN document not found');
      const prn = prnSnap.data() as Purchase;
      const now = new Date().toISOString();

      const poItems = poPayload.items.map((item) => ({
        ...item,
        orderedQty: item.orderedQty ?? item.qty,
        receivedQty: 0,
        rejectedQty: 0,
      }));

      const createdPo: Purchase = stripUndefined({
        ...poPayload,
        id: poId,
        type: 'PO',
        status: 'ordered',
        items: poItems,
        sourceDocId: prn.id,
        sourceRefNo: prn.referenceNo,
        sourceType: prn.type,
        linkedPrnRef: prn.referenceNo,
        cashPrepaid: prn.type === 'PR_CASH' || Boolean(prn.cashPrepaid),
      });

      tx.set(poRef, createdPo);
      tx.update(prnRef, {
        status: 'converted_to_po',
        linkedPoRef: createdPo.referenceNo,
        updatedAt: now,
      });

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: 'PRN_CONVERTED_TO_PO',
        module: 'Purchases',
        actorName,
        actorRole,
        targetId: poId,
        details: `Converted PRN ${prn.referenceNo} into PO ${createdPo.referenceNo}`,
        timestamp: now,
      });

      return createdPo;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localConvertPrnToPoTransaction(shopId, prnId, poPayload, actorName, actorRole);
    }
    handleFirestoreError(err, OperationType.CREATE, `shops/${shopId}/purchases/${poId}`);
  }
}

function buildUpdatedSourceFromGrn(source: Purchase, grnDoc: Purchase, now: string): Purchase {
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

  return stripUndefined({
    ...source,
    items: nextItems,
    linkedGrnRefs: nextRefs,
    linkedPoRef: grnDoc.linkedPoRef || source.linkedPoRef,
    status: allDone ? 'received' : 'partially_received',
    updatedAt: now,
  });
}

export async function executeGrnFromSourceTransaction(
  shopId: string,
  sourceDocId: string,
  grnPayload: Omit<Purchase, 'id'>,
  actorName: string,
  actorRole: string
): Promise<Purchase> {
  assertShopWriteAllowed(shopId);
  grnPayload = assertShopRecordMatchesTenant(shopId, grnPayload);
  if (!shouldUseFirestore()) {
    return localExecuteGrnFromSourceTransaction(shopId, sourceDocId, grnPayload, actorName, actorRole);
  }
  const grnId = makeId('pur');
  const sourceRef = doc(db, 'shops', shopId, 'purchases', sourceDocId);
  const grnRef = doc(db, 'shops', shopId, 'purchases', grnId);

  try {
    return await runTransaction(db, async (tx) => {
      const sourceSnap = await tx.get(sourceRef);
      if (!sourceSnap.exists()) throw new Error('Source PO/PRN document not found');
      const source = sourceSnap.data() as Purchase;

      const productSnaps = await Promise.all(
        grnPayload.items.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );
      const supplierRef = grnPayload.supplierId
        ? doc(db, 'shops', shopId, 'suppliers', grnPayload.supplierId)
        : null;
      const supplierSnap = supplierRef ? await tx.get(supplierRef) : null;

      const now = new Date().toISOString();
      const isPutaway = grnPayload.type === 'PENDING_PUTAWAY';
      const cashPrepaid =
        Boolean(source.cashPrepaid) ||
        source.type === 'PR_CASH' ||
        Boolean(grnPayload.cashPrepaid);

      const created: Purchase = stripUndefined({
        ...grnPayload,
        id: grnId,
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
        cashPrepaid,
      });

      tx.set(grnRef, created);

      const targetWh = created.warehouseTo || 'Main Store';
      created.items.forEach((item, idx) => {
        const pSnap = productSnaps[idx];
        if (!pSnap.exists()) return;
        const prod = pSnap.data() as Product;

        if (!isPutaway) {
          const stockState = adjustLocationStockMap(prod, targetWh, item.baseQty);
          tx.update(pSnap.ref, stripUndefined({
            currentStock: stockState.currentStock,
            locationStocks: stockState.locationStocks,
            warehouse: targetWh,
            purchasePrice:
              item.baseQty > 0 && item.unitPrice > 0
                ? Number((item.unitPrice / (item.baseQty / (item.qty || 1))).toFixed(2))
                : prod.purchasePrice,
            expiryDate: item.expiryDate || prod.expiryDate,
            updatedAt: now,
          }));
        }

        const invId = makeId('inv');
        const invLog: InventoryLog = stripUndefined({
          id: invId,
          shopId,
          type: isPutaway ? 'pending_putaway' : 'grn',
          productId: prod.id,
          productName: prod.nameEn,
          qty: item.qty,
          unit: item.unit,
          baseQty: item.baseQty,
          warehouseFrom: created.warehouseFrom || 'Supplier Delivery',
          warehouseTo: targetWh,
          note: `${created.type} ${created.referenceNo} (from ${source.referenceNo})`,
          actorName,
          date: created.date,
          createdAt: now,
        });
        tx.set(doc(db, 'shops', shopId, 'inventoryLogs', invId), invLog);
      });

      if (!isPutaway && supplierRef && supplierSnap && supplierSnap.exists()) {
        const sup = supplierSnap.data() as Supplier;
        tx.update(supplierRef, {
          totalPurchase: Number((sup.totalPurchase + created.totalAmount).toFixed(2)),
          totalPaid: Number((sup.totalPaid + created.paidAmount).toFixed(2)),
          currentDue: Number((sup.currentDue + created.dueAmount).toFixed(2)),
        });
      }

      if (!isPutaway && created.paidAmount > 0 && !cashPrepaid) {
        const payId = makeId('pay');
        const pay: PaymentRecord = stripUndefined({
          id: payId,
          shopId,
          ledgerType: created.supplierId ? 'supplier_payment' : 'cash_out',
          partyId: created.supplierId || undefined,
          partyName: created.supplierName || 'GR Payment',
          amount: created.paidAmount,
          method: created.paymentMethod,
          reference: created.referenceNo,
          note: `GR payment against ${source.referenceNo}`,
          date: created.date,
          createdAt: now,
        });
        tx.set(doc(db, 'shops', shopId, 'payments', payId), pay);
      }

      if (isPutaway) {
        const prevRefs = source.linkedGrnRefs || [];
        tx.update(sourceRef, {
          linkedGrnRefs: prevRefs.includes(created.referenceNo)
            ? prevRefs
            : [...prevRefs, created.referenceNo],
          status: 'pending_putaway',
          updatedAt: now,
        });
      } else {
        const updatedSource = buildUpdatedSourceFromGrn(source, created, now);
        tx.set(sourceRef, updatedSource, { merge: true });
      }

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: isPutaway ? 'STAGED_PUTAWAY_FROM_SOURCE' : 'GRN_RECEIVED_FROM_SOURCE',
        module: 'Purchases',
        actorName,
        actorRole,
        targetId: grnId,
        details: `${created.referenceNo} received from ${source.referenceNo} · ৳${created.totalAmount}`,
        timestamp: now,
      });

      return created;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localExecuteGrnFromSourceTransaction(shopId, sourceDocId, grnPayload, actorName, actorRole);
    }
    handleFirestoreError(err, OperationType.CREATE, `shops/${shopId}/purchases/${grnId}`);
  }
}

export async function updatePurchaseDocStatusTransaction(
  shopId: string,
  docId: string,
  nextStatus: Purchase['status'],
  actorName: string,
  actorRole: string,
  extraNote?: string
): Promise<Purchase> {
  assertShopWriteAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localUpdatePurchaseDocStatusTransaction(shopId, docId, nextStatus, actorName, actorRole, extraNote);
  }
  const docRef = doc(db, 'shops', shopId, 'purchases', docId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) throw new Error('Document not found');
      const existing = snap.data() as Purchase;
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
      const updated: Purchase = stripUndefined({
        ...existing,
        status: nextStatus,
        ...(nextStatus === 'approved' ? { approvedBy: actorName, approvedAt: now } : {}),
        ...(extraNote?.trim()
          ? { note: existing.note ? `${existing.note} · ${extraNote.trim()}` : extraNote.trim() }
          : {}),
        updatedAt: now,
      });
      tx.set(docRef, updated, { merge: true });

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: `DOC_STATUS_${nextStatus.toUpperCase()}`,
        module: 'Purchases',
        actorName,
        actorRole,
        targetId: docId,
        details: `${existing.referenceNo} (${existing.type}) marked ${nextStatus}`,
        timestamp: now,
      });

      return updated;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localUpdatePurchaseDocStatusTransaction(shopId, docId, nextStatus, actorName, actorRole, extraNote);
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${shopId}/purchases/${docId}`);
  }
}

export async function approvePurchaseRequestByDeveloper(
  shopId: string,
  docId: string,
  supplierId: string,
  supplierName: string,
  actorName: string,
  actorRole: string,
  extraNote?: string
): Promise<Purchase> {
  assertShopWriteAllowed(shopId);
  const now = new Date().toISOString();
  const cleanSupplierName = supplierName.trim() || 'Assigned Supplier';
  if (!shouldUseFirestore()) {
    const existing = localUpdatePurchaseDocStatusTransaction(
      shopId,
      docId,
      'approved',
      actorName,
      actorRole,
      extraNote
    );
    const updated: Purchase = {
      ...existing,
      supplierId: supplierId || existing.supplierId,
      supplierName: cleanSupplierName,
      approvedBy: actorName,
      approvedAt: now,
      updatedAt: now,
    };
    localUpsertShopSubdoc(shopId, 'purchases', updated);
    return updated;
  }

  const docRef = doc(db, 'shops', shopId, 'purchases', docId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) throw new Error('Purchase request not found');
      const existing = snap.data() as Purchase;
      const updated: Purchase = stripUndefined({
        ...existing,
        status: 'approved',
        supplierId: supplierId || existing.supplierId || '',
        supplierName: cleanSupplierName,
        approvedBy: actorName,
        approvedAt: now,
        ...(extraNote?.trim()
          ? { note: existing.note ? `${existing.note} · ${extraNote.trim()}` : extraNote.trim() }
          : {}),
        updatedAt: now,
      });
      tx.set(docRef, updated, { merge: true });

      const notifId = makeId('ntf');
      tx.set(doc(db, 'shops', shopId, 'notifications', notifId), {
        id: notifId,
        shopId,
        type: 'purchase',
        title: `PRN Approved: ${existing.referenceNo}`,
        message: `Purchase request ${existing.referenceNo} approved by ${actorName}. Supplier: ${cleanSupplierName}. Ready to receive in GRN.`,
        read: false,
        createdAt: now,
      });

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: 'PRN_APPROVED_BY_DEVELOPER',
        module: 'Purchases',
        actorName,
        actorRole,
        targetId: docId,
        details: `${existing.referenceNo} approved for GRN · Supplier: ${cleanSupplierName}`,
        timestamp: now,
      });

      return updated;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      const existing = localUpdatePurchaseDocStatusTransaction(
        shopId,
        docId,
        'approved',
        actorName,
        actorRole,
        extraNote
      );
      const updated: Purchase = {
        ...existing,
        supplierId: supplierId || existing.supplierId,
        supplierName: cleanSupplierName,
        approvedBy: actorName,
        approvedAt: now,
        updatedAt: now,
      };
      localUpsertShopSubdoc(shopId, 'purchases', updated);
      return updated;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${shopId}/purchases/${docId}`);
  }
}

export async function completePendingPutawayTransaction(
  shopId: string,
  purchaseId: string,
  actorName: string,
  actorRole: string,
  targetWarehouse?: string
): Promise<Purchase> {
  assertShopWriteAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localCompletePendingPutawayTransaction(shopId, purchaseId, actorName, actorRole, targetWarehouse);
  }
  const purchaseRef = doc(db, 'shops', shopId, 'purchases', purchaseId);
  try {
    return await runTransaction(db, async (tx) => {
      const pSnap = await tx.get(purchaseRef);
      if (!pSnap.exists()) throw new Error('Putaway record not found');
      const existing = pSnap.data() as Purchase;
      const now = new Date().toISOString();
      const destWarehouse = targetWarehouse || existing.warehouseTo || 'Main Store';

      const productSnaps = await Promise.all(
        existing.items.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );
      const supplierRef = existing.supplierId
        ? doc(db, 'shops', shopId, 'suppliers', existing.supplierId)
        : null;
      const supplierSnap = supplierRef ? await tx.get(supplierRef) : null;
      const sourceRef = existing.sourceDocId
        ? doc(db, 'shops', shopId, 'purchases', existing.sourceDocId)
        : null;
      const sourceSnap = sourceRef ? await tx.get(sourceRef) : null;

      const updated: Purchase = stripUndefined({
        ...existing,
        type: 'GRN',
        status: 'received',
        warehouseTo: destWarehouse,
        putawayCompletedAt: now,
        receivedBy: existing.receivedBy || actorName,
        note: `${existing.note ? `${existing.note} · ` : ''}Putaway completed (${destWarehouse})`,
        updatedAt: now,
      });
      tx.set(purchaseRef, updated, { merge: true });

      if (sourceRef && sourceSnap && sourceSnap.exists()) {
        const updatedSource = buildUpdatedSourceFromGrn(sourceSnap.data() as Purchase, updated, now);
        tx.set(sourceRef, updatedSource, { merge: true });
      }

      existing.items.forEach((item, idx) => {
        const prodSnap = productSnaps[idx];
        if (!prodSnap.exists()) return;
        const prod = prodSnap.data() as Product;
        const stockState = adjustLocationStockMap(prod, destWarehouse, item.baseQty);
        tx.update(prodSnap.ref, {
          currentStock: stockState.currentStock,
          locationStocks: stockState.locationStocks,
          warehouse: destWarehouse,
          purchasePrice:
            item.baseQty > 0 && item.unitPrice > 0
              ? Number((item.unitPrice / (item.baseQty / (item.qty || 1))).toFixed(2))
              : prod.purchasePrice,
          updatedAt: now,
        });

        const invId = makeId('inv');
        const invLog: InventoryLog = stripUndefined({
          id: invId,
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
        });
        tx.set(doc(db, 'shops', shopId, 'inventoryLogs', invId), invLog);
      });

      if (supplierRef && supplierSnap && supplierSnap.exists()) {
        const sup = supplierSnap.data() as Supplier;
        tx.update(supplierRef, {
          totalPurchase: Number((sup.totalPurchase + existing.totalAmount).toFixed(2)),
          totalPaid: Number((sup.totalPaid + existing.paidAmount).toFixed(2)),
          currentDue: Number((sup.currentDue + existing.dueAmount).toFixed(2)),
        });
      }

      const actId = makeId('act');
      const act: ActivityLog = {
        id: actId,
        shopId,
        action: 'PUTAWAY_COMPLETED',
        module: 'Inventory',
        actorName,
        actorRole,
        targetId: purchaseId,
        details: `Completed putaway for ${existing.referenceNo} into ${destWarehouse}`,
        timestamp: now,
      };
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), act);

      return updated;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localCompletePendingPutawayTransaction(shopId, purchaseId, actorName, actorRole, targetWarehouse);
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${shopId}/purchases/${purchaseId}`);
  }
}

export async function loadFullShopSnapshot(shopId: string) {
  assertShopReadAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localLoadFullShopSnapshot(shopId);
  }
  const [
    shop,
    products,
    inventoryLogs,
    locationTransfers,
    suppliers,
    purchases,
    customers,
    sales,
    payments,
    expenses,
    employees,
    hrRecords,
    smsLogs,
    notifications,
    staff,
    activityLogs,
  ] = await Promise.all([
    getShopById(shopId),
    listShopSubcollection<Product>(shopId, 'products'),
    listShopSubcollection<InventoryLog>(shopId, 'inventoryLogs'),
    listShopSubcollection<LocationTransfer>(shopId, 'locationTransfers'),
    listShopSubcollection<Supplier>(shopId, 'suppliers'),
    listShopSubcollection<Purchase>(shopId, 'purchases'),
    listShopSubcollection<Customer>(shopId, 'customers'),
    listShopSubcollection<Sale>(shopId, 'sales'),
    listShopSubcollection<PaymentRecord>(shopId, 'payments'),
    listShopSubcollection<Expense>(shopId, 'expenses'),
    listShopSubcollection<Employee>(shopId, 'employees'),
    listShopSubcollection<HrRecord>(shopId, 'hrRecords'),
    listShopSubcollection<SmsLog>(shopId, 'smsLogs'),
    listShopSubcollection<AppNotification>(shopId, 'notifications'),
    listShopSubcollection<StaffMember>(shopId, 'staff'),
    listShopSubcollection<ActivityLog>(shopId, 'activityLogs'),
  ]);

  return {
    shop,
    products,
    inventoryLogs,
    locationTransfers,
    suppliers,
    purchases,
    customers,
    sales,
    payments,
    expenses,
    employees,
    hrRecords,
    smsLogs,
    notifications,
    staff,
    activityLogs,
  };
}

export async function createLocationTransferTransaction(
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
): Promise<LocationTransfer> {
  assertShopWriteAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localCreateLocationTransferTransaction(shopId, input, actorName, actorRole);
  }
  const transferId = makeId('trf');
  const path = `shops/${shopId}/locationTransfers/${transferId}`;
  const fromLoc = input.fromLocation.trim();
  const toLoc = input.toLocation.trim();
  if (!fromLoc || !toLoc) throw new Error('Both source and destination locations are required.');
  if (fromLoc === toLoc) throw new Error('Source and destination locations must be different.');
  if (!input.items.length) throw new Error('Add at least one item to transfer.');

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'shops', shopId, 'locationTransfers'), where('shopId', '==', shopId), limit(500))
    );
    const seq = String(existingSnap.size + 1).padStart(4, '0');
    const shopRef = doc(db, 'shops', shopId);

    return await runTransaction(db, async (tx) => {
      const shopSnap = await tx.get(shopRef);
      if (!shopSnap.exists()) throw new Error('Shop not found');
      const shopData = shopSnap.data() as Shop;

      const productSnaps = await Promise.all(
        input.items.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );

      for (let idx = 0; idx < input.items.length; idx++) {
        const item = input.items[idx];
        const pSnap = productSnaps[idx];
        if (!pSnap.exists()) throw new Error(`Product "${item.productNameEn}" not found.`);
        const prod = pSnap.data() as Product;
        const avail = getStockAtLocation(prod, fromLoc, shopData.warehouses?.[0] || 'Main Store');
        if (avail + 0.0001 < item.sentBaseQty) {
          throw new Error(
            `Insufficient stock at ${fromLoc} for "${item.productNameEn}". Available: ${avail} ${prod.baseUnit}.`
          );
        }
      }

      const now = new Date().toISOString();
      const dateStr = input.date || todayISO();
      const transferNumber = `${shopData.shopCode}-TRF-${seq}`;
      const senderInvoiceNo = `${shopData.shopCode}-TRF-OUT-${seq}`;
      const receiverInvoiceNo = `${shopData.shopCode}-TRF-IN-${seq}`;
      const normalizedItems: LocationTransferItem[] = input.items.map((item) => ({
        ...item,
        receivedQty: 0,
        receivedBaseQty: 0,
      }));

      const transfer: LocationTransfer = stripUndefined({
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
      });
      tx.set(doc(db, 'shops', shopId, 'locationTransfers', transferId), transfer);

      const ownLocations = shopData.warehouses?.length ? shopData.warehouses : ['Main Store'];
      const safeFromLog = maskLocationForNonTransferViews(fromLoc, ownLocations);
      const safeToLog = maskLocationForNonTransferViews(toLoc, ownLocations);

      normalizedItems.forEach((item, idx) => {
        const pSnap = productSnaps[idx];
        const prod = pSnap.data() as Product;
        const stockState = adjustLocationStockMap(prod, fromLoc, -item.sentBaseQty);
        tx.update(pSnap.ref, {
          currentStock: stockState.currentStock,
          locationStocks: stockState.locationStocks,
          warehouse: stockState.warehouse,
          updatedAt: now,
        });

        const invId = makeId('inv');
        const invLog: InventoryLog = stripUndefined({
          id: invId,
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
        });
        tx.set(doc(db, 'shops', shopId, 'inventoryLogs', invId), invLog);
      });

      const notifId = makeId('notif');
      tx.set(doc(db, 'shops', shopId, 'notifications', notifId), {
        id: notifId,
        shopId,
        type: 'transfer',
        title: `Transfer Dispatched: ${transferNumber}`,
        message: `${normalizedItems.length} item(s) sent from ${safeFromLog} to ${safeToLog} by ${actorName}. Pending receive at ${safeToLog}.`,
        severity: 'info',
        read: false,
        createdAt: now,
      });

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: 'TRANSFER_DISPATCHED',
        module: 'Inventory',
        actorName,
        actorRole,
        targetId: transferId,
        details: `${transferNumber} (${safeFromLog} → ${safeToLog}) · ${normalizedItems.length} item(s)`,
        timestamp: now,
      });

      return transfer;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localCreateLocationTransferTransaction(shopId, input, actorName, actorRole);
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function receiveLocationTransferTransaction(
  shopId: string,
  transferId: string,
  receivedEntries: { productId: string; receivedQty: number; expiryDate?: string }[],
  receiverNote: string,
  actorName: string,
  actorRole: string
): Promise<LocationTransfer> {
  assertShopWriteAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localReceiveLocationTransferTransaction(
      shopId,
      transferId,
      receivedEntries,
      receiverNote,
      actorName,
      actorRole
    );
  }
  const transferRef = doc(db, 'shops', shopId, 'locationTransfers', transferId);
  try {
    return await runTransaction(db, async (tx) => {
      const trSnap = await tx.get(transferRef);
      if (!trSnap.exists()) throw new Error('Transfer record not found.');
      const existing = trSnap.data() as LocationTransfer;
      if (existing.status === 'received' || existing.status === 'cancelled') {
        throw new Error(`This transfer is already ${existing.status}.`);
      }

      const shopSnap = await tx.get(doc(db, 'shops', shopId));
      const ownLocations =
        shopSnap.exists() && (shopSnap.data() as Shop).warehouses?.length
          ? (shopSnap.data() as Shop).warehouses
          : ['Main Store'];
      const safeFromLog = maskLocationForNonTransferViews(existing.fromLocation, ownLocations);
      const safeToLog = maskLocationForNonTransferViews(existing.toLocation, ownLocations);
      const isInternalDestination = ownLocations.some(
        (loc) => loc.trim().toLowerCase() === existing.toLocation.trim().toLowerCase()
      );
      const stockTargetLocation = isInternalDestination ? existing.toLocation : ownLocations[0];

      const productSnaps = await Promise.all(
        existing.items.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );

      const now = new Date().toISOString();
      const recvDate = todayISO();

      const updatedItems: LocationTransferItem[] = existing.items.map((item, idx) => {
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
        const pSnap = productSnaps[idx];
        if (deltaBaseQty > 0 && pSnap.exists()) {
          const prod = pSnap.data() as Product;
          const stockState = adjustLocationStockMap(prod, stockTargetLocation, deltaBaseQty);
          tx.update(pSnap.ref, {
            currentStock: stockState.currentStock,
            locationStocks: stockState.locationStocks,
            ...(cleanedExpiry ? { expiryDate: cleanedExpiry } : {}),
            updatedAt: now,
          });

          const invId = makeId('inv');
          const invLog: InventoryLog = stripUndefined({
            id: invId,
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
          });
          tx.set(doc(db, 'shops', shopId, 'inventoryLogs', invId), invLog);
        }

        return stripUndefined({
          ...item,
          receivedQty: Number(targetRecvQty.toFixed(4)),
          receivedBaseQty: targetRecvBaseQty,
          ...(cleanedExpiry ? { expiryDate: cleanedExpiry } : {}),
        });
      });

      const allReceived = updatedItems.every((i) => i.receivedQty + 0.0001 >= i.sentQty);
      const nextStatus = allReceived ? 'received' : 'partially_received';
      const totalReceivedQty = Number(updatedItems.reduce((acc, i) => acc + i.receivedQty, 0).toFixed(4));

      const updated: LocationTransfer = stripUndefined({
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
      });

      tx.set(transferRef, updated, { merge: true });

      const notifId = makeId('notif');
      tx.set(doc(db, 'shops', shopId, 'notifications', notifId), {
        id: notifId,
        shopId,
        type: 'transfer',
        title:
          nextStatus === 'received'
            ? `Transfer Received: ${existing.transferNumber}`
            : `Partial Transfer Received: ${existing.transferNumber}`,
        message: `${safeToLog} received ${totalReceivedQty}/${existing.totalSentQty} units from ${safeFromLog}.`,
        severity: nextStatus === 'received' ? 'info' : 'warning',
        read: false,
        createdAt: now,
      });

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: nextStatus === 'received' ? 'TRANSFER_RECEIVED' : 'TRANSFER_PARTIAL_RECEIVED',
        module: 'Inventory',
        actorName,
        actorRole,
        targetId: transferId,
        details: `${existing.transferNumber} received at ${safeToLog} (${totalReceivedQty}/${existing.totalSentQty})`,
        timestamp: now,
      });

      return updated;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localReceiveLocationTransferTransaction(
        shopId,
        transferId,
        receivedEntries,
        receiverNote,
        actorName,
        actorRole
      );
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${shopId}/locationTransfers/${transferId}`);
  }
}

export async function cancelLocationTransferTransaction(
  shopId: string,
  transferId: string,
  actorName: string,
  actorRole: string,
  reason = ''
): Promise<LocationTransfer> {
  assertShopWriteAllowed(shopId);
  if (!shouldUseFirestore()) {
    return localCancelLocationTransferTransaction(shopId, transferId, actorName, actorRole, reason);
  }
  const transferRef = doc(db, 'shops', shopId, 'locationTransfers', transferId);
  try {
    return await runTransaction(db, async (tx) => {
      const trSnap = await tx.get(transferRef);
      if (!trSnap.exists()) throw new Error('Transfer record not found.');
      const existing = trSnap.data() as LocationTransfer;
      if (existing.status !== 'in_transit') {
        throw new Error('Only unreceived in-transit transfers can be cancelled.');
      }

      const shopSnap = await tx.get(doc(db, 'shops', shopId));
      const ownLocations =
        shopSnap.exists() && (shopSnap.data() as Shop).warehouses?.length
          ? (shopSnap.data() as Shop).warehouses
          : ['Main Store'];
      const safeFromLog = maskLocationForNonTransferViews(existing.fromLocation, ownLocations);
      const safeToLog = maskLocationForNonTransferViews(existing.toLocation, ownLocations);

      const productSnaps = await Promise.all(
        existing.items.map((item) => tx.get(doc(db, 'shops', shopId, 'products', item.productId)))
      );

      const now = new Date().toISOString();
      const cancelDate = todayISO();

      existing.items.forEach((item, idx) => {
        const pSnap = productSnaps[idx];
        if (!pSnap.exists()) return;
        const prod = pSnap.data() as Product;
        const stockState = adjustLocationStockMap(prod, existing.fromLocation, item.sentBaseQty);
        tx.update(pSnap.ref, {
          currentStock: stockState.currentStock,
          locationStocks: stockState.locationStocks,
          updatedAt: now,
        });

        const invId = makeId('inv');
        tx.set(doc(db, 'shops', shopId, 'inventoryLogs', invId), {
          id: invId,
          shopId,
          type: 'transfer_inbound',
          productId: prod.id,
          productName: prod.nameEn,
          qty: item.sentQty,
          unit: item.unit,
          baseQty: item.sentBaseQty,
          warehouseFrom: safeToLog,
          warehouseTo: safeFromLog,
          note: `Transfer Cancelled (${existing.transferNumber}) · Returned to ${safeFromLog}`,
          actorName,
          date: cancelDate,
          createdAt: now,
        });
      });

      const updated: LocationTransfer = stripUndefined({
        ...existing,
        status: 'cancelled',
        cancelledBy: actorName,
        cancelledAt: now,
        receiverNote: reason || existing.receiverNote,
        updatedAt: now,
      });
      tx.set(transferRef, updated, { merge: true });

      const actId = makeId('act');
      tx.set(doc(db, 'shops', shopId, 'activityLogs', actId), {
        id: actId,
        shopId,
        action: 'TRANSFER_CANCELLED',
        module: 'Inventory',
        actorName,
        actorRole,
        targetId: transferId,
        details: `Cancelled ${existing.transferNumber}; stock returned to ${safeFromLog}`,
        timestamp: now,
      });

      return updated;
    });
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return localCancelLocationTransferTransaction(shopId, transferId, actorName, actorRole, reason);
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${shopId}/locationTransfers/${transferId}`);
  }
}

export async function listPlatformUsers(): Promise<PlatformAdminUser[]> {
  assertDeveloperPortalAllowed();
  return localListPlatformUsers();
}

export async function upsertPlatformUser(user: PlatformAdminUser): Promise<PlatformAdminUser> {
  assertDeveloperPortalAllowed();
  return localUpsertPlatformUser(user);
}

export async function deletePlatformUser(userId: string): Promise<void> {
  assertDeveloperPortalAllowed();
  localDeletePlatformUser(userId);
}

export async function listPlatformNotifications(): Promise<PlatformAuditNotification[]> {
  assertDeveloperPortalAllowed();
  return localListPlatformNotifications();
}

export async function recordPlatformAuditNotification(
  entry: Omit<PlatformAuditNotification, 'id' | 'createdAt' | 'read'>
): Promise<PlatformAuditNotification> {
  return localRecordPlatformAuditNotification(entry);
}

export async function markPlatformNotificationRead(notifId: string): Promise<void> {
  assertDeveloperPortalAllowed();
  localMarkPlatformNotificationRead(notifId);
}

export async function markAllPlatformNotificationsRead(): Promise<void> {
  assertDeveloperPortalAllowed();
  localMarkAllPlatformNotificationsRead();
}

