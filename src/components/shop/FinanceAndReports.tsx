import React, { useMemo, useState } from 'react';
import { Download, Plus, Printer, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { compressImageFileToDataUrl, exportRowsToExcel } from '../../lib/exportUtils';
import { deleteShopSubdoc, makeId, upsertShopSubdoc } from '../../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { hasPermission } from '../../lib/permissions';
import { triggerPrint } from '../../lib/printUtils';
import { useBackLayer } from '../../lib/usePortalHistory';
import { Expense, PaymentMethod, PaymentRecord } from '../../types';
import { PrintPortal } from '../PrintPortal';

type SubTab = 'profit' | 'expenses' | 'accounts' | 'reports';
type PrintableReportId =
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'customer_due'
  | 'supplier_due'
  | 'expenses';

export const FinanceAndReports: React.FC<{ initialSubTab?: SubTab }> = ({
  initialSubTab = 'profit',
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [activePrintReport, setActivePrintReport] = useState<PrintableReportId | null>(null);
  useBackLayer(Boolean(activePrintReport), () => setActivePrintReport(null));

  // Expense form
  const [expForm, setExpForm] = useState({
    date: todayISO(),
    category: 'Shop Rent',
    amount: 0,
    description: '',
    paymentMethod: 'Cash' as PaymentMethod,
    attachmentName: '',
    attachmentDataUrl: '',
  });

  // Cashbook / Bankbook Entry form
  const [acctForm, setAcctForm] = useState({
    ledgerType: 'cash_in' as PaymentRecord['ledgerType'],
    partyName: '',
    amount: 0,
    method: 'Cash' as PaymentMethod,
    reference: '',
    note: '',
    date: todayISO(),
  });

  const shop = activeShopData?.shop;
  const sales = activeShopData?.sales || [];
  const purchases = activeShopData?.purchases || [];
  const expenses = activeShopData?.expenses || [];
  const payments = activeShopData?.payments || [];
  const products = activeShopData?.products || [];
  const customers = activeShopData?.customers || [];
  const suppliers = activeShopData?.suppliers || [];
  const employees = activeShopData?.employees || [];

  const canViewProfit = session ? hasPermission(session.permissions, 'profit.view') : false;
  const canManageAccounts = session ? hasPermission(session.permissions, 'accounts.manage') : false;

  const inRange = (d: string) => {
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const pnl = useMemo(() => {
    const filteredSales = sales.filter((s) => inRange(s.date));
    const regularSales = filteredSales.filter((s) => !s.isReturn);
    const returns = filteredSales.filter((s) => s.isReturn);
    const filteredPurchases = purchases.filter(
      (p) => (p.type === 'PURCHASE' || p.type === 'GRN') && inRange(p.date)
    );
    const filteredExpenses = expenses.filter((e) => inRange(e.date));

    const totalSales = regularSales.reduce((acc, s) => acc + s.totalAmount, 0);
    const totalReturns = returns.reduce((acc, s) => acc + s.totalAmount, 0);
    const totalDiscounts = regularSales.reduce((acc, s) => acc + s.discount, 0);
    const totalPurchase = filteredPurchases.reduce((acc, p) => acc + p.totalAmount, 0);
    const cogs = regularSales.reduce((acc, s) => acc + (s.cogsTotal || 0), 0);
    const totalExpenses = filteredExpenses.reduce((acc, e) => acc + e.amount, 0);
    const grossProfit = totalSales - totalReturns - cogs;
    const netProfit = grossProfit - totalExpenses;
    const totalCollection = payments
      .filter((p) => p.ledgerType === 'customer_collection' && inRange(p.date))
      .reduce((acc, p) => acc + p.amount, 0);

    // Product-wise profit
    const prodMap = new Map<string, { name: string; category: string; revenue: number; cogs: number; profit: number }>();
    for (const s of regularSales) {
      for (const item of s.items) {
        const prod = products.find((p) => p.id === item.productId);
        const prev = prodMap.get(item.productId) || {
          name: item.productNameEn,
          category: prod?.category || 'General',
          revenue: 0,
          cogs: 0,
          profit: 0,
        };
        prev.revenue += item.lineTotal;
        prev.cogs += item.purchaseCostTotal;
        prev.profit += item.lineTotal - item.purchaseCostTotal;
        prodMap.set(item.productId, prev);
      }
    }

    // Category-wise profit
    const catMap = new Map<string, { category: string; revenue: number; profit: number }>();
    for (const row of prodMap.values()) {
      const prev = catMap.get(row.category) || { category: row.category, revenue: 0, profit: 0 };
      prev.revenue += row.revenue;
      prev.profit += row.profit;
      catMap.set(row.category, prev);
    }

    return {
      totalSales,
      totalReturns,
      totalDiscounts,
      totalPurchase,
      cogs,
      totalExpenses,
      grossProfit,
      netProfit,
      totalCollection,
      productProfit: Array.from(prodMap.values()),
      categoryProfit: Array.from(catMap.values()),
    };
  }, [sales, purchases, expenses, payments, products, dateFrom, dateTo]);

  const cashAndBankStats = useMemo(() => {
    const filtered = payments.filter((p) => inRange(p.date));
    const inflows = filtered.filter((p) =>
      ['customer_collection', 'cash_in', 'bank_deposit'].includes(p.ledgerType)
    );
    const outflows = filtered.filter((p) =>
      ['supplier_payment', 'cash_out', 'bank_withdrawal', 'salary_payment'].includes(p.ledgerType)
    );
    const expTotal = expenses.filter((e) => inRange(e.date)).reduce((acc, e) => acc + e.amount, 0);

    const byMethod = new Map<string, { method: string; inAmt: number; outAmt: number }>();
    for (const p of filtered) {
      const prev = byMethod.get(p.method) || { method: p.method, inAmt: 0, outAmt: 0 };
      if (['customer_collection', 'cash_in', 'bank_deposit'].includes(p.ledgerType)) {
        prev.inAmt += p.amount;
      } else {
        prev.outAmt += p.amount;
      }
      byMethod.set(p.method, prev);
    }

    const totalIn = inflows.reduce((acc, p) => acc + p.amount, 0);
    const totalOut = outflows.reduce((acc, p) => acc + p.amount, 0) + expTotal;
    return {
      filtered,
      totalIn,
      totalOut,
      closingBalance: totalIn - totalOut,
      byMethod: Array.from(byMethod.values()),
    };
  }, [payments, expenses, dateFrom, dateTo]);

  if (!activeShopData || !session || !shop) return null;

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (expForm.amount <= 0) return;
    setBusy(true);
    try {
      const exp: Expense = {
        id: makeId('exp'),
        shopId: shop.id,
        date: expForm.date,
        category: expForm.category,
        amount: Number(expForm.amount),
        description: expForm.description.trim(),
        paymentMethod: expForm.paymentMethod,
        attachmentName: expForm.attachmentName,
        attachmentDataUrl: expForm.attachmentDataUrl,
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'expenses', exp);
      await refreshActiveShop();
      setExpForm((p) => ({ ...p, amount: 0, description: '', attachmentName: '', attachmentDataUrl: '' }));
      setNotice(`Recorded expense ${formatBDT(exp.amount, language)} under ${exp.category}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddAccountEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (acctForm.amount <= 0) return;
    setBusy(true);
    try {
      const rec: PaymentRecord = {
        id: makeId('pay'),
        shopId: shop.id,
        ledgerType: acctForm.ledgerType,
        partyName: acctForm.partyName.trim() || acctForm.ledgerType.replace('_', ' '),
        amount: Number(acctForm.amount),
        method: acctForm.method,
        reference: acctForm.reference.trim() || `ACC-${todayISO()}`,
        note: acctForm.note.trim(),
        date: acctForm.date,
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'payments', rec);
      await refreshActiveShop();
      setAcctForm((p) => ({ ...p, partyName: '', amount: 0, reference: '', note: '' }));
      setNotice(`Saved ${rec.ledgerType.replace('_', ' ')} entry.`);
    } finally {
      setBusy(false);
    }
  };

  const expenseCategories = shop.customExpenseCategories?.length
    ? shop.customExpenseCategories
    : [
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
      ];

  const printableReportMap: Record<
    PrintableReportId,
    { title: string; subtitle: string; headers: string[]; rows: Array<Array<string | number>> }
  > = {
    sales: {
      title: 'Sales Report',
      subtitle: `${sales.filter((s) => inRange(s.date)).length} invoices`,
      headers: ['Invoice', 'Date', 'Customer', 'Method', 'Total', 'Paid', 'Due'],
      rows: sales
        .filter((s) => inRange(s.date))
        .map((s) => [
          s.invoiceNumber,
          formatBDDate(s.date, language),
          s.customerName,
          s.paymentMethod,
          formatBDT(s.totalAmount, language),
          formatBDT(s.paidAmount, language),
          formatBDT(s.currentDue, language),
        ]),
    },
    purchases: {
      title: 'Purchase & GRN Report',
      subtitle: `${purchases.filter((p) => inRange(p.date)).length} records`,
      headers: ['Reference', 'Type', 'Date', 'Supplier', 'Status', 'Total', 'Paid', 'Due'],
      rows: purchases
        .filter((p) => inRange(p.date))
        .map((p) => [
          p.referenceNo,
          p.type,
          formatBDDate(p.date, language),
          p.supplierName,
          p.status.replace(/_/g, ' '),
          formatBDT(p.totalAmount, language),
          formatBDT(p.paidAmount, language),
          formatBDT(p.dueAmount, language),
        ]),
    },
    inventory: {
      title: 'Inventory & Low Stock Report',
      subtitle: `${products.length} products`,
      headers: ['Code', 'Product Name', 'Category', 'Location', 'Stock', 'Min Limit', 'Unit', 'Low Stock'],
      rows: products.map((p) => [
        p.code,
        p.nameEn,
        p.category,
        p.warehouse,
        p.currentStock,
        p.minStock,
        p.baseUnit,
        p.currentStock <= p.minStock ? 'YES' : 'NO',
      ]),
    },
    customer_due: {
      title: 'Customer Due Report',
      subtitle: `${customers.filter((c) => c.currentDue > 0).length} due accounts`,
      headers: ['Code', 'Name', 'Mobile', 'Total Purchase', 'Current Due'],
      rows: customers.map((c) => [
        c.customerCode,
        c.name,
        c.mobile,
        formatBDT(c.totalPurchase, language),
        formatBDT(c.currentDue, language),
      ]),
    },
    supplier_due: {
      title: 'Supplier Due Report',
      subtitle: `${suppliers.filter((s) => s.currentDue > 0).length} payables`,
      headers: ['Company', 'Contact', 'Mobile', 'Total Purchase', 'Current Due'],
      rows: suppliers.map((s) => [
        s.company,
        s.name,
        s.mobile,
        formatBDT(s.totalPurchase, language),
        formatBDT(s.currentDue, language),
      ]),
    },
    expenses: {
      title: 'Expense & Employee Report',
      subtitle: `${expenses.filter((e) => inRange(e.date)).length} expenses · ${employees.length} staff`,
      headers: ['Date', 'Category', 'Method', 'Description', 'Amount'],
      rows: expenses
        .filter((e) => inRange(e.date))
        .map((e) => [
          formatBDDate(e.date, language),
          e.category,
          e.paymentMethod,
          e.description,
          formatBDT(e.amount, language),
        ]),
    },
  };

  const handlePrintReportCard = (reportId: PrintableReportId) => {
    setActivePrintReport(reportId);
    window.setTimeout(() => {
      triggerPrint({
        mode: 'landscape',
        onAfterPrint: () => setActivePrintReport(null),
      });
    }, 60);
  };

  const activeTabTitle =
    subTab === 'profit'
      ? 'Profit & Loss Statement'
      : subTab === 'expenses'
        ? 'Expense History Report'
        : subTab === 'accounts'
          ? 'Cashbook & Bankbook Summary'
          : 'Reports Summary';

  const dateRangeLabel =
    dateFrom || dateTo
      ? `Period: ${dateFrom || 'Start'} to ${dateTo || 'Today'}`
      : 'Period: All Dates';

  return (
    <div className="space-y-5">
      <div className="print-only border-b-2 border-slate-900 pb-3 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{shop.name}</h2>
            <p className="text-xs text-slate-600">
              {shop.address} {shop.mobile ? `· ${shop.mobile}` : ''}
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold text-slate-900">{activeTabTitle}</div>
            <div className="text-[11px] text-slate-600">{dateRangeLabel}</div>
            <div className="text-[10px] text-slate-500">Printed: {todayISO()}</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="erp-segmented">
          {canViewProfit && (
            <button
              type="button"
              onClick={() => setSubTab('profit')}
              className={`erp-segment-btn ${subTab === 'profit' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Profit & Loss
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`erp-segment-btn ${subTab === 'expenses' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            Expenses ({expenses.length})
          </button>
          {canManageAccounts && (
            <button
              type="button"
              onClick={() => setSubTab('accounts')}
              className={`erp-segment-btn ${subTab === 'accounts' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Cashbook & Bankbook
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`erp-segment-btn ${subTab === 'reports' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            Reports & Export
          </button>
        </div>

        {/* Date Range Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="erp-input w-auto py-1.5 px-2.5 text-xs"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="erp-input w-auto py-1.5 px-2.5 text-xs"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs font-medium text-emerald-700 hover:underline px-1"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerPrint({ mode: subTab === 'expenses' ? 'landscape' : 'portrait' })}
            className="erp-btn-dark py-1.5 px-3"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 no-print">
          {notice}
        </div>
      )}

      {/* PROFIT & LOSS */}
      {subTab === 'profit' && canViewProfit && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Total Sales</div>
              <div className="text-lg font-mono-num font-bold text-slate-900 mt-1">
                {formatBDT(pnl.totalSales, language)}
              </div>
            </div>
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Cost of Goods Sold (COGS)</div>
              <div className="text-lg font-mono-num font-bold text-slate-700 mt-1">
                {formatBDT(pnl.cogs, language)}
              </div>
            </div>
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Gross Profit</div>
              <div className="text-lg font-mono-num font-bold text-emerald-700 mt-1">
                {formatBDT(pnl.grossProfit, language)}
              </div>
            </div>
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Net Profit (After Expenses)</div>
              <div
                className={`text-lg font-mono-num font-bold mt-1 ${
                  pnl.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatBDT(pnl.netProfit, language)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="erp-card overflow-hidden">
              <div className="erp-card-header">
                <h3 className="text-sm font-semibold text-slate-900">Product-wise Profit Breakdown</h3>
              </div>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Product</th>
                      <th className="erp-th text-right">Revenue</th>
                      <th className="erp-th text-right">COGS</th>
                      <th className="erp-th text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pnl.productProfit.map((r) => (
                      <tr key={r.name} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-medium text-slate-800">{r.name}</td>
                        <td className="erp-td text-right font-mono-num text-slate-700">
                          {formatBDT(r.revenue, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num text-slate-500">
                          {formatBDT(r.cogs, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                          {formatBDT(r.profit, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="erp-card overflow-hidden">
              <div className="erp-card-header">
                <h3 className="text-sm font-semibold text-slate-900">Category-wise Profit Summary</h3>
              </div>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Category</th>
                      <th className="erp-th text-right">Sales Revenue</th>
                      <th className="erp-th text-right">Gross Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pnl.categoryProfit.map((c) => (
                      <tr key={c.category} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-medium text-slate-800">{c.category}</td>
                        <td className="erp-td text-right font-mono-num text-slate-700">
                          {formatBDT(c.revenue, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                          {formatBDT(c.profit, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXPENSES */}
      {subTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAddExpense}
            className="lg:col-span-4 erp-card p-5 space-y-3 no-print self-start"
          >
            <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
              Record Expense
            </h3>
            <input
              type="date"
              value={expForm.date}
              onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
              className="erp-input"
              required
            />
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="erp-select"
            >
              {expenseCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              step="any"
              placeholder="Amount (৳)"
              value={expForm.amount || ''}
              onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })}
              className="erp-input font-mono-num"
              required
            />
            <select
              value={expForm.paymentMethod}
              onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value as PaymentMethod })}
              className="erp-select"
            >
              <option value="Cash">Cash</option>
              <option value="bKash">bKash</option>
              <option value="Nagad">Nagad</option>
              <option value="Rocket">Rocket</option>
              <option value="Upay">Upay</option>
              <option value="Bank">Bank Transfer</option>
            </select>
            <textarea
              rows={2}
              placeholder="Expense description..."
              value={expForm.description}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
              className="erp-input"
              required
            />
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Receipt Attachment (optional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await compressImageFileToDataUrl(f, 400, 0.7);
                  setExpForm((p) => ({ ...p, attachmentName: f.name, attachmentDataUrl: url }));
                }}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="erp-btn-primary w-full py-2.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Expense</span>
            </button>
          </form>

          <div className="lg:col-span-8 erp-card overflow-hidden">
            <div className="erp-card-header">
              <h3 className="text-sm font-semibold text-slate-900">Expense History</h3>
              <span className="text-xs font-mono-num font-semibold text-slate-700">
                Total: {formatBDT(pnl.totalExpenses, language)}
              </span>
            </div>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Date</th>
                    <th className="erp-th">Category</th>
                    <th className="erp-th">Description</th>
                    <th className="erp-th">Method</th>
                    <th className="erp-th text-right">Amount</th>
                    <th className="erp-th text-right no-print">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses
                    .filter((e) => inRange(e.date))
                    .map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-mono-num text-slate-600">{formatBDDate(e.date, language)}</td>
                        <td className="erp-td font-semibold text-slate-900">{e.category}</td>
                        <td className="erp-td text-slate-600">{e.description}</td>
                        <td className="erp-td text-slate-700">{e.paymentMethod}</td>
                        <td className="erp-td text-right font-mono-num font-semibold text-rose-700">
                          {formatBDT(e.amount, language)}
                        </td>
                        <td className="erp-td text-right no-print">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteShopSubdoc(shop.id, 'expenses', e.id);
                              await refreshActiveShop();
                            }}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                            title="Delete Expense"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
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

      {/* CASHBOOK & BANKBOOK */}
      {subTab === 'accounts' && canManageAccounts && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Total Cash & Bank In</div>
              <div className="text-lg font-mono-num font-bold text-emerald-700 mt-1">
                {formatBDT(cashAndBankStats.totalIn, language)}
              </div>
            </div>
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Total Outflows & Expenses</div>
              <div className="text-lg font-mono-num font-bold text-rose-700 mt-1">
                {formatBDT(cashAndBankStats.totalOut, language)}
              </div>
            </div>
            <div className="erp-card p-4">
              <div className="text-xs font-medium text-slate-500">Closing Balance</div>
              <div className="text-lg font-mono-num font-bold text-slate-900 mt-1">
                {formatBDT(cashAndBankStats.closingBalance, language)}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleAddAccountEntry}
            className="erp-card p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end no-print"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Entry Type</label>
              <select
                value={acctForm.ledgerType}
                onChange={(e) =>
                  setAcctForm({ ...acctForm, ledgerType: e.target.value as PaymentRecord['ledgerType'] })
                }
                className="erp-select text-xs"
              >
                <option value="cash_in">Cash In</option>
                <option value="cash_out">Cash Out</option>
                <option value="bank_deposit">Bank Deposit</option>
                <option value="bank_withdrawal">Bank Withdrawal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
              <select
                value={acctForm.method}
                onChange={(e) => setAcctForm({ ...acctForm, method: e.target.value as PaymentMethod })}
                className="erp-select text-xs"
              >
                <option value="Cash">Cash</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
                <option value="Rocket">Rocket</option>
                <option value="Upay">Upay</option>
                <option value="Bank">Bank</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Party / Title</label>
              <input
                type="text"
                value={acctForm.partyName}
                onChange={(e) => setAcctForm({ ...acctForm, partyName: e.target.value })}
                placeholder="e.g. Owner Deposit"
                className="erp-input text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (৳)</label>
              <input
                type="number"
                min={1}
                step="any"
                value={acctForm.amount || ''}
                onChange={(e) => setAcctForm({ ...acctForm, amount: Number(e.target.value) })}
                className="erp-input text-xs font-mono-num"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
              <input
                type="text"
                value={acctForm.reference}
                onChange={(e) => setAcctForm({ ...acctForm, reference: e.target.value })}
                placeholder="TrxID / Slip"
                className="erp-input text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="erp-btn-primary h-[36px]"
            >
              Add Entry
            </button>
          </form>

          {/* Payment Channel Balances */}
          <div className="erp-card overflow-hidden">
            <div className="erp-card-header">
              <h3 className="text-sm font-semibold text-slate-900">
                Channel-wise Summary (Cash / bKash / Nagad / Rocket / Upay / Bank)
              </h3>
            </div>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Payment Method</th>
                    <th className="erp-th text-right">Inflow</th>
                    <th className="erp-th text-right">Outflow</th>
                    <th className="erp-th text-right">Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashAndBankStats.byMethod.map((m) => (
                    <tr key={m.method} className="hover:bg-slate-50/70 transition-colors">
                      <td className="erp-td font-semibold text-slate-900">{m.method}</td>
                      <td className="erp-td text-right font-mono-num text-emerald-700">
                        {formatBDT(m.inAmt, language)}
                      </td>
                      <td className="erp-td text-right font-mono-num text-rose-700">
                        {formatBDT(m.outAmt, language)}
                      </td>
                      <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                        {formatBDT(m.inAmt - m.outAmt, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* COMPREHENSIVE EXPORT & REPORTS HUB */}
      {subTab === 'reports' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              id: 'sales' as PrintableReportId,
              title: 'Sales Report',
              count: `${sales.length} invoices`,
              onExport: () =>
                exportRowsToExcel(
                  sales.map((s) => ({
                    Invoice: s.invoiceNumber,
                    Date: s.date,
                    Customer: s.customerName,
                    Total: s.totalAmount,
                    Paid: s.paidAmount,
                    Due: s.currentDue,
                    Method: s.paymentMethod,
                  })),
                  'SalesReport',
                  `${shop.shopCode}-sales-report`
                ),
            },
            {
              id: 'purchases' as PrintableReportId,
              title: 'Purchase & GRN Report',
              count: `${purchases.length} records`,
              onExport: () =>
                exportRowsToExcel(
                  purchases.map((p) => ({
                    Reference: p.referenceNo,
                    Type: p.type,
                    Date: p.date,
                    Supplier: p.supplierName,
                    Total: p.totalAmount,
                    Paid: p.paidAmount,
                    Due: p.dueAmount,
                  })),
                  'Purchases',
                  `${shop.shopCode}-purchase-report`
                ),
            },
            {
              id: 'inventory' as PrintableReportId,
              title: 'Inventory & Low Stock Report',
              count: `${products.length} products`,
              onExport: () =>
                exportRowsToExcel(
                  products.map((p) => ({
                    Code: p.code,
                    Name: p.nameEn,
                    Category: p.category,
                    Stock: p.currentStock,
                    MinLimit: p.minStock,
                    Unit: p.baseUnit,
                    Warehouse: p.warehouse,
                    LowStock: p.currentStock <= p.minStock ? 'YES' : 'NO',
                  })),
                  'Inventory',
                  `${shop.shopCode}-inventory-report`
                ),
            },
            {
              id: 'customer_due' as PrintableReportId,
              title: 'Customer Due Report',
              count: `${customers.filter((c) => c.currentDue > 0).length} due accounts`,
              onExport: () =>
                exportRowsToExcel(
                  customers.map((c) => ({
                    Code: c.customerCode,
                    Name: c.name,
                    Mobile: c.mobile,
                    TotalPurchase: c.totalPurchase,
                    CurrentDue: c.currentDue,
                  })),
                  'CustomerDue',
                  `${shop.shopCode}-customer-due-report`
                ),
            },
            {
              id: 'supplier_due' as PrintableReportId,
              title: 'Supplier Due Report',
              count: `${suppliers.filter((s) => s.currentDue > 0).length} payables`,
              onExport: () =>
                exportRowsToExcel(
                  suppliers.map((s) => ({
                    Company: s.company,
                    Contact: s.name,
                    Mobile: s.mobile,
                    TotalPurchase: s.totalPurchase,
                    CurrentDue: s.currentDue,
                  })),
                  'SupplierDue',
                  `${shop.shopCode}-supplier-due-report`
                ),
            },
            {
              id: 'expenses' as PrintableReportId,
              title: 'Expense & Employee Report',
              count: `${expenses.length} expenses · ${employees.length} staff`,
              onExport: () =>
                exportRowsToExcel(
                  expenses.map((e) => ({
                    Date: e.date,
                    Category: e.category,
                    Amount: e.amount,
                    Method: e.paymentMethod,
                    Description: e.description,
                  })),
                  'Expenses',
                  `${shop.shopCode}-expense-report`
                ),
            },
          ].map((rep) => (
            <div key={rep.title} className="erp-card p-5 flex flex-col justify-between gap-4 break-inside-avoid">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{rep.title}</h3>
                <p className="text-xs text-slate-500 mt-1 font-mono-num">{rep.count}</p>
              </div>
              <div className="flex gap-2 no-print">
                <button
                  type="button"
                  onClick={rep.onExport}
                  className="erp-btn-primary flex-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReportCard(rep.id)}
                  className="erp-btn-secondary"
                >
                  Print / PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activePrintReport && (() => {
        const rep = printableReportMap[activePrintReport];
        return (
          <PrintPortal>
            <div
              data-print-overlay="true"
              className="fixed inset-0 z-50 bg-white overflow-y-auto p-6 print:static print:p-0 print:overflow-visible"
            >
              <div data-print-card="true" data-print-sheet="finance-report" className="max-w-[1200px] mx-auto space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 no-print">
                  <div className="text-sm font-semibold text-slate-800">
                    Print Preview — {rep.title}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        triggerPrint({
                          mode: 'landscape',
                          onAfterPrint: () => setActivePrintReport(null),
                        })
                      }
                      className="erp-btn-dark py-1.5 px-3"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print / PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePrintReport(null)}
                      className="erp-btn-secondary py-1.5 px-3"
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{shop.name}</h2>
                    <p className="text-xs text-slate-600">
                      {shop.address} {shop.mobile ? `· ${shop.mobile}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900">{rep.title}</div>
                    <div className="text-[11px] text-slate-600">{dateRangeLabel}</div>
                    <div className="text-[10px] text-slate-500">
                      {rep.subtitle} · Printed: {todayISO()}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full text-xs border-collapse border border-slate-300">
                    <thead className="bg-slate-100 text-slate-900">
                      <tr>
                        <th className="border border-slate-300 px-2.5 py-2 text-center font-semibold w-10">#</th>
                        {rep.headers.map((h) => (
                          <th key={h} className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rep.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={rep.headers.length + 1}
                            className="border border-slate-300 px-4 py-6 text-center text-slate-500"
                          >
                            No records found for the selected period.
                          </td>
                        </tr>
                      ) : (
                        rep.rows.map((row, rIdx) => (
                          <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono-num text-slate-600">
                              {rIdx + 1}
                            </td>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="border border-slate-300 px-2.5 py-1.5 text-slate-800">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </PrintPortal>
        );
      })()}
    </div>
  );
};
