import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  Boxes,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Database,
  DatabaseBackup,
  Download,
  Edit3,
  FileText,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hashPasswordOnServer } from '../lib/api';
import { seedIsolatedDemoShopData } from '../lib/demoSeed';
import {
  compressImageFileToDataUrl,
  exportJsonBackup,
  exportRowsToExcel,
} from '../lib/exportUtils';
import { ensureSampleTestShopsAndData } from '../lib/testDataSeed';
import {
  createShopAccount,
  createSubscriptionRecord,
  deleteShopAccount,
  deleteShopSubdoc,
  loadFullShopSnapshot,
  makeId,
  markAllPlatformNotificationsRead,
  markPlatformNotificationRead,
  recordPlatformAuditNotification,
  savePlatformConfig,
  updateShopFields,
  upsertShopSubdoc,
} from '../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../lib/i18n';
import {
  DEFAULT_COUNTRY_TAX,
  getCountryTaxConfig,
  SUPPORTED_COUNTRIES,
} from '../lib/countryTax';
import {
  ALL_SHOP_CATALOG_KEYS,
  buildTemplateCatalogProducts,
  getCatalogItemCount,
  getCatalogTemplateMeta,
  inferShopCatalogKey,
} from '../lib/shopCatalogTemplates';
import {
  canAccessShopInControlPlane,
  DEFAULT_PRODUCT_PERMISSIONS,
  getEffectiveEnabledModules,
  hasPlatformPermission,
  isRootDeveloperSession,
  SHOP_MODEL_PRESETS,
} from '../lib/shopModules';
import { sanitizeShopForClient, sanitizeStaffForClient } from '../lib/tenantSecurity';
import { readInitialPortalTab, useBackLayer, usePortalHistory } from '../lib/usePortalHistory';
import { Shop, ShopCatalogKey, ShopModelType, SubscriptionStatus } from '../types';
import { DeveloperProductControl } from './developer/DeveloperProductControl';
import { DeveloperPurchaseRequests } from './developer/DeveloperPurchaseRequests';
import { PlatformManagersPanel } from './developer/PlatformManagersPanel';
import { ShopControlDrawer } from './developer/ShopControlDrawer';
import { LogoutConfirmModal } from './LogoutConfirmModal';

type DevTab =
  | 'overview'
  | 'shops'
  | 'products'
  | 'prnControl'
  | 'poControl'
  | 'grnControl'
  | 'transferOutControl'
  | 'transferInControl'
  | 'purchaseRequests'
  | 'managers'
  | 'subscriptions'
  | 'demos'
  | 'notifications'
  | 'backups'
  | 'settings';

const DEV_TAB_IDS: readonly DevTab[] = [
  'overview',
  'shops',
  'products',
  'prnControl',
  'poControl',
  'grnControl',
  'transferOutControl',
  'transferInControl',
  'purchaseRequests',
  'managers',
  'subscriptions',
  'demos',
  'notifications',
  'backups',
  'settings',
];

export const DeveloperDashboard: React.FC = () => {
  const {
    firebaseUser,
    session,
    setSession,
    language,
    setLanguage,
    platformConfig,
    allShops,
    subscriptions,
    platformUsers,
    platformNotifications,
    refreshDeveloperWorkspace,
    disconnectAccount,
    loadShopWorkspace,
  } = useApp();

  const [tab, setTab] = useState<DevTab>(() =>
    readInitialPortalTab<DevTab>('dev', 'overview', DEV_TAB_IDS)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const isSidebarOpen = mobileMenuOpen || sidebarExpanded;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'suspended'>('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Control Drawer & Product Target
  const [controlShop, setControlShop] = useState<Shop | null>(null);
  const [controlInitialSection, setControlInitialSection] = useState<'details' | 'modules' | 'hr' | 'customers'>('modules');
  const [productControlShopId, setProductControlShopId] = useState<string>('');

  // Create / Edit Shop Modal
  const [showShopModal, setShowShopModal] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const [shopForm, setShopForm] = useState({
    name: '',
    shopCode: '',
    ownerName: '',
    ownerEmail: '',
    mobile: '',
    whatsapp: '',
    email: '',
    address: '',
    username: '',
    password: '',
    subscriptionPlan: 'Standard Monthly',
    subscriptionStart: todayISO(),
    subscriptionEnd: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    subscriptionAmount: 1500,
    shopModel: 'Full ERP' as ShopModelType,
    businessType: 'mudi_dokan' as ShopCatalogKey,
    countryCode: DEFAULT_COUNTRY_TAX.code,
    taxRate: DEFAULT_COUNTRY_TAX.taxRate,
  });
  const [businessTypeManual, setBusinessTypeManual] = useState(false);
  const [replaceCatalogOnTypeChange, setReplaceCatalogOnTypeChange] = useState(true);

  // Generated credential banner
  const [createdCredentials, setCreatedCredentials] = useState<{
    shopCode: string;
    username: string;
    password: string;
  } | null>(null);

  // Password Reset Modal
  const [resetShop, setResetShop] = useState<Shop | null>(null);
  const [newShopPass, setNewShopPass] = useState('');

  usePortalHistory<DevTab>({
    portal: 'dev',
    activeTab: tab,
    defaultTab: 'overview',
    validTabs: DEV_TAB_IDS,
    onRestoreTab: setTab,
  });

  useBackLayer(isSidebarOpen, () => {
    setMobileMenuOpen(false);
    setSidebarExpanded(false);
  });
  useBackLayer(Boolean(controlShop), () => setControlShop(null));
  useBackLayer(showShopModal, () => setShowShopModal(false));
  useBackLayer(Boolean(resetShop), () => setResetShop(null));
  useBackLayer(showLogoutConfirm, () => setShowLogoutConfirm(false));

  // Extend Subscription Modal
  const [subShop, setSubShop] = useState<Shop | null>(null);
  const [subExtendDays, setSubExtendDays] = useState(30);
  const [subPlanName, setSubPlanName] = useState('Standard Monthly');
  const [subAmount, setSubAmount] = useState(1500);

  // Demo Creation Modal
  const [demoName, setDemoName] = useState('Dhaka Retail Sandbox');
  const [demoHours, setDemoHours] = useState(24);

  // Individual Shop Report Drawer
  const [reportShop, setReportShop] = useState<Shop | null>(null);

  const DEFAULT_DEV_AVATAR = '/src/assets/images/avatar_developer_admin_1796679891622.jpg';

  // Developer Profile Form
  const [devForm, setDevForm] = useState({
    platformName: platformConfig?.platformName || 'DokanOS Multi-Shop SaaS',
    developerName: platformConfig?.developerName || 'Platform Administrator',
    developerUsername: platformConfig?.developerUsername || 'developer',
    developerAvatarUrl: platformConfig?.developerAvatarUrl || '',
    supportMobile: platformConfig?.supportMobile || '01700000000',
    defaultDemoHours: platformConfig?.defaultDemoHours || 24,
    newDevPassword: '',
  });
  const [avatarError, setAvatarError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (!platformConfig) return;
    setDevForm((prev) => ({
      ...prev,
      platformName: platformConfig.platformName || prev.platformName,
      developerName: platformConfig.developerName || prev.developerName,
      developerUsername: platformConfig.developerUsername || prev.developerUsername,
      developerAvatarUrl: platformConfig.developerAvatarUrl || '',
      supportMobile: platformConfig.supportMobile || prev.supportMobile,
      defaultDemoHours: platformConfig.defaultDemoHours || prev.defaultDemoHours,
    }));
  }, [platformConfig]);

  const activeDevAvatar =
    devForm.developerAvatarUrl || platformConfig?.developerAvatarUrl || DEFAULT_DEV_AVATAR;

  const isRootDev = isRootDeveloperSession(session);
  const accessibleShops = useMemo(
    () => allShops.filter((s) => canAccessShopInControlPlane(session, s.id)),
    [allShops, session]
  );
  const realShops = useMemo(() => accessibleShops.filter((s) => !s.isDemo), [accessibleShops]);
  const demoShops = useMemo(() => accessibleShops.filter((s) => s.isDemo), [accessibleShops]);
  const unreadAuditCount = useMemo(
    () => platformNotifications.filter((n) => !n.read).length,
    [platformNotifications]
  );

  const filteredRealShops = useMemo(() => {
    return realShops.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.shopCode.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.mobile.includes(q) ||
        s.username.toLowerCase().includes(q)
      );
    });
  }, [realShops, statusFilter, search]);

  const metrics = useMemo(() => {
    const activeCount = realShops.filter((s) => s.status === 'active').length;
    const inactiveCount = realShops.filter((s) => s.status !== 'active').length;
    const totalSalesAcrossShops = realShops.reduce((acc, s) => acc + (s.totalSalesAmount || 0), 0);
    const expiringSoon = realShops.filter((s) => {
      if (!s.subscriptionEnd) return false;
      const diff = new Date(s.subscriptionEnd).getTime() - Date.now();
      return diff > 0 && diff <= 7 * 86400000;
    });
    const expiredSubs = realShops.filter((s) => {
      if (!s.subscriptionEnd) return false;
      return new Date(s.subscriptionEnd).getTime() < Date.now() || s.subscriptionStatus === 'expired';
    });
    return {
      totalShops: realShops.length,
      activeCount,
      inactiveCount,
      totalSalesAcrossShops,
      expiringSoon,
      expiredSubs,
    };
  }, [realShops]);

  const generateNextShopCreds = () => {
    let nextNum = realShops.length + 1;
    let code = `SHOP${String(nextNum).padStart(3, '0')}`;
    const existingCodes = new Set(allShops.map((s) => s.shopCode.toUpperCase()));
    while (existingCodes.has(code)) {
      nextNum += 1;
      code = `SHOP${String(nextNum).padStart(3, '0')}`;
    }
    const randomPass = `Shop@${Math.floor(1000 + Math.random() * 9000)}`;
    setEditingShop(null);
    setBusinessTypeManual(false);
    setReplaceCatalogOnTypeChange(true);
    setShopForm({
      name: '',
      shopCode: code,
      ownerName: '',
      ownerEmail: '',
      mobile: '',
      whatsapp: '',
      email: '',
      address: '',
      username: code.toLowerCase(),
      password: randomPass,
      subscriptionPlan: 'Standard Monthly',
      subscriptionStart: todayISO(),
      subscriptionEnd: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      subscriptionAmount: 1500,
      shopModel: 'Full ERP',
      businessType: 'mudi_dokan',
      countryCode: DEFAULT_COUNTRY_TAX.code,
      taxRate: DEFAULT_COUNTRY_TAX.taxRate,
    });
    setShowShopModal(true);
  };

  const openEditShop = (shop: Shop) => {
    setEditingShop(shop);
    setBusinessTypeManual(true);
    setReplaceCatalogOnTypeChange(true);
    setShopForm({
      name: shop.name,
      shopCode: shop.shopCode,
      ownerName: shop.ownerName,
      ownerEmail: shop.ownerEmail || '',
      mobile: shop.mobile,
      whatsapp: shop.whatsapp,
      email: shop.email,
      address: shop.address,
      username: shop.username,
      password: '',
      subscriptionPlan: shop.subscriptionPlan,
      subscriptionStart: shop.subscriptionStart,
      subscriptionEnd: shop.subscriptionEnd,
      subscriptionAmount: 1500,
      shopModel: shop.shopModel || 'Full ERP',
      businessType: inferShopCatalogKey(shop),
      countryCode: getCountryTaxConfig(shop.countryCode || shop.countryName).code,
      taxRate:
        typeof shop.taxRate === 'number'
          ? shop.taxRate
          : getCountryTaxConfig(shop.countryCode || shop.countryName).taxRate,
    });
    setShowShopModal(true);
  };

  const auditManagerAction = async (
    targetShop: Pick<Shop, 'id' | 'shopCode' | 'name'>,
    module: string,
    action: string,
    details: string,
    changes: string[] = [],
    severity: 'info' | 'warning' | 'critical' = 'info'
  ) => {
    if (!session || isRootDev) return;
    await recordPlatformAuditNotification({
      actorName: session.actorName,
      actorUsername: session.actorUsername,
      actorRole: session.role,
      shopId: targetShop.id,
      shopCode: targetShop.shopCode,
      shopName: targetShop.name,
      module,
      action,
      details,
      changes,
      severity,
    });
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    const actorUid = firebaseUser?.uid || 'local-developer';
    setBusy(true);
    setNotice('');
    try {
      if (editingShop) {
        const changes: string[] = [];
        if (shopForm.name.trim() !== editingShop.name) changes.push(`Name: ${editingShop.name} -> ${shopForm.name.trim()}`);
        if (shopForm.mobile.trim() !== editingShop.mobile) changes.push(`Mobile: ${editingShop.mobile} -> ${shopForm.mobile.trim()}`);
        if (shopForm.address.trim() !== editingShop.address) changes.push(`Address: ${editingShop.address} -> ${shopForm.address.trim()}`);
        const prevBusinessType = inferShopCatalogKey(editingShop);
        const countryCfg = getCountryTaxConfig(shopForm.countryCode);
        await updateShopFields(editingShop.id, {
          name: shopForm.name.trim(),
          ownerName: shopForm.ownerName.trim() || 'Shop Manager',
          ownerEmail: shopForm.ownerEmail.trim(),
          mobile: shopForm.mobile.trim(),
          whatsapp: shopForm.whatsapp.trim() || shopForm.mobile.trim(),
          email: shopForm.email.trim(),
          address: shopForm.address.trim(),
          subscriptionPlan: shopForm.subscriptionPlan,
          subscriptionStart: shopForm.subscriptionStart,
          subscriptionEnd: shopForm.subscriptionEnd,
          businessType: shopForm.businessType,
          countryCode: countryCfg.code,
          countryName: countryCfg.name,
          currency: countryCfg.currencyCode,
          currencySymbol: countryCfg.currencySymbol,
          taxLabel: countryCfg.taxLabel,
          taxRate: Math.max(0, Number(shopForm.taxRate) || 0),
        });
        if (shopForm.businessType !== prevBusinessType) {
          const snap = await loadFullShopSnapshot(editingShop.id);
          if (replaceCatalogOnTypeChange) {
            for (const oldProd of snap.products || []) {
              await deleteShopSubdoc(editingShop.id, 'products', oldProd.id);
            }
          }
          const existingForTarget = (snap.products || []).filter(
            (p) => p.catalogKey === shopForm.businessType || p.id.startsWith(`cat_${shopForm.businessType}_`)
          );
          if (replaceCatalogOnTypeChange || existingForTarget.length === 0) {
            const freshItems = buildTemplateCatalogProducts(
              shopForm.businessType,
              editingShop.id,
              editingShop.shopCode,
              undefined,
              ['pos', 'inventory', 'purchases', 'barcodes'],
              `${session?.actorName || 'Developer'} (${session?.role || 'Developer'})`,
              editingShop.warehouses?.[0] || 'Main Store'
            );
            for (const item of freshItems) {
              await upsertShopSubdoc(editingShop.id, 'products', item);
            }
            changes.push(
              `Catalog switched to ${getCatalogTemplateMeta(shopForm.businessType).labelEn} (${freshItems.length} items)`
            );
          }
          localStorage.setItem(`dokanos_catalog_clean_v4_${editingShop.id}`, '1');
        }
        await auditManagerAction(
          editingShop,
          'Shop Profile',
          'SHOP_UPDATED',
          `Edited shop account details for ${editingShop.name}`,
          changes.length ? changes : ['Updated profile/subscription dates']
        );
        setNotice(`Updated shop "${shopForm.name}" successfully.`);
      } else {
        const cleanName = shopForm.name.trim();
        const cleanMobile = shopForm.mobile.trim();
        const cleanAddress = shopForm.address.trim();
        const selectedModel = shopForm.shopModel === 'Custom' ? 'Full ERP' : shopForm.shopModel;
        const modelModules = SHOP_MODEL_PRESETS[selectedModel].modules;
        const catalogMeta = getCatalogTemplateMeta(shopForm.businessType);
        const countryCfg = getCountryTaxConfig(shopForm.countryCode);
        const created = await createShopAccount({
          name: cleanName,
          shopCode: shopForm.shopCode,
          ownerName: `${cleanName} Manager`,
          ownerUid: actorUid,
          ownerEmail: '',
          mobile: cleanMobile,
          whatsapp: cleanMobile,
          email: '',
          address: cleanAddress,
          username: shopForm.username,
          password: shopForm.password,
          subscriptionPlan: shopForm.subscriptionPlan,
          subscriptionStart: shopForm.subscriptionStart,
          subscriptionEnd: shopForm.subscriptionEnd,
          subscriptionAmount: Number(shopForm.subscriptionAmount) || 0,
          shopModel: selectedModel,
          businessType: shopForm.businessType,
          enabledModules: modelModules,
          productPermissions: { ...DEFAULT_PRODUCT_PERMISSIONS },
          countryCode: countryCfg.code,
          countryName: countryCfg.name,
          currency: countryCfg.currencyCode,
          currencySymbol: countryCfg.currencySymbol,
          taxLabel: countryCfg.taxLabel,
          taxRate: Math.max(0, Number(shopForm.taxRate) || 0),
        });
        await auditManagerAction(
          created,
          'Shop Provisioning',
          'SHOP_CREATED',
          `Created new shop ${created.name} (${created.shopCode})`,
          [
            `Type: ${catalogMeta.labelEn}`,
            `Model: ${selectedModel}`,
            `Mobile: ${cleanMobile}`,
            `Location: ${cleanAddress}`,
          ]
        );
        setCreatedCredentials({
          shopCode: created.shopCode,
          username: created.username,
          password: shopForm.password,
        });
        setNotice(
          `Created ${catalogMeta.labelEn} "${created.name}" (${created.shopCode}) with ${selectedModel} model & tailored catalog.`
        );
      }
      setShowShopModal(false);
      await refreshDeveloperWorkspace();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Failed to save shop.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleShopStatus = async (shop: Shop, nextStatus: 'active' | 'inactive' | 'suspended') => {
    setBusy(true);
    try {
      await updateShopFields(shop.id, { status: nextStatus });
      await auditManagerAction(
        shop,
        'Shop Status',
        'SHOP_STATUS_CHANGED',
        `Changed ${shop.name} status from ${shop.status} to ${nextStatus}`,
        [`Status: ${shop.status} -> ${nextStatus}`],
        'warning'
      );
      await refreshDeveloperWorkspace();
      setNotice(`${shop.name} status changed to ${nextStatus}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteShop = async (shop: Shop) => {
    setBusy(true);
    try {
      await deleteShopAccount(shop.id);
      await auditManagerAction(
        shop,
        'Shop Accounts',
        'SHOP_DELETED',
        `Deleted shop account ${shop.name} (${shop.shopCode})`,
        [`Shop Code: ${shop.shopCode}`],
        'critical'
      );
      await refreshDeveloperWorkspace();
      setNotice(`Deleted shop "${shop.name}" and its isolated data.`);
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetShop || newShopPass.length < 6) return;
    setBusy(true);
    try {
      const hash = await hashPasswordOnServer(newShopPass);
      await updateShopFields(resetShop.id, { passwordHash: hash });
      await auditManagerAction(
        resetShop,
        'Security',
        'SHOP_PASSWORD_RESET',
        `Reset login password for ${resetShop.name} (${resetShop.username})`,
        [`Username: ${resetShop.username}`],
        'warning'
      );
      setNotice(`Password reset for ${resetShop.name} (${resetShop.username}).`);
      setResetShop(null);
      setNewShopPass('');
      await refreshDeveloperWorkspace();
    } finally {
      setBusy(false);
    }
  };

  const handleExtendSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subShop) return;
    setBusy(true);
    try {
      const baseDate =
        subShop.subscriptionEnd && new Date(subShop.subscriptionEnd).getTime() > Date.now()
          ? new Date(subShop.subscriptionEnd)
          : new Date();
      const newEnd = new Date(baseDate.getTime() + subExtendDays * 86400000).toISOString().slice(0, 10);
      await updateShopFields(subShop.id, {
        subscriptionPlan: subPlanName,
        subscriptionEnd: newEnd,
        subscriptionStatus: 'active',
        status: 'active',
      });
      await createSubscriptionRecord({
        shopId: subShop.id,
        shopName: subShop.name,
        plan: subPlanName,
        amount: Number(subAmount) || 0,
        startDate: todayISO(),
        endDate: newEnd,
        status: 'active',
        paymentMethod: 'Bank',
        note: `Extended by ${subExtendDays} days`,
        createdAt: new Date().toISOString(),
      });
      await auditManagerAction(
        subShop,
        'Subscriptions',
        'SUBSCRIPTION_EXTENDED',
        `Extended subscription for ${subShop.name} by ${subExtendDays} days`,
        [`Plan: ${subPlanName}`, `New Expiry: ${newEnd}`, `Amount: ৳${subAmount}`]
      );
      await refreshDeveloperWorkspace();
      setNotice(`Extended ${subShop.name} subscription to ${formatBDDate(newEnd, language)}.`);
      setSubShop(null);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSubscriptionStatus = async (shop: Shop, status: SubscriptionStatus) => {
    setBusy(true);
    try {
      await updateShopFields(shop.id, {
        subscriptionStatus: status,
        status: status === 'active' ? 'active' : 'suspended',
      });
      await auditManagerAction(
        shop,
        'Subscriptions',
        'SUBSCRIPTION_STATUS_CHANGED',
        `Marked ${shop.name} subscription as ${status}`,
        [`Status: ${status}`],
        'warning'
      );
      await refreshDeveloperWorkspace();
      setNotice(`${shop.name} subscription marked ${status}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDemoShop = async (e: React.FormEvent) => {
    e.preventDefault();
    const actorUid = firebaseUser?.uid || 'local-developer';
    setBusy(true);
    try {
      const code = `DEMO${String(demoShops.length + 1).padStart(3, '0')}`;
      const id = makeId('demo');
      const { shop, demoPassword } = await seedIsolatedDemoShopData(
        id,
        code,
        demoName.trim() || `Demo Mart ${demoShops.length + 1}`,
        actorUid,
        Number(demoHours) || 24
      );
      setCreatedCredentials({
        shopCode: shop.shopCode,
        username: shop.username,
        password: demoPassword,
      });
      await refreshDeveloperWorkspace();
      setNotice(`Created isolated Demo Account "${shop.name}" (expires in ${demoHours}h).`);
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async (demo: Shop) => {
    const actorUid = firebaseUser?.uid || 'local-developer';
    setBusy(true);
    try {
      await deleteShopAccount(demo.id);
      const { demoPassword } = await seedIsolatedDemoShopData(
        demo.id,
        demo.shopCode,
        demo.name,
        actorUid,
        platformConfig?.defaultDemoHours || 24
      );
      setCreatedCredentials({
        shopCode: demo.shopCode,
        username: demo.username,
        password: demoPassword,
      });
      await refreshDeveloperWorkspace();
      setNotice(`Reset sample data for Demo Account "${demo.name}".`);
    } finally {
      setBusy(false);
    }
  };

  const handleAutoResetExpiredDemos = async () => {
    const actorUid = firebaseUser?.uid || 'local-developer';
    setBusy(true);
    try {
      const expired = demoShops.filter((d) => d.demoExpiresAt && Date.now() > d.demoExpiresAt);
      for (const demo of expired) {
        await deleteShopAccount(demo.id);
        await seedIsolatedDemoShopData(
          demo.id,
          demo.shopCode,
          demo.name,
          actorUid,
          platformConfig?.defaultDemoHours || 24
        );
      }
      await refreshDeveloperWorkspace();
      setNotice(`Auto-reset ${expired.length} expired demo account(s).`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportFullBackup = async () => {
    setBusy(true);
    try {
      const shopSnapshots = await Promise.all(allShops.map((s) => loadFullShopSnapshot(s.id)));
      const sanitizedSnapshots = shopSnapshots.map((snap) => ({
        ...snap,
        shop: snap.shop ? sanitizeShopForClient(snap.shop) : null,
        staff: snap.staff.map(sanitizeStaffForClient),
      }));
      const backupPayload = {
        exportedAt: new Date().toISOString(),
        platformConfig,
        subscriptions,
        shops: sanitizedSnapshots,
      };
      exportJsonBackup(backupPayload, `dokanos-full-backup-${todayISO()}`);
      if (platformConfig) {
        await savePlatformConfig({
          ...platformConfig,
          lastBackupAt: new Date().toISOString(),
        });
        await refreshDeveloperWorkspace();
      }
      setNotice('Full platform JSON database backup downloaded.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeveloperAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError(
        language === 'bn'
          ? 'শুধুমাত্র JPG, PNG বা WebP ছবি নির্বাচন করুন।'
          : 'Please select a JPG, PNG, or WebP image file.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setAvatarError(
        language === 'bn'
          ? 'ছবির সাইজ ৮ MB এর বেশি হওয়া যাবে না।'
          : 'Image size must be 8 MB or smaller.'
      );
      return;
    }
    setAvatarError('');
    setUploadingAvatar(true);
    try {
      let dataUrl = await compressImageFileToDataUrl(file, 320, 0.78);
      if (dataUrl.length > 155000) {
        dataUrl = await compressImageFileToDataUrl(file, 220, 0.62);
      }
      if (dataUrl.length > 158000) {
        setAvatarError(
          language === 'bn'
            ? 'ছবিটি অনেক বড়। অনুগ্রহ করে ছোট ছবি ব্যবহার করুন।'
            : 'Compressed image is still too large. Please pick a smaller image.'
        );
        return;
      }
      setDevForm((prev) => ({ ...prev, developerAvatarUrl: dataUrl }));
      if (platformConfig) {
        await savePlatformConfig({
          ...platformConfig,
          developerAvatarUrl: dataUrl,
        });
        await refreshDeveloperWorkspace();
        setNotice(
          language === 'bn'
            ? 'ডেভেলপার প্রোফাইল ছবি আপডেট হয়েছে।'
            : 'Developer profile photo updated.'
        );
      }
    } catch {
      setAvatarError(
        language === 'bn'
          ? 'ছবি আপলোড করতে সমস্যা হয়েছে।'
          : 'Failed to process the selected image.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleResetDeveloperAvatar = async () => {
    setAvatarError('');
    setUploadingAvatar(true);
    try {
      setDevForm((prev) => ({ ...prev, developerAvatarUrl: '' }));
      if (platformConfig) {
        await savePlatformConfig({
          ...platformConfig,
          developerAvatarUrl: '',
        });
        await refreshDeveloperWorkspace();
        setNotice(
          language === 'bn'
            ? 'ডিফল্ট ডেভেলপার ছবি রিসেট করা হয়েছে।'
            : 'Developer profile photo reset to default.'
        );
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveDevSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformConfig) return;
    setBusy(true);
    try {
      let passwordHash = platformConfig.developerPasswordHash;
      if (devForm.newDevPassword.trim().length >= 6) {
        passwordHash = await hashPasswordOnServer(devForm.newDevPassword.trim());
      }
      await savePlatformConfig({
        ...platformConfig,
        platformName: devForm.platformName.trim(),
        developerName: devForm.developerName.trim(),
        developerUsername: devForm.developerUsername.trim(),
        developerAvatarUrl: devForm.developerAvatarUrl,
        supportMobile: devForm.supportMobile.trim(),
        defaultDemoHours: Number(devForm.defaultDemoHours) || 24,
        ...(passwordHash ? { developerPasswordHash: passwordHash } : {}),
      });
      await refreshDeveloperWorkspace();
      setDevForm((prev) => ({ ...prev, newDevPassword: '' }));
      setNotice('Developer profile & platform settings saved.');
    } finally {
      setBusy(false);
    }
  };

  const allNavItems: {
    id: DevTab;
    label: string;
    group: string;
    icon: React.ReactNode;
    show: boolean;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      label: language === 'bn' ? 'প্ল্যাটফর্ম ওভারভিউ' : 'Platform Overview',
      group: language === 'bn' ? 'প্ল্যাটফর্ম ও শপ' : 'Platform & Tenants',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      show: true,
    },
    {
      id: 'shops',
      label: language === 'bn' ? 'শপ অ্যাকাউন্ট ও মডেল' : 'Shop Accounts & Models',
      group: language === 'bn' ? 'প্ল্যাটফর্ম ও শপ' : 'Platform & Tenants',
      icon: <Boxes className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'shops.view'),
    },
    {
      id: 'products',
      label: language === 'bn' ? 'প্রোডাক্ট কন্ট্রোল' : 'Product Control',
      group: language === 'bn' ? 'ক্যাটালগ ও টিম' : 'Catalog & Access',
      icon: <Package className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'products.manage_any') || hasPlatformPermission(session, 'products.permissions'),
    },
    {
      id: 'prnControl',
      label: language === 'bn' ? 'PRN অনুমোদন' : 'PRN Approval',
      group: language === 'bn' ? 'অপারেশন ও ট্রান্সফার' : 'Operations & Transfers',
      icon: <ClipboardList className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'shops.view'),
    },
    {
      id: 'poControl',
      label: language === 'bn' ? 'PO অ্যাকশন' : 'PO Actions',
      group: language === 'bn' ? 'অপারেশন ও ট্রান্সফার' : 'Operations & Transfers',
      icon: <FileText className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'shops.view'),
    },
    {
      id: 'grnControl',
      label: language === 'bn' ? 'GRN অ্যাকশন' : 'GRN Actions',
      group: language === 'bn' ? 'অপারেশন ও ট্রান্সফার' : 'Operations & Transfers',
      icon: <PackageCheck className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'shops.view'),
    },
    {
      id: 'transferOutControl',
      label: language === 'bn' ? 'লোকেশন ট্রান্সফার আউট' : 'Location Transfer Out',
      group: language === 'bn' ? 'অপারেশন ও ট্রান্সফার' : 'Operations & Transfers',
      icon: <ArrowUpFromLine className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'shops.view'),
    },
    {
      id: 'transferInControl',
      label: language === 'bn' ? 'লোকেশন ট্রান্সফার ইন' : 'Location Transfer In',
      group: language === 'bn' ? 'অপারেশন ও ট্রান্সফার' : 'Operations & Transfers',
      icon: <ArrowDownToLine className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'shops.view'),
    },
    {
      id: 'managers',
      label: language === 'bn' ? 'ম্যানেজার ও এইচআর' : 'Managers & HR Users',
      group: language === 'bn' ? 'টিম ও অ্যাক্সেস' : 'Team & Access',
      icon: <Users className="w-4 h-4 shrink-0" />,
      show: isRootDev,
    },
    {
      id: 'subscriptions',
      label: language === 'bn' ? 'সাবস্ক্রিপশন' : 'Subscriptions',
      group: language === 'bn' ? 'বিলিং ও স্যান্ডবক্স' : 'Billing & Sandboxes',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'subscriptions.manage'),
    },
    {
      id: 'demos',
      label: language === 'bn' ? 'ডেমো ও টেস্ট কপি' : 'Demo & Test Copy',
      group: language === 'bn' ? 'বিলিং ও স্যান্ডবক্স' : 'Billing & Sandboxes',
      icon: <FlaskConical className="w-4 h-4 shrink-0" />,
      show: isRootDev,
    },
    {
      id: 'notifications',
      label: language === 'bn' ? 'অডিট ও অ্যালার্ট' : 'Audit & Alerts',
      group: language === 'bn' ? 'গভর্ন্যান্স ও সিস্টেম' : 'Governance & System',
      icon: <Bell className="w-4 h-4 shrink-0" />,
      show: isRootDev,
      badge: unreadAuditCount,
    },
    {
      id: 'backups',
      label: language === 'bn' ? 'ডাটাবেস ব্যাকআপ' : 'Database Backups',
      group: language === 'bn' ? 'গভর্ন্যান্স ও সিস্টেম' : 'Governance & System',
      icon: <DatabaseBackup className="w-4 h-4 shrink-0" />,
      show: hasPlatformPermission(session, 'backups.manage'),
    },
    {
      id: 'settings',
      label: language === 'bn' ? 'ডেভেলপার সেটিংস' : 'Developer Settings',
      group: language === 'bn' ? 'গভর্ন্যান্স ও সিস্টেম' : 'Governance & System',
      icon: <Settings className="w-4 h-4 shrink-0" />,
      show: isRootDev,
    },
  ];

  const navItems = allNavItems.filter((n) => n.show);
  const canAccessTab = (t: DevTab): boolean =>
    t === 'purchaseRequests'
      ? hasPlatformPermission(session, 'shops.view')
      : navItems.some((n) => n.id === t);
  const effectiveTab: DevTab = canAccessTab(tab) ? tab : 'overview';

  useEffect(() => {
    if (!session) return;
    if (tab !== effectiveTab) {
      setTab('overview');
    }
  }, [session, tab, effectiveTab]);

  const activeTitle =
    navItems.find((i) => i.id === effectiveTab)?.label ||
    (language === 'bn' ? 'প্ল্যাটফর্ম ওভারভিউ' : 'Platform Overview');

  const handleLoadTestData = async () => {
    setBusy(true);
    try {
      const res = await ensureSampleTestShopsAndData();
      await refreshDeveloperWorkspace();
      setNotice(
        `Loaded sample test shops (${res.createdShops} new) with due customers, KG/Bag products, and encrypted QR sales. Shop logins: shop001 / 123456 & shop002 / 123456.`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row overflow-x-clip print:block print:min-h-0 print:bg-white">
      {/* Backdrop for Mobile Drawer or Expanded Desktop Sidebar */}
      {isSidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => {
            setMobileMenuOpen(false);
            setSidebarExpanded(false);
          }}
          className={`fixed inset-0 z-30 no-print ${
            mobileMenuOpen
              ? 'bg-slate-950/60 backdrop-blur-[1px] lg:bg-slate-950/15 lg:backdrop-blur-none'
              : 'bg-slate-950/15'
          }`}
        />
      )}

      {/* Desktop Spacer keeps main workspace fixed when overlay sidebar expands */}
      <div className="hidden lg:block w-[68px] shrink-0 no-print" aria-hidden="true" />

      {/* Collapsible Executive Light Sidebar (Icon-Only by default; expands on click, hides on select) */}
      <aside
        onClick={() => {
          if (!isSidebarOpen) setSidebarExpanded(true);
        }}
        className={`${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 flex w-64 shadow-2xl' : 'hidden'
        } lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex ${
          sidebarExpanded ? 'lg:w-64 lg:shadow-2xl' : 'lg:w-[68px] lg:shadow-none cursor-pointer'
        } bg-white text-slate-800 border-r border-slate-200 flex-col shrink-0 transition-[width,box-shadow] duration-200 ease-out no-print overflow-hidden`}
      >
        <div
          className={`h-16 border-b border-slate-200/80 flex items-center shrink-0 ${
            isSidebarOpen ? 'px-4 justify-between gap-2.5' : 'px-2 justify-center'
          }`}
        >
          {isSidebarOpen ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={activeDevAvatar}
                  alt="Developer Admin"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-display font-semibold text-sm text-slate-900 truncate">
                    {platformConfig?.platformName || 'DokanOS Admin'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {session?.role || 'Developer'} · {session?.actorUsername}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileMenuOpen(false);
                  setSidebarExpanded(false);
                }}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 shrink-0"
                aria-label="Hide menu"
                title={language === 'bn' ? 'মেনু লুকান' : 'Hide menu'}
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSidebarExpanded(true);
              }}
              className="p-1 rounded-xl hover:bg-slate-100 transition-colors"
              aria-label="Show menu"
              title={language === 'bn' ? 'মেনু দেখুন' : 'Show menu'}
            >
              <img
                src={activeDevAvatar}
                alt="Developer Admin"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            </button>
          )}
        </div>

        <nav
          className={`flex-1 overflow-y-auto overflow-x-hidden ${
            isSidebarOpen ? 'p-3 space-y-0.5' : 'px-2 py-2.5 space-y-1 flex flex-col items-center'
          }`}
        >
          {navItems.map((item, idx) => {
            const showGroupHeader =
              isSidebarOpen && (idx === 0 || navItems[idx - 1].group !== item.group);
            const showCollapsedDivider =
              !isSidebarOpen && idx > 0 && navItems[idx - 1].group !== item.group;
            const isActive = effectiveTab === item.id;
            const hasBadge = typeof item.badge === 'number' && item.badge > 0;
            return (
              <React.Fragment key={item.id}>
                {showGroupHeader && (
                  <div
                    className={`px-3 text-[11px] font-medium text-slate-400 ${
                      idx === 0 ? 'pt-1 pb-1.5' : 'pt-4 pb-1.5 border-t border-slate-200/80 mt-2.5'
                    }`}
                  >
                    {item.group}
                  </div>
                )}
                {showCollapsedDivider && (
                  <div className="w-7 border-t border-slate-200/80 my-1.5" aria-hidden="true" />
                )}
                <button
                  type="button"
                  title={!isSidebarOpen ? item.label : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isSidebarOpen) {
                      setSidebarExpanded(true);
                      return;
                    }
                    setTab(item.id);
                    setMobileMenuOpen(false);
                    setSidebarExpanded(false);
                  }}
                  className={`relative transition-colors ${
                    isSidebarOpen
                      ? `w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
                          isActive
                            ? 'bg-emerald-700 text-white font-semibold shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`
                      : `w-11 h-11 flex items-center justify-center rounded-xl shrink-0 ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                        }`
                  }`}
                >
                  {isSidebarOpen ? (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {hasBadge && (
                        <span
                          className={`text-[11px] font-mono-num font-semibold shrink-0 ${
                            isActive ? 'text-white' : 'text-rose-600'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="scale-110 flex items-center justify-center">{item.icon}</span>
                      {hasBadge && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white"
                        />
                      )}
                    </>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header (Matches Shop Top Bar) */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 truncate">
                {platformConfig?.platformName || 'DokanOS'} <span aria-hidden="true">/</span> {activeTitle}
              </div>
              <h1 className="text-sm sm:text-lg font-display font-bold text-slate-900 truncate tracking-tight">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isRootDev && (
              <button
                type="button"
                onClick={() => setTab('notifications')}
                className={`px-2 sm:px-3 py-1.5 text-xs font-medium border rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  effectiveTab === 'notifications'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
                title="Developer Audit Notifications"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="font-mono-num">{unreadAuditCount}</span>
              </button>
            )}
            <div className="erp-segmented">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 sm:px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                  language === 'en' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`px-2 sm:px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                  language === 'bn' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                }`}
              >
                বাংলা
              </button>
            </div>
            {hasPlatformPermission(session, 'shops.create') && (
              <button
                type="button"
                onClick={generateNextShopCreds}
                className="erp-btn-primary hidden sm:inline-flex whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'bn' ? 'নতুন শপ' : 'Create Shop'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowLogoutConfirm(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-600 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              aria-label="Logout"
              title={language === 'bn' ? 'লগআউট' : 'Logout'}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{language === 'bn' ? 'লগআউট' : 'Logout'}</span>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 pb-20 lg:pb-8 space-y-6 max-w-[1400px] w-full mx-auto flex-1 print:p-0 print:m-0 print:max-w-none print:w-full">
          {notice && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-center justify-between gap-4">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice('')}
                className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}

          {createdCredentials && (
            <div className="p-4 rounded-xl bg-slate-950 text-white border border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-emerald-400 font-medium">
                  Generated Account Credentials
                </div>
                <div className="text-sm font-mono">
                  Shop ID: {createdCredentials.shopCode} · Username: {createdCredentials.username} · Password:{' '}
                  <span className="text-emerald-300 font-semibold">{createdCredentials.password}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 rounded-lg"
              >
                Close
              </button>
            </div>
          )}

          {/* OVERVIEW */}
          {effectiveTab === 'overview' && (
            <div className="space-y-6">
              {/* Executive Control Plane Action Header (Mirrors ShopOverview) */}
              <div className="erp-card p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base sm:text-lg font-display font-bold text-slate-900">
                    {platformConfig?.platformName || 'DokanOS Multi-Shop Control Plane'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {session?.actorName} · {session?.role} ·{' '}
                    <span className="font-mono-num text-slate-700 font-medium">
                      {metrics.activeCount} active
                    </span>{' '}
                    of {metrics.totalShops} registered shop(s)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hasPlatformPermission(session, 'shops.create') && (
                    <button
                      type="button"
                      onClick={generateNextShopCreds}
                      className="erp-btn-primary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'নতুন শপ তৈরি' : 'Create Shop'}</span>
                    </button>
                  )}
                  {(hasPlatformPermission(session, 'products.manage_any') ||
                    hasPlatformPermission(session, 'products.permissions')) && (
                    <button
                      type="button"
                      onClick={() => setTab('products')}
                      className="erp-btn-secondary"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'প্রোডাক্ট কন্ট্রোল' : 'Product Control'}</span>
                    </button>
                  )}
                  {hasPlatformPermission(session, 'shops.view') && (
                    <button
                      type="button"
                      onClick={() => setTab('grnControl')}
                      className="erp-btn-secondary"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'GRN অ্যাকশন' : 'GRN Actions'}</span>
                    </button>
                  )}
                  {hasPlatformPermission(session, 'shops.view') && (
                    <button
                      type="button"
                      onClick={() => setTab('transferOutControl')}
                      className="erp-btn-secondary"
                    >
                      <ArrowUpFromLine className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'ট্রান্সফার আউট' : 'Transfer Out'}</span>
                    </button>
                  )}
                  {hasPlatformPermission(session, 'shops.view') && (
                    <button
                      type="button"
                      onClick={() => setTab('transferInControl')}
                      className="erp-btn-secondary"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'ট্রান্সফার ইন' : 'Transfer In'}</span>
                    </button>
                  )}
                  {isRootDev && (
                    <button
                      type="button"
                      onClick={() => setTab('managers')}
                      className="erp-btn-secondary"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'ম্যানেজার ও এইচআর' : 'Managers & HR'}</span>
                    </button>
                  )}
                  {isRootDev && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleLoadTestData}
                      className="erp-btn-secondary"
                    >
                      <Database className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{language === 'bn' ? 'টেস্ট ডেটা লোড' : 'Load Test Data'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Tier 1: 4 Primary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="erp-card p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {language === 'bn' ? 'মোট নিবন্ধিত শপ' : 'Total Registered Shops'}
                  </div>
                  <div className="text-2xl font-display font-bold text-slate-900 mt-1.5 font-mono-num">
                    {metrics.totalShops}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {metrics.activeCount} active · {metrics.inactiveCount} inactive
                  </div>
                </div>
                <div className="erp-card p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {language === 'bn' ? 'সক্রিয় শপ ও মডেল' : 'Active Shop Tenants'}
                  </div>
                  <div className="text-2xl font-display font-bold text-emerald-700 mt-1.5 font-mono-num">
                    {metrics.activeCount}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {demoShops.length} active demo sandbox(es)
                  </div>
                </div>
                <div className="erp-card p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {language === 'bn' ? 'মোট শপ বিক্রয়' : 'Total Sales Across Shops'}
                  </div>
                  <div className="text-2xl font-display font-bold text-slate-900 mt-1.5 font-mono-num">
                    {formatBDT(metrics.totalSalesAcrossShops, language)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Aggregated platform turnover
                  </div>
                </div>
                <div className="erp-card p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {isRootDev
                      ? language === 'bn'
                        ? 'অপঠিত অডিট নোটিফিকেশন'
                        : 'Unread Audit Alerts'
                      : language === 'bn'
                        ? 'মেয়াদোত্তীর্ণ / আসন্ন'
                        : 'Subscription Alerts'}
                  </div>
                  <div
                    className={`text-2xl font-display font-bold mt-1.5 font-mono-num ${
                      (isRootDev ? unreadAuditCount : metrics.expiredSubs.length) > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {isRootDev ? unreadAuditCount : metrics.expiredSubs.length + metrics.expiringSoon.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {metrics.expiredSubs.length} expired · {metrics.expiringSoon.length} expiring soon
                  </div>
                </div>
              </div>

              {/* Tier 2: Single-Elevation Operational Strip */}
              <div className="erp-card overflow-hidden">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate">Registered Shops</div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold text-slate-900 mt-1 truncate">
                      {realShops.length} tenants
                    </div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate">Platform Admins</div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold text-slate-900 mt-1 truncate">
                      {platformUsers.length} Manager/HR
                    </div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate">Demo Sandboxes</div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold text-slate-900 mt-1 truncate">
                      {demoShops.length} isolated
                    </div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate">Expiring (7d)</div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold text-amber-700 mt-1 truncate">
                      {metrics.expiringSoon.length} shops
                    </div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate">Expired Subs</div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold text-rose-700 mt-1 truncate">
                      {metrics.expiredSubs.length} shops
                    </div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate">Audit Records</div>
                    <div className="text-xs sm:text-sm font-mono-num font-semibold text-slate-900 mt-1 truncate">
                      {platformNotifications.length} logged
                    </div>
                  </div>
                </div>
              </div>

              {/* Tier 3: Registered Shop Directory + Governance Alerts Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 erp-card overflow-hidden">
                  <div className="erp-card-header">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-emerald-700" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        {language === 'bn' ? 'নিবন্ধিত শপ তালিকা' : 'Registered Shop Directory'}
                      </h2>
                    </div>
                    {hasPlatformPermission(session, 'shops.view') && (
                      <button
                        type="button"
                        onClick={() => setTab('shops')}
                        className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Manage All Shops
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="erp-thead">
                        <tr>
                          <th className="erp-th">Shop</th>
                          <th className="erp-th">Model</th>
                          <th className="erp-th">Expiry</th>
                          <th className="erp-th text-right">Sales Volume</th>
                          <th className="erp-th">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {realShops.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                              No shops registered yet. Click "Create Shop" to provision your first tenant.
                            </td>
                          </tr>
                        ) : (
                          realShops.slice(0, 8).map((s) => (
                            <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="erp-td">
                                <div className="font-medium text-slate-900">{s.name}</div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {s.shopCode} · {s.mobile}
                                </div>
                              </td>
                              <td className="erp-td text-slate-600 whitespace-nowrap">
                                {s.shopModel || 'Full ERP'}
                              </td>
                              <td className="erp-td font-mono-num text-slate-600 whitespace-nowrap">
                                {formatBDDate(s.subscriptionEnd, language)}
                              </td>
                              <td className="erp-td text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                                {formatBDT(s.totalSalesAmount || 0, language)}
                              </td>
                              <td className="erp-td font-medium capitalize whitespace-nowrap">
                                <span
                                  className={
                                    s.status === 'active'
                                      ? 'text-emerald-700'
                                      : s.status === 'inactive'
                                      ? 'text-amber-700'
                                      : 'text-rose-700'
                                  }
                                >
                                  {s.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Governance & Subscription Alerts Panel */}
                <div className="lg:col-span-5 erp-card overflow-hidden flex flex-col">
                  <div className="erp-card-header">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        {language === 'bn' ? 'অডিট ও মেয়াদ অ্যালার্ট' : 'Governance & Expiry Alerts'}
                      </h2>
                    </div>
                    {isRootDev && (
                      <button
                        type="button"
                        onClick={() => setTab('notifications')}
                        className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        View All
                      </button>
                    )}
                  </div>

                  {(metrics.expiredSubs.length > 0 || metrics.expiringSoon.length > 0) && (
                    <div className="px-5 py-3 bg-amber-50/80 border-b border-amber-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-amber-950 font-medium">
                        <CalendarClock className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          {metrics.expiredSubs.length} expired · {metrics.expiringSoon.length} expiring within 7 days
                        </span>
                      </div>
                      {hasPlatformPermission(session, 'subscriptions.manage') && (
                        <button
                          type="button"
                          onClick={() => setTab('subscriptions')}
                          className="text-xs font-semibold text-amber-800 hover:underline whitespace-nowrap"
                        >
                          Review
                        </button>
                      )}
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 flex-1">
                    {isRootDev && platformNotifications.length > 0 ? (
                      platformNotifications.slice(0, 5).map((pn) => (
                        <div key={pn.id} className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/70">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {pn.actorName} · {pn.shopName || pn.module}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate mt-0.5">{pn.details}</div>
                          </div>
                          <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                            {pn.read ? 'Read' : 'Unread'}
                          </span>
                        </div>
                      ))
                    ) : metrics.expiringSoon.length > 0 || metrics.expiredSubs.length > 0 ? (
                      [...metrics.expiredSubs, ...metrics.expiringSoon].slice(0, 5).map((s) => (
                        <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">{s.name}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {s.shopCode} · Exp {formatBDDate(s.subscriptionEnd, language)}
                            </div>
                          </div>
                          <span className="text-xs font-medium text-rose-700 shrink-0">Action</span>
                        </div>
                      ))
                    ) : (
                      <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                        <span>All shop subscriptions, modules, and audit logs are healthy.</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SHOPS MANAGEMENT */}
          {effectiveTab === 'shops' && hasPlatformPermission(session, 'shops.view') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md bg-white border border-slate-200 rounded-lg px-3 py-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search shop name, ID, owner, mobile, username..."
                    className="w-full text-sm focus:outline-none bg-transparent"
                  />
                </div>

                <div className="erp-segmented">
                  {(['all', 'active', 'inactive', 'suspended'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`erp-segment-btn capitalize ${
                        statusFilter === st ? 'erp-segment-active' : 'erp-segment-idle'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    exportRowsToExcel(
                      filteredRealShops.map((s) => ({
                        ShopCode: s.shopCode,
                        Name: s.name,
                        Owner: s.ownerName,
                        Mobile: s.mobile,
                        Username: s.username,
                        Status: s.status,
                        SubscriptionEnd: s.subscriptionEnd,
                        SalesBDT: s.totalSalesAmount,
                      })),
                      'Shops',
                      `dokanos-shops-${todayISO()}`
                    )
                  }
                  className="erp-btn-secondary"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Excel</span>
                </button>
              </div>

              <div className="erp-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="erp-thead">
                      <tr>
                        <th className="erp-th">Shop ID</th>
                        <th className="erp-th">Shop & Model</th>
                        <th className="erp-th">Contact & Address</th>
                        <th className="erp-th">Login User</th>
                        <th className="erp-th">Subscription</th>
                        <th className="erp-th">Status</th>
                        <th className="erp-th text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRealShops.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                            No matching shop accounts found.
                          </td>
                        </tr>
                      ) : (
                        filteredRealShops.map((shop) => {
                          const enabledCount = getEffectiveEnabledModules(shop).length;
                          const prodPerms = shop.productPermissions || DEFAULT_PRODUCT_PERMISSIONS;
                          const canControlShop =
                            hasPlatformPermission(session, 'shops.edit') ||
                            hasPlatformPermission(session, 'shops.modules') ||
                            hasPlatformPermission(session, 'hr.manage_any') ||
                            hasPlatformPermission(session, 'customers.manage_any');
                          return (
                            <tr key={shop.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="erp-td font-mono font-medium text-slate-800">
                                {shop.shopCode}
                              </td>
                              <td className="erp-td">
                                <div className="font-medium text-slate-900">{shop.name}</div>
                                <div className="text-[11px] text-slate-500">
                                  {getCatalogTemplateMeta(inferShopCatalogKey(shop)).labelEn} ·{' '}
                                  <strong className="text-slate-700">{shop.shopModel || 'Full ERP'}</strong> ({enabledCount} modules)
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Catalog: {prodPerms.canAdd || prodPerms.canEdit || prodPerms.canDelete ? 'Custom Shop Perms' : 'Developer Locked'}
                                </div>
                              </td>
                              <td className="erp-td text-slate-600 max-w-xs">
                                <div className="font-mono">{shop.mobile}</div>
                                <div className="truncate text-[11px] text-slate-500">{shop.address}</div>
                              </td>
                              <td className="erp-td font-mono text-slate-700">{shop.username}</td>
                              <td className="erp-td text-slate-600">
                                <div>
                                  {formatBDDate(shop.subscriptionStart, language)} → {formatBDDate(shop.subscriptionEnd, language)}
                                </div>
                                <div className="text-[11px] text-slate-400">{shop.subscriptionPlan}</div>
                              </td>
                              <td className="erp-td font-semibold capitalize">
                                <span
                                  className={
                                    shop.status === 'active'
                                      ? 'text-emerald-700'
                                      : shop.status === 'inactive'
                                      ? 'text-amber-700'
                                      : 'text-rose-700'
                                  }
                                >
                                  {shop.status}
                                </span>
                              </td>
                              <td className="erp-td">
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  {canControlShop && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setControlInitialSection(
                                          hasPlatformPermission(session, 'shops.modules')
                                            ? 'modules'
                                            : hasPlatformPermission(session, 'shops.edit')
                                              ? 'details'
                                              : 'hr'
                                        );
                                        setControlShop(shop);
                                      }}
                                      className="px-2.5 py-1 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md hover:bg-emerald-100 flex items-center gap-1 whitespace-nowrap"
                                    >
                                      <Sliders className="w-3 h-3" />
                                      <span>Control / Edit</span>
                                    </button>
                                  )}
                                  {hasPlatformPermission(session, 'products.manage_any') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setProductControlShopId(shop.id);
                                        setTab('products');
                                      }}
                                      className="px-2.5 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap"
                                    >
                                      <Package className="w-3 h-3" />
                                      <span>Products</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setReportShop(shop)}
                                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                                  >
                                    Report
                                  </button>
                                  {hasPlatformPermission(session, 'shops.edit') && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openEditShop(shop)}
                                        title="Quick Edit Shop"
                                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setResetShop(shop);
                                          setNewShopPass('');
                                        }}
                                        title="Reset Password"
                                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                                      >
                                        <KeyRound className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleToggleShopStatus(shop, shop.status === 'active' ? 'inactive' : 'active')
                                        }
                                        className="px-2.5 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                                      >
                                        {shop.status === 'active' ? 'Deactivate' : 'Activate'}
                                      </button>
                                    </>
                                  )}
                                  {isRootDev && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteShop(shop)}
                                      title="Delete Shop"
                                      className="p-1.5 text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-md"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SEPARATE PRODUCT CONTROL SYSTEM */}
          {effectiveTab === 'products' &&
            (hasPlatformPermission(session, 'products.manage_any') ||
              hasPlatformPermission(session, 'products.permissions')) && (
            <DeveloperProductControl shops={accessibleShops} initialShopId={productControlShopId} />
          )}

          {/* PLATFORM MANAGERS & HR USERS */}
          {effectiveTab === 'managers' && isRootDev && (
            <PlatformManagersPanel shops={allShops} />
          )}

          {/* SUBSCRIPTIONS */}
          {effectiveTab === 'subscriptions' && hasPlatformPermission(session, 'subscriptions.manage') && (
            <div className="space-y-6">
              <div className="erp-card overflow-hidden">
                <div className="erp-card-header">
                  <h2 className="text-sm font-semibold text-slate-900">Shop Subscription Control</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="erp-thead">
                      <tr>
                        <th className="erp-th">Shop</th>
                        <th className="erp-th">Plan</th>
                        <th className="erp-th">Start Date</th>
                        <th className="erp-th">Expiration Date</th>
                        <th className="erp-th">Status</th>
                        <th className="erp-th text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {realShops.map((shop) => (
                        <tr key={shop.id} className="hover:bg-slate-50/70">
                          <td className="erp-td font-medium text-slate-900">
                            {shop.name}{' '}
                            <span className="text-[11px] text-slate-400 font-mono">({shop.shopCode})</span>
                          </td>
                          <td className="erp-td text-slate-600">{shop.subscriptionPlan}</td>
                          <td className="erp-td font-mono text-slate-600">
                            {formatBDDate(shop.subscriptionStart, language)}
                          </td>
                          <td className="erp-td font-mono text-slate-600">
                            {formatBDDate(shop.subscriptionEnd, language)}
                          </td>
                          <td className="erp-td font-semibold capitalize">
                            <span
                              className={
                                shop.subscriptionStatus === 'active'
                                  ? 'text-emerald-700'
                                  : shop.subscriptionStatus === 'expired'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }
                            >
                              {shop.subscriptionStatus}
                            </span>
                          </td>
                          <td className="erp-td">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSubShop(shop)}
                                className="px-3 py-1 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                              >
                                Extend / Renew
                              </button>
                              {shop.subscriptionStatus !== 'suspended' ? (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSubscriptionStatus(shop, 'suspended')}
                                  className="px-3 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                                >
                                  Suspend
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSubscriptionStatus(shop, 'active')}
                                  className="px-3 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                                >
                                  Reactivate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="erp-card overflow-hidden">
                <div className="erp-card-header">
                  <h2 className="text-sm font-semibold text-slate-900">Subscription Payment History</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="erp-thead">
                      <tr>
                        <th className="erp-th">Date</th>
                        <th className="erp-th">Shop</th>
                        <th className="erp-th">Plan</th>
                        <th className="erp-th">Period</th>
                        <th className="erp-th text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {subscriptions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                            No subscription billing records yet.
                          </td>
                        </tr>
                      ) : (
                        subscriptions.map((sub) => (
                          <tr key={sub.id} className="hover:bg-slate-50/70">
                            <td className="erp-td font-mono text-slate-600">
                              {formatBDDate(sub.createdAt, language)}
                            </td>
                            <td className="erp-td font-medium text-slate-900">{sub.shopName}</td>
                            <td className="erp-td text-slate-600">{sub.plan}</td>
                            <td className="erp-td font-mono text-slate-600">
                              {formatBDDate(sub.startDate, language)} → {formatBDDate(sub.endDate, language)}
                            </td>
                            <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                              {formatBDT(sub.amount, language)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* DEMO & TEST COPY MANAGEMENT */}
          {effectiveTab === 'demos' && isRootDev && (
            <div className="space-y-6">
              <div className="erp-card p-5 flex flex-wrap items-end justify-between gap-4">
                <form onSubmit={handleCreateDemoShop} className="flex flex-wrap items-end gap-3 flex-1">
                  <div className="min-w-[200px] flex-1">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Demo Shop Name</label>
                    <input
                      type="text"
                      value={demoName}
                      onChange={(e) => setDemoName(e.target.value)}
                      className="erp-input"
                      required
                    />
                  </div>
                  <div className="w-36">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Expiration (Hours)</label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={demoHours}
                      onChange={(e) => setDemoHours(Number(e.target.value))}
                      className="erp-input font-mono-num"
                      required
                    />
                  </div>
                  <button type="submit" disabled={busy} className="erp-btn-primary py-2.5">
                    Create Demo Account
                  </button>
                </form>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAutoResetExpiredDemos}
                  className="erp-btn-secondary py-2.5"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reset Expired Demos</span>
                </button>
              </div>

              <div className="erp-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="erp-thead">
                      <tr>
                        <th className="erp-th">Demo ID</th>
                        <th className="erp-th">Name & Username</th>
                        <th className="erp-th">Expiration</th>
                        <th className="erp-th">Usage Orders</th>
                        <th className="erp-th">Status</th>
                        <th className="erp-th text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {demoShops.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                            No Demo Accounts provisioned yet. Create one above to let prospects test DokanOS safely.
                          </td>
                        </tr>
                      ) : (
                        demoShops.map((d) => {
                          const isExpired = d.demoExpiresAt ? Date.now() > d.demoExpiresAt : false;
                          return (
                            <tr key={d.id} className="hover:bg-slate-50/70">
                              <td className="erp-td font-mono text-slate-700">{d.shopCode}</td>
                              <td className="erp-td">
                                <div className="font-medium text-slate-900">{d.name}</div>
                                <div className="text-[11px] font-mono text-slate-500">user: {d.username}</div>
                              </td>
                              <td className="erp-td font-mono text-slate-600">
                                {d.demoExpiresAt ? new Date(d.demoExpiresAt).toLocaleString() : '—'}
                                {isExpired && <span className="ml-2 text-rose-600 font-semibold">Expired</span>}
                              </td>
                              <td className="erp-td font-mono-num text-slate-700">
                                {d.totalOrdersCount || 0} orders · {formatBDT(d.totalSalesAmount || 0, language)}
                              </td>
                              <td className="erp-td font-semibold capitalize">
                                <span className={d.status === 'active' ? 'text-emerald-700' : 'text-amber-700'}>
                                  {d.status}
                                </span>
                              </td>
                              <td className="erp-td">
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await loadShopWorkspace(d.id);
                                      setSession({
                                        portal: 'shop',
                                        shopId: d.id,
                                        actorName: 'Demo Store Manager',
                                        actorUsername: d.username,
                                        role: 'Shop Owner',
                                        permissions: [],
                                        isDemo: true,
                                        loggedInAt: new Date().toISOString(),
                                      });
                                    }}
                                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                                  >
                                    Preview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResetDemo(d)}
                                    className="px-2.5 py-1 text-xs bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                                  >
                                    Restore Sample Data
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleShopStatus(d, d.status === 'active' ? 'inactive' : 'active')
                                    }
                                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                                  >
                                    {d.status === 'active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteShop(d)}
                                    className="p-1.5 text-rose-600 border border-slate-200 rounded-md hover:bg-rose-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* DEVELOPER OPERATIONS & TRANSFERS CONTROL */}
          {(effectiveTab === 'purchaseRequests' ||
            effectiveTab === 'prnControl' ||
            effectiveTab === 'poControl' ||
            effectiveTab === 'grnControl' ||
            effectiveTab === 'transferOutControl' ||
            effectiveTab === 'transferInControl') &&
            hasPlatformPermission(session, 'shops.view') && (
            <DeveloperPurchaseRequests
              shops={accessibleShops}
              initialMode={
                effectiveTab === 'poControl'
                  ? 'po'
                  : effectiveTab === 'grnControl'
                    ? 'grn'
                    : effectiveTab === 'transferOutControl'
                      ? 'transfer_out'
                      : effectiveTab === 'transferInControl'
                        ? 'transfer_in'
                        : 'prn'
              }
              lockedMode={effectiveTab !== 'purchaseRequests'}
            />
          )}

          {/* PLATFORM AUDIT & SUBSCRIPTION NOTIFICATIONS */}
          {effectiveTab === 'notifications' && isRootDev && (
            <div className="space-y-6">
              <div className="erp-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Manager / HR & Shop Edit Audit Notifications ({platformNotifications.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Every edit, HR update, module change, or permitted catalog modification across any shop appears here in full detail.
                    </p>
                  </div>
                  {unreadAuditCount > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await markAllPlatformNotificationsRead();
                        await refreshDeveloperWorkspace();
                      }}
                      className="erp-btn-secondary text-xs"
                    >
                      Mark All Read ({unreadAuditCount})
                    </button>
                  )}
                </div>

                {platformNotifications.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                    No Manager/HR or permitted shop edits recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                    {platformNotifications.map((pn) => (
                      <div
                        key={pn.id}
                        className={`p-4 rounded-xl border transition-colors ${
                          pn.read
                            ? 'bg-white border-slate-200'
                            : pn.severity === 'critical'
                              ? 'bg-rose-50/70 border-rose-300'
                              : pn.severity === 'warning'
                                ? 'bg-amber-50/70 border-amber-300'
                                : 'bg-emerald-50/60 border-emerald-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                              <strong className="text-slate-900">{pn.actorName}</strong>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-slate-700">{pn.actorRole}</span>
                              {pn.shopName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-emerald-800">
                                    {pn.shopName} ({pn.shopCode})
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[11px] text-slate-500">{pn.module}</span>
                            </div>
                            <div className="text-xs sm:text-sm font-medium text-slate-800 mt-1">{pn.details}</div>
                            {pn.changes && pn.changes.length > 0 && (
                              <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-600 list-disc list-inside">
                                {pn.changes.map((chg, idx) => (
                                  <li key={idx}>{chg}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] font-mono text-slate-400">
                              {new Date(pn.createdAt).toLocaleString()}
                            </span>
                            {!pn.read && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await markPlatformNotificationRead(pn.id);
                                  await refreshDeveloperWorkspace();
                                }}
                                className="px-2 py-0.5 text-[11px] font-medium bg-white border border-slate-200 rounded hover:bg-slate-50"
                              >
                                Mark Read
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="erp-card p-6 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900">Platform Subscription & Demo Alerts</h2>
                <div className="space-y-3">
                  {metrics.expiredSubs.map((s) => (
                    <div
                      key={`exp_${s.id}`}
                      className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 text-xs sm:text-sm text-rose-800">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>
                          Subscription expired for <strong>{s.name}</strong> ({s.shopCode}) on{' '}
                          {formatBDDate(s.subscriptionEnd, language)}.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSubShop(s);
                          setTab('subscriptions');
                        }}
                        className="text-xs font-medium text-rose-700 underline whitespace-nowrap"
                      >
                        Renew Now
                      </button>
                    </div>
                  ))}

                  {metrics.expiringSoon.map((s) => (
                    <div
                      key={`soon_${s.id}`}
                      className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 text-xs sm:text-sm text-amber-900">
                        <CalendarClock className="w-4 h-4 shrink-0" />
                        <span>
                          <strong>{s.name}</strong> subscription expires on {formatBDDate(s.subscriptionEnd, language)}.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSubShop(s);
                          setTab('subscriptions');
                        }}
                        className="text-xs font-medium text-amber-800 underline whitespace-nowrap"
                      >
                        Extend
                      </button>
                    </div>
                  ))}

                  {metrics.expiredSubs.length === 0 && metrics.expiringSoon.length === 0 && (
                    <div className="p-6 text-center text-xs sm:text-sm text-slate-500 flex flex-col items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                      <span>All active shop subscriptions and demo environments are healthy.</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DATABASE BACKUPS */}
          {effectiveTab === 'backups' && hasPlatformPermission(session, 'backups.manage') && (
            <div className="erp-card p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Platform Database Backup Management</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Export a complete tenant-verified JSON archive of all shops, products, invoices, customers, suppliers, HR records, and subscription ledgers.
                </p>
              </div>
              <div className="py-4 border-y border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-900">Full Multi-Tenant Snapshot</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Last backup:{' '}
                    {platformConfig?.lastBackupAt ? new Date(platformConfig.lastBackupAt).toLocaleString() : 'Not yet exported'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExportFullBackup}
                  className="erp-btn-primary py-2.5"
                >
                  <Download className="w-4 h-4" />
                  <span>{busy ? 'Archiving...' : 'Download Full Backup (.json)'}</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Verify Backup Archive</span>
                </div>
                <input
                  type="file"
                  accept="application/json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    try {
                      const parsed = JSON.parse(text);
                      const count = Array.isArray(parsed.shops) ? parsed.shops.length : 0;
                      setNotice(`Verified valid backup archive containing ${count} shop tenant snapshot(s).`);
                    } catch {
                      setNotice('Invalid JSON backup file.');
                    }
                  }}
                  className="text-xs text-slate-600"
                />
              </div>
            </div>
          )}

          {/* DEVELOPER SETTINGS */}
          {effectiveTab === 'settings' && isRootDev && (
            <form onSubmit={handleSaveDevSettings} className="erp-card p-6 max-w-2xl space-y-5">
              <h2 className="text-base font-semibold text-slate-900">Developer Profile & Platform Settings</h2>

              {/* Developer Profile Photo Uploader */}
              <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="relative shrink-0">
                  <img
                    src={activeDevAvatar}
                    alt={devForm.developerName || 'Developer Admin'}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover border border-slate-200 bg-white shadow-xs"
                  />
                  <label
                    className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                    title={language === 'bn' ? 'ছবি পরিবর্তন করুন' : 'Change photo'}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingAvatar}
                      onChange={handleDeveloperAvatarUpload}
                    />
                  </label>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-sm font-semibold text-slate-900">
                    {language === 'bn' ? 'ডেভেলপার প্রোফাইল ছবি' : 'Developer Profile Photo'}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {language === 'bn'
                      ? 'JPG, PNG বা WebP (সর্বোচ্চ ৮ MB) · আপলোড করলে স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।'
                      : 'JPG, PNG, or WebP (max 8 MB) · Automatically compressed and saved to your profile.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingAvatar
                          ? language === 'bn' ? 'আপলোড হচ্ছে...' : 'Uploading...'
                          : language === 'bn' ? 'ছবি পরিবর্তন করুন' : 'Change Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingAvatar}
                        onChange={handleDeveloperAvatarUpload}
                      />
                    </label>
                    {devForm.developerAvatarUrl && (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={handleResetDeveloperAvatar}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'রিসেট করুন' : 'Reset Default'}</span>
                      </button>
                    )}
                  </div>
                  {avatarError && (
                    <div className="text-[11px] font-medium text-rose-600 pt-0.5">
                      {avatarError}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Platform Name</label>
                  <input
                    type="text"
                    value={devForm.platformName}
                    onChange={(e) => setDevForm({ ...devForm, platformName: e.target.value })}
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Developer Display Name</label>
                  <input
                    type="text"
                    value={devForm.developerName}
                    onChange={(e) => setDevForm({ ...devForm, developerName: e.target.value })}
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Developer Username</label>
                  <input
                    type="text"
                    value={devForm.developerUsername}
                    onChange={(e) => setDevForm({ ...devForm, developerUsername: e.target.value })}
                    className="erp-input font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Support Mobile</label>
                  <input
                    type="text"
                    value={devForm.supportMobile}
                    onChange={(e) => setDevForm({ ...devForm, supportMobile: e.target.value })}
                    className="erp-input font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Default Demo Expiry (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={devForm.defaultDemoHours}
                    onChange={(e) => setDevForm({ ...devForm, defaultDemoHours: Number(e.target.value) })}
                    className="erp-input font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Change Developer Password (optional)</label>
                  <input
                    type="password"
                    value={devForm.newDevPassword}
                    onChange={(e) => setDevForm({ ...devForm, newDevPassword: e.target.value })}
                    placeholder="Leave blank to keep current"
                    className="erp-input"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy} className="erp-btn-primary py-2.5">
                {busy ? 'Saving...' : 'Save Platform Settings'}
              </button>
            </form>
          )}
        </main>

        {/* Mobile Bottom Quick Action Bar (Matches Shop Workspace) */}
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-3 py-2 flex items-center justify-around gap-1 no-print">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
              effectiveTab === 'overview' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 mb-0.5" />
            <span>{language === 'bn' ? 'হোম' : 'Home'}</span>
          </button>
          {hasPlatformPermission(session, 'shops.view') && (
            <button
              type="button"
              onClick={() => setTab('shops')}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
                effectiveTab === 'shops' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
              }`}
            >
              <Boxes className="w-4 h-4 mb-0.5" />
              <span>{language === 'bn' ? 'শপ' : 'Shops'}</span>
            </button>
          )}
          {(hasPlatformPermission(session, 'products.manage_any') ||
            hasPlatformPermission(session, 'products.permissions')) && (
            <button
              type="button"
              onClick={() => setTab('products')}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
                effectiveTab === 'products' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
              }`}
            >
              <Package className="w-4 h-4 mb-0.5" />
              <span>{language === 'bn' ? 'প্রোডাক্ট' : 'Products'}</span>
            </button>
          )}
          {isRootDev && (
            <button
              type="button"
              onClick={() => setTab('notifications')}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
                effectiveTab === 'notifications' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
              }`}
            >
              <Bell className="w-4 h-4 mb-0.5" />
              <span>{language === 'bn' ? 'অ্যালার্ট' : 'Alerts'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setShowLogoutConfirm(true);
            }}
            className="flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="w-4 h-4 mb-0.5" />
            <span>{language === 'bn' ? 'লগআউট' : 'Logout'}</span>
          </button>
        </div>
      </div>

      {/* CREATE / EDIT SHOP MODAL */}
      {showShopModal && (
        <div className="erp-modal-overlay">
          <div className="erp-modal-panel max-w-2xl space-y-4">
            <div className="sticky top-0 z-10 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 px-4 sm:px-6 py-3.5 bg-white/95 backdrop-blur-xs flex items-center justify-between border-b border-slate-200 rounded-t-xl">
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                {editingShop ? `Edit Shop: ${editingShop.name}` : 'Create New Shop Account'}
              </h3>
              <button
                type="button"
                onClick={() => setShowShopModal(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingShop ? (
              <form onSubmit={handleSaveShop} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Shop Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={shopForm.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setShopForm((prev) => ({
                        ...prev,
                        name: nextName,
                        businessType: businessTypeManual
                          ? prev.businessType
                          : inferShopCatalogKey({ name: nextName, shopModel: prev.shopModel }),
                      }));
                    }}
                    placeholder="e.g. Bismillah Enterprise, Star Mobile, Noor Cosmetics, Fashion Garments"
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Manager Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={shopForm.mobile}
                    onChange={(e) => setShopForm({ ...shopForm, mobile: e.target.value })}
                    placeholder="017XXXXXXXX"
                    className="erp-input font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Shop Location <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={shopForm.address}
                    onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })}
                    placeholder="Market / Road / City"
                    className="erp-input"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Country (Currency & VAT/Tax) <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={shopForm.countryCode}
                      onChange={(e) => {
                        const cfg = getCountryTaxConfig(e.target.value);
                        setShopForm({
                          ...shopForm,
                          countryCode: cfg.code,
                          taxRate: cfg.taxRate,
                        });
                      }}
                      className="erp-select"
                    >
                      {SUPPORTED_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.currencyCode} · {c.taxLabel} {c.taxRate}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {getCountryTaxConfig(shopForm.countryCode).taxLabel} Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={shopForm.taxRate}
                      onChange={(e) =>
                        setShopForm({ ...shopForm, taxRate: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="erp-input font-mono-num"
                    />
                  </div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                  Invoice auto-config:{' '}
                  <strong>{getCountryTaxConfig(shopForm.countryCode).name}</strong> · Currency{' '}
                  <strong>{getCountryTaxConfig(shopForm.countryCode).currencyCode}</strong> (
                  {getCountryTaxConfig(shopForm.countryCode).currencySymbol}) ·{' '}
                  <strong>
                    {getCountryTaxConfig(shopForm.countryCode).taxLabel} {shopForm.taxRate}%
                  </strong>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Shop Business Type (Catalog)
                    </label>
                    <select
                      value={shopForm.businessType}
                      onChange={(e) => {
                        setBusinessTypeManual(true);
                        setShopForm({ ...shopForm, businessType: e.target.value as ShopCatalogKey });
                      }}
                      className="erp-select"
                    >
                      {ALL_SHOP_CATALOG_KEYS.map((catKey) => {
                        const meta = getCatalogTemplateMeta(catKey);
                        return (
                          <option key={catKey} value={catKey}>
                            {meta.labelEn} ({getCatalogItemCount(catKey)} items)
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Shop Model (Module Access)
                    </label>
                    <select
                      value={shopForm.shopModel}
                      onChange={(e) => setShopForm({ ...shopForm, shopModel: e.target.value as ShopModelType })}
                      className="erp-select"
                    >
                      {(Object.keys(SHOP_MODEL_PRESETS) as Exclude<ShopModelType, 'Custom'>[]).map((modelKey) => (
                        <option key={modelKey} value={modelKey}>
                          {modelKey} — {SHOP_MODEL_PRESETS[modelKey].modules.length} modules
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowShopModal(false)} className="erp-btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="erp-btn-primary">
                    {busy ? 'Saving...' : 'Create Shop Account'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveShop} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unique Shop ID</label>
                  <input
                    type="text"
                    value={shopForm.shopCode}
                    disabled
                    className="erp-input font-mono disabled:bg-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
                  <input
                    type="text"
                    value={shopForm.name}
                    onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
                    placeholder="e.g. Bismillah Enterprise"
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Manager / Owner Name</label>
                  <input
                    type="text"
                    value={shopForm.ownerName}
                    onChange={(e) => setShopForm({ ...shopForm, ownerName: e.target.value })}
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Manager Number</label>
                  <input
                    type="text"
                    value={shopForm.mobile}
                    onChange={(e) => setShopForm({ ...shopForm, mobile: e.target.value })}
                    placeholder="017XXXXXXXX"
                    className="erp-input font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    value={shopForm.whatsapp}
                    onChange={(e) => setShopForm({ ...shopForm, whatsapp: e.target.value })}
                    className="erp-input font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Email</label>
                  <input
                    type="email"
                    value={shopForm.email}
                    onChange={(e) => setShopForm({ ...shopForm, email: e.target.value })}
                    className="erp-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Location</label>
                  <input
                    type="text"
                    value={shopForm.address}
                    onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })}
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Country (Currency & VAT/Tax)
                  </label>
                  <select
                    value={shopForm.countryCode}
                    onChange={(e) => {
                      const cfg = getCountryTaxConfig(e.target.value);
                      setShopForm({
                        ...shopForm,
                        countryCode: cfg.code,
                        taxRate: cfg.taxRate,
                      });
                    }}
                    className="erp-select"
                  >
                    {SUPPORTED_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.currencyCode} · {c.taxLabel} {c.taxRate}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {getCountryTaxConfig(shopForm.countryCode).taxLabel} Rate (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={shopForm.taxRate}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, taxRate: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="erp-input font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Business Type (Catalog)</label>
                  <select
                    value={shopForm.businessType}
                    onChange={(e) => setShopForm({ ...shopForm, businessType: e.target.value as ShopCatalogKey })}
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
                  {editingShop && shopForm.businessType !== inferShopCatalogKey(editingShop) && (
                    <label className="mt-2 flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replaceCatalogOnTypeChange}
                        onChange={(e) => setReplaceCatalogOnTypeChange(e.target.checked)}
                        className="rounded border-amber-400 text-emerald-700"
                      />
                      <span>
                        Replace existing products with ONLY{' '}
                        <strong>{getCatalogTemplateMeta(shopForm.businessType).labelEn}</strong> items
                      </span>
                    </label>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subscription Plan</label>
                  <select
                    value={shopForm.subscriptionPlan}
                    onChange={(e) => setShopForm({ ...shopForm, subscriptionPlan: e.target.value })}
                    className="erp-select"
                  >
                    <option value="Standard Monthly">Standard Monthly</option>
                    <option value="Growth Quarterly">Growth Quarterly</option>
                    <option value="Enterprise Annual">Enterprise Annual</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subscription Expiration</label>
                  <input
                    type="date"
                    value={shopForm.subscriptionEnd}
                    onChange={(e) => setShopForm({ ...shopForm, subscriptionEnd: e.target.value })}
                    className="erp-input"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowShopModal(false)} className="erp-btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="erp-btn-primary">
                    {busy ? 'Saving...' : 'Update Shop'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* RESET SHOP PASSWORD MODAL */}
      {resetShop && (
        <div className="erp-modal-overlay">
          <form onSubmit={handleResetPassword} className="erp-modal-panel max-w-md space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Reset Password for {resetShop.name}
            </h3>
            <input
              type="text"
              value={newShopPass}
              onChange={(e) => setNewShopPass(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="erp-input font-mono"
              required
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setResetShop(null)} className="erp-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                Save New Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXTEND SUBSCRIPTION MODAL */}
      {subShop && (
        <div className="erp-modal-overlay">
          <form onSubmit={handleExtendSubscription} className="erp-modal-panel max-w-md space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Extend Subscription · {subShop.name}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan</label>
              <input
                type="text"
                value={subPlanName}
                onChange={(e) => setSubPlanName(e.target.value)}
                className="erp-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Extension Duration (Days)</label>
              <input
                type="number"
                min={1}
                value={subExtendDays}
                onChange={(e) => setSubExtendDays(Number(e.target.value))}
                className="erp-input font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Renewal Amount (৳)</label>
              <input
                type="number"
                min={0}
                value={subAmount}
                onChange={(e) => setSubAmount(Number(e.target.value))}
                className="erp-input font-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setSubShop(null)} className="erp-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                Confirm Renewal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INDIVIDUAL SHOP REPORT MODAL */}
      {reportShop && (
        <div className="erp-modal-overlay">
          <div className="erp-modal-panel max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Shop Overview · {reportShop.name}
              </h3>
              <span className="text-xs font-mono text-slate-500">{reportShop.shopCode}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 py-2 border-b border-slate-100 text-sm">
              <div>
                <div className="text-xs text-slate-500">Total Sales</div>
                <div className="font-mono-num font-bold text-slate-900 mt-0.5">
                  {formatBDT(reportShop.totalSalesAmount || 0, language)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total Invoices</div>
                <div className="font-mono-num font-bold text-slate-900 mt-0.5">
                  {reportShop.totalOrdersCount || 0}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Registered Date</div>
                <div className="font-mono text-xs text-slate-900 mt-0.5">
                  {formatBDDate(reportShop.createdAt, language)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Invoice Prefix</div>
                <div className="font-mono text-xs text-slate-900 mt-0.5">{reportShop.invoicePrefix}</div>
              </div>
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <div>
                Owner: <strong className="text-slate-800">{reportShop.ownerName}</strong> ({reportShop.mobile})
              </div>
              <div>Address: {reportShop.address}</div>
              <div>
                Subscription: {reportShop.subscriptionPlan} ({formatBDDate(reportShop.subscriptionStart, language)} to{' '}
                {formatBDDate(reportShop.subscriptionEnd, language)})
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button type="button" onClick={() => setReportShop(null)} className="erp-btn-dark">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHOP CONTROL / MODULES / HR DRAWER */}
      {controlShop && (
        <ShopControlDrawer
          shop={allShops.find((s) => s.id === controlShop.id) || controlShop}
          initialSection={controlInitialSection}
          onClose={() => setControlShop(null)}
        />
      )}

      <LogoutConfirmModal
        open={showLogoutConfirm}
        language={language}
        actorName={session?.actorName}
        actorRole={session?.role}
        actorUsername={session?.actorUsername}
        contextLabel={platformConfig?.platformName || 'DokanOS'}
        showSwitchGoogle={Boolean(firebaseUser)}
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          setMobileMenuOpen(false);
          setSession(null);
        }}
        onSwitchGoogle={() => {
          setShowLogoutConfirm(false);
          disconnectAccount();
        }}
      />
    </div>
  );
};
