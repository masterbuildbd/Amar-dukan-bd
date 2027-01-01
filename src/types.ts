export type AppLanguage = 'en' | 'bn';

export type ShopStatus = 'active' | 'inactive' | 'suspended';
export type SubscriptionStatus = 'active' | 'expired' | 'suspended';
export type PaymentMethod = 'Cash' | 'bKash' | 'Nagad' | 'Rocket' | 'Upay' | 'Bank' | 'Other';

export type StaffRole =
  | 'Shop Owner'
  | 'Manager'
  | 'Cashier'
  | 'Sales Employee'
  | 'Inventory Manager'
  | 'Accountant'
  | 'HR Manager'
  | 'Custom';

export type ShopModuleKey =
  | 'overview'
  | 'pos'
  | 'invoices'
  | 'products'
  | 'inventory'
  | 'transfers'
  | 'prn'
  | 'po'
  | 'gr'
  | 'purchases'
  | 'suppliers'
  | 'customers'
  | 'sms'
  | 'profit'
  | 'expenses'
  | 'accounts'
  | 'reports'
  | 'hr'
  | 'settings';

export type ShopModelType =
  | 'Full ERP'
  | 'Retail Mart'
  | 'Wholesale & Bag'
  | 'Grocery & Spice'
  | 'HR & Finance'
  | 'Custom';

export type ShopCatalogKey =
  | 'mudi_dokan'
  | 'cosmetics'
  | 'garments'
  | 'mobile_shop'
  | 'electric_shop'
  | 'pharmacy'
  | 'restaurant_kitchen';

export interface ProductPermissions {
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export type PlatformAdminRole = 'Platform Manager' | 'Platform HR';

export type PlatformPermissionKey =
  | 'shops.view'
  | 'shops.create'
  | 'shops.edit'
  | 'shops.modules'
  | 'products.manage_any'
  | 'products.permissions'
  | 'hr.manage_any'
  | 'customers.manage_any'
  | 'subscriptions.manage'
  | 'backups.manage';

export interface PlatformAdminUser {
  id: string;
  name: string;
  username: string;
  passwordHash?: string;
  mobile: string;
  email?: string;
  role: PlatformAdminRole;
  permissions: PlatformPermissionKey[];
  assignedShopIds: string[] | 'ALL';
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface PlatformAuditNotification {
  id: string;
  actorName: string;
  actorUsername: string;
  actorRole: string;
  shopId?: string;
  shopCode?: string;
  shopName?: string;
  module: string;
  action: string;
  details: string;
  changes?: string[];
  severity: 'info' | 'warning' | 'critical';
  read: boolean;
  createdAt: string;
}

export type PermissionKey =
  | 'dashboard.view'
  | 'pos.create'
  | 'invoices.view'
  | 'products.manage'
  | 'products.view_cost'
  | 'inventory.manage'
  | 'purchases.manage'
  | 'suppliers.manage'
  | 'customers.manage'
  | 'sms.send'
  | 'profit.view'
  | 'hr.manage'
  | 'expenses.manage'
  | 'accounts.manage'
  | 'reports.view'
  | 'staff.manage'
  | 'settings.manage'
  | 'security.view';

export interface PlatformConfig {
  id: string;
  platformName: string;
  developerName: string;
  developerEmail: string;
  developerUsername: string;
  developerPasswordHash?: string;
  developerAvatarUrl?: string;
  supportMobile: string;
  defaultDemoHours: number;
  lastBackupAt?: string;
  notificationsEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Shop {
  id: string;
  shopCode: string;
  name: string;
  ownerName: string;
  ownerUid: string;
  ownerEmail?: string;
  mobile: string;
  whatsapp: string;
  email: string;
  address: string;
  description: string;
  openingHours: string;
  logoUrl: string;
  username: string;
  passwordHash?: string;
  status: ShopStatus;
  isDemo: boolean;
  demoExpiresAt: number | null;
  subscriptionStart: string;
  subscriptionEnd: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlan: string;
  shopModel?: ShopModelType;
  businessType?: ShopCatalogKey;
  enabledModules?: ShopModuleKey[];
  productPermissions?: ProductPermissions;
  invoicePrefix: string;
  invoiceCounter: number;
  invoiceHeader: string;
  invoiceFooter: string;
  invoiceSignature: string;
  invoiceTemplate: 'classic' | 'modern' | 'thermal';
  currency: string;
  currencySymbol?: string;
  countryCode?: string;
  countryName?: string;
  taxLabel?: string;
  taxRate?: number;
  defaultLanguage: AppLanguage;
  customProductFields: string[];
  customCustomerFields: string[];
  customSupplierFields: string[];
  customEmployeeFields: string[];
  customExpenseCategories: string[];
  customUnits: string[];
  warehouses: string[];
  totalSalesAmount: number;
  totalOrdersCount: number;
  lowStockThresholdDefault: number;
  smsAutoSchedule: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  id: string;
  shopId: string;
  shopName: string;
  plan: string;
  amount: number;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  paymentMethod?: string;
  note?: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  shopId: string;
  name: string;
  username: string;
  passwordHash?: string;
  email?: string;
  mobile: string;
  role: StaffRole;
  permissions: PermissionKey[];
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  catalogKey?: ShopCatalogKey;
  productNumber?: string;
  nameEn: string;
  nameBn: string;
  code: string;
  barcode: string;
  qrData: string;
  imageUrl?: string;
  category: string;
  brand: string;
  description: string;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice: number;
  openingStock: number;
  currentStock: number;
  minStock: number;
  baseUnit: string;
  unitConversions: Record<string, number>; // e.g. { "CTN": 24, "PCS": 1 } or { "Bag": 50, "KG": 1 }
  expiryDate?: string;
  mfgDate?: string;
  supplierId?: string;
  supplierName?: string;
  warehouse: string;
  locationStocks?: Record<string, number>;
  damagedQty: number;
  expiredQty: number;
  returnedQty: number;
  allowedModules?: ('pos' | 'inventory' | 'purchases' | 'barcodes')[];
  managedBy?: string;
  customFields?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export type InventoryLogType =
  | 'stock_in'
  | 'stock_out'
  | 'adjustment'
  | 'damaged'
  | 'expired'
  | 'returned'
  | 'transfer'
  | 'pending_putaway'
  | 'grn'
  | 'requisition'
  | 'pr_cash'
  | 'return_outward'
  | 'return_inward'
  | 'transfer_inbound'
  | 'transfer_outbound';

export interface InventoryLog {
  id: string;
  shopId: string;
  type: InventoryLogType;
  productId: string;
  productName: string;
  qty: number;
  unit: string;
  baseQty: number;
  warehouseFrom?: string;
  warehouseTo?: string;
  note: string;
  actorName: string;
  date: string;
  createdAt: string;
}

export type LocationTransferStatus = 'in_transit' | 'received' | 'partially_received' | 'cancelled';

export interface LocationTransferItem {
  productId: string;
  productNameEn: string;
  productNameBn?: string;
  productCode: string;
  receiptId?: string;
  categoryName?: string;
  brandName?: string;
  packingSize?: string;
  receiptDate?: string;
  unit: string;
  baseUnit: string;
  sentQty: number;
  sentBaseQty: number;
  receivedQty: number;
  receivedBaseQty: number;
  unitCost: number;
  totalValue: number;
  expiryDate?: string;
}

export interface LocationTransfer {
  id: string;
  shopId: string;
  transferNumber: string;
  senderInvoiceNo: string;
  receiverInvoiceNo: string;
  departmentName?: string;
  fromLocation: string;
  toLocation: string;
  items: LocationTransferItem[];
  totalSentQty: number;
  totalReceivedQty: number;
  totalValue: number;
  status: LocationTransferStatus;
  sentBy: string;
  sentByRole: string;
  sentAt: string;
  receivedBy?: string;
  receivedByRole?: string;
  receivedAt?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  date: string;
  receivedDate?: string;
  senderNote?: string;
  receiverNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  shopId: string;
  name: string;
  company: string;
  mobile: string;
  whatsapp: string;
  address: string;
  email: string;
  openingBalance: number;
  totalPurchase: number;
  totalPaid: number;
  currentDue: number;
  customFields?: Record<string, string>;
  createdAt: string;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  productNumber?: string;
  productCode?: string;
  qty: number;
  orderedQty?: number;
  receivedQty?: number;
  rejectedQty?: number;
  unit: string;
  baseQty: number;
  unitPrice: number;
  total: number;
  expiryDate?: string;
  supplierLotNo?: string;
  manufactureDate?: string;
  quarantine?: boolean;
  productRating?: number;
}

export type PurchaseDocumentType =
  | 'PURCHASE'
  | 'GRN'
  | 'PENDING_PUTAWAY'
  | 'PR'
  | 'PR_CASH'
  | 'PO'
  | 'RETURN'
  | 'RETURN_OUTWARD'
  | 'RETURN_INWARD'
  | 'TRANSFER_INBOUND'
  | 'TRANSFER_OUTBOUND';

export type PurchaseDocumentStatus =
  | 'received'
  | 'partially_received'
  | 'ordered'
  | 'approved'
  | 'converted_to_po'
  | 'cancelled'
  | 'returned'
  | 'pending_putaway'
  | 'requisition'
  | 'transferred_in'
  | 'transferred_out'
  | 'returned_inward'
  | 'returned_outward';

export interface PurchaseAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  uploadedAt: string;
}

export interface Purchase {
  id: string;
  shopId: string;
  referenceNo: string;
  type: PurchaseDocumentType;
  supplierId: string;
  supplierName: string;
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  charges: number;
  vatAmount?: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  paymentVerified?: boolean;
  attachments?: PurchaseAttachment[];
  status: PurchaseDocumentStatus;
  warehouseFrom?: string;
  warehouseTo?: string;
  putawayCompletedAt?: string;
  sourceDocId?: string;
  sourceRefNo?: string;
  sourceType?: PurchaseDocumentType;
  linkedPrnRef?: string;
  linkedPoRef?: string;
  linkedGrnRefs?: string[];
  expectedDate?: string;
  challanNo?: string;
  department?: string;
  requestedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  receivedBy?: string;
  cashPrepaid?: boolean;
  date: string;
  note: string;
  supplierServiceRating?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface Customer {
  id: string;
  shopId: string;
  customerCode: string;
  name: string;
  mobile: string;
  whatsapp: string;
  address: string;
  villageAddress?: string;
  nidNumber?: string;
  nidCopyUrl?: string;
  profileImageUrl?: string;
  openingBalance: number;
  totalPurchase: number;
  totalPaid: number;
  previousDue: number;
  currentDue: number;
  customFields?: Record<string, string>;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  productNameEn: string;
  productNameBn: string;
  qty: number;
  unit: string;
  baseQty: number;
  unitPrice: number;
  purchaseCostTotal: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  shopId: string;
  invoiceNumber: string;
  customerInvoiceSeq?: number;
  encryptedCode?: string;
  customerId: string;
  customerCode?: string;
  customerName: string;
  customerMobile: string;
  customerWhatsapp?: string;
  customerAddress?: string;
  customerCustomFields?: Record<string, string>;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  vatPercent: number;
  vatAmount: number;
  deliveryCharge: number;
  totalAmount: number;
  paidAmount: number;
  previousDue: number;
  currentDue: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'partial' | 'due';
  cogsTotal: number;
  grossProfit: number;
  date: string;
  cashierName: string;
  isReturn: boolean;
  customTitle?: string;
  customFooter?: string;
  customSignatory?: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  shopId: string;
  ledgerType:
    | 'customer_collection'
    | 'supplier_payment'
    | 'cash_in'
    | 'cash_out'
    | 'bank_deposit'
    | 'bank_withdrawal'
    | 'salary_payment';
  partyId?: string;
  partyName: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  note: string;
  date: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  shopId: string;
  date: string;
  category: string;
  amount: number;
  description: string;
  paymentMethod: PaymentMethod;
  attachmentName?: string;
  attachmentDataUrl?: string;
  createdAt: string;
}

export interface Employee {
  id: string;
  shopId: string;
  employeeCode: string;
  name: string;
  photoUrl?: string;
  mobile: string;
  emergencyContact: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  presentAddress: string;
  permanentAddress: string;
  nidNumber: string;
  nidImageUrl?: string;
  birthCertUrl?: string;
  joiningDate: string;
  designation: string;
  department: string;
  basicSalary: number;
  status: 'active' | 'on_leave' | 'inactive';
  customFields?: Record<string, string>;
  createdAt: string;
}

export interface HrRecord {
  id: string;
  shopId: string;
  recordType: 'attendance' | 'leave' | 'overtime' | 'salary' | 'advance';
  employeeId: string;
  employeeName: string;
  date: string;
  month: string;
  status: string;
  hours?: number;
  amount?: number;
  paymentMethod?: PaymentMethod;
  note: string;
  createdAt: string;
}

export interface SmsLog {
  id: string;
  shopId: string;
  customerId: string;
  customerName: string;
  mobile: string;
  message: string;
  language: AppLanguage;
  templateName: string;
  scheduleDate?: string;
  status: 'sent' | 'scheduled' | 'logged_sandbox';
  sentAt: string;
}

export interface AppNotification {
  id: string;
  shopId: string;
  type: 'low_stock' | 'purchase' | 'sale' | 'customer_due' | 'supplier_due' | 'payment' | 'salary' | 'expiry' | 'transfer' | 'system';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  read: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  shopId: string;
  action: string;
  module: string;
  actorName: string;
  actorRole: string;
  targetId?: string;
  details: string;
  timestamp: string;
}

export interface AuthSession {
  portal: 'developer' | 'shop';
  shopId?: string;
  actorName: string;
  actorUsername: string;
  role: 'Developer' | PlatformAdminRole | StaffRole;
  permissions: PermissionKey[];
  platformAdminId?: string;
  platformPermissions?: PlatformPermissionKey[];
  assignedShopIds?: string[] | 'ALL';
  isDemo: boolean;
  loggedInAt: string;
}
