import React, { useEffect, useState } from 'react';
import {
  Boxes,
  Building2,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hashPasswordOnServer } from '../../lib/api';
import {
  deleteShopSubdoc,
  loadFullShopSnapshot,
  logShopActivity,
  makeId,
  recordPlatformAuditNotification,
  updateShopFields,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { todayISO } from '../../lib/i18n';
import { DEFAULT_ROLE_PERMISSIONS } from '../../lib/permissions';
import {
  ALL_SHOP_CATALOG_KEYS,
  buildTemplateCatalogProducts,
  getCatalogItemCount,
  getCatalogTemplateMeta,
  inferShopCatalogKey,
} from '../../lib/shopCatalogTemplates';
import {
  getEffectiveEnabledModules,
  getEffectiveProductPermissions,
  hasPlatformPermission,
  isRootDeveloperSession,
  SHOP_MODEL_PRESETS,
  SHOP_MODULES,
} from '../../lib/shopModules';
import {
  Customer,
  Employee,
  ProductPermissions,
  Shop,
  ShopCatalogKey,
  ShopModelType,
  ShopModuleKey,
  StaffMember,
  StaffRole,
} from '../../types';

interface Props {
  shop: Shop;
  initialSection?: 'details' | 'modules' | 'hr' | 'customers';
  onClose: () => void;
}

export const ShopControlDrawer: React.FC<Props> = ({
  shop,
  initialSection = 'modules',
  onClose,
}) => {
  const { session, refreshDeveloperWorkspace } = useApp();
  const [section, setSection] = useState<'details' | 'modules' | 'hr' | 'customers'>(initialSection);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const [detailsForm, setDetailsForm] = useState({
    name: shop.name,
    ownerName: shop.ownerName,
    mobile: shop.mobile,
    whatsapp: shop.whatsapp || shop.mobile,
    email: shop.email || '',
    address: shop.address,
    openingHours: shop.openingHours || '09:00 AM - 10:00 PM',
    invoiceHeader: shop.invoiceHeader || shop.name,
    invoiceFooter: shop.invoiceFooter || 'Thank you for your business.',
    invoiceSignature: shop.invoiceSignature || shop.ownerName,
    warehousesText: (shop.warehouses || ['Main Store']).join(', '),
    status: shop.status,
    businessType: inferShopCatalogKey(shop),
  });
  const [replaceCatalogOnTypeChange, setReplaceCatalogOnTypeChange] = useState(true);

  const [shopModel, setShopModel] = useState<ShopModelType>(shop.shopModel || 'Full ERP');
  const [enabledModules, setEnabledModules] = useState<ShopModuleKey[]>(() =>
    getEffectiveEnabledModules(shop)
  );
  const [productPerms, setProductPerms] = useState<ProductPermissions>(() =>
    getEffectiveProductPermissions(shop)
  );

  // HR & Staff Subcollection
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [empForm, setEmpForm] = useState({
    name: '',
    mobile: '',
    designation: 'Sales Staff',
    department: 'Operations',
    basicSalary: 12000,
  });
  const [staffForm, setStaffForm] = useState({
    name: '',
    username: '',
    password: '',
    mobile: '',
    role: 'Manager' as StaffRole,
  });
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [custEditForm, setCustEditForm] = useState({
    name: '',
    mobile: '',
    villageAddress: '',
    nidNumber: '',
    currentDue: 0,
  });

  const isRootDev = isRootDeveloperSession(session);
  const canEditShop = hasPlatformPermission(session, 'shops.edit');
  const canEditModules = hasPlatformPermission(session, 'shops.modules');
  const canToggleProdPerms = hasPlatformPermission(session, 'products.permissions');
  const canManageHr = hasPlatformPermission(session, 'hr.manage_any');
  const canManageCustomers = hasPlatformPermission(session, 'customers.manage_any');

  const loadSnapshot = async () => {
    const snap = await loadFullShopSnapshot(shop.id);
    setEmployees(snap.employees || []);
    setStaff(snap.staff || []);
    setCustomers(snap.customers || []);
  };

  useEffect(() => {
    loadSnapshot();
  }, [shop.id]);

  const recordAudit = async (
    moduleName: string,
    action: string,
    details: string,
    changes: string[],
    severity: 'info' | 'warning' = 'info'
  ) => {
    if (!session) return;
    await logShopActivity(
      shop.id,
      action,
      moduleName,
      session.actorName,
      session.role,
      `${details}${changes.length ? ` · ${changes.join('; ')}` : ''}`
    );
    if (!isRootDev) {
      await recordPlatformAuditNotification({
        actorName: session.actorName,
        actorUsername: session.actorUsername,
        actorRole: session.role,
        shopId: shop.id,
        shopCode: shop.shopCode,
        shopName: shop.name,
        module: moduleName,
        action,
        details,
        changes,
        severity,
      });
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditShop) return;
    setBusy(true);
    setNotice('');
    try {
      const warehouses = detailsForm.warehousesText
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean);
      const changes: string[] = [];
      if (detailsForm.name.trim() !== shop.name) changes.push(`Name: ${shop.name} -> ${detailsForm.name.trim()}`);
      if (detailsForm.ownerName.trim() !== shop.ownerName)
        changes.push(`Owner: ${shop.ownerName} -> ${detailsForm.ownerName.trim()}`);
      if (detailsForm.mobile.trim() !== shop.mobile)
        changes.push(`Mobile: ${shop.mobile} -> ${detailsForm.mobile.trim()}`);
      if (detailsForm.address.trim() !== shop.address)
        changes.push(`Location: ${shop.address} -> ${detailsForm.address.trim()}`);
      if (detailsForm.status !== shop.status) changes.push(`Status: ${shop.status} -> ${detailsForm.status}`);

      const prevBusinessType = inferShopCatalogKey(shop);
      const nextWarehouses = warehouses.length ? warehouses : ['Main Store'];
      await updateShopFields(shop.id, {
        name: detailsForm.name.trim(),
        ownerName: detailsForm.ownerName.trim(),
        mobile: detailsForm.mobile.trim(),
        whatsapp: detailsForm.whatsapp.trim() || detailsForm.mobile.trim(),
        email: detailsForm.email.trim(),
        address: detailsForm.address.trim(),
        openingHours: detailsForm.openingHours.trim(),
        invoiceHeader: detailsForm.invoiceHeader.trim(),
        invoiceFooter: detailsForm.invoiceFooter.trim(),
        invoiceSignature: detailsForm.invoiceSignature.trim(),
        warehouses: nextWarehouses,
        status: detailsForm.status,
        businessType: detailsForm.businessType,
      });

      if (detailsForm.businessType !== prevBusinessType) {
        const snap = await loadFullShopSnapshot(shop.id);
        if (replaceCatalogOnTypeChange) {
          for (const oldProd of snap.products || []) {
            await deleteShopSubdoc(shop.id, 'products', oldProd.id);
          }
        }
        const existingForTarget = (snap.products || []).filter(
          (p) => p.catalogKey === detailsForm.businessType || p.id.startsWith(`cat_${detailsForm.businessType}_`)
        );
        if (replaceCatalogOnTypeChange || existingForTarget.length === 0) {
          const freshItems = buildTemplateCatalogProducts(
            detailsForm.businessType,
            shop.id,
            shop.shopCode,
            undefined,
            ['pos', 'inventory', 'purchases', 'barcodes'],
            `${session?.actorName || 'Developer'} (${session?.role || 'Developer'})`,
            nextWarehouses[0]
          );
          for (const item of freshItems) {
            await upsertShopSubdoc(shop.id, 'products', item);
          }
          changes.push(
            `Catalog switched to ${getCatalogTemplateMeta(detailsForm.businessType).labelEn} (${freshItems.length} items)`
          );
        }
        localStorage.setItem(`dokanos_catalog_clean_v4_${shop.id}`, '1');
      }

      await recordAudit(
        'Shop Details',
        'SHOP_DETAILS_EDITED',
        `Updated shop details & settings for ${shop.name}`,
        changes.length ? changes : ['Updated contact/invoice/warehouse settings']
      );
      await refreshDeveloperWorkspace();
      setNotice('Shop details & settings updated cleanly.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPresetModel = (model: ShopModelType) => {
    setShopModel(model);
    if (model !== 'Custom') {
      setEnabledModules([...SHOP_MODEL_PRESETS[model].modules]);
    }
  };

  const handleSaveModules = async () => {
    setBusy(true);
    setNotice('');
    try {
      const patch: Partial<Shop> = {};
      const changes: string[] = [];
      if (canEditModules) {
        const finalMods = Array.from(new Set<ShopModuleKey>(['overview', ...enabledModules]));
        patch.shopModel = shopModel;
        patch.enabledModules = finalMods;
        changes.push(`Shop Model: ${shopModel}`);
        changes.push(`Enabled Modules (${finalMods.length}): ${finalMods.join(', ')}`);
      }
      if (canToggleProdPerms) {
        patch.productPermissions = productPerms;
        changes.push(
          `Product Permissions -> Add:${productPerms.canAdd ? 'Yes' : 'No'}, Edit:${productPerms.canEdit ? 'Yes' : 'No'}, Delete:${productPerms.canDelete ? 'Yes' : 'No'}`
        );
      }
      await updateShopFields(shop.id, patch);
      await recordAudit(
        'Shop Model & Modules',
        'SHOP_MODULES_OR_PERMS_UPDATED',
        `Configured shop model & module permissions for ${shop.name}`,
        changes,
        'warning'
      );
      await refreshDeveloperWorkspace();
      setNotice(`Saved Shop Model (${shopModel}) and module rules for ${shop.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageHr || !empForm.name.trim()) return;
    setBusy(true);
    try {
      const record: Employee = {
        id: makeId('emp'),
        shopId: shop.id,
        employeeCode: `EMP-${String(employees.length + 1).padStart(3, '0')}`,
        name: empForm.name.trim(),
        mobile: empForm.mobile.trim(),
        emergencyContact: '',
        gender: 'Male',
        dob: '1995-01-01',
        presentAddress: shop.address,
        permanentAddress: shop.address,
        nidNumber: '',
        joiningDate: todayISO(),
        designation: empForm.designation.trim() || 'Staff',
        department: empForm.department.trim() || 'Operations',
        basicSalary: Number(empForm.basicSalary) || 0,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'employees', record);
      await recordAudit(
        'Shop HR',
        'EMPLOYEE_ADDED',
        `Added employee ${record.name} to ${shop.name}`,
        [`Designation: ${record.designation}`, `Salary: ৳${record.basicSalary}`]
      );
      await loadSnapshot();
      await refreshDeveloperWorkspace();
      setEmpForm({ name: '', mobile: '', designation: 'Sales Staff', department: 'Operations', basicSalary: 12000 });
      setNotice(`Added employee "${record.name}" to ${shop.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageHr || !staffForm.name.trim() || !staffForm.username.trim() || staffForm.password.length < 6) return;
    setBusy(true);
    try {
      const hash = await hashPasswordOnServer(staffForm.password);
      const record: StaffMember = {
        id: makeId('stf'),
        shopId: shop.id,
        name: staffForm.name.trim(),
        username: staffForm.username.trim().toLowerCase(),
        passwordHash: hash,
        mobile: staffForm.mobile.trim(),
        role: staffForm.role,
        permissions: DEFAULT_ROLE_PERMISSIONS[staffForm.role] || DEFAULT_ROLE_PERMISSIONS.Manager,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'staff', record);
      await recordAudit(
        'Shop Staff Access',
        'STAFF_ACCOUNT_CREATED',
        `Created staff login "${record.username}" (${record.role}) in ${shop.name}`,
        [`Name: ${record.name}`, `Role: ${record.role}`]
      );
      await loadSnapshot();
      await refreshDeveloperWorkspace();
      setStaffForm({ name: '', username: '', password: '', mobile: '', role: 'Manager' });
      setNotice(`Created staff login "${record.username}" for ${shop.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCustomerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || !canManageCustomers) return;
    setBusy(true);
    try {
      const updated: Customer = {
        ...editingCustomer,
        name: custEditForm.name.trim(),
        mobile: custEditForm.mobile.trim(),
        villageAddress: custEditForm.villageAddress.trim(),
        address: custEditForm.villageAddress.trim() || editingCustomer.address,
        nidNumber: custEditForm.nidNumber.trim(),
        currentDue: Number(custEditForm.currentDue) || 0,
      };
      await upsertShopSubdoc(shop.id, 'customers', updated);
      await recordAudit(
        'Shop Customers',
        'CUSTOMER_EDITED_BY_ADMIN',
        `Edited customer ${updated.name} (${updated.customerCode}) in ${shop.name}`,
        [`Mobile: ${updated.mobile}`, `Due: ৳${updated.currentDue}`, `Village: ${updated.villageAddress || '—'}`]
      );
      await loadSnapshot();
      await refreshDeveloperWorkspace();
      setEditingCustomer(null);
      setNotice(`Updated customer "${updated.name}".`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="erp-modal-overlay">
      <div className="erp-modal-panel max-w-4xl space-y-5">
        <div className="sticky top-0 z-10 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 px-4 sm:px-6 py-3.5 bg-white/95 backdrop-blur-xs flex items-start justify-between gap-3 border-b border-slate-200 rounded-t-xl">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              Shop Control · {shop.name} ({shop.shopCode})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Model: <strong>{shop.shopModel || 'Full ERP'}</strong> · All Manager/HR changes generate audit notifications
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="erp-segmented w-full overflow-x-auto">
          {(canEditModules || canToggleProdPerms) && (
            <button
              type="button"
              onClick={() => setSection('modules')}
              className={`erp-segment-btn ${section === 'modules' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              <Boxes className="w-3.5 h-3.5 inline mr-1" />
              Shop Model & Modules
            </button>
          )}
          {canEditShop && (
            <button
              type="button"
              onClick={() => setSection('details')}
              className={`erp-segment-btn ${section === 'details' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              <Building2 className="w-3.5 h-3.5 inline mr-1" />
              Shop Details & Settings
            </button>
          )}
          {canManageHr && (
            <button
              type="button"
              onClick={() => setSection('hr')}
              className={`erp-segment-btn ${section === 'hr' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              <Users className="w-3.5 h-3.5 inline mr-1" />
              HR & Staff ({employees.length}/{staff.length})
            </button>
          )}
          {canManageCustomers && (
            <button
              type="button"
              onClick={() => setSection('customers')}
              className={`erp-segment-btn ${section === 'customers' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Customers ({customers.length})
            </button>
          )}
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
            {notice}
          </div>
        )}

        {/* SECTION 1: SHOP MODEL & MODULES */}
        {section === 'modules' && (canEditModules || canToggleProdPerms) && (
          <div className="space-y-4">
            {canEditModules && (
              <>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-900">1. Choose Shop Model Preset</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(Object.keys(SHOP_MODEL_PRESETS) as Exclude<ShopModelType, 'Custom'>[]).map((modelKey) => {
                      const preset = SHOP_MODEL_PRESETS[modelKey];
                      const active = shopModel === modelKey;
                      return (
                        <button
                          key={modelKey}
                          type="button"
                          onClick={() => handleApplyPresetModel(modelKey)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-900">{preset.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{preset.description}</div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setShopModel('Custom')}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        shopModel === 'Custom'
                          ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">Custom Model</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Manually select exact modules below.
                      </div>
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      2. Active Modules Allowed for This Shop ({enabledModules.length}/{SHOP_MODULES.length} enabled)
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShopModel('Full ERP');
                          setEnabledModules(SHOP_MODULES.map((m) => m.key));
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      >
                        Allow All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShopModel('Custom');
                          setEnabledModules(['overview']);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      >
                        Lock Optional
                      </button>
                    </div>
                  </div>

                  {Array.from(new Set(SHOP_MODULES.map((m) => m.groupEn))).map((groupName) => {
                    const groupMods = SHOP_MODULES.filter((m) => m.groupEn === groupName);
                    return (
                      <div key={groupName} className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                          {groupName}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                          {groupMods.map((mod) => {
                            const checked = mod.lockedOn || enabledModules.includes(mod.key);
                            return (
                              <label
                                key={mod.key}
                                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs min-w-0 ${
                                  mod.lockedOn
                                    ? 'bg-slate-100 border-slate-200'
                                    : checked
                                      ? 'bg-white border-emerald-300 cursor-pointer'
                                      : 'bg-white/60 border-slate-200 cursor-pointer opacity-80'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={mod.lockedOn}
                                  checked={checked}
                                  onChange={(e) => {
                                    setShopModel('Custom');
                                    if (e.target.checked) {
                                      setEnabledModules((prev) => Array.from(new Set([...prev, mod.key])));
                                    } else {
                                      setEnabledModules((prev) => prev.filter((k) => k !== mod.key));
                                    }
                                  }}
                                  className="rounded border-slate-300 text-emerald-700"
                                />
                                <span className="truncate font-medium text-slate-800">{mod.labelEn}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {canToggleProdPerms && (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>3. Shop Product Catalog Modification Permissions (Locked by Default)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'canAdd', label: 'Allow Shop Owner to Add Products' },
                      { key: 'canEdit', label: 'Allow Shop Owner to Edit Products' },
                      { key: 'canDelete', label: 'Allow Shop Owner to Delete Products' },
                    ] as { key: keyof ProductPermissions; label: string }[]
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-amber-200 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={productPerms[item.key]}
                        onChange={(e) =>
                          setProductPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      <span className="font-medium text-slate-800">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={onClose} className="erp-btn-secondary">
                Close
              </button>
              <button type="button" disabled={busy} onClick={handleSaveModules} className="erp-btn-primary">
                {busy ? 'Saving...' : 'Save Shop Model & Rules'}
              </button>
            </div>
          </div>
        )}

        {/* SECTION 2: SHOP DETAILS & SETTINGS */}
        {section === 'details' && canEditShop && (
          <form onSubmit={handleSaveDetails} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
              <input
                type="text"
                value={detailsForm.name}
                onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
                className="erp-input"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Owner / Manager Name</label>
              <input
                type="text"
                value={detailsForm.ownerName}
                onChange={(e) => setDetailsForm({ ...detailsForm, ownerName: e.target.value })}
                className="erp-input"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile</label>
              <input
                type="text"
                value={detailsForm.mobile}
                onChange={(e) => setDetailsForm({ ...detailsForm, mobile: e.target.value })}
                className="erp-input font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
              <input
                type="text"
                value={detailsForm.whatsapp}
                onChange={(e) => setDetailsForm({ ...detailsForm, whatsapp: e.target.value })}
                className="erp-input font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Address / Location</label>
              <input
                type="text"
                value={detailsForm.address}
                onChange={(e) => setDetailsForm({ ...detailsForm, address: e.target.value })}
                className="erp-input"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Opening Hours</label>
              <input
                type="text"
                value={detailsForm.openingHours}
                onChange={(e) => setDetailsForm({ ...detailsForm, openingHours: e.target.value })}
                className="erp-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account Status</label>
              <select
                value={detailsForm.status}
                onChange={(e) => setDetailsForm({ ...detailsForm, status: e.target.value as Shop['status'] })}
                className="erp-select"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Business Type (Managed Catalog)</label>
              <select
                value={detailsForm.businessType}
                onChange={(e) => setDetailsForm({ ...detailsForm, businessType: e.target.value as ShopCatalogKey })}
                className="erp-select"
              >
                {ALL_SHOP_CATALOG_KEYS.map((catKey) => {
                  const meta = getCatalogTemplateMeta(catKey);
                  return (
                    <option key={catKey} value={catKey}>
                      {meta.labelEn} ({meta.labelBn}) · {getCatalogItemCount(catKey)} items
                    </option>
                  );
                })}
              </select>
              {detailsForm.businessType !== inferShopCatalogKey(shop) && (
                <label className="mt-2 flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceCatalogOnTypeChange}
                    onChange={(e) => setReplaceCatalogOnTypeChange(e.target.checked)}
                    className="rounded border-amber-400 text-emerald-700"
                  />
                  <span>
                    Replace existing products with ONLY{' '}
                    <strong>{getCatalogTemplateMeta(detailsForm.businessType).labelEn}</strong> items
                  </span>
                </label>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Warehouses (comma-separated)</label>
              <input
                type="text"
                value={detailsForm.warehousesText}
                onChange={(e) => setDetailsForm({ ...detailsForm, warehousesText: e.target.value })}
                className="erp-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Header</label>
              <input
                type="text"
                value={detailsForm.invoiceHeader}
                onChange={(e) => setDetailsForm({ ...detailsForm, invoiceHeader: e.target.value })}
                className="erp-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Signature</label>
              <input
                type="text"
                value={detailsForm.invoiceSignature}
                onChange={(e) => setDetailsForm({ ...detailsForm, invoiceSignature: e.target.value })}
                className="erp-input"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={onClose} className="erp-btn-secondary">
                Close
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                {busy ? 'Saving...' : 'Save Shop Changes'}
              </button>
            </div>
          </form>
        )}

        {/* SECTION 3: HR & STAFF */}
        {section === 'hr' && canManageHr && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form onSubmit={handleAddEmployee} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-900">Quick Add HR Employee</div>
                <input
                  type="text"
                  value={empForm.name}
                  onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                  placeholder="Employee Name *"
                  className="erp-input"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={empForm.mobile}
                    onChange={(e) => setEmpForm({ ...empForm, mobile: e.target.value })}
                    placeholder="Mobile *"
                    className="erp-input font-mono"
                    required
                  />
                  <input
                    type="number"
                    value={empForm.basicSalary}
                    onChange={(e) => setEmpForm({ ...empForm, basicSalary: Number(e.target.value) })}
                    placeholder="Salary"
                    className="erp-input font-mono-num"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={empForm.designation}
                    onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                    placeholder="Designation"
                    className="erp-input"
                  />
                  <input
                    type="text"
                    value={empForm.department}
                    onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })}
                    placeholder="Department"
                    className="erp-input"
                  />
                </div>
                <button type="submit" disabled={busy} className="erp-btn-primary w-full justify-center">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Employee</span>
                </button>
              </form>

              <form onSubmit={handleAddStaffLogin} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-900">Quick Add Shop Staff Login</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={staffForm.name}
                    onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                    placeholder="Staff Name *"
                    className="erp-input"
                    required
                  />
                  <select
                    value={staffForm.role}
                    onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as StaffRole })}
                    className="erp-select"
                  >
                    <option value="Manager">Manager</option>
                    <option value="HR Manager">HR Manager</option>
                    <option value="Cashier">Cashier</option>
                    <option value="Inventory Manager">Inventory Manager</option>
                    <option value="Accountant">Accountant</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={staffForm.username}
                    onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                    placeholder="Username *"
                    className="erp-input font-mono"
                    required
                  />
                  <input
                    type="text"
                    value={staffForm.password}
                    onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                    placeholder="Password (min 6) *"
                    className="erp-input font-mono"
                    required
                  />
                </div>
                <button type="submit" disabled={busy} className="erp-btn-dark w-full justify-center">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Staff Login</span>
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="erp-card overflow-hidden">
                <div className="erp-card-header">
                  <span className="text-xs font-semibold text-slate-900">Employees ({employees.length})</span>
                </div>
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {employees.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">No employees yet.</div>
                  ) : (
                    employees.map((emp) => (
                      <div key={emp.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900">{emp.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {emp.designation} · {emp.mobile} · ৳{emp.basicSalary}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteShopSubdoc(shop.id, 'employees', emp.id);
                            await recordAudit('Shop HR', 'EMPLOYEE_REMOVED', `Removed employee ${emp.name} from ${shop.name}`, [emp.employeeCode], 'warning');
                            await loadSnapshot();
                            await refreshDeveloperWorkspace();
                          }}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="erp-card overflow-hidden">
                <div className="erp-card-header">
                  <span className="text-xs font-semibold text-slate-900">Staff Login Accounts ({staff.length})</span>
                </div>
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {staff.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">No staff accounts yet.</div>
                  ) : (
                    staff.map((st) => (
                      <div key={st.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {st.name} <span className="font-mono text-slate-500">({st.username})</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {st.role} · {st.status}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = st.status === 'active' ? 'inactive' : 'active';
                            await upsertShopSubdoc(shop.id, 'staff', { ...st, status: nextStatus });
                            await recordAudit(
                              'Shop Staff Access',
                              'STAFF_STATUS_CHANGED',
                              `Set staff ${st.username} to ${nextStatus} in ${shop.name}`,
                              [`Status: ${nextStatus}`]
                            );
                            await loadSnapshot();
                            await refreshDeveloperWorkspace();
                          }}
                          className="px-2 py-1 text-[11px] border border-slate-200 rounded hover:bg-slate-50"
                        >
                          {st.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 4: CUSTOMERS QUICK EDIT */}
        {section === 'customers' && canManageCustomers && (
          <div className="space-y-4">
            {editingCustomer && (
              <form onSubmit={handleSaveCustomerEdit} className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={custEditForm.name}
                    onChange={(e) => setCustEditForm({ ...custEditForm, name: e.target.value })}
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={custEditForm.mobile}
                    onChange={(e) => setCustEditForm({ ...custEditForm, mobile: e.target.value })}
                    className="erp-input font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Current Due (৳)</label>
                  <input
                    type="number"
                    step="any"
                    value={custEditForm.currentDue}
                    onChange={(e) => setCustEditForm({ ...custEditForm, currentDue: Number(e.target.value) })}
                    className="erp-input font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Village Address / NID</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={custEditForm.villageAddress}
                      onChange={(e) => setCustEditForm({ ...custEditForm, villageAddress: e.target.value })}
                      placeholder="Village Address"
                      className="erp-input"
                    />
                    <input
                      type="text"
                      value={custEditForm.nidNumber}
                      onChange={(e) => setCustEditForm({ ...custEditForm, nidNumber: e.target.value })}
                      placeholder="NID Number"
                      className="erp-input font-mono"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditingCustomer(null)} className="erp-btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="erp-btn-primary">
                    Update
                  </button>
                </div>
              </form>
            )}

            <div className="erp-card overflow-hidden">
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Code & Name</th>
                      <th className="erp-th">Phone</th>
                      <th className="erp-th">Village / Address</th>
                      <th className="erp-th text-right">Due (৳)</th>
                      <th className="erp-th text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="erp-td font-medium text-slate-900">
                          {c.name} <span className="font-mono text-slate-400">({c.customerCode})</span>
                        </td>
                        <td className="erp-td font-mono text-slate-700">{c.mobile}</td>
                        <td className="erp-td text-slate-600">{c.villageAddress || c.address || '—'}</td>
                        <td className="erp-td text-right font-mono-num font-semibold text-rose-700">৳{c.currentDue}</td>
                        <td className="erp-td text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCustomer(c);
                              setCustEditForm({
                                name: c.name,
                                mobile: c.mobile,
                                villageAddress: c.villageAddress || c.address || '',
                                nidNumber: c.nidNumber || '',
                                currentDue: c.currentDue,
                              });
                            }}
                            className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 text-slate-700"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
