import { PermissionKey, StaffRole } from '../types';

export const ALL_PERMISSIONS: { key: PermissionKey; label: string; group: string }[] = [
  { key: 'dashboard.view', label: 'View Shop Dashboard', group: 'Core' },
  { key: 'pos.create', label: 'Create POS Sales & Checkout', group: 'Sales' },
  { key: 'invoices.view', label: 'View & Print Invoices', group: 'Sales' },
  { key: 'products.manage', label: 'Add & Edit Products', group: 'Catalog' },
  { key: 'products.view_cost', label: 'View Purchase Prices & Cost', group: 'Sensitive' },
  { key: 'inventory.manage', label: 'Manage Stock, Transfers & Adjustments', group: 'Catalog' },
  { key: 'purchases.manage', label: 'Create Purchases, PO & GRN', group: 'Procurement' },
  { key: 'suppliers.manage', label: 'Manage Suppliers & Payables', group: 'Procurement' },
  { key: 'customers.manage', label: 'Manage Customers & Due Collection', group: 'Sales' },
  { key: 'sms.send', label: 'Send Due SMS Reminders', group: 'Sales' },
  { key: 'profit.view', label: 'View Profit & Loss Reports', group: 'Sensitive' },
  { key: 'hr.manage', label: 'Manage Employees, Attendance & Salary', group: 'HR' },
  { key: 'expenses.manage', label: 'Record & Manage Expenses', group: 'Accounts' },
  { key: 'accounts.manage', label: 'Manage Cashbook & Bankbook', group: 'Sensitive' },
  { key: 'reports.view', label: 'View & Export Business Reports', group: 'Reports' },
  { key: 'staff.manage', label: 'Manage Staff Accounts & Roles', group: 'Admin' },
  { key: 'settings.manage', label: 'Edit Shop Profile & Customizations', group: 'Admin' },
  { key: 'security.view', label: 'View Activity & Security Logs', group: 'Admin' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<StaffRole, PermissionKey[]> = {
  'Shop Owner': ALL_PERMISSIONS.map((p) => p.key),
  Manager: ALL_PERMISSIONS.filter((p) => p.key !== 'staff.manage').map((p) => p.key),
  Cashier: ['dashboard.view', 'pos.create', 'invoices.view', 'customers.manage'],
  'Sales Employee': ['dashboard.view', 'pos.create', 'invoices.view', 'customers.manage', 'sms.send'],
  'Inventory Manager': ['dashboard.view', 'products.manage', 'inventory.manage', 'purchases.manage', 'suppliers.manage'],
  Accountant: [
    'dashboard.view',
    'invoices.view',
    'products.view_cost',
    'profit.view',
    'expenses.manage',
    'accounts.manage',
    'reports.view',
  ],
  'HR Manager': ['dashboard.view', 'hr.manage', 'expenses.manage'],
  Custom: ['dashboard.view'],
};

export function hasPermission(permissions: PermissionKey[], key: PermissionKey): boolean {
  return permissions.includes(key);
}
