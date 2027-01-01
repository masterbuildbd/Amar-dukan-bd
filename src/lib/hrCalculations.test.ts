import assert from 'node:assert/strict';
import test from 'node:test';
import { Employee, HrRecord } from '../types';
import { computeMonthlySalarySheet, computeTimesheetSummary, getDaysInMonth } from './hrCalculations';

const sampleEmp: Employee = {
  id: 'emp_1',
  shopId: 'shop_1',
  employeeCode: 'EMP-001',
  name: 'Rahim Uddin',
  mobile: '01700000001',
  emergencyContact: '01700000002',
  gender: 'Male',
  dob: '1995-05-01',
  presentAddress: 'Dhaka',
  permanentAddress: 'Comilla',
  nidNumber: '1234567890',
  joiningDate: '2025-01-01',
  designation: 'Cashier',
  department: 'Sales',
  basicSalary: 15000,
  status: 'active',
  createdAt: '2025-01-01T00:00:00Z',
};

const mkRec = (partial: Partial<HrRecord>): HrRecord => ({
  id: 'hr_1',
  shopId: 'shop_1',
  recordType: 'attendance',
  employeeId: 'emp_1',
  employeeName: 'Rahim Uddin',
  date: '2026-04-01',
  month: '2026-04',
  status: 'Present',
  hours: 8,
  amount: 0,
  note: '',
  createdAt: '2026-04-01T09:00:00Z',
  ...partial,
});

test('getDaysInMonth handles April, February leap and non-leap years', () => {
  assert.equal(getDaysInMonth('2026-04'), 30);
  assert.equal(getDaysInMonth('2026-02'), 28);
  assert.equal(getDaysInMonth('2024-02'), 29);
});

test('computeTimesheetSummary aggregates attendance, late, half day, leave, and overtime hours', () => {
  const summary = computeTimesheetSummary([
    mkRec({ id: '1', status: 'Present', hours: 8 }),
    mkRec({ id: '2', status: 'Late', hours: 7.5 }),
    mkRec({ id: '3', status: 'Absent', hours: 0 }),
    mkRec({ id: '4', status: 'Half Day', hours: 4 }),
    mkRec({ id: '5', recordType: 'leave', status: 'Paid Leave', hours: 0 }),
    mkRec({ id: '6', recordType: 'overtime', status: 'Overtime', hours: 3, amount: 600 }),
  ]);

  assert.equal(summary.presentDays, 2); // Present + Late
  assert.equal(summary.lateDays, 1);
  assert.equal(summary.absentDays, 1);
  assert.equal(summary.halfDays, 1);
  assert.equal(summary.leaveDays, 1);
  assert.equal(summary.totalHours, 19.5);
  assert.equal(summary.overtimeHours, 3);
});

test('computeMonthlySalarySheet computes net payable, deductions, paid, due, and status', () => {
  const records: HrRecord[] = [
    mkRec({ id: '1', status: 'Absent', hours: 0 }), // 15000 / 30 = 500 deduction
    mkRec({ id: '2', recordType: 'overtime', hours: 5, amount: 1000 }),
    mkRec({ id: '3', recordType: 'advance', amount: 2000 }),
    mkRec({ id: '4', recordType: 'salary', amount: 5000 }),
  ];

  const { rows, totals } = computeMonthlySalarySheet([sampleEmp], records, '2026-04');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].absentDeduction, 500);
  assert.equal(rows[0].overtimePay, 1000);
  assert.equal(rows[0].advancePaid, 2000);
  assert.equal(rows[0].netPayable, 13500);
  assert.equal(rows[0].salaryPaid, 5000);
  assert.equal(rows[0].balanceDue, 8500);
  assert.equal(rows[0].status, 'partial');
  assert.equal(totals.partialCount, 1);
  assert.equal(totals.balanceDue, 8500);
});

test('computeMonthlySalarySheet can disable absence deduction and mark full paid', () => {
  const records: HrRecord[] = [
    mkRec({ id: '1', status: 'Absent', hours: 0 }),
    mkRec({ id: '2', recordType: 'salary', amount: 15000 }),
  ];
  const { rows } = computeMonthlySalarySheet([sampleEmp], records, '2026-04', {
    deductAbsences: false,
  });
  assert.equal(rows[0].absentDeduction, 0);
  assert.equal(rows[0].netPayable, 15000);
  assert.equal(rows[0].balanceDue, 0);
  assert.equal(rows[0].status, 'paid');
});
