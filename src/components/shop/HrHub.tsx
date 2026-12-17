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
  FileSpreadsheet,
  FileText,
  Landmark,
  PlaneTakeoff,
  Receipt,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatBDDate, formatBDT } from '../../lib/i18n';
import { HrAndSettings } from './HrAndSettings';

type HrFilter = 'all' | 'attendance' | 'employees' | 'analytics' | 'payroll';

type HrSubView =
  | { kind: 'hub' }
  | { kind: 'core_hr'; title: string }
  | { kind: 'attendance_report'; mode: 'holidays' | 'leave_balance' | 'absences' | 'timesheet' | 'vacations' | 'violations'; title: string }
  | { kind: 'employee_report'; mode: 'status' | 'positions' | 'sponsors' | 'comprehensive'; title: string }
  | { kind: 'analytics'; mode: 'workforce_cost' | 'liabilities' | 'monthly_payroll' | 'rewards_penalties'; title: string }
  | { kind: 'payroll_view'; mode: 'components' | 'eos' | 'deductions' | 'bonuses' | 'slips' | 'history'; title: string };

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
  const { activeShopData, language } = useApp();
  const [filter, setFilter] = useState<HrFilter>('all');
  const [view, setView] = useState<HrSubView>({ kind: 'hub' });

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

  if (!activeShopData) return null;

  const attendanceTiles: HrTile[] = [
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
      id: 'timesheet',
      labelEn: 'Timesheet',
      labelBn: 'টাইমশিট ও হাজিরা',
      icon: <Clock className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      badge: attendance.length || undefined,
      onClick: () => setView({ kind: 'attendance_report', mode: 'timesheet', title: 'Timesheet & Attendance' }),
    },
    {
      id: 'vacations',
      labelEn: 'Vacations',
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
      onClick: () => setView({ kind: 'analytics', mode: 'liabilities', title: 'Financial Liabilities' }),
    },
    {
      id: 'monthly_payroll',
      labelEn: 'Monthly Payroll',
      labelBn: 'মাসিক পেরোল সারাংশ',
      icon: <BarChart3 className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-indigo-50',
      onClick: () => setView({ kind: 'analytics', mode: 'monthly_payroll', title: 'Monthly Payroll Analytics' }),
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
      id: 'payroll_main',
      labelEn: 'Payroll',
      labelBn: 'পেরোল ও বেতন প্রদান',
      icon: <Wallet className="w-4 h-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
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
      labelEn: 'Deductions & Fines',
      labelBn: 'কর্তন ও জরিমানা',
      icon: <ShieldAlert className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-rose-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'deductions', title: 'Deductions & Fines' }),
    },
    {
      id: 'bonuses',
      labelEn: 'Bonuses & Allowances',
      labelBn: 'বোনাস ও ভাতা',
      icon: <Award className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-amber-50',
      onClick: () => setView({ kind: 'payroll_view', mode: 'bonuses', title: 'Bonuses & Allowances' }),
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
                        <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">{Math.max(0, quota - used)} days</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(view.mode === 'absences' || view.mode === 'timesheet' || view.mode === 'vacations') && (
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
                  {(view.mode === 'absences'
                    ? stats.absentRecords
                    : view.mode === 'vacations'
                      ? stats.leaveRecords
                      : attendance
                  ).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-slate-500">No records found yet.</td>
                    </tr>
                  ) : (
                    (view.mode === 'absences'
                      ? stats.absentRecords
                      : view.mode === 'vacations'
                        ? stats.leaveRecords
                        : attendance
                    ).map((a) => (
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
              <div key={v.name} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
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
                    <td colSpan={7} className="p-8 text-center text-slate-500">No employees registered yet.</td>
                  </tr>
                ) : (
                  employees.map((e) => (
                    <tr key={e.id}>
                      <td className="erp-td font-mono text-slate-600">{e.employeeCode}</td>
                      <td className="erp-td font-medium text-slate-900">{e.name}</td>
                      <td className="erp-td">{e.designation}</td>
                      <td className="erp-td">{e.department}</td>
                      <td className="erp-td font-mono">{e.mobile}</td>
                      <td className="erp-td text-right font-mono-num font-semibold">{formatBDT(e.basicSalary, language)}</td>
                      <td className="erp-td">
                        <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${e.status === 'active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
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
            <div className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">{stats.activeCount}</div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Monthly Basic Payroll</div>
            <div className="text-2xl font-display font-bold font-mono-num text-emerald-700 mt-1">{formatBDT(stats.totalMonthlySalary, language)}</div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs text-slate-500">Total Disbursed Payroll</div>
            <div className="text-2xl font-display font-bold font-mono-num text-indigo-700 mt-1">{formatBDT(stats.totalPaidPayroll, language)}</div>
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
                    <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">{formatBDT(info.salary, language)}</td>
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
    return (
      <div className="space-y-4">
        <BackBar title={view.title} />
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <span className="text-xs font-semibold text-slate-900">{view.title} ({salaries.length} record(s))</span>
            <button
              type="button"
              onClick={() => setView({ kind: 'core_hr', title: 'Payroll & Salary Processing' })}
              className="erp-btn-primary py-1.5"
            >
              Manage Payroll
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="erp-thead">
                <tr>
                  <th className="erp-th">Month</th>
                  <th className="erp-th">Employee</th>
                  <th className="erp-th">Date</th>
                  <th className="erp-th">Method</th>
                  <th className="erp-th">Status</th>
                  <th className="erp-th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salaries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">No payroll records posted yet.</td>
                  </tr>
                ) : (
                  salaries.map((s) => (
                    <tr key={s.id}>
                      <td className="erp-td font-mono">{s.month}</td>
                      <td className="erp-td font-medium text-slate-900">{s.employeeName}</td>
                      <td className="erp-td font-mono text-slate-600">{formatBDDate(s.date, language)}</td>
                      <td className="erp-td">{s.paymentMethod || 'Cash'}</td>
                      <td className="erp-td capitalize">{s.status}</td>
                      <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">{formatBDT(s.amount || 0, language)}</td>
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

      {/* Top 3 cards matching VAIRSA HR Management layout */}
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

      {/* Full-width Payroll card below matching screenshot */}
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
