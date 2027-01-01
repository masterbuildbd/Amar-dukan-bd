import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  ClipboardList,
  Database,
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  PackageCheck,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getShopTaxConfig } from '../lib/countryTax';
import { t, todayISO } from '../lib/i18n';
import { getInventoryAlertSummary } from '../lib/inventoryAlerts';
import { hasPermission } from '../lib/permissions';
import { isShopModuleEnabled } from '../lib/shopModules';
import { seedFullWorkflowDemoData } from '../lib/workflowDemoSeed';
import { readInitialPortalTab, useBackLayer, usePortalHistory } from '../lib/usePortalHistory';
import { PermissionKey } from '../types';
import { CustomersAndSms } from './shop/CustomersAndSms';
import { FinanceAndReports } from './shop/FinanceAndReports';
import { GoodsReceiptQueue } from './shop/GoodsReceiptQueue';
import { HrAndSettings } from './shop/HrAndSettings';
import { HrHub } from './shop/HrHub';
import { InventoryHub } from './shop/InventoryHub';
import { LocationTransfersPanel } from './shop/LocationTransfersPanel';
import { PosAndInvoices } from './shop/PosAndInvoices';
import { ProductsAndInventory } from './shop/ProductsAndInventory';
import { PurchasesAndSuppliers } from './shop/PurchasesAndSuppliers';
import { LogoutConfirmModal } from './LogoutConfirmModal';
import { ShopOverview } from './shop/ShopOverview';

const SHOP_NAV_IDS = [
  'overview',
  'pos',
  'invoices',
  'products',
  'inventory',
  'transfer_out',
  'transfer_in',
  'prn',
  'po',
  'gr',
  'purchases',
  'suppliers',
  'customers',
  'sms',
  'profit',
  'expenses',
  'accounts',
  'reports',
  'hr',
  'notifications',
  'settings',
] as const;

export const ShopDashboard: React.FC = () => {
  const {
    firebaseUser,
    activeShopData,
    session,
    setSession,
    language,
    setLanguage,
    disconnectAccount,
    refreshActiveShop,
  } = useApp();
  const [activeNav, setActiveNav] = useState<string>(() =>
    readInitialPortalTab('shop', 'overview', SHOP_NAV_IDS)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const autoSeededShopRef = useRef<string | null>(null);
  const isSidebarOpen = mobileMenuOpen || sidebarExpanded;

  usePortalHistory({
    portal: 'shop',
    activeTab: activeNav,
    defaultTab: 'overview',
    validTabs: SHOP_NAV_IDS,
    onRestoreTab: setActiveNav,
  });

  useBackLayer(isSidebarOpen, () => {
    setMobileMenuOpen(false);
    setSidebarExpanded(false);
  });

  useBackLayer(showLogoutConfirm, () => setShowLogoutConfirm(false));

  const navItems: {
    id: string;
    moduleKey?: string;
    label: string;
    icon: React.ReactNode;
    group: string;
    perm?: PermissionKey;
  }[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t(language, 'overview'),
        icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'মূল ড্যাশবোর্ড ও সেলস' : 'Core & Sales',
      },
      {
        id: 'pos',
        label: t(language, 'pos'),
        icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'মূল ড্যাশবোর্ড ও সেলস' : 'Core & Sales',
        perm: 'pos.create',
      },
      {
        id: 'invoices',
        label: t(language, 'invoices'),
        icon: <Receipt className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'মূল ড্যাশবোর্ড ও সেলস' : 'Core & Sales',
        perm: 'invoices.view',
      },
      {
        id: 'products',
        label: t(language, 'products'),
        icon: <Package className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'পণ্য ও গুদাম ব্যবস্থাপনা' : 'Catalog & Warehouse',
        perm: 'products.manage',
      },
      {
        id: 'inventory',
        label: t(language, 'inventory'),
        icon: <Boxes className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'পণ্য ও গুদাম ব্যবস্থাপনা' : 'Catalog & Warehouse',
        perm: 'inventory.manage',
      },
      {
        id: 'transfer_out',
        moduleKey: 'transfers',
        label: t(language, 'transferOut'),
        icon: <ArrowUpFromLine className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'পণ্য ও গুদাম ব্যবস্থাপনা' : 'Catalog & Warehouse',
        perm: 'inventory.manage',
      },
      {
        id: 'transfer_in',
        moduleKey: 'transfers',
        label: t(language, 'transferIn'),
        icon: <ArrowDownToLine className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'পণ্য ও গুদাম ব্যবস্থাপনা' : 'Catalog & Warehouse',
        perm: 'inventory.manage',
      },
      {
        id: 'prn',
        label: t(language, 'prnNav'),
        icon: <ClipboardList className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রয়, জিআরএন ও ট্রান্সফার' : 'Procurement & Ops',
        perm: 'purchases.manage',
      },
      {
        id: 'po',
        label: t(language, 'poNav'),
        icon: <FileText className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রয়, জিআরএন ও ট্রান্সফার' : 'Procurement & Ops',
        perm: 'purchases.manage',
      },
      {
        id: 'gr',
        label: t(language, 'grNav'),
        icon: <PackageCheck className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রয়, জিআরএন ও ট্রান্সফার' : 'Procurement & Ops',
        perm: 'purchases.manage',
      },
      {
        id: 'purchases',
        label: t(language, 'purchases'),
        icon: <ShoppingBag className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রয়, জিআরএন ও ট্রান্সফার' : 'Procurement & Ops',
        perm: 'purchases.manage',
      },
      {
        id: 'suppliers',
        label: t(language, 'suppliers'),
        icon: <Truck className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রয়, জিআরএন ও ট্রান্সফার' : 'Procurement & Ops',
        perm: 'suppliers.manage',
      },
      {
        id: 'customers',
        label: t(language, 'customers'),
        icon: <Users className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রেতা ও হিসাব' : 'Customers & Finance',
        perm: 'customers.manage',
      },
      {
        id: 'sms',
        label: t(language, 'sms'),
        icon: <MessageSquare className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রেতা ও হিসাব' : 'Customers & Finance',
        perm: 'sms.send',
      },
      {
        id: 'profit',
        label: t(language, 'profitLoss'),
        icon: <BarChart3 className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রেতা ও হিসাব' : 'Customers & Finance',
        perm: 'profit.view',
      },
      {
        id: 'expenses',
        label: t(language, 'expenses'),
        icon: <FileText className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রেতা ও হিসাব' : 'Customers & Finance',
        perm: 'expenses.manage',
      },
      {
        id: 'accounts',
        label: t(language, 'accounts'),
        icon: <Calculator className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রেতা ও হিসাব' : 'Customers & Finance',
        perm: 'accounts.manage',
      },
      {
        id: 'reports',
        label: t(language, 'reports'),
        icon: <BarChart3 className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'ক্রেতা ও হিসাব' : 'Customers & Finance',
        perm: 'reports.view',
      },
      {
        id: 'hr',
        label: t(language, 'hr'),
        icon: <Users className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'টিম ও সেটিংস' : 'Team & Setup',
        perm: 'hr.manage',
      },
      {
        id: 'settings',
        label: t(language, 'settings'),
        icon: <Settings className="w-4 h-4 shrink-0" />,
        group: language === 'bn' ? 'টিম ও সেটিংস' : 'Team & Setup',
        perm: 'settings.manage',
      },
    ],
    [language]
  );

  useEffect(() => {
    if (!activeShopData || !session) return;
    const targetShop = activeShopData.shop;
    if (session.portal === 'shop' && session.shopId && targetShop.id !== session.shopId) return;
    const flagKey = `dokanos_wf_demo_v1_${targetShop.id}`;
    if (autoSeededShopRef.current === targetShop.id || localStorage.getItem(flagKey)) return;
    const hasWorkflowDocs = (activeShopData.purchases || []).length > 0;
    autoSeededShopRef.current = targetShop.id;
    localStorage.setItem(flagKey, '1');
    if (hasWorkflowDocs) return;
    void seedFullWorkflowDemoData({
      shop: targetShop,
      existingProducts: activeShopData.products || [],
      existingSuppliers: activeShopData.suppliers || [],
      existingPurchases: activeShopData.purchases || [],
      existingTransfers: activeShopData.locationTransfers || [],
      existingHrRecords: activeShopData.hrRecords || [],
      actorName: session.actorName,
      actorRole: session.role,
    }).then(() => refreshActiveShop());
  }, [activeShopData, session, refreshActiveShop]);

  const handleLoadAllDemoData = async () => {
    if (!activeShopData || !session || seedingDemo) return;
    setSeedingDemo(true);
    try {
      await seedFullWorkflowDemoData({
        shop: activeShopData.shop,
        existingProducts: activeShopData.products || [],
        existingSuppliers: activeShopData.suppliers || [],
        existingPurchases: activeShopData.purchases || [],
        existingTransfers: activeShopData.locationTransfers || [],
        existingHrRecords: activeShopData.hrRecords || [],
        actorName: session.actorName,
        actorRole: session.role,
      });
      await refreshActiveShop();
    } finally {
      setSeedingDemo(false);
    }
  };

  if (!activeShopData || !session) return null;
  if (session.portal === 'shop' && session.shopId && activeShopData.shop.id !== session.shopId) {
    return null;
  }
  const { shop, notifications, locationTransfers, purchases, products } = activeShopData;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const liveAlertSummary = getInventoryAlertSummary(
    products || [],
    purchases || [],
    locationTransfers || [],
    todayISO()
  );
  const totalBadgeCount = unreadCount + liveAlertSummary.totalAlertCount;
  const shopTaxCfg = getShopTaxConfig(shop);
  const accountTierLabel =
    session.portal === 'developer'
      ? 'Platform Admin'
      : session.role === 'Shop Owner'
        ? language === 'bn'
          ? 'শপ ওনার'
          : 'Shop Owner'
        : `${language === 'bn' ? 'স্টাফ' : 'Staff'} · ${session.role}`;
  const pendingTransferCount = (locationTransfers || []).filter(
    (tr) => tr.status === 'in_transit' || tr.status === 'partially_received'
  ).length;
  const openPrnCount = (purchases || []).filter(
    (p) =>
      (p.type === 'PR' || p.type === 'PR_CASH') &&
      (p.status === 'requisition' || p.status === 'approved')
  ).length;
  const openPoCount = (purchases || []).filter(
    (p) =>
      p.type === 'PO' &&
      (p.status === 'ordered' || p.status === 'partially_received')
  ).length;

  const visibleNav = navItems.filter(
    (item) =>
      isShopModuleEnabled(shop, item.moduleKey || item.id) &&
      (!item.perm || session.role === 'Shop Owner' || hasPermission(session.permissions, item.perm))
  );

  const filteredNav = menuSearch.trim()
    ? visibleNav.filter(
        (item) =>
          item.label.toLowerCase().includes(menuSearch.trim().toLowerCase()) ||
          item.group.toLowerCase().includes(menuSearch.trim().toLowerCase())
      )
    : visibleNav;

  const canAccessActiveNav =
    activeNav === 'notifications' ||
    (activeNav === 'transfers' && isShopModuleEnabled(shop, 'transfers')) ||
    visibleNav.some((item) => item.id === activeNav);
  const effectiveNav = canAccessActiveNav ? activeNav : 'overview';

  const currentNavLabel =
    effectiveNav === 'notifications'
      ? language === 'bn'
        ? 'নোটিফিকেশন'
        : 'Notifications'
      : effectiveNav === 'transfers'
        ? t(language, 'transfers')
        : visibleNav.find((n) => n.id === effectiveNav)?.label || t(language, 'overview');

  const renderModule = () => {
    switch (effectiveNav) {
      case 'overview':
        return <ShopOverview onNavigate={setActiveNav} />;
      case 'pos':
        return <PosAndInvoices key="pos" initialSubTab="pos" />;
      case 'invoices':
        return <PosAndInvoices key="invoices" initialSubTab="invoices" />;
      case 'products':
        return <ProductsAndInventory key="products" initialSubTab="products" />;
      case 'inventory':
        return <InventoryHub key="inventory" onNavigate={setActiveNav} />;
      case 'transfer_out':
        return <LocationTransfersPanel key="transfer_out" scopedView="out" />;
      case 'transfer_in':
        return <LocationTransfersPanel key="transfer_in" scopedView="in" />;
      case 'transfers':
        return <LocationTransfersPanel key="transfers" />;
      case 'prn':
        return (
          <PurchasesAndSuppliers
            key="prn"
            initialSubTab="purchases"
            initialTypeFilter="PRN_ALL"
            scopedView="prn"
          />
        );
      case 'po':
        return (
          <PurchasesAndSuppliers
            key="po"
            initialSubTab="purchases"
            initialTypeFilter="PO"
            scopedView="po"
          />
        );
      case 'gr':
        return <GoodsReceiptQueue key="gr" />;
      case 'purchases':
        return <PurchasesAndSuppliers key="purchases" initialSubTab="purchases" initialTypeFilter="ALL" />;
      case 'suppliers':
        return <PurchasesAndSuppliers key="suppliers" initialSubTab="suppliers" />;
      case 'customers':
        return <CustomersAndSms key="customers" initialSubTab="customers" />;
      case 'sms':
        return <CustomersAndSms key="sms" initialSubTab="sms" />;
      case 'profit':
        return <FinanceAndReports key="profit" initialSubTab="profit" />;
      case 'expenses':
        return <FinanceAndReports key="expenses" initialSubTab="expenses" />;
      case 'accounts':
        return <FinanceAndReports key="accounts" initialSubTab="accounts" />;
      case 'reports':
        return <FinanceAndReports key="reports" initialSubTab="reports" />;
      case 'hr':
        return <HrHub key="hr" />;
      case 'notifications':
        return <HrAndSettings key="notifications" initialSubTab="notifications" />;
      case 'settings':
        return <HrAndSettings key="settings" initialSubTab="settings" />;
      default:
        return <ShopOverview onNavigate={setActiveNav} />;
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
          mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 flex w-[268px] shadow-2xl' : 'hidden'
        } lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex ${
          sidebarExpanded ? 'lg:w-[268px] lg:shadow-2xl' : 'lg:w-[68px] lg:shadow-none cursor-pointer'
        } bg-white text-slate-800 border-r border-slate-200 flex-col shrink-0 transition-[width,box-shadow] duration-200 ease-out no-print overflow-hidden`}
      >
        {/* Shop Identity Header Card */}
        <div
          className={`border-b border-slate-200/80 shrink-0 ${
            isSidebarOpen ? 'p-3.5' : 'py-3.5 px-2 flex justify-center'
          }`}
        >
          {isSidebarOpen ? (
            <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={shop.logoUrl || '/src/assets/images/default_shop_emblem_1796679892064.jpg'}
                  alt={shop.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover ring-1 ring-emerald-500/30 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-display font-bold text-[13px] text-slate-900 truncate leading-tight">
                    {shop.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono text-emerald-700 font-semibold truncate">
                    <span className="truncate">{shop.shopCode}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 font-normal truncate">{shop.shopModel || 'Full ERP'}</span>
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
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors shrink-0"
                aria-label="Hide menu"
                title={language === 'bn' ? 'মেনু লুকান' : 'Hide menu'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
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
                src={shop.logoUrl || '/src/assets/images/default_shop_emblem_1796679892064.jpg'}
                alt={shop.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover ring-1 ring-emerald-500/30 shrink-0"
              />
            </button>
          )}

          {/* Quick Menu Search (Visible only when expanded) */}
          {isSidebarOpen && (
            <div className="mt-2.5 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 focus-within:border-emerald-600 focus-within:bg-white transition-colors">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder={language === 'bn' ? 'মেনু খুঁজুন...' : 'Quick find menu...'}
                className="w-full bg-transparent text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              {menuSearch && (
                <button
                  type="button"
                  onClick={() => setMenuSearch('')}
                  className="text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          className={`flex-1 overflow-y-auto overflow-x-hidden ${
            isSidebarOpen ? 'px-2.5 py-2 space-y-0.5' : 'px-2 py-2.5 space-y-1 flex flex-col items-center'
          }`}
        >
          {filteredNav.length === 0 ? (
            isSidebarOpen ? (
              <div className="px-3 py-6 text-center text-[11px] text-slate-500">
                {language === 'bn' ? 'কোনো মেনু পাওয়া যায়নি' : 'No matching menu items'}
              </div>
            ) : null
          ) : (
            filteredNav.map((item, idx) => {
              const showGroupHeader =
                isSidebarOpen &&
                !menuSearch.trim() &&
                (idx === 0 || filteredNav[idx - 1].group !== item.group);
              const showCollapsedDivider =
                !isSidebarOpen &&
                idx > 0 &&
                filteredNav[idx - 1].group !== item.group;
              const isActive = effectiveNav === item.id;
              const hasBadge =
                (item.id === 'transfer_in' && pendingTransferCount > 0) ||
                (item.id === 'prn' && openPrnCount > 0) ||
                (item.id === 'po' && openPoCount > 0);
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div
                      className={`px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 ${
                        idx === 0 ? 'pt-1.5 pb-1' : 'pt-4 pb-1'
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
                      setActiveNav(item.id);
                      setMenuSearch('');
                      setMobileMenuOpen(false);
                      setSidebarExpanded(false);
                    }}
                    className={`group relative transition-all duration-150 ${
                      isSidebarOpen
                        ? `w-full flex items-center justify-between gap-2 px-2 py-1.5 text-[12.5px] font-medium rounded-xl whitespace-nowrap ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/90 shadow-xs'
                              : 'text-slate-600 border border-transparent hover:bg-slate-100/80 hover:text-slate-900'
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
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              isActive
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-800'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.id === 'transfer_in' && pendingTransferCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-amber-100 text-amber-800 shrink-0">
                            {pendingTransferCount}
                          </span>
                        )}
                        {item.id === 'prn' && openPrnCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-sky-100 text-sky-800 shrink-0">
                            {openPrnCount}
                          </span>
                        )}
                        {item.id === 'po' && openPoCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-indigo-100 text-indigo-800 shrink-0">
                            {openPoCount}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="scale-110 flex items-center justify-center">{item.icon}</span>
                        {hasBadge && (
                          <span
                            aria-hidden="true"
                            className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white"
                          />
                        )}
                      </>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </nav>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {session.isDemo && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 text-xs text-amber-900 flex items-center gap-2 no-print">
            <FlaskConical className="w-4 h-4 shrink-0 text-amber-700" />
            <span>{t(language, 'demoBanner')}</span>
          </div>
        )}

        {/* Single-Row Top Bar */}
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
                {shop.name} <span aria-hidden="true">/</span> {currentNavLabel}{' '}
                <span className="hidden md:inline text-slate-400">
                  · {accountTierLabel} · {shopTaxCfg.countryCode} ({shopTaxCfg.taxLabel} {shopTaxCfg.taxRate}%)
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-display font-bold text-slate-900 truncate tracking-tight">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {session.isDemo && (
              <button
                type="button"
                onClick={handleLoadAllDemoData}
                disabled={seedingDemo}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap"
                title={
                  language === 'bn'
                    ? 'PRN, PO, GRN, ট্রান্সফার ও HR এর জন্য ডেমো ডাটা লোড করুন'
                    : 'Load demo data for PRN, PO, GRN, Transfers & HR'
                }
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {seedingDemo
                    ? language === 'bn'
                      ? 'লোড হচ্ছে...'
                      : 'Loading...'
                    : language === 'bn'
                      ? 'ডেমো ডাটা'
                      : 'Demo Data'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveNav(liveAlertSummary.totalAlertCount > 0 ? 'overview' : 'notifications')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium border rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeNav === 'notifications'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : liveAlertSummary.expiredProducts.length > 0
                    ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    : liveAlertSummary.totalAlertCount > 0
                      ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              title={
                language === 'bn'
                  ? `নোটিফিকেশন: ${unreadCount} · মেয়াদ/শর্ট অ্যালার্ট: ${liveAlertSummary.totalAlertCount}`
                  : `Notifications: ${unreadCount} · Expiry/Short Alerts: ${liveAlertSummary.totalAlertCount}`
              }
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="font-mono-num">{totalBadgeCount}</span>
            </button>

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

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowLogoutConfirm(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-600 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              title={t(language, 'logout')}
              aria-label={t(language, 'logout')}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t(language, 'logout')}</span>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 pb-20 lg:pb-8 max-w-[1400px] w-full mx-auto flex-1 print:p-0 print:m-0 print:max-w-none print:w-full">
          {renderModule()}
        </main>

        {/* Mobile Bottom Quick Action Bar with Logout */}
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-3 py-2 flex items-center justify-around gap-1 no-print">
          <button
            type="button"
            onClick={() => setActiveNav('overview')}
            className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
              activeNav === 'overview' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 mb-0.5" />
            <span>{language === 'bn' ? 'হোম' : 'Home'}</span>
          </button>
          {isShopModuleEnabled(shop, 'pos') && (
            <button
              type="button"
              onClick={() => setActiveNav('pos')}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
                effectiveNav === 'pos' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
              }`}
            >
              <ShoppingCart className="w-4 h-4 mb-0.5" />
              <span>POS</span>
            </button>
          )}
          {isShopModuleEnabled(shop, 'invoices') && (
            <button
              type="button"
              onClick={() => setActiveNav('invoices')}
              className={`flex-1 flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium ${
                effectiveNav === 'invoices' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
              }`}
            >
              <Receipt className="w-4 h-4 mb-0.5" />
              <span>{language === 'bn' ? 'ইনভয়েস' : 'Invoices'}</span>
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
            <span>{t(language, 'logout')}</span>
          </button>
        </div>
      </div>

      <LogoutConfirmModal
        open={showLogoutConfirm}
        language={language}
        actorName={session.actorName}
        actorRole={session.role}
        actorUsername={session.actorUsername}
        contextLabel={shop.name}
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
