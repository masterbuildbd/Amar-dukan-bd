import {
  AuthSession,
  PlatformAdminRole,
  PlatformPermissionKey,
  Product,
  ProductPermissions,
  Shop,
  ShopModelType,
  ShopModuleKey,
} from '../types';

export interface ShopModuleMeta {
  key: ShopModuleKey;
  labelEn: string;
  labelBn: string;
  groupEn: string;
  lockedOn?: boolean;
}

export const SHOP_MODULES: ShopModuleMeta[] = [
  { key: 'overview', labelEn: 'Dashboard Overview', labelBn: 'ড্যাশবোর্ড ওভারভিউ', groupEn: 'Core', lockedOn: true },
  { key: 'pos', labelEn: 'POS Checkout', labelBn: 'পিওএস সেলস', groupEn: 'Core & Sales' },
  { key: 'invoices', labelEn: 'Sales & Invoices', labelBn: 'বিক্রয় ও ইনভয়েস', groupEn: 'Core & Sales' },
  { key: 'products', labelEn: 'Products Catalog', labelBn: 'পণ্য তালিকা', groupEn: 'Catalog & Stock' },
  { key: 'inventory', labelEn: 'Inventory & Stock', labelBn: 'স্টক ও গুদাম', groupEn: 'Catalog & Stock' },
  { key: 'transfers', labelEn: 'Location Transfers', labelBn: 'লোকেশন ট্রান্সফার', groupEn: 'Catalog & Stock' },
  { key: 'prn', labelEn: 'PRN (Requisition)', labelBn: 'PRN (রিকুইজিশন)', groupEn: 'Procurement' },
  { key: 'po', labelEn: 'PO (Purchase Order)', labelBn: 'PO (পারচেজ অর্ডার)', groupEn: 'Procurement' },
  { key: 'gr', labelEn: 'GR / GRN (Goods Receipt)', labelBn: 'GR / জিআরএন (রিসিপ্ট)', groupEn: 'Procurement' },
  { key: 'purchases', labelEn: 'All Purchases & Docs', labelBn: 'সকল ক্রয় ও চালান', groupEn: 'Procurement' },
  { key: 'suppliers', labelEn: 'Suppliers', labelBn: 'সরবরাহকারী', groupEn: 'Procurement' },
  { key: 'customers', labelEn: 'Customers & Due', labelBn: 'ক্রেতা ও বাকি', groupEn: 'Customers & Finance' },
  { key: 'sms', labelEn: 'Bulk SMS', labelBn: 'এসএমএস', groupEn: 'Customers & Finance' },
  { key: 'profit', labelEn: 'Profit & Loss', labelBn: 'লাভ-ক্ষতি', groupEn: 'Customers & Finance' },
  { key: 'expenses', labelEn: 'Expenses', labelBn: 'খরচ', groupEn: 'Customers & Finance' },
  { key: 'accounts', labelEn: 'Cash & Bank', labelBn: 'ক্যাশ ও ব্যাংক', groupEn: 'Customers & Finance' },
  { key: 'reports', labelEn: 'Business Reports', labelBn: 'ব্যবসা রিপোর্ট', groupEn: 'Customers & Finance' },
  { key: 'hr', labelEn: 'HR & Payroll', labelBn: 'এইচআর ও বেতন', groupEn: 'Team & Setup' },
  { key: 'settings', labelEn: 'Shop & Staff Settings', labelBn: 'দোকান সেটিংস', groupEn: 'Team & Setup' },
];

export const ALL_SHOP_MODULE_KEYS: ShopModuleKey[] = SHOP_MODULES.map((m) => m.key);

export const SHOP_MODEL_PRESETS: Record<
  Exclude<ShopModelType, 'Custom'>,
  { label: string; description: string; modules: ShopModuleKey[] }
> = {
  'Full ERP': {
    label: 'Full ERP',
    description: 'All 19 modules enabled (POS, Inventory, Transfers, PRN, PO, GR, Purchases, Accounts, HR, Reports).',
    modules: [...ALL_SHOP_MODULE_KEYS],
  },
  'Retail Mart': {
    label: 'Retail Mart',
    description: 'POS Checkout, Invoices, Products, Stock, Customers, Expenses & Reports.',
    modules: ['overview', 'pos', 'invoices', 'products', 'inventory', 'customers', 'expenses', 'reports', 'settings'],
  },
  'Wholesale & Bag': {
    label: 'Wholesale & Bag',
    description: 'POS KG/Bag, Invoices, Products, Stock, Transfers, PRN/PO/GR, Purchases, Suppliers & Accounts.',
    modules: [
      'overview',
      'pos',
      'invoices',
      'products',
      'inventory',
      'transfers',
      'prn',
      'po',
      'gr',
      'purchases',
      'suppliers',
      'customers',
      'accounts',
      'reports',
      'settings',
    ],
  },
  'Grocery & Spice': {
    label: 'Grocery & Spice',
    description: 'Fast POS Billing, Products, Stock, PRN/PO/GR, Purchases, Suppliers & Customer Due.',
    modules: ['overview', 'pos', 'invoices', 'products', 'inventory', 'prn', 'po', 'gr', 'purchases', 'suppliers', 'customers', 'reports'],
  },
  'HR & Finance': {
    label: 'HR & Finance',
    description: 'HR, Attendance, Payroll, Profit & Loss, Expenses, Accounts & Reports.',
    modules: ['overview', 'profit', 'expenses', 'accounts', 'reports', 'hr', 'settings'],
  },
};

export const PRODUCT_MODULE_RULES: {
  key: 'pos' | 'inventory' | 'purchases' | 'barcodes';
  labelEn: string;
  labelBn: string;
  shopModule: ShopModuleKey;
}[] = [
  { key: 'pos', labelEn: 'POS Sales & Invoices', labelBn: 'পিওএস বিক্রয়', shopModule: 'pos' },
  { key: 'inventory', labelEn: 'Inventory & Stock Movement', labelBn: 'স্টক ও গুদাম', shopModule: 'inventory' },
  { key: 'purchases', labelEn: 'Purchases & GRN', labelBn: 'ক্রয় ও জিআরএন', shopModule: 'purchases' },
  { key: 'barcodes', labelEn: 'Barcode & QR Labels', labelBn: 'বারকোড ও কিউআর', shopModule: 'products' },
];

export const DEFAULT_PRODUCT_PERMISSIONS: ProductPermissions = {
  canAdd: false,
  canEdit: false,
  canDelete: false,
};

export const PLATFORM_PERMISSIONS_META: {
  key: PlatformPermissionKey;
  label: string;
  description: string;
}[] = [
  { key: 'shops.view', label: 'View Assigned Shops', description: 'Inspect shop metrics, lists, and overviews' },
  { key: 'shops.edit', label: 'Edit Any Assigned Shop', description: 'Modify shop name, contact, address, settings & customers' },
  { key: 'shops.create', label: 'Create New Shops', description: 'Register new shop tenant accounts' },
  { key: 'shops.modules', label: 'Manage Shop Models & Modules', description: 'Assign Shop Model presets & enable/disable modules' },
  { key: 'products.manage_any', label: 'Add/Edit/Delete Shop Products', description: 'Manage product catalogs and module rules for assigned shops' },
  { key: 'products.permissions', label: 'Grant Shop Product Permissions', description: 'Allow or lock a shop owner from adding/editing/deleting products' },
  { key: 'hr.manage_any', label: 'Manage Shop HR & Staff', description: 'Create/edit employees, staff logins, and HR records for assigned shops' },
  { key: 'customers.manage_any', label: 'Edit Shop Customers & Suppliers', description: 'Edit customer profiles, dues, and suppliers across shops' },
  { key: 'subscriptions.manage', label: 'Manage Subscriptions', description: 'Extend, renew, or suspend shop subscriptions' },
  { key: 'backups.manage', label: 'Download Backups', description: 'Export JSON platform backup archives' },
];

export const DEFAULT_PLATFORM_ROLE_PERMISSIONS: Record<PlatformAdminRole, PlatformPermissionKey[]> = {
  'Platform Manager': [
    'shops.view',
    'shops.create',
    'shops.edit',
    'shops.modules',
    'products.manage_any',
    'products.permissions',
    'hr.manage_any',
    'customers.manage_any',
    'subscriptions.manage',
  ],
  'Platform HR': [
    'shops.view',
    'shops.edit',
    'hr.manage_any',
    'customers.manage_any',
  ],
};

export function getEffectiveEnabledModules(shop?: Shop | null): ShopModuleKey[] {
  if (!shop || !shop.enabledModules || shop.enabledModules.length === 0) {
    return ALL_SHOP_MODULE_KEYS;
  }
  return Array.from(new Set<ShopModuleKey>(['overview', ...shop.enabledModules]));
}

export function isShopModuleEnabled(shop: Shop | null | undefined, moduleKey: string): boolean {
  if (moduleKey === 'overview' || moduleKey === 'notifications') return true;
  const enabled = getEffectiveEnabledModules(shop);
  return enabled.includes(moduleKey as ShopModuleKey);
}

export function getEffectiveProductPermissions(shop?: Shop | null): ProductPermissions {
  return {
    canAdd: Boolean(shop?.productPermissions?.canAdd),
    canEdit: Boolean(shop?.productPermissions?.canEdit),
    canDelete: Boolean(shop?.productPermissions?.canDelete),
  };
}

export function isProductAllowedInModule(
  product: Product,
  shop: Shop | null | undefined,
  moduleRuleKey: 'pos' | 'inventory' | 'purchases' | 'barcodes'
): boolean {
  const ruleMeta = PRODUCT_MODULE_RULES.find((r) => r.key === moduleRuleKey);
  if (ruleMeta && !isShopModuleEnabled(shop, ruleMeta.shopModule)) {
    return false;
  }
  if (!product.allowedModules || product.allowedModules.length === 0) {
    return true;
  }
  return product.allowedModules.includes(moduleRuleKey);
}

export function isRootDeveloperSession(session?: AuthSession | null): boolean {
  return Boolean(session && session.portal === 'developer' && session.role === 'Developer' && !session.platformAdminId);
}

export function hasPlatformPermission(
  session: AuthSession | null | undefined,
  perm: PlatformPermissionKey
): boolean {
  if (!session || session.portal !== 'developer') return false;
  if (isRootDeveloperSession(session)) return true;
  return Boolean(session.platformPermissions?.includes(perm));
}

export function canAccessShopInControlPlane(
  session: AuthSession | null | undefined,
  shopId: string
): boolean {
  if (!session || session.portal !== 'developer') return false;
  if (isRootDeveloperSession(session)) return true;
  if (!session.assignedShopIds || session.assignedShopIds === 'ALL') return true;
  return session.assignedShopIds.includes(shopId);
}
