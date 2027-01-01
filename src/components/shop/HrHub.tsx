import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BadgeDollarSign,
  BarChart3,
  Briefcase,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  PlaneTakeoff,
  Printer,
  Receipt,
  ShieldAlert,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { exportRowsToExcel } from '../../lib/exportUtils';
import { deleteShopSubdoc, makeId, upsertShopSubdoc } from '../../lib/firestoreService';
import {
  ATTENDANCE_STATUS_OPTIONS,
  computeMonthlySalarySheet,
  computeTimesheetSummary,
  recordMatchesMonth,
} from '../../lib/hrCalculations';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { triggerPrint } from '../../lib/printUtils';
import { useBackLayer } from '../../lib/usePortalHistory';
import { HrRecord, PaymentMethod, PaymentRecord } from '../../types';
import { PrintPortal } from '../PrintPortal';
import { HrAndSettings } from './HrAndSettings';

type HrFilter = 'all' | 'attendance' | 'employees' | 'analytics' | 'payroll';

type HrSubView =
  | { kind: 'hub' }
  | { kind: 'core_hr'; title: string }
  | {
      kind: 'attendance_report';
      mode: 'holidays' | 'leave_balance' | 'absences' | 'timesheet' | 'vacations' | 'violations';
      title: string;
    }
  | { kind: 'employee_report'; mode: 'status' | 'positions' | 'sponsors' | 'comprehensive'; title: string }
  | { kind: 'analytics'; mode: 'workforce_cost' | 'liabilities' | 'monthly_payroll' | 'rewards_penalties'; title: string }
  | {
      kind: 'payroll_view';
      mode: 'salary_sheet' | 'components' | 'eos' | 'deductions' | 'bonuses' | 'slips' | 'history';
      title: string;
    };

interface HrTile {
  id: string;
  labelEn: string;
  labelBn: string;
  icon: React.ReactNode;
  iconBg: string;
  badge?: string | number;
  onClick: () => void;
}

const DEFAULT_PUBLIC_HOLIDAYS = [
  { date: '2026-02-21', name: 'International Mother Language Day', type: 'National' },
  { date: '2026-03-26', name: 'Independence Day', type: 'National' },
  { date: '2026-04-14', name: 'Pohela Boishakh', type: 'Cultural' },
  { date: '2026-05-01', name: 'May Day', type: 'National' },
  { date: '2026-12-16', name: 'Victory Day', type: 'National' },
];

export const HrHub: React.FC = () => {
  const { activeShopData, language, refreshActiveShop } = useApp();
  const [filter, setFilter] = useState<HrFilter>('all');
  const [view, setView] = useState<HrSubView>({ kind: 'hub' });
  useBackLayer(view.kind !== 'hub', () => setView({ kind: 'hub' }));

  const currentMonth = todayISO().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [deductAbsences, setDeductAbsences] = useState<boolean>(true);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [hrNotice, setHrNotice] = useState<string>('');
  const [busyId, setBusyId] = useState<string>('');
  const [printMode, setPrintMode] = useState<'none' | 'timesheet' | 'salary_sheet'>('none');

  // Quick Attendance Entry (inside Timesheet view)
  const [quickAtt, setQuickAtt] = useState({
    employeeId: '',
    date: todayISO(),
    status: 'Present',
    hours: 8,
    note: '',
  });

  const employees = activeShopData?.employees || [];
  const hrRecords = activeShopData?.hrRecords || [];
  const attendance = hrRecords.filter((r) => r.recordType === 'attendance');
  const leaveRecords = hrRecords.filter((r) => r.recordType === 'leave');
  const salaries = hrRecords.filter((r) => r.recordType === 'salary');

  const stats = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.status === 'active');
    const totalMonthlySalary = activeEmployees.reduce((a, e) => a + (e.basicSalary || 0), 0);
    const totalPaidPayroll = salaries.reduce((a, s) => a + (s.amount || 0), 0);
    const absentRecords = attendance.filter((a) => a.status.toLowerCase() === 'absent');
    const byDepartment: Record<string, { count: number; salary: number }> = {};
    for (const e of activeEmployees) {
      const dept = e.department || 'General';
      if (!byDepartment[dept]) byDepartment[dept] = { count: 0, salary: 0 };
      byDepartment[dept].count += 1;
      byDepartment[dept].salary += e.basicSalary || 0;
    }
    return {
      activeCount: activeEmployees.length,
      totalMonthlySalary,
      totalPaidPayroll,
      absentRecords,
      leaveRecords,
      byDepartment,
    };
  }, [employees, attendance, leaveRecords, salaries]);

  const filteredTimesheetRecords = useMemo(() => {
    return hrRecords
      .filter((r) => r.recordType === 'attendance' || r.recordType === 'leave' || r.recordType === 'overtime')
      .filter((r) => recordMatchesMonth(r, selectedMonth))
      .filter((r) => employeeFilter === 'all' || r.employeeId === employeeFilter)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [hrRecords, selectedMonth, employeeFilter]);

  const timesheetSummary = useMemo(
    () => computeTimesheetSummary(filteredTimesheetRecords),
    [filteredTimesheetRecords]
  );

  const salarySheet = useMemo(
    () =>
      computeMonthlySalarySheet(employees, hrRecords, selectedMonth, {
        deductAbsences,
      }),
    [employees, hrRecords, selectedMonth, deductAbsences]
  );

  if (!activeShopData) return null;
  const { shop } = activeShopData;

  const handleQuickAttendanceSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === quickAtt.employeeId);
    if (!emp) return;
    setBusyId('quick_att');
    setHrNotice('');
    try {
      const isLeave = quickAtt.status.toLowerCase().includes('leave');
      const rec: HrRecord = {
        id: makeId('hr'),
        shopId: shop.id,
        recordType: isLeave ? 'leave' : 'attendance',
        employeeId: emp.id,
        employeeName: emp.name,
        date: quickAtt.date,
        month: quickAtt.date.slice(0, 7),
        status: quickAtt.status,
        hours: isLeave || quickAtt.status === 'Absent' ? 0 : Math.max(0, Number(quickAtt.hours) || 0),
        amount: 0,
        note: quickAtt.note.trim(),
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'hrRecords', rec);
      await refreshActiveShop();
      setQuickAtt((prev) => ({ ...prev, note: '' }));
      setHrNotice(`Logged ${rec.status} for ${emp.name} on ${formatBDDate(rec.date, language)}.`);
    } finally {
      setBusyId('');
    }
  };

  const handlePayEmployeeSalary = async (employeeId: string, employeeName: string, amount: number) => {
    if (amount <= 0) return;
    setBusyId(employeeId);
    setHrNotice('');
    try {
      const payDate = `${selectedMonth}-${todayISO().slice(8, 10)}`;
      const safeDate = selectedMonth === currentMonth ? todayISO() : payDate;
      const hrRec: HrRecord = {
        id: makeId('hr'),
        shopId: shop.id,
        recordType: 'salary',
        employeeId,
        employeeName,
        date: safeDate,
        month: selectedMonth,
        status: 'Paid',
        hours: 0,
        amount: Math.round(amount),
        paymentMethod: payMethod,
        note: `Monthly salary sheet (${selectedMonth})`,
        createdAt: new Date().toISOString(),
      };
      const payRec: PaymentRecord = {
        id: makeId('pay'),
        shopId: shop.id,
        ledgerType: 'salary_payment',
        partyId: employeeId,
        partyName: employeeName,
        amount: Math.round(amount),
        method: payMethod,
        reference: `SAL-${selectedMonth}`,
        note: `Salary sheet payment for ${selectedMonth}`,
        date: safeDate,
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'hrRecords', hrRec);
      await upsertShopSubdoc(shop.id, 'payments', payRec);
      await refreshActiveShop();
      setHrNotice(`Paid ${formatBDT(amount, language)} salary to ${employeeName} (${selectedMonth}).`);
    } finally {
      setBusyId('');
    }
  };

  const handlePrintTimesheet = () => {
    setPrintMode('timesheet');
    setTimeout(() => {
      triggerPrint({ mode: 'landscape', onAfterPrint: () => setPrintMode('none') });
    }, 60);
  };

  const handlePrintSalarySheet = () => {
    setPrintMode('salary_sheet');
    setTimeout(() => {
      triggerPrint({ mode: 'landscape', onAfterPrint: () => setPrintMode('none') });
    }, 60);
  };

  const handleExportTimesheet = () => {
    exportRowsToExcel(
      filteredTimesheetRecords.map((r) => ({
        Date: r.date,
        Month: r.month || r.date.slice(0, 7),
        Employee: r.employeeName,
        Type: r.recordType,
        Status: r.status,
        Hours: r.hours || 0,
        Amount: r.amount || 0,
        Note: r.note || '',
      })),
      'Timesheet',
      `${shop.shopCode}-timesheet-${selectedMonth}`
    );
  };

  const handleExportSalarySheet = () => {
    exportRowsToExcel(
      salarySheet.rows.map((r) => ({
        Code: r.employee.employeeCode,
        Employee: r.employee.name,
        Designation: r.employee.designation,
        Department: r.employee.department,
        Month: r.month,
        BasicSalary: r.basicSalary,
        PresentDays: r.presentDays,
        AbsentDays: r.absentDays,
        LateDays: r.lateDays,
        HalfDays: r.halfDays,
        LeaveDays: r.leaveDays,
        OvertimeHours: r.overtimeHours,
        OvertimePay: r.overtimePay,
        AdvancePaid: r.advancePaid,
        AbsentDeduction: r.absentDeduction,
        NetPayable: r.netPayable,
        SalaryPaid: r.salaryPaid,
        BalanceDue: r.balanceDue,
        Status: r.status.toUpperCase(),
      })),
      'Salary Sheet',
      `${shop.shopCode}-salary-sheet-${selectedMonth}`
    );
  };

  const attendanceTiles: HrTile[] = [
    {
      id: 'timesheet',
      labelEn: 'Timesheet & Daily Attendance',
      labelBn: 'টাইমশিট ও দৈনিক হাজিরা',
      icon: <Clock className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      badge: attendance.length || undefined,
      onClick: () => setView({ kind: 'attendance_report', mode: 'timesheet', title: 'Monthly Timesheet & Attendance' }),
    },
    {
      id: 'public_holidays',
      labelEn: 'Public Holidays',
      labelBn: 'সরকারি ছুটি',
      icon: <CalendarDays className="w-4 h-4 text-blue-600" />,
      iconBg: 'bg-blue-50',
      badge: DEFAULT_PUBLIC_HOLIDAYS.length,
      onClick: () => setView({ kind: 'attendance_report', mode: 'holidays', title: 'Public Holidays' }),
    },
    {
      id: 'annual_leave_balance',
      labelEn: 'Annual Leave Balance',
      labelBn: 'বার্ষিক ছুটির ব্যালেন্স',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      onClick: () => setView({ kind: 'attendance_report', mode: 'leave_balance', title: 'Annual Leave Balance' }),
    },
    {
      id: 'absence_records',
      labelEn: 'Absence Records',
      labelBn: 'অনুপস্থিতি রেকর্ড',
      icon: <CalendarOff className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-rose-50',
      badge: stats.absentRecords.length || undefined,
      onClick: () => setView({ kind: 'attendance_report', mode: 'absences', title: 'Absence Records' }),
    },
    {
      id: 'vacations',
      labelEn: 'Vacations & Leave',
      labelBn: 'ছুটি / ভ্যাকেশন',
      icon: <PlaneTakeoff className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
      badge: stats.leaveRecords.length || undefined,
      onClick: () => setView({ kind: 'attendance_report', mode: 'vacations', title: 'Vacations & Leave Requests' }),
    },
    {
      id: 'violation_categories',
      labelEn: 'Violation Categories',
      labelBn: 'নিয়ম ভঙ্গের ধরন',
      icon: <ShieldAlert className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      onClick: () => setView({ kind: 'attendance_report', mode: 'violations', title: 'Violation Categories' }),
    },
  ];

  const employeeTiles: HrTile[] = [
    {
      id: 'employees',
      labelEn: 'Employees',
      labelBn: 'কর্মী তালিকা',
      icon: <Users className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      badge: employees.length || undefined,
      onClick: () => setView({ kind: 'core_hr', title: 'Employees Management' }),
    },
    {
      id: 'employee_status',
      labelEn: 'Employee Status',
      labelBn: 'কর্মীর অবস্থান / স্ট্যাটাস',
      icon: <UserCheck className="w-4 h-4 text-teal-600" />,
      iconBg: 'bg-teal-50',
      onClick: () => setView({ kind: 'employee_report', mode: 'status', title: 'Employee Status Overview' }),
    },
    {
      id: 'job_positions',
      labelEn: 'Job Positions',
      labelBn: 'পদবী ও বিভাগ',
      icon: <Briefcase className="w-4 h-4 text-slate-700" />,
      iconBg: 'bg-slate-100',
      onClick: () => setView({ kind: 'employee_report', mode: 'positions', title: 'Job Positions & Departments' }),
    },
    {
      id: 'sponsors',
      labelEn: 'Sponsors',
      labelBn: 'স্পনসর ও রেফারেন্স',
      icon: <Landmark className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      onClick: () => setView({ kind: 'employee_report', mode: 'sponsors', title: 'Sponsors & Guarantors' }),
    },
    {
      id: 'employee_comprehensive',
      labelEn: 'Employee Comprehensive Report',
      labelBn: 'বিস্তারিত কর্মী রিপোর্ট',
      icon: <FileSpreadsheet className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
      onClick: () => setView({ kind: 'employee_report', mode: 'comprehensive', title: 'Employee Comprehensive Report' }),
    },
  ];

  const analyticsTiles: HrTile[] = [
    {
      id: 'workforce_cost',
      labelEn: 'Workforce Cost',
      labelBn: 'কর্মী ব্যয় বিশ্লেষণ',
      icon: <TrendingUp className="w-4 h-4 text-purple-600" />,
      iconBg: 'bg-purple-50',
      onClick: () => setView({ kind: 'analytics', mode: 'workforce_cost', title: 'Workforce Cost' }),
    },
    {
      id: 'financial_liabilities',
      labelEn: 'Financial Liabilities',
      labelBn: 'আর্থিক দায় (বেতন বাকি)',
      icon: <Coins className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      badge: salarySheet.totals.dueCount + salarySheet.totals.partialCount || undefined,
      onClick: () => setView({ kind: 'payroll_view', mode: 'salary_sheet', title: 'Monthly Salary Sheet & Liabilities' }),
    },
    {
      id: 'monthly_payroll',
      labelEn: 'Monthly Payroll Summary',
      labelBn: 'মাসিক পেরোল সারাংশ',
      icon: <BarChart3 className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'salary_sheet', title: 'Monthly Salary Sheet' }),
    },
    {
      id: 'rewards_penalties',
      labelEn: 'Rewards & Penalties',
      labelBn: 'বোনাস ও জরিমানা',
      icon: <Award className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      onClick: () => setView({ kind: 'analytics', mode: 'rewards_penalties', title: 'Rewards & Penalties' }),
    },
  ];

  const payrollTiles: HrTile[] = [
    {
      id: 'salary_sheet',
      labelEn: 'Monthly Salary Sheet',
      labelBn: 'মাসিক স্যালারি শিট',
      icon: <FileSpreadsheet className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      badge: employees.filter((e) => e.status !== 'inactive').length || undefined,
      onClick: () => setView({ kind: 'payroll_view', mode: 'salary_sheet', title: 'Monthly Salary Sheet' }),
    },
    {
      id: 'payroll_main',
      labelEn: 'Payroll Entry & Employees',
      labelBn: 'পেরোল এন্ট্রি ও কর্মী',
      icon: <Wallet className="w-4 h-4 text-teal-700" />,
      iconBg: 'bg-teal-50',
      onClick: () => setView({ kind: 'core_hr', title: 'Payroll & Salary Processing' }),
    },
    {
      id: 'salary_components',
      labelEn: 'Salary Components',
      labelBn: 'বেতনের অংশসমূহ',
      icon: <BadgeDollarSign className="w-4 h-4 text-teal-600" />,
      iconBg: 'bg-teal-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'components', title: 'Salary Components' }),
    },
    {
      id: 'end_of_service',
      labelEn: 'End of Service Settlements',
      labelBn: 'চাকরি সমাপ্তি সেটেলমেন্ট',
      icon: <FileText className="w-4 h-4 text-slate-700" />,
      iconBg: 'bg-slate-100',
      onClick: () => setView({ kind: 'payroll_view', mode: 'eos', title: 'End of Service Settlements' }),
    },
    {
      id: 'deductions',
      labelEn: 'Deductions & Advances',
      labelBn: 'কর্তন ও অগ্রিম',
      icon: <ShieldAlert className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-rose-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'deductions', title: 'Deductions & Advances' }),
    },
    {
      id: 'bonuses',
      labelEn: 'Overtime & Allowances',
      labelBn: 'ওভারটাইম ও ভাতা',
      icon: <Award className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'bonuses', title: 'Overtime & Allowances' }),
    },
    {
      id: 'salary_slips',
      labelEn: 'Salary Slips',
      labelBn: 'স্যালারি স্লিপ',
      icon: <Receipt className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      badge: salaries.length || undefined,
      onClick: () => setView({ kind: 'payroll_view', mode: 'slips', title: 'Salary Slips' }),
    },
    {
      id: 'payment_history',
      labelEn: 'Payment History',
      labelBn: 'বেতন প্রদানের ইতিহাস',
      icon: <FileSpreadsheet className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'history', title: 'Payroll Payment History' }),
    },
  ];

  const totalModules =
    attendanceTiles.length + employeeTiles.length + analyticsTiles.length + payrollTiles.length;

  const BackBar: React.FC<{ title: string }> = ({ title }) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => setView({ kind: 'hub' })}
        className="erp-btn-secondary"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{language === 'bn' ? 'এইচআর ম্যানেজমেন্টে ফিরুন' : 'Back to Human Resources'}</span>
      </button>
      <div className="text-sm font-display font-bold text-slate-900">{title}</div>
    </div>
  );

  if (view.kind === 'core_hr') {
    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <HrAndSettings initialSubTab="hr" />
      </div>
    );
  }

  if (view.kind === 'attendance_report') {
    if (view.mode === 'timesheet') {
      return (
        <div className="space-y-4">
          <BackBar title={view.title} />

          {hrNotice && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
              {hrNotice}
            </div>
          )}

          {/* Filter & Action Toolbar */}
          <div className="erp-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Month</label>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="erp-input py-1.5 font-mono-num text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Employee</label>
                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  className="erp-select py-1.5 text-xs min-w-[180px]"
                >
                  <option value="all">All Employees ({employees.length})</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleExportTimesheet} className="erp-btn-secondary py-1.5 text-xs">
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>
              <button type="button" onClick={handlePrintTimesheet} className="erp-btn-primary py-1.5 text-xs">
                <Printer className="w-3.5 h-3.5" />
                <span>Print Timesheet</span>
              </button>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Present Days</div>
              <div className="text-xl font-display font-bold font-mono-num text-emerald-700 mt-0.5">
                {timesheetSummary.presentDays}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Absent Days</div>
              <div className="text-xl font-display font-bold font-mono-num text-rose-600 mt-0.5">
                {timesheetSummary.absentDays}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Late / Half Day</div>
              <div className="text-xl font-display font-bold font-mono-num text-amber-700 mt-0.5">
                {timesheetSummary.lateDays} / {timesheetSummary.halfDays}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Leave Days</div>
              <div className="text-xl font-display font-bold font-mono-num text-sky-700 mt-0.5">
                {timesheetSummary.leaveDays}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Work / OT Hours</div>
              <div className="text-xl font-display font-bold font-mono-num text-indigo-700 mt-0.5">
                {timesheetSummary.totalHours}h <span className="text-xs font-medium text-slate-500">+{timesheetSummary.overtimeHours}h OT</span>
              </div>
            </div>
          </div>

          {/* Quick Attendance Mark Bar */}
          <form
            onSubmit={handleQuickAttendanceSave}
            className="erp-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Employee</label>
              <select
                value={quickAtt.employeeId}
                onChange={(e) => setQuickAtt({ ...quickAtt, employeeId: e.target.value })}
                className="erp-select py-1.5 text-xs"
                required
              >
                <option value="">Select employee...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Date</label>
              <input
                type="date"
                value={quickAtt.date}
                onChange={(e) => setQuickAtt({ ...quickAtt, date: e.target.value })}
                className="erp-input py-1.5 text-xs font-mono-num"
                required
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Status</label>
              <select
                value={quickAtt.status}
                onChange={(e) => setQuickAtt({ ...quickAtt, status: e.target.value })}
                className="erp-select py-1.5 text-xs"
              >
                {ATTENDANCE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Hours</label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={quickAtt.hours}
                onChange={(e) => setQuickAtt({ ...quickAtt, hours: Number(e.target.value) || 0 })}
                className="erp-input py-1.5 text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">Note</label>
              <input
                type="text"
                placeholder="Optional note..."
                value={quickAtt.note}
                onChange={(e) => setQuickAtt({ ...quickAtt, note: e.target.value })}
                className="erp-input py-1.5 text-xs"
              />
            </div>
            <button type="submit" disabled={busyId === 'quick_att'} className="erp-btn-primary py-2 text-xs">
              {busyId === 'quick_att' ? 'Saving...' : 'Mark Attendance'}
            </button>
          </form>

          {/* Timesheet Table */}
          <div className="erp-card overflow-hidden">
            <div className="erp-card-header">
              <span className="text-xs font-semibold text-slate-900">
                Timesheet Records — {selectedMonth} ({filteredTimesheetRecords.length} entries)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Date</th>
                    <th className="erp-th">Employee</th>
                    <th className="erp-th">Type</th>
                    <th className="erp-th">Status</th>
                    <th className="erp-th text-right">Hours</th>
                    <th className="erp-th">Note</th>
                    <th className="erp-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTimesheetRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No timesheet entries found for {selectedMonth}. Use the form above to mark attendance.
                      </td>
                    </tr>
                  ) : (
                    filteredTimesheetRecords.map((a) => {
                      const stLower = a.status.toLowerCase();
                      const badgeCls =
                        stLower === 'absent'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : stLower === 'late' || stLower.includes('half')
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : stLower.includes('leave')
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : a.recordType === 'overtime'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="erp-td font-mono-num">{formatBDDate(a.date, language)}</td>
                          <td className="erp-td font-medium text-slate-900">{a.employeeName}</td>
                          <td className="erp-td capitalize text-slate-600">{a.recordType}</td>
                          <td className="erp-td">
                            <span className={`inline-flex px-2 py-0.5 text-[11px] font-semibold rounded-full border ${badgeCls}`}>
                              {a.status}
                            </span>
                          </td>
                          <td className="erp-td text-right font-mono-num font-medium">
                            {a.hours || 0}h
                          </td>
                          <td className="erp-td text-slate-500">{a.note || '—'}</td>
                          <td className="erp-td text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteShopSubdoc(shop.id, 'hrRecords', a.id);
                                await refreshActiveShop();
                              }}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                              title="Delete entry"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {printMode === 'timesheet' && (
            <PrintPortal>
              <div className="p-6 text-slate-900 space-y-4">
                <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                  <div>
                    <h1 className="text-xl font-bold">{shop.name}</h1>
                    <p className="text-xs text-slate-600">Monthly Timesheet &amp; Attendance Report — {selectedMonth}</p>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    <div>Present: {timesheetSummary.presentDays} | Absent: {timesheetSummary.absentDays}</div>
                    <div>Work Hours: {timesheetSummary.totalHours}h | OT: {timesheetSummary.overtimeHours}h</div>
                  </div>
                </div>
                <table className="w-full text-left text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-2">Date</th>
                      <th className="border border-slate-300 p-2">Employee</th>
                      <th className="border border-slate-300 p-2">Type</th>
                      <th className="border border-slate-300 p-2">Status</th>
                      <th className="border border-slate-300 p-2 text-right">Hours</th>
                      <th className="border border-slate-300 p-2">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTimesheetRecords.map((a) => (
                      <tr key={a.id}>
                        <td className="border border-slate-300 p-1.5 font-mono">{a.date}</td>
                        <td className="border border-slate-300 p-1.5">{a.employeeName}</td>
                        <td className="border border-slate-300 p-1.5 capitalize">{a.recordType}</td>
                        <td className="border border-slate-300 p-1.5">{a.status}</td>
                        <td className="border border-slate-300 p-1.5 text-right">{a.hours || 0}</td>
                        <td className="border border-slate-300 p-1.5">{a.note || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PrintPortal>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        {view.mode === 'holidays' && (
          <div className="erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Date</th>
                    <th className="erp-th">Holiday Name</th>
                    <th className="erp-th">Category</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DEFAULT_PUBLIC_HOLIDAYS.map((h) => (
                    <tr key={h.date}>
                      <td className="erp-td font-mono">{formatBDDate(h.date, language)}</td>
                      <td className="erp-td font-medium text-slate-900">{h.name}</td>
                      <td className="erp-td">{h.type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {view.mode === 'leave_balance' && (
          <div className="erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Employee</th>
                    <th className="erp-th">Department</th>
                    <th className="erp-th text-right">Annual Quota</th>
                    <th className="erp-th text-right">Leave Used</th>
                    <th className="erp-th text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((e) => {
                    const used = leaveRecords.filter((a) => a.employeeId === e.id).length;
                    const quota = 14;
                    return (
                      <tr key={e.id}>
                        <td className="erp-td font-medium text-slate-900">{e.name}</td>
                        <td className="erp-td text-slate-600">{e.department}</td>
                        <td className="erp-td text-right font-mono-num">{quota} days</td>
                        <td className="erp-td text-right font-mono-num text-amber-700">{used} days</td>
                        <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                          {Math.max(0, quota - used)} days
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(view.mode === 'absences' || view.mode === 'vacations') && (
          <div className="erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Date</th>
                    <th className="erp-th">Employee</th>
                    <th className="erp-th">Status</th>
                    <th className="erp-th">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(view.mode === 'absences' ? stats.absentRecords : stats.leaveRecords).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-slate-500">
                        No records found yet.
                      </td>
                    </tr>
                  ) : (
                    (view.mode === 'absences' ? stats.absentRecords : stats.leaveRecords).map((a) => (
                      <tr key={a.id}>
                        <td className="erp-td font-mono">{formatBDDate(a.date, language)}</td>
                        <td className="erp-td font-medium text-slate-900">{a.employeeName}</td>
                        <td className="erp-td capitalize font-semibold">{a.status}</td>
                        <td className="erp-td text-slate-500">{a.note || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {view.mode === 'violations' && (
          <div className="erp-card p-5 space-y-2.5 text-xs">
            {[
              { name: 'Late Arrival', desc: 'Arriving after scheduled shift start time' },
              { name: 'Unexcused Absence', desc: 'Missing shift without approved leave' },
              { name: 'Uniform / Hygiene Policy', desc: 'Safety or dress code non-compliance' },
              { name: 'Early Departure', desc: 'Leaving work before shift completion' },
            ].map((v) => (
              <div
                key={v.name}
                className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between"
              >
                <span className="font-semibold text-slate-900">{v.name}</span>
                <span className="text-slate-600">{v.desc}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view.kind === 'employee_report') {
    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Code</th>
                  <th className="erp-th">Name</th>
                  <th className="erp-th">Designation</th>
                  <th className="erp-th">Department</th>
                  <th className="erp-th">Mobile</th>
                  <th className="erp-th text-right">Basic Salary</th>
                  <th className="erp-th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      No employees registered yet.
                    </td>
                  </tr>
                ) : (
                  employees.map((e) => (
                    <tr key={e.id}>
                      <td className="erp-td font-mono text-slate-600">{e.employeeCode}</td>
                      <td className="erp-td font-medium text-slate-900">{e.name}</td>
                      <td className="erp-td">{e.designation}</td>
                      <td className="erp-td">{e.department}</td>
                      <td className="erp-td font-mono">{e.mobile}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">
                        {formatBDT(e.basicSalary, language)}
                      </td>
                      <td className="erp-td">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${
                            e.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {e.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'analytics') {
    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Active Employees</div>
            <div className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">
              {stats.activeCount}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Monthly Basic Payroll</div>
            <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">
              {formatBDT(stats.totalMonthlySalary, language)}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Total Disbursed Payroll</div>
            <div className="text-2xl font-display font-bold font-mono-num text-indigo-700 mt-1">
              {formatBDT(stats.totalPaidPayroll, language)}
            </div>
          </div>
        </div>
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">Cost Breakdown by Department</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Department</th>
                  <th className="erp-th text-right">Headcount</th>
                  <th className="erp-th text-right">Monthly Salary Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Object.entries(stats.byDepartment).map(([dept, info]) => (
                  <tr key={dept}>
                    <td className="erp-td font-medium text-slate-900">{dept}</td>
                    <td className="erp-td text-right font-mono-num">{info.count}</td>
                    <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                      {formatBDT(info.salary, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (view.kind === 'payroll_view') {
    if (view.mode === 'salary_sheet') {
      return (
        <div className="space-y-4">
          <BackBar title={view.title} />

          {hrNotice && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
              {hrNotice}
            </div>
          )}

          {/* Controls */}
          <div className="erp-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">
                  Salary Month
                </label>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="erp-input py-1.5 font-mono-num text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 uppercase mb-0.5">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="erp-select py-1.5 text-xs"
                >
                  <option value="Cash">Cash</option>
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Bank">Bank</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 pt-4 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deductAbsences}
                  onChange={(e) => setDeductAbsences(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Deduct absent / half days</span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleExportSalarySheet} className="erp-btn-secondary py-1.5 text-xs">
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>
              <button type="button" onClick={handlePrintSalarySheet} className="erp-btn-primary py-1.5 text-xs">
                <Printer className="w-3.5 h-3.5" />
                <span>Print Salary Sheet</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Total Basic</div>
              <div className="text-lg font-display font-bold font-mono-num text-slate-900 mt-0.5">
                {formatBDT(salarySheet.totals.basicSalary, language)}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Overtime Pay</div>
              <div className="text-lg font-display font-bold font-mono-num text-indigo-700 mt-0.5">
                +{formatBDT(salarySheet.totals.overtimePay, language)}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Advances &amp; Deductions</div>
              <div className="text-lg font-display font-bold font-mono-num text-rose-600 mt-0.5">
                -{formatBDT(salarySheet.totals.advancePaid + salarySheet.totals.absentDeduction, language)}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Net Payable</div>
              <div className="text-lg font-display font-bold font-mono-num text-emerald-700 mt-0.5">
                {formatBDT(salarySheet.totals.netPayable, language)}
              </div>
            </div>
            <div className="erp-card p-3.5">
              <div className="text-[11px] text-slate-500">Paid / Remaining Due</div>
              <div className="text-sm font-display font-bold font-mono-num text-slate-900 mt-1">
                <span className="text-emerald-700">{formatBDT(salarySheet.totals.salaryPaid, language)}</span>
                {' / '}
                <span className="text-amber-700">{formatBDT(salarySheet.totals.balanceDue, language)}</span>
              </div>
            </div>
          </div>

          {/* Salary Sheet Table */}
          <div className="erp-card overflow-hidden">
            <div className="erp-card-header">
              <span className="text-xs font-semibold text-slate-900">
                Salary Sheet — {selectedMonth} ({salarySheet.rows.length} staff · {salarySheet.totals.paidCount} paid, {salarySheet.totals.partialCount} partial, {salarySheet.totals.dueCount} due)
              </span>
              <button
                type="button"
                onClick={() => setView({ kind: 'core_hr', title: 'Payroll & Salary Processing' })}
                className="erp-btn-secondary py-1 text-xs"
              >
                Manual Entry / Advances
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Employee</th>
                    <th className="erp-th text-right">Basic</th>
                    <th className="erp-th text-center">Attendance (P/A/L/LV)</th>
                    <th className="erp-th text-right">OT Pay</th>
                    <th className="erp-th text-right">Advance</th>
                    <th className="erp-th text-right">Absent Ded.</th>
                    <th className="erp-th text-right">Net Payable</th>
                    <th className="erp-th text-right">Paid</th>
                    <th className="erp-th text-right">Due</th>
                    <th className="erp-th text-center">Status</th>
                    <th className="erp-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salarySheet.rows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-500">
                        No active employees registered yet. Add employees in HR &amp; Payroll first.
                      </td>
                    </tr>
                  ) : (
                    salarySheet.rows.map((row) => (
                      <tr key={row.employee.id} className="hover:bg-slate-50/70">
                        <td className="erp-td">
                          <div className="font-semibold text-slate-900">{row.employee.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.employee.employeeCode} · {row.employee.designation}
                          </div>
                        </td>
                        <td className="erp-td text-right font-mono-num">
                          {formatBDT(row.basicSalary, language)}
                        </td>
                        <td className="erp-td text-center font-mono-num text-[11px] text-slate-600">
                          <span className="text-emerald-700 font-semibold">{row.presentDays}</span>
                          {' / '}
                          <span className="text-rose-600 font-semibold">{row.absentDays}</span>
                          {' / '}
                          <span className="text-amber-700">{row.lateDays}</span>
                          {' / '}
                          <span className="text-sky-700">{row.leaveDays}</span>
                        </td>
                        <td className="erp-td text-right font-mono-num text-indigo-700">
                          {row.overtimePay > 0 ? `+${formatBDT(row.overtimePay, language)}` : '—'}
                        </td>
                        <td className="erp-td text-right font-mono-num text-rose-600">
                          {row.advancePaid > 0 ? `-${formatBDT(row.advancePaid, language)}` : '—'}
                        </td>
                        <td className="erp-td text-right font-mono-num text-rose-600">
                          {row.absentDeduction > 0 ? `-${formatBDT(row.absentDeduction, language)}` : '—'}
                        </td>
                        <td className="erp-td text-right font-mono-num font-bold text-slate-900">
                          {formatBDT(row.netPayable, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num text-emerald-700">
                          {formatBDT(row.salaryPaid, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num font-semibold text-amber-700">
                          {formatBDT(row.balanceDue, language)}
                        </td>
                        <td className="erp-td text-center">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border capitalize ${
                              row.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : row.status === 'partial'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                row.status === 'paid'
                                  ? 'bg-emerald-500'
                                  : row.status === 'partial'
                                    ? 'bg-amber-500 animate-pulse'
                                    : 'bg-rose-500 animate-pulse'
                              }`}
                            />
                            {row.status}
                          </span>
                        </td>
                        <td className="erp-td text-right whitespace-nowrap">
                          {row.balanceDue > 0 ? (
                            <button
                              type="button"
                              disabled={busyId === row.employee.id}
                              onClick={() =>
                                handlePayEmployeeSalary(row.employee.id, row.employee.name, row.balanceDue)
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
                            >
                              {busyId === row.employee.id ? 'Paying...' : 'Pay Due'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-medium">Settled</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {printMode === 'salary_sheet' && (
            <PrintPortal>
              <div className="p-6 text-slate-900 space-y-4">
                <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                  <div>
                    <h1 className="text-xl font-bold">{shop.name}</h1>
                    <p className="text-xs text-slate-600">Monthly Salary Sheet — {selectedMonth}</p>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    <div>Net Payable: {formatBDT(salarySheet.totals.netPayable, language)}</div>
                    <div>Paid: {formatBDT(salarySheet.totals.salaryPaid, language)} | Due: {formatBDT(salarySheet.totals.balanceDue, language)}</div>
                  </div>
                </div>
                <table className="w-full text-left text-[11px] border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-1.5">Code</th>
                      <th className="border border-slate-300 p-1.5">Employee</th>
                      <th className="border border-slate-300 p-1.5 text-right">Basic</th>
                      <th className="border border-slate-300 p-1.5 text-center">P/A/L/LV</th>
                      <th className="border border-slate-300 p-1.5 text-right">OT</th>
                      <th className="border border-slate-300 p-1.5 text-right">Adv.</th>
                      <th className="border border-slate-300 p-1.5 text-right">Abs. Ded.</th>
                      <th className="border border-slate-300 p-1.5 text-right">Net</th>
                      <th className="border border-slate-300 p-1.5 text-right">Paid</th>
                      <th className="border border-slate-300 p-1.5 text-right">Due</th>
                      <th className="border border-slate-300 p-1.5">Signature</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salarySheet.rows.map((row) => (
                      <tr key={row.employee.id}>
                        <td className="border border-slate-300 p-1.5 font-mono">{row.employee.employeeCode}</td>
                        <td className="border border-slate-300 p-1.5 font-medium">{row.employee.name}</td>
                        <td className="border border-slate-300 p-1.5 text-right">{row.basicSalary}</td>
                        <td className="border border-slate-300 p-1.5 text-center">
                          {row.presentDays}/{row.absentDays}/{row.lateDays}/{row.leaveDays}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right">{row.overtimePay}</td>
                        <td className="border border-slate-300 p-1.5 text-right">{row.advancePaid}</td>
                        <td className="border border-slate-300 p-1.5 text-right">{row.absentDeduction}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-semibold">{row.netPayable}</td>
                        <td className="border border-slate-300 p-1.5 text-right">{row.salaryPaid}</td>
                        <td className="border border-slate-300 p-1.5 text-right">{row.balanceDue}</td>
                        <td className="border border-slate-300 p-1.5 w-24"></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PrintPortal>
          )}
        </div>
      );
    }

    const filteredPayrollList =
      view.mode === 'deductions'
        ? hrRecords.filter((r) => r.recordType === 'advance')
        : view.mode === 'bonuses'
          ? hrRecords.filter((r) => r.recordType === 'overtime')
          : salaries;

    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">
              {view.title} ({filteredPayrollList.length} record(s))
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setView({ kind: 'payroll_view', mode: 'salary_sheet', title: 'Monthly Salary Sheet' })
                }
                className="erp-btn-secondary py-1.5"
              >
                Open Salary Sheet
              </button>
              <button
                type="button"
                onClick={() => setView({ kind: 'core_hr', title: 'Payroll & Salary Processing' })}
                className="erp-btn-primary py-1.5"
              >
                Manage Payroll
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Month</th>
                  <th className="erp-th">Employee</th>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">Method / Hours</th>
                  <th className="erp-th">Status</th>
                  <th className="erp-th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayrollList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No records posted yet.
                    </td>
                  </tr>
                ) : (
                  filteredPayrollList.map((s) => (
                    <tr key={s.id}>
                      <td className="erp-td font-mono">{s.month || s.date.slice(0, 7)}</td>
                      <td className="erp-td font-medium text-slate-900">{s.employeeName}</td>
                      <td className="erp-td font-mono text-slate-600">{formatBDDate(s.date, language)}</td>
                      <td className="erp-td">
                        {s.recordType === 'overtime' ? `${s.hours || 0}h OT` : s.paymentMethod || 'Cash'}
                      </td>
                      <td className="erp-td capitalize">{s.status}</td>
                      <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                        {formatBDT(s.amount || 0, language)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  const renderSectionCard = (
    titleEn: string,
    titleBn: string,
    icon: React.ReactNode,
    badgeBg: string,
    tiles: HrTile[],
    columnsClass: string
  ) => (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            {language === 'bn' ? titleBn : titleEn}
          </h2>
          <div className="text-xs text-slate-500 mt-0.5">
            Modules Available: <span className="font-semibold text-slate-700">{tiles.length}</span>
          </div>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${badgeBg}`}>
          {icon}
        </div>
      </div>

      <div className={`grid gap-2 ${columnsClass}`}>
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            onClick={tile.onClick}
            className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border bg-white border-slate-100 hover:border-emerald-200 hover:bg-emerald-50/40 text-slate-800 text-left transition-all"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tile.iconBg}`}>
                {tile.icon}
              </span>
              <span className="text-xs font-medium truncate">
                {language === 'bn' ? tile.labelBn : tile.labelEn}
              </span>
            </span>
            {tile.badge !== undefined && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-slate-100 text-slate-700 shrink-0">
                {tile.badge}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 tracking-tight">
            {language === 'bn' ? 'হিউম্যান রিসোর্সেস ম্যানেজমেন্ট' : 'Human Resources Management'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Modules Available: <span className="font-semibold text-slate-700">{totalModules}</span>
          </p>
        </div>

        <div className="erp-segmented">
          {[
            { id: 'all' as const, label: language === 'bn' ? 'সকল' : 'All' },
            { id: 'analytics' as const, label: language === 'bn' ? 'অ্যানালিটিক্স' : 'Analytics' },
            { id: 'attendance' as const, label: language === 'bn' ? 'উপস্থিতি' : 'Attendance' },
            { id: 'payroll' as const, label: language === 'bn' ? 'পেরোল' : 'Payroll' },
            { id: 'employees' as const, label: language === 'bn' ? 'কর্মী' : 'Employees' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`erp-segment-btn ${
                filter === pill.id ? 'erp-segment-active' : 'erp-segment-idle'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 3 cards */}
      <div
        className={`grid gap-4 items-start ${
          filter === 'all' ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 max-w-3xl'
        }`}
      >
        {(filter === 'all' || filter === 'attendance') &&
          renderSectionCard(
            'Attendance',
            'উপস্থিতি ও ছুটি',
            <Clock className="w-5 h-5 text-blue-700" />,
            'bg-blue-50 border border-blue-200/70',
            attendanceTiles,
            'grid-cols-1'
          )}

        {(filter === 'all' || filter === 'employees') &&
          renderSectionCard(
            'Employees',
            'কর্মী ব্যবস্থাপনা',
            <Users className="w-5 h-5 text-emerald-700" />,
            'bg-emerald-50 border border-emerald-200/70',
            employeeTiles,
            'grid-cols-1'
          )}

        {(filter === 'all' || filter === 'analytics') &&
          renderSectionCard(
            'Analytics',
            'অ্যানালিটিক্স',
            <BarChart3 className="w-5 h-5 text-purple-700" />,
            'bg-purple-50 border border-purple-200/70',
            analyticsTiles,
            'grid-cols-1'
          )}
      </div>

      {/* Full-width Payroll card */}
      {(filter === 'all' || filter === 'payroll') &&
        renderSectionCard(
          'Payroll',
          'পেরোল ও বেতন',
          <Wallet className="w-5 h-5 text-emerald-700" />,
          'bg-emerald-50 border border-emerald-200/70',
          payrollTiles,
          'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        )}
    </div>
  );
};
