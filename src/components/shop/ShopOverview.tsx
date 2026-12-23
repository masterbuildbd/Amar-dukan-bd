import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  Database,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatBDDate, formatBDT, t, todayISO } from '../../lib/i18n';
import { hasPermission } from '../../lib/permissions';
import { isShopModuleEnabled } from '../../lib/shopModules';
import { seedSampleTestDataForShop } from '../../lib/testDataSeed';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export const ShopOverview: React.FC<{ onNavigate: (tab: string) => void }> = ({ onNavigate }) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [seedMessage, setSeedMessage] = useState('');

  const products = activeShopData?.products || [];
  const sales = activeShopData?.sales || [];
  const purchases = activeShopData?.purchases || [];
  const locationTransfers = activeShopData?.locationTransfers || [];
  const customers = activeShopData?.customers || [];
  const suppliers = activeShopData?.suppliers || [];
  const expenses = activeShopData?.expenses || [];

  const canViewProfit = session ? hasPermission(session.permissions, 'profit.view') : false;
  const canViewCost = session ? hasPermission(session.permissions, 'products.view_cost') : false;
  const today = todayISO();

  const stats = useMemo(() => {
    const validSales = sales.filter((s) => !s.isReturn);
    const validPurchases = purchases.filter((p) => p.type === 'PURCHASE' || p.type === 'GRN');
    const pendingPutawayCount = purchases.filter((p) => p.status === 'pending_putaway').length;
    const pendingTransferCount = locationTransfers.filter(
      (t) => t.status === 'in_transit' || t.status === 'partially_received'
    ).length;

    const todaySalesList = validSales.filter((s) => s.date === today);
    const todaySales = todaySalesList.reduce((acc, s) => acc + s.totalAmount, 0);
    const todayPurchase = validPurchases
      .filter((p) => p.date === today)
      .reduce((acc, p) => acc + p.totalAmount, 0);

    const totalSales = validSales.reduce((acc, s) => acc + s.totalAmount, 0);
    const totalPurchase = validPurchases.reduce((acc, p) => acc + p.totalAmount, 0);
    const availableStockUnits = products.reduce((acc, p) => acc + Math.max(0, p.currentStock), 0);
    const lowStockProducts = products.filter((p) => p.currentStock <= p.minStock);

    const customerDue = customers.reduce((acc, c) => acc + Math.max(0, c.currentDue), 0);
    const supplierDue = suppliers.reduce((acc, s) => acc + Math.max(0, s.currentDue), 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);

    const cogs = validSales.reduce((acc, s) => acc + (s.cogsTotal || 0), 0);
    const grossProfit = totalSales - cogs;
    const netProfit = grossProfit - totalExpenses;

    return {
      todaySales,
      todaySalesCount: todaySalesList.length,
      todayPurchase,
      totalSales,
      totalSalesCount: validSales.length,
      totalPurchase,
      totalProducts: products.length,
      availableStockUnits,
      lowStockProducts,
      pendingPutawayCount,
      pendingTransferCount,
      totalCustomers: customers.length,
      totalSuppliers: suppliers.length,
      customerDue,
      supplierDue,
      totalExpenses,
      grossProfit,
      netProfit,
    };
  }, [sales, purchases, locationTransfers, products, customers, suppliers, expenses, today]);

  const periodSalesRows = useMemo(() => {
    const now = Date.now();
    const validSales = sales.filter((s) => !s.isReturn);
    const groups = new Map<string, { label: string; count: number; total: number; paid: number; profit: number }>();

    for (const s of validSales) {
      const d = new Date(s.date);
      const diffDays = (now - d.getTime()) / 86400000;
      if (period === 'daily' && diffDays > 14) continue;
      if (period === 'weekly' && diffDays > 84) continue;
      if (period === 'monthly' && diffDays > 365) continue;

      let key = s.date;
      let label = formatBDDate(s.date, language);
      if (period === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        key = weekStart.toISOString().slice(0, 10);
        label = `Week of ${formatBDDate(key, language)}`;
      } else if (period === 'monthly') {
        key = s.date.slice(0, 7);
        label = key;
      } else if (period === 'yearly') {
        key = s.date.slice(0, 4);
        label = key;
      }

      const prev = groups.get(key) || { label, count: 0, total: 0, paid: 0, profit: 0 };
      prev.count += 1;
      prev.total += s.totalAmount;
      prev.paid += s.paidAmount;
      prev.profit += s.grossProfit || 0;
      groups.set(key, prev);
    }

    return Array.from(groups.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([, v]) => v);
  }, [sales, period, language]);

  if (!activeShopData || !session) return null;

  const heroMetrics = [
    {
      label: t(language, 'todaySales'),
      value: formatBDT(stats.todaySales, language),
      sub: `${stats.todaySalesCount} ${language === 'bn' ? 'টি ইনভয়েস আজ' : 'invoices today'}`,
      tone: 'text-emerald-700',
    },
    {
      label: t(language, 'totalSales'),
      value: formatBDT(stats.totalSales, language),
      sub: `${stats.totalSalesCount} ${language === 'bn' ? 'টি মোট অর্ডার' : 'total orders'}`,
      tone: 'text-slate-900',
    },
    canViewProfit
      ? {
          label: t(language, 'grossProfit'),
          value: formatBDT(stats.grossProfit, language),
          sub: language === 'bn' ? 'ক্রয়মূল্য বাদে আয়' : 'Revenue minus COGS',
          tone: 'text-emerald-700',
        }
      : {
          label: t(language, 'availableStock'),
          value: `${Number(stats.availableStockUnits.toFixed(1))} units`,
          sub: `${stats.totalProducts} ${language === 'bn' ? 'টি পণ্য' : 'active SKUs'}`,
          tone: 'text-slate-900',
        },
    canViewProfit
      ? {
          label: t(language, 'netProfit'),
          value: formatBDT(stats.netProfit, language),
          sub: `${language === 'bn' ? 'মোট খরচ:' : 'Expenses:'} ${formatBDT(stats.totalExpenses, language)}`,
          tone: stats.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600',
        }
      : {
          label: t(language, 'lowStock'),
          value: String(stats.lowStockProducts.length),
          sub: stats.lowStockProducts.length > 0 ? 'Action required' : 'All healthy',
          tone: stats.lowStockProducts.length > 0 ? 'text-amber-700' : 'text-emerald-700',
        },
  ];

  const secondaryMetrics = [
    ...(canViewCost
      ? [
          { label: t(language, 'todayPurchase'), value: formatBDT(stats.todayPurchase, language) },
          { label: t(language, 'totalPurchase'), value: formatBDT(stats.totalPurchase, language) },
        ]
      : []),
    {
      label: t(language, 'totalProducts'),
      value: `${stats.totalProducts} SKUs · ${Number(stats.availableStockUnits.toFixed(1))} units`,
    },
    {
      label: language === 'bn' ? 'পেন্ডিং পুটঅ্যাওয়ে' : 'Pending Putaway',
      value: `${stats.pendingPutawayCount} ${language === 'bn' ? 'টি স্লিপ' : 'slips'}`,
    },
    {
      label: t(language, 'customerDue'),
      value: `${formatBDT(stats.customerDue, language)} · ${stats.totalCustomers} ${language === 'bn' ? 'জন' : 'accts'}`,
    },
    ...(canViewCost
      ? [
          {
            label: t(language, 'supplierDue'),
            value: `${formatBDT(stats.supplierDue, language)} · ${stats.totalSuppliers} ${language === 'bn' ? 'জন' : 'vendors'}`,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Executive Store Action Header */}
      <div className="erp-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold text-slate-900">
            {activeShopData.shop.name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeShopData.shop.address} · {activeShopData.shop.openingHours} · Model:{' '}
            <strong className="text-slate-700">{activeShopData.shop.shopModel || 'Full ERP'}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isShopModuleEnabled(activeShopData.shop, 'pos') && (
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="erp-btn-primary"
            >
              <span>{language === 'bn' ? 'পিওএস সেলস চালু করুন' : 'Open POS Checkout'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
          {isShopModuleEnabled(activeShopData.shop, 'purchases') && (
            <button
              type="button"
              onClick={() => onNavigate('prn')}
              className="erp-btn-secondary"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'PRN রিকুইজিশন' : 'PRN Requests'}</span>
            </button>
          )}
          {isShopModuleEnabled(activeShopData.shop, 'products') && (
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="erp-btn-secondary"
            >
              <Package className="w-3.5 h-3.5" />
              <span>{t(language, 'products')}</span>
            </button>
          )}
          {isShopModuleEnabled(activeShopData.shop, 'transfers') && (
            <button
              type="button"
              onClick={() => onNavigate('transfer_out')}
              className="erp-btn-secondary"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{t(language, 'transferOut')}</span>
            </button>
          )}
          {isShopModuleEnabled(activeShopData.shop, 'customers') && (
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="erp-btn-secondary"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'বাকি আদায়' : 'Collect Due'}</span>
            </button>
          )}
          {session?.isDemo && (
            <button
              type="button"
              onClick={async () => {
                if (!activeShopData?.shop?.id) return;
                const res = seedSampleTestDataForShop(activeShopData.shop.id);
                await refreshActiveShop();
                setSeedMessage(
                  `Added ${res.addedCustomers} customer(s) with due, ${res.addedProducts} product(s), and ${res.addedSales} sample invoice(s).`
                );
              }}
              className="erp-btn-secondary"
            >
              <Database className="w-3.5 h-3.5 text-emerald-700" />
              <span>{language === 'bn' ? 'টেস্ট ডেটা লোড করুন' : 'Add Test Data'}</span>
            </button>
          )}
        </div>
      </div>

      {seedMessage && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
          <span>{seedMessage}</span>
          <button
            type="button"
            onClick={() => setSeedMessage('')}
            className="text-emerald-700 hover:underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tier 1: 4 Primary Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {heroMetrics.map((card) => (
          <div key={card.label} className="erp-card p-5">
            <div className="text-xs font-medium text-slate-500">{card.label}</div>
            <div className={`text-2xl font-display font-bold mt-1.5 font-mono-num ${card.tone}`}>
              {card.value}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Tier 2: Single-Elevation Operational Strip */}
      <div className="erp-card overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
          {secondaryMetrics.map((item) => (
            <div key={item.label} className="px-4 py-3.5">
              <div className="text-[11px] font-medium text-slate-500 truncate">{item.label}</div>
              <div className="text-xs sm:text-sm font-mono-num font-semibold text-slate-900 mt-1 truncate">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tier 3: Sales Period Breakdown + Operational Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 erp-card overflow-hidden">
          <div className="erp-card-header">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                {language === 'bn' ? 'বিক্রয় পরিসংখ্যান' : 'Sales Performance'}
              </h3>
            </div>
            <div className="erp-segmented">
              {(['daily', 'weekly', 'monthly', 'yearly'] as ReportPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`erp-segment-btn capitalize ${
                    period === p ? 'erp-segment-active' : 'erp-segment-idle'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Period</th>
                  <th className="erp-th text-right">Invoices</th>
                  <th className="erp-th text-right">Total Sales</th>
                  <th className="erp-th text-right">Collected</th>
                  {canViewProfit && <th className="erp-th text-right">Gross Profit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodSalesRows.length === 0 ? (
                  <tr>
                    <td colSpan={canViewProfit ? 5 : 4} className="px-4 py-10 text-center text-xs text-slate-500">
                      No sales recorded yet for this period. Create your first invoice in POS.
                    </td>
                  </tr>
                ) : (
                  periodSalesRows.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70 transition-colors">
                      <td className="erp-td font-medium text-slate-800">{row.label}</td>
                      <td className="erp-td text-right font-mono-num text-slate-600">{row.count}</td>
                      <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                        {formatBDT(row.total, language)}
                      </td>
                      <td className="erp-td text-right font-mono-num text-slate-700">
                        {formatBDT(row.paid, language)}
                      </td>
                      {canViewProfit && (
                        <td className="erp-td text-right font-mono-num text-emerald-700 font-semibold">
                          {formatBDT(row.profit, language)}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Warehouse & Low Stock Alerts Panel */}
        <div className="lg:col-span-5 erp-card overflow-hidden flex flex-col">
          <div className="erp-card-header">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                {language === 'bn' ? 'স্টক ও পুটঅ্যাওয়ে অ্যালার্ট' : 'Inventory & Putaway Alerts'}
              </h3>
            </div>
            {isShopModuleEnabled(activeShopData.shop, 'inventory') && (
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                View Stock
              </button>
            )}
          </div>

          {stats.pendingPutawayCount > 0 && (
            <div className="px-5 py-3 bg-amber-50/80 border-b border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-amber-950 font-medium">
                <Boxes className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {stats.pendingPutawayCount}{' '}
                  {language === 'bn'
                    ? 'টি পেন্ডিং পুটঅ্যাওয়ে শেল্ফে তোলার অপেক্ষায়'
                    : 'Pending Putaway slip(s) awaiting shelf confirmation'}
                </span>
              </div>
              {isShopModuleEnabled(activeShopData.shop, 'purchases') && (
                <button
                  type="button"
                  onClick={() => onNavigate('purchases')}
                  className="text-xs font-semibold text-amber-800 hover:underline whitespace-nowrap"
                >
                  Review
                </button>
              )}
            </div>
          )}

          {stats.pendingTransferCount > 0 && (
            <div className="px-5 py-3 bg-emerald-50/80 border-b border-emerald-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-emerald-950 font-medium">
                <ArrowLeftRight className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {stats.pendingTransferCount}{' '}
                  {language === 'bn'
                    ? 'টি লোকেশন ট্রান্সফার রিসিভ কনফার্মেশনের অপেক্ষায়'
                    : 'Incoming Location Transfer(s) awaiting receive confirmation'}
                </span>
              </div>
              {isShopModuleEnabled(activeShopData.shop, 'inventory') && (
                <button
                  type="button"
                  onClick={() => onNavigate('transfers')}
                  className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                >
                  {language === 'bn' ? 'রিসিভ করুন' : 'Receive'}
                </button>
              )}
            </div>
          )}

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto flex-1">
            {stats.lowStockProducts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                All products are above their minimum stock threshold.
              </div>
            ) : (
              stats.lowStockProducts.map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                      {language === 'bn' && p.nameBn ? p.nameBn : p.nameEn}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate font-mono">
                      {p.code} · {p.warehouse}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono-num font-semibold text-rose-600">
                      {p.currentStock <= 0 ? 'Out of Stock' : `Low (${p.currentStock} ${p.baseUnit})`}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-num">
                      Min {p.minStock} {p.baseUnit}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
