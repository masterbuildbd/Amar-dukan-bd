import { Employee, HrRecord } from '../types';

export const ATTENDANCE_STATUS_OPTIONS = [
  'Present',
  'Absent',
  'Late',
  'Half Day',
  'Paid Leave',
  'Sick Leave',
] as const;

export type AttendanceStatusOption = (typeof ATTENDANCE_STATUS_OPTIONS)[number];

export interface TimesheetSummary {
  presentDays: number;
  absentDays: number;
  lateDays: number;
  halfDays: number;
  leaveDays: number;
  totalHours: number;
  overtimeHours: number;
}

export interface SalarySheetRow {
  employee: Employee;
  month: string;
  basicSalary: number;
  daysInMonth: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  halfDays: number;
  leaveDays: number;
  totalWorkHours: number;
  overtimeHours: number;
  overtimePay: number;
  advancePaid: number;
  absentDeduction: number;
  netPayable: number;
  salaryPaid: number;
  balanceDue: number;
  status: 'paid' | 'partial' | 'due';
}

export interface SalarySheetTotals {
  basicSalary: number;
  overtimeHours: number;
  overtimePay: number;
  advancePaid: number;
  absentDeduction: number;
  netPayable: number;
  salaryPaid: number;
  balanceDue: number;
  paidCount: number;
  partialCount: number;
  dueCount: number;
}

export function getDaysInMonth(month: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return 30;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || monthIdx < 1 || monthIdx > 12) {
    return 30;
  }
  return new Date(year, monthIdx, 0).getDate();
}

export function recordMatchesMonth(record: HrRecord, month: string): boolean {
  if (!month) return true;
  if (record.month && record.month === month) return true;
  return Boolean(record.date && record.date.startsWith(month));
}

export function normalizeAttendanceStatus(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function computeTimesheetSummary(records: HrRecord[]): TimesheetSummary {
  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let leaveDays = 0;
  let totalHours = 0;
  let overtimeHours = 0;

  for (const r of records) {
    const st = normalizeAttendanceStatus(r.status);
    if (r.recordType === 'leave') {
      leaveDays += 1;
      continue;
    }
    if (r.recordType === 'overtime') {
      overtimeHours += Number(r.hours || 0);
      continue;
    }
    if (r.recordType === 'attendance') {
      totalHours += Number(r.hours || 0);
      if (st === 'absent') {
        absentDays += 1;
      } else if (st === 'late') {
        lateDays += 1;
        presentDays += 1;
      } else if (st === 'half day' || st === 'halfday' || st === 'half') {
        halfDays += 1;
      } else if (st.includes('leave') || st === 'sick') {
        leaveDays += 1;
      } else {
        presentDays += 1;
      }
    }
  }

  return {
    presentDays,
    absentDays,
    lateDays,
    halfDays,
    leaveDays,
    totalHours: Number(totalHours.toFixed(2)),
    overtimeHours: Number(overtimeHours.toFixed(2)),
  };
}

export function computeMonthlySalarySheet(
  employees: Employee[],
  hrRecords: HrRecord[],
  month: string,
  options?: { deductAbsences?: boolean; includeInactive?: boolean }
): { rows: SalarySheetRow[]; totals: SalarySheetTotals } {
  const deductAbsences = options?.deductAbsences ?? true;
  const includeInactive = options?.includeInactive ?? false;
  const daysInMonth = getDaysInMonth(month);
  const monthRecords = hrRecords.filter((r) => recordMatchesMonth(r, month));

  const targetEmployees = includeInactive
    ? employees
    : employees.filter((e) => e.status !== 'inactive');

  const rows: SalarySheetRow[] = targetEmployees.map((emp) => {
    const empRecords = monthRecords.filter((r) => r.employeeId === emp.id);
    const ts = computeTimesheetSummary(empRecords);
    const basicSalary = Math.max(0, Number(emp.basicSalary || 0));

    let overtimePay = 0;
    let advancePaid = 0;
    let salaryPaid = 0;

    for (const r of empRecords) {
      if (r.recordType === 'overtime') {
        overtimePay += Math.max(0, Number(r.amount || 0));
      } else if (r.recordType === 'advance') {
        advancePaid += Math.max(0, Number(r.amount || 0));
      } else if (r.recordType === 'salary') {
        salaryPaid += Math.max(0, Number(r.amount || 0));
      }
    }

    const dailyRate = daysInMonth > 0 ? basicSalary / daysInMonth : 0;
    const rawAbsentDeduct = deductAbsences
      ? dailyRate * (ts.absentDays + ts.halfDays * 0.5)
      : 0;
    const absentDeduction = Math.round(rawAbsentDeduct);

    const netPayable = Math.max(
      0,
      Math.round(basicSalary + overtimePay - advancePaid - absentDeduction)
    );
    const roundedPaid = Math.round(salaryPaid);
    const balanceDue = Math.max(0, netPayable - roundedPaid);

    let status: 'paid' | 'partial' | 'due' = 'due';
    if (balanceDue === 0 && (netPayable > 0 || roundedPaid > 0)) {
      status = 'paid';
    } else if (roundedPaid > 0 && balanceDue > 0) {
      status = 'partial';
    } else if (netPayable === 0) {
      status = 'paid';
    }

    return {
      employee: emp,
      month,
      basicSalary,
      daysInMonth,
      presentDays: ts.presentDays,
      absentDays: ts.absentDays,
      lateDays: ts.lateDays,
      halfDays: ts.halfDays,
      leaveDays: ts.leaveDays,
      totalWorkHours: ts.totalHours,
      overtimeHours: ts.overtimeHours,
      overtimePay: Math.round(overtimePay),
      advancePaid: Math.round(advancePaid),
      absentDeduction,
      netPayable,
      salaryPaid: roundedPaid,
      balanceDue,
      status,
    };
  });

  const totals = rows.reduce<SalarySheetTotals>(
    (acc, r) => ({
      basicSalary: acc.basicSalary + r.basicSalary,
      overtimeHours: Number((acc.overtimeHours + r.overtimeHours).toFixed(2)),
      overtimePay: acc.overtimePay + r.overtimePay,
      advancePaid: acc.advancePaid + r.advancePaid,
      absentDeduction: acc.absentDeduction + r.absentDeduction,
      netPayable: acc.netPayable + r.netPayable,
      salaryPaid: acc.salaryPaid + r.salaryPaid,
      balanceDue: acc.balanceDue + r.balanceDue,
      paidCount: acc.paidCount + (r.status === 'paid' ? 1 : 0),
      partialCount: acc.partialCount + (r.status === 'partial' ? 1 : 0),
      dueCount: acc.dueCount + (r.status === 'due' ? 1 : 0),
    }),
    {
      basicSalary: 0,
      overtimeHours: 0,
      overtimePay: 0,
      advancePaid: 0,
      absentDeduction: 0,
      netPayable: 0,
      salaryPaid: 0,
      balanceDue: 0,
      paidCount: 0,
      partialCount: 0,
      dueCount: 0,
    }
  );

  return { rows, totals };
}
