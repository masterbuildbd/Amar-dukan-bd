import React, { useState } from 'react';
import {
  Bell,
  Check,
  Download,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hashPasswordOnServer } from '../../lib/api';
import { compressImageFileToDataUrl, exportJsonBackup } from '../../lib/exportUtils';
import {
  deleteShopSubdoc,
  logShopActivity,
  makeId,
  updateShopFields,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { getShopTaxConfig } from '../../lib/countryTax';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import { ATTENDANCE_STATUS_OPTIONS } from '../../lib/hrCalculations';
import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, hasPermission } from '../../lib/permissions';
import { sanitizeShopForClient, sanitizeStaffForClient } from '../../lib/tenantSecurity';
import { useBackLayer } from '../../lib/usePortalHistory';
import {
  Employee,
  HrRecord,
  PaymentMethod,
  PaymentRecord,
  PermissionKey,
  StaffMember,
  StaffRole,
} from '../../types';

type SubTab = 'hr' | 'staff' | 'notifications' | 'security' | 'settings';

export const HrAndSettings: React.FC<{ initialSubTab?: SubTab }> = ({
  initialSubTab = 'hr',
}) => {
  const { activeShopData, session, language, refreshActiveShop, setLanguage } = useApp();
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Employee Registration + Document Review Modal
  const [showEmpModal, setShowEmpModal] = useState(false);
  useBackLayer(showEmpModal, () => setShowEmpModal(false));
  const [docReviewStep, setDocReviewStep] = useState(false);
  const [empForm, setEmpForm] = useState({
    id: '',
    name: '',
    photoUrl: '',
    mobile: '',
    emergencyContact: '',
    gender: 'Male' as Employee['gender'],
    dob: '1998-01-01',
    presentAddress: '',
    permanentAddress: '',
    nidNumber: '',
    nidImageUrl: '',
    birthCertUrl: '',
    joiningDate: todayISO(),
    designation: 'Sales Associate',
    department: 'Sales',
    basicSalary: 15000,
    status: 'active' as Employee['status'],
    customFields: {} as Record<string, string>,
  });

  // HR Attendance / Leave / Overtime / Salary form
  const [hrForm, setHrForm] = useState({
    recordType: 'attendance' as HrRecord['recordType'],
    employeeId: '',
    date: todayISO(),
    status: 'Present',
    hours: 8,
    amount: 0,
    paymentMethod: 'Cash' as PaymentMethod,
    note: '',
  });

  // Staff RBAC form
  const [staffForm, setStaffForm] = useState({
    name: '',
    username: '',
    password: '',
    mobile: '',
    role: 'Cashier' as StaffRole,
    permissions: DEFAULT_ROLE_PERMISSIONS.Cashier as PermissionKey[],
  });

  // Edit Existing Staff Role / Permissions / Password Modal
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editStaffForm, setEditStaffForm] = useState({
    name: '',
    mobile: '',
    role: 'Cashier' as StaffRole,
    status: 'active' as StaffMember['status'],
    permissions: [] as PermissionKey[],
    newPassword: '',
  });
  useBackLayer(Boolean(editingStaff), () => setEditingStaff(null));

  // Shop Profile & Customization Form
  const [profileForm, setProfileForm] = useState(() => ({
    name: activeShopData?.shop.name || '',
    ownerName: activeShopData?.shop.ownerName || '',
    mobile: activeShopData?.shop.mobile || '',
    whatsapp: activeShopData?.shop.whatsapp || '',
    email: activeShopData?.shop.email || '',
    address: activeShopData?.shop.address || '',
    description: activeShopData?.shop.description || '',
    openingHours: activeShopData?.shop.openingHours || '',
    logoUrl: activeShopData?.shop.logoUrl || '',
    invoicePrefix: activeShopData?.shop.invoicePrefix || '',
    invoiceHeader: activeShopData?.shop.invoiceHeader || '',
    invoiceFooter: activeShopData?.shop.invoiceFooter || '',
    invoiceSignature: activeShopData?.shop.invoiceSignature || '',
    invoiceTemplate: activeShopData?.shop.invoiceTemplate || 'modern',
    defaultLanguage: activeShopData?.shop.defaultLanguage || 'en',
    lowStockThresholdDefault: activeShopData?.shop.lowStockThresholdDefault || 10,
    customProductFields: (activeShopData?.shop.customProductFields || []).join(', '),
    customCustomerFields: (activeShopData?.shop.customCustomerFields || []).join(', '),
    customSupplierFields: (activeShopData?.shop.customSupplierFields || []).join(', '),
    customEmployeeFields: (activeShopData?.shop.customEmployeeFields || []).join(', '),
    customExpenseCategories: (activeShopData?.shop.customExpenseCategories || []).join(', '),
    customUnits: (activeShopData?.shop.customUnits || []).join(', '),
    warehouses: (activeShopData?.shop.warehouses || ['Main Store']).join(', '),
  }));

  if (!activeShopData || !session) return null;
  const { shop, employees, hrRecords, staff, notifications, activityLogs } = activeShopData;
  const isDeveloper = session.portal === 'developer';
  const isShopOwner = session.role === 'Shop Owner';
  const canManageUsersAndSettings = isDeveloper || isShopOwner;
  const canViewHr = canManageUsersAndSettings || hasPermission(session.permissions, 'hr.manage');
  const effectiveSubTab: SubTab =
    (subTab === 'staff' || subTab === 'security' || subTab === 'settings') &&
    !canManageUsersAndSettings
      ? 'notifications'
      : subTab === 'hr' && !canViewHr
        ? 'notifications'
        : subTab;
  const shopTaxCfg = getShopTaxConfig(shop);

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docReviewStep && (empForm.nidImageUrl || empForm.birthCertUrl)) {
      setDocReviewStep(true);
      return;
    }
    setBusy(true);
    try {
      const existing = empForm.id ? employees.find((x) => x.id === empForm.id) : undefined;
      const id = empForm.id || makeId('emp');
      const emp: Employee = {
        id,
        shopId: shop.id,
        employeeCode: existing?.employeeCode || `EMP-${String(employees.length + 1).padStart(3, '0')}`,
        name: empForm.name.trim(),
        photoUrl: empForm.photoUrl,
        mobile: empForm.mobile.trim(),
        emergencyContact: empForm.emergencyContact.trim(),
        gender: empForm.gender,
        dob: empForm.dob,
        presentAddress: empForm.presentAddress.trim(),
        permanentAddress: empForm.permanentAddress.trim(),
        nidNumber: empForm.nidNumber.trim(),
        nidImageUrl: empForm.nidImageUrl,
        birthCertUrl: empForm.birthCertUrl,
        joiningDate: empForm.joiningDate,
        designation: empForm.designation.trim(),
        department: empForm.department.trim(),
        basicSalary: Number(empForm.basicSalary) || 0,
        status: empForm.status,
        customFields: empForm.customFields,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'employees', emp);
      await refreshActiveShop();
      setShowEmpModal(false);
      setDocReviewStep(false);
      setNotice(`Saved employee profile for "${emp.name}".`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddHrRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === hrForm.employeeId);
    if (!emp) return;
    setBusy(true);
    try {
      const isTimeOnly = hrForm.recordType === 'attendance' || hrForm.recordType === 'leave';
      const isMoneyOnly = hrForm.recordType === 'salary' || hrForm.recordType === 'advance';
      const normalizedAmount = isTimeOnly ? 0 : Math.max(0, Number(hrForm.amount) || 0);
      const normalizedHours = isMoneyOnly ? 0 : Math.max(0, Number(hrForm.hours) || 0);
      const normalizedStatus =
        hrForm.recordType === 'overtime'
          ? 'Overtime'
          : hrForm.recordType === 'salary'
            ? 'Paid'
            : hrForm.recordType === 'advance'
              ? 'Advance'
              : hrForm.status || 'Present';

      const rec: HrRecord = {
        id: makeId('hr'),
        shopId: shop.id,
        recordType: hrForm.recordType,
        employeeId: emp.id,
        employeeName: emp.name,
        date: hrForm.date,
        month: hrForm.date.slice(0, 7),
        status: normalizedStatus,
        hours: normalizedHours,
        amount: normalizedAmount,
        paymentMethod: hrForm.paymentMethod,
        note: hrForm.note.trim(),
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'hrRecords', rec);

      if ((hrForm.recordType === 'salary' || hrForm.recordType === 'advance') && normalizedAmount > 0) {
        const pay: PaymentRecord = {
          id: makeId('pay'),
          shopId: shop.id,
          ledgerType: 'salary_payment',
          partyId: emp.id,
          partyName: emp.name,
          amount: normalizedAmount,
          method: hrForm.paymentMethod,
          reference: `SAL-${hrForm.date}`,
          note: `${hrForm.recordType} payment`,
          date: hrForm.date,
          createdAt: new Date().toISOString(),
        };
        await upsertShopSubdoc(shop.id, 'payments', pay);
      }

      await refreshActiveShop();
      setHrForm((prev) => ({
        ...prev,
        note: '',
        amount: prev.recordType === 'salary' ? emp.basicSalary || 0 : 0,
      }));
      setNotice(`Recorded ${hrForm.recordType} for ${emp.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsersAndSettings) return;
    if (staffForm.password.length < 4) return;
    setBusy(true);
    try {
      const hash = await hashPasswordOnServer(staffForm.password);
      const member: StaffMember = {
        id: makeId('staff'),
        shopId: shop.id,
        name: staffForm.name.trim(),
        username: staffForm.username.trim().toLowerCase(),
        passwordHash: hash,
        mobile: staffForm.mobile.trim(),
        role: staffForm.role,
        permissions: staffForm.permissions,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'staff', member);
      await logShopActivity(
        shop.id,
        'STAFF_CREATED',
        'RBAC',
        session.actorName,
        session.role,
        `Created ${member.role} account (${member.username})`
      );
      await refreshActiveShop();
      setStaffForm({
        name: '',
        username: '',
        password: '',
        mobile: '',
        role: 'Cashier',
        permissions: DEFAULT_ROLE_PERMISSIONS.Cashier,
      });
      setNotice(`Created staff login "${member.username}" (${member.role}).`);
    } finally {
      setBusy(false);
    }
  };

  const openEditStaff = (st: StaffMember) => {
    setEditingStaff(st);
    setEditStaffForm({
      name: st.name,
      mobile: st.mobile || '',
      role: st.role,
      status: st.status,
      permissions: [...(st.permissions || [])],
      newPassword: '',
    });
  };

  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    if (editStaffForm.newPassword && editStaffForm.newPassword.length < 4) {
      setNotice('New password must be at least 4 characters.');
      return;
    }
    setBusy(true);
    try {
      const updatedPasswordHash = editStaffForm.newPassword
        ? await hashPasswordOnServer(editStaffForm.newPassword)
        : editingStaff.passwordHash;
      const updated: StaffMember = {
        ...editingStaff,
        name: editStaffForm.name.trim() || editingStaff.name,
        mobile: editStaffForm.mobile.trim(),
        role: editStaffForm.role,
        status: editStaffForm.status,
        permissions: editStaffForm.permissions,
        ...(updatedPasswordHash ? { passwordHash: updatedPasswordHash } : {}),
      };
      await upsertShopSubdoc(shop.id, 'staff', updated);
      await logShopActivity(
        shop.id,
        'STAFF_UPDATED',
        'RBAC',
        session.actorName,
        session.role,
        `Updated ${updated.username} role to ${updated.role} (${updated.permissions.length} permissions, ${updated.status})`
      );
      await refreshActiveShop();
      setEditingStaff(null);
      setNotice(`Updated permissions and profile for "${updated.username}".`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const splitCsv = (str: string) =>
      str
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    try {
      await updateShopFields(shop.id, {
        name: profileForm.name.trim(),
        ownerName: profileForm.ownerName.trim(),
        mobile: profileForm.mobile.trim(),
        whatsapp: profileForm.whatsapp.trim(),
        email: profileForm.email.trim(),
        address: profileForm.address.trim(),
        description: profileForm.description.trim(),
        openingHours: profileForm.openingHours.trim(),
        logoUrl: profileForm.logoUrl,
        invoicePrefix: profileForm.invoicePrefix.trim(),
        invoiceHeader: profileForm.invoiceHeader.trim(),
        invoiceFooter: profileForm.invoiceFooter.trim(),
        invoiceSignature: profileForm.invoiceSignature.trim(),
        invoiceTemplate: profileForm.invoiceTemplate as 'classic' | 'modern' | 'thermal',
        defaultLanguage: profileForm.defaultLanguage as 'en' | 'bn',
        lowStockThresholdDefault: Number(profileForm.lowStockThresholdDefault) || 10,
        customProductFields: splitCsv(profileForm.customProductFields),
        customCustomerFields: splitCsv(profileForm.customCustomerFields),
        customSupplierFields: splitCsv(profileForm.customSupplierFields),
        customEmployeeFields: splitCsv(profileForm.customEmployeeFields),
        customExpenseCategories: splitCsv(profileForm.customExpenseCategories),
        customUnits: splitCsv(profileForm.customUnits),
        ...(isDeveloper ? { warehouses: splitCsv(profileForm.warehouses) } : {}),
      });
      setLanguage(profileForm.defaultLanguage as 'en' | 'bn');
      await refreshActiveShop();
      setNotice('Shop profile & custom workspace settings updated.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="erp-segmented">
          {canViewHr && (
            <button
              type="button"
              onClick={() => setSubTab('hr')}
              className={`erp-segment-btn ${effectiveSubTab === 'hr' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              HR & Payroll ({employees.length})
            </button>
          )}
          {canManageUsersAndSettings && (
            <button
              type="button"
              onClick={() => setSubTab('staff')}
              className={`erp-segment-btn ${effectiveSubTab === 'staff' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Staff & Roles ({staff.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('notifications')}
            className={`erp-segment-btn ${effectiveSubTab === 'notifications' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            Notifications ({notifications.filter((n) => !n.read).length})
          </button>
          {canManageUsersAndSettings && (
            <button
              type="button"
              onClick={() => setSubTab('security')}
              className={`erp-segment-btn ${effectiveSubTab === 'security' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Activity & Backup
            </button>
          )}
          {canManageUsersAndSettings && (
            <button
              type="button"
              onClick={() => setSubTab('settings')}
              className={`erp-segment-btn ${effectiveSubTab === 'settings' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Shop Profile & Custom
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}

      {/* HR & PAYROLL */}
      {effectiveSubTab === 'hr' && canViewHr && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-semibold text-slate-900">Employees & Attendance</h2>
            <button
              type="button"
              onClick={() => {
                setEmpForm({
                  id: '',
                  name: '',
                  photoUrl: '',
                  mobile: '',
                  emergencyContact: '',
                  gender: 'Male',
                  dob: '1998-01-01',
                  presentAddress: '',
                  permanentAddress: '',
                  nidNumber: '',
                  nidImageUrl: '',
                  birthCertUrl: '',
                  joiningDate: todayISO(),
                  designation: 'Sales Associate',
                  department: 'Sales',
                  basicSalary: 15000,
                  status: 'active',
                  customFields: {},
                });
                setDocReviewStep(false);
                setShowEmpModal(true);
              }}
              className="erp-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Employee</span>
            </button>
          </div>

          <div className="erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Employee</th>
                    <th className="erp-th">Role & Dept</th>
                    <th className="erp-th">Mobile & NID</th>
                    <th className="erp-th text-right">Basic Salary</th>
                    <th className="erp-th">Status</th>
                    <th className="erp-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                        No employees registered yet.
                      </td>
                    </tr>
                  ) : (
                    employees.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td">
                          <div className="font-semibold text-slate-900">{e.name}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">{e.employeeCode}</div>
                        </td>
                        <td className="erp-td text-slate-600">
                          {e.designation} · {e.department}
                        </td>
                        <td className="erp-td font-mono-num text-slate-600">
                          <div>{e.mobile}</div>
                          <div className="text-[11px] text-slate-400">NID: {e.nidNumber || '—'}</div>
                        </td>
                        <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                          {formatBDT(e.basicSalary, language)}
                        </td>
                        <td className="erp-td">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded-full border capitalize ${
                              e.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : e.status === 'on_leave'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                e.status === 'active'
                                  ? 'bg-emerald-500'
                                  : e.status === 'on_leave'
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                              }`}
                            />
                            {e.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="erp-td text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEmpForm({
                                id: e.id,
                                name: e.name,
                                photoUrl: e.photoUrl || '',
                                mobile: e.mobile || '',
                                emergencyContact: e.emergencyContact || '',
                                gender: e.gender || 'Male',
                                dob: e.dob || '1998-01-01',
                                presentAddress: e.presentAddress || '',
                                permanentAddress: e.permanentAddress || '',
                                nidNumber: e.nidNumber || '',
                                nidImageUrl: e.nidImageUrl || '',
                                birthCertUrl: e.birthCertUrl || '',
                                joiningDate: e.joiningDate || todayISO(),
                                designation: e.designation || '',
                                department: e.department || 'Sales',
                                basicSalary: e.basicSalary || 0,
                                status: e.status || 'active',
                                customFields: e.customFields || {},
                              });
                              setDocReviewStep(false);
                              setShowEmpModal(true);
                            }}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded mr-1"
                            title="Edit Employee"
                          >
                            <Pencil className="w-3.5 h-3.5 inline" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteShopSubdoc(shop.id, 'employees', e.id);
                              await refreshActiveShop();
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                            title="Remove Employee"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Attendance, Leave, Overtime, Salary Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleAddHrRecord}
              className="lg:col-span-5 erp-card p-5 space-y-3 self-start"
            >
              <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
                Log Attendance, Leave, Overtime or Salary
              </h3>
              <select
                value={hrForm.employeeId}
                onChange={(e) => {
                  const emp = employees.find((x) => x.id === e.target.value);
                  setHrForm({
                    ...hrForm,
                    employeeId: e.target.value,
                    amount: hrForm.recordType === 'salary' ? emp?.basicSalary || 0 : 0,
                  });
                }}
                className="erp-select"
                required
              >
                <option value="">Select employee...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.designation})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={hrForm.recordType}
                  onChange={(e) => {
                    const nextType = e.target.value as HrRecord['recordType'];
                    const emp = employees.find((x) => x.id === hrForm.employeeId);
                    setHrForm({
                      ...hrForm,
                      recordType: nextType,
                      status:
                        nextType === 'leave'
                          ? 'Paid Leave'
                          : nextType === 'overtime'
                            ? 'Overtime'
                            : nextType === 'salary'
                              ? 'Paid'
                              : nextType === 'advance'
                                ? 'Advance'
                                : 'Present',
                      hours: nextType === 'attendance' ? 8 : nextType === 'overtime' ? 2 : 0,
                      amount: nextType === 'salary' ? emp?.basicSalary || 0 : 0,
                    });
                  }}
                  className="erp-select"
                >
                  <option value="attendance">Daily Attendance</option>
                  <option value="leave">Leave Record</option>
                  <option value="overtime">Overtime</option>
                  <option value="salary">Salary Payment</option>
                  <option value="advance">Advance Salary</option>
                </select>
                <input
                  type="date"
                  value={hrForm.date}
                  onChange={(e) => setHrForm({ ...hrForm, date: e.target.value })}
                  className="erp-input"
                />
              </div>
              {hrForm.recordType === 'attendance' || hrForm.recordType === 'leave' ? (
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={hrForm.status}
                    onChange={(e) => setHrForm({ ...hrForm, status: e.target.value })}
                    className="erp-select"
                  >
                    {hrForm.recordType === 'leave' ? (
                      <>
                        <option value="Paid Leave">Paid Leave</option>
                        <option value="Sick Leave">Sick Leave</option>
                        <option value="Unpaid Leave">Unpaid Leave</option>
                        <option value="Annual Leave">Annual Leave</option>
                      </>
                    ) : (
                      ATTENDANCE_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))
                    )}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="Hours"
                    value={hrForm.hours}
                    onChange={(e) => setHrForm({ ...hrForm, hours: Number(e.target.value) || 0 })}
                    className="erp-input font-mono-num"
                  />
                </div>
              ) : hrForm.recordType === 'overtime' ? (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="OT Hours"
                    value={hrForm.hours || ''}
                    onChange={(e) => setHrForm({ ...hrForm, hours: Number(e.target.value) || 0 })}
                    className="erp-input font-mono-num"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="OT Pay (৳)"
                    value={hrForm.amount || ''}
                    onChange={(e) => setHrForm({ ...hrForm, amount: Number(e.target.value) || 0 })}
                    className="erp-input font-mono-num"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Amount (৳)"
                    value={hrForm.amount || ''}
                    onChange={(e) => setHrForm({ ...hrForm, amount: Number(e.target.value) || 0 })}
                    className="erp-input font-mono-num"
                  />
                  <select
                    value={hrForm.paymentMethod}
                    onChange={(e) =>
                      setHrForm({ ...hrForm, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="erp-select"
                  >
                    <option value="Cash">Cash</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Bank">Bank</option>
                  </select>
                </div>
              )}
              <input
                type="text"
                placeholder="Note..."
                value={hrForm.note}
                onChange={(e) => setHrForm({ ...hrForm, note: e.target.value })}
                className="erp-input"
              />
              <button
                type="submit"
                disabled={busy}
                className="erp-btn-primary w-full py-2.5"
              >
                Save HR Entry
              </button>
            </form>

            <div className="lg:col-span-7 erp-card overflow-hidden">
              <div className="erp-card-header">
                <h3 className="text-sm font-semibold text-slate-900">Attendance & Salary Ledger</h3>
                <span className="text-xs font-mono-num text-slate-500">{hrRecords.length} entries</span>
              </div>
              <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Date</th>
                      <th className="erp-th">Type</th>
                      <th className="erp-th">Employee</th>
                      <th className="erp-th text-right">Hours / Amount</th>
                      <th className="erp-th">Note</th>
                      <th className="erp-th text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {hrRecords.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                          No HR records logged yet.
                        </td>
                      </tr>
                    ) : (
                      [...hrRecords]
                        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''))
                        .map((h) => (
                          <tr key={h.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="erp-td font-mono-num text-slate-600 whitespace-nowrap">
                              {formatBDDate(h.date, language)}
                            </td>
                            <td className="erp-td capitalize font-semibold text-slate-800 whitespace-nowrap">
                              {h.recordType}
                            </td>
                            <td className="erp-td text-slate-800">{h.employeeName}</td>
                            <td className="erp-td text-right font-mono-num text-slate-900 whitespace-nowrap">
                              {h.recordType === 'overtime'
                                ? `${h.hours || 0}h · ${formatBDT(h.amount || 0, language)}`
                                : h.recordType === 'salary' || h.recordType === 'advance'
                                  ? formatBDT(h.amount || 0, language)
                                  : `${h.hours || 0}h · ${h.status}`}
                            </td>
                            <td className="erp-td text-slate-500 max-w-[180px] truncate">{h.note || '—'}</td>
                            <td className="erp-td text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteShopSubdoc(shop.id, 'hrRecords', h.id);
                                  await refreshActiveShop();
                                  setNotice(`Deleted ${h.recordType} record for ${h.employeeName}.`);
                                }}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                                title="Delete HR entry"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STAFF & RBAC PERMISSIONS */}
      {effectiveSubTab === 'staff' && canManageUsersAndSettings && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleCreateStaff} className="lg:col-span-5 erp-card p-5 space-y-3 self-start">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <UserPlus className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Create Staff Account</h3>
            </div>
            <input
              type="text"
              placeholder="Staff Full Name"
              value={staffForm.name}
              onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              className="erp-input"
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Login Username"
                value={staffForm.username}
                onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                className="erp-input font-mono-num"
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                className="erp-input"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Mobile"
                value={staffForm.mobile}
                onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value })}
                className="erp-input"
              />
              <select
                value={staffForm.role}
                onChange={(e) => {
                  const r = e.target.value as StaffRole;
                  setStaffForm({ ...staffForm, role: r, permissions: DEFAULT_ROLE_PERMISSIONS[r] });
                }}
                className="erp-select"
              >
                {Object.keys(DEFAULT_ROLE_PERMISSIONS).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="border border-slate-200 rounded-lg p-3 max-h-56 overflow-y-auto space-y-1.5 bg-slate-50/50">
              <div className="text-xs font-semibold text-slate-700 mb-1">Feature Permissions</div>
              {ALL_PERMISSIONS.map((perm) => (
                <label key={perm.key} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffForm.permissions.includes(perm.key)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...staffForm.permissions, perm.key]
                        : staffForm.permissions.filter((k) => k !== perm.key);
                      setStaffForm({ ...staffForm, permissions: next });
                    }}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>{perm.label}</span>
                  <span className="text-[10px] text-slate-400 ml-auto">{perm.group}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="erp-btn-primary w-full py-2.5"
            >
              Create Staff Account
            </button>
          </form>

          <div className="lg:col-span-7 erp-card overflow-hidden">
            <div className="erp-card-header">
              <h3 className="text-sm font-semibold text-slate-900">Shop Staff & Permissions Matrix</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Staff</th>
                    <th className="erp-th">Username</th>
                    <th className="erp-th">Role</th>
                    <th className="erp-th">Permissions</th>
                    <th className="erp-th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staff.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                        No staff accounts created yet.
                      </td>
                    </tr>
                  ) : (
                    staff.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td">
                          <div className="font-semibold text-slate-900">{st.name}</div>
                          <div className="text-[11px] text-slate-400">{st.mobile || '—'}</div>
                        </td>
                        <td className="erp-td font-mono-num text-slate-700">{st.username}</td>
                        <td className="erp-td">
                          <div className="text-slate-800 font-medium">{st.role}</div>
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded border uppercase ${
                              st.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {st.status}
                          </span>
                        </td>
                        <td className="erp-td text-slate-600 font-mono-num">
                          {st.permissions.length} granted
                        </td>
                        <td className="erp-td text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditStaff(st)}
                            className="p-1.5 text-slate-700 hover:bg-slate-100 rounded mr-1"
                            title="Edit Role & Permissions"
                          >
                            <Pencil className="w-3.5 h-3.5 inline" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteShopSubdoc(shop.id, 'staff', st.id);
                              await refreshActiveShop();
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                            title="Delete Staff Account"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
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

      {/* NOTIFICATIONS CENTER */}
      {effectiveSubTab === 'notifications' && (
        <div className="erp-card overflow-hidden">
          <div className="erp-card-header">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Shop Notification Center</h3>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No notifications right now.</div>
            ) : (
              [...notifications]
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
                .map((n) => (
                  <div key={n.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{n.title}</div>
                      <div className="text-xs text-slate-500">{n.message}</div>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await upsertShopSubdoc(shop.id, 'notifications', { ...n, read: true });
                          await refreshActiveShop();
                        }}
                        className="erp-btn-secondary py-1 px-2.5 text-[11px]"
                      >
                        <Check className="w-3 h-3" />
                        <span>Mark Read</span>
                      </button>
                    )}
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* ACTIVITY LOGS & SHOP BACKUP */}
      {effectiveSubTab === 'security' && canManageUsersAndSettings && (
        <div className="space-y-5">
          <div className="erp-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-emerald-700" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Tenant Data Isolation &amp; Shop Backup
                </div>
                <div className="text-xs text-slate-500">
                  Strictly scoped to {shop.name} ({shop.shopCode}). Other shops cannot view or access these records.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                exportJsonBackup(
                  {
                    ...activeShopData,
                    shop: sanitizeShopForClient(activeShopData.shop),
                    staff: activeShopData.staff.map(sanitizeStaffForClient),
                  },
                  `${shop.shopCode}-backup-${todayISO()}`
                )
              }
              className="erp-btn-primary"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Shop Backup (.json)</span>
            </button>
          </div>

          <div className="erp-card overflow-hidden">
            <div className="erp-card-header">
              <h3 className="text-sm font-semibold text-slate-900">Security & User Activity Audit Log</h3>
            </div>
            <div className="max-h-96 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Timestamp</th>
                    <th className="erp-th">Module</th>
                    <th className="erp-th">Action</th>
                    <th className="erp-th">Actor</th>
                    <th className="erp-th">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...activityLogs]
                    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-mono-num text-slate-500">
                          {log.timestamp && !Number.isNaN(Date.parse(log.timestamp))
                            ? new Date(log.timestamp).toLocaleString()
                            : '—'}
                        </td>
                        <td className="erp-td text-slate-700">{log.module}</td>
                        <td className="erp-td font-mono-num font-semibold text-slate-900">{log.action}</td>
                        <td className="erp-td text-slate-700">
                          {log.actorName} ({log.actorRole})
                        </td>
                        <td className="erp-td text-slate-600">{log.details}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SHOP PROFILE & CUSTOMIZATION */}
      {effectiveSubTab === 'settings' && canManageUsersAndSettings && (
        <form onSubmit={handleSaveProfile} className="erp-card p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Shop Profile, Invoice Design & Custom Fields
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure store identity, invoice layout templates, custom attributes, and warehouses.
              </p>
              <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-900">
                <span>Country: <strong>{shopTaxCfg.countryName}</strong></span>
                <span>·</span>
                <span>Currency: <strong>{shopTaxCfg.currencyCode} ({shopTaxCfg.currencySymbol})</strong></span>
                <span>·</span>
                <span>Invoice Tax: <strong>{shopTaxCfg.taxLabel} {shopTaxCfg.taxRate}%</strong></span>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="erp-btn-primary"
            >
              {busy ? 'Saving...' : 'Save Shop Settings'}
            </button>
          </div>

          {/* Section 1: Business Profile & Store Info */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Business Profile & Store Info
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
                <input
                  type="text"
                  value={profileForm.ownerName}
                  onChange={(e) => setProfileForm({ ...profileForm, ownerName: e.target.value })}
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="text"
                  value={profileForm.mobile}
                  onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Number</label>
                <input
                  type="text"
                  value={profileForm.whatsapp}
                  onChange={(e) => setProfileForm({ ...profileForm, whatsapp: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Opening Hours</label>
                <input
                  type="text"
                  value={profileForm.openingHours}
                  onChange={(e) => setProfileForm({ ...profileForm, openingHours: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shop Logo Upload</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await compressImageFileToDataUrl(f, 240, 0.78);
                    setProfileForm((p) => ({ ...p, logoUrl: url }));
                  }}
                  className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
                <input
                  type="text"
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Default Language</label>
                <select
                  value={profileForm.defaultLanguage}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, defaultLanguage: e.target.value as 'en' | 'bn' })
                  }
                  className="erp-select"
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা (Bengali)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Invoice Design & Print Defaults */}
          <div className="pt-5 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Invoice Design & Print Defaults
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
                <input
                  type="text"
                  value={profileForm.invoicePrefix}
                  onChange={(e) => setProfileForm({ ...profileForm, invoicePrefix: e.target.value })}
                  className="erp-input font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Default Invoice Template</label>
                <select
                  value={profileForm.invoiceTemplate}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      invoiceTemplate: e.target.value as 'classic' | 'modern' | 'thermal',
                    })
                  }
                  className="erp-select"
                >
                  <option value="modern">Modern Clean (A4 / Letter)</option>
                  <option value="classic">Classic Formal Boxed</option>
                  <option value="thermal">Thermal Receipt (80mm)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Header</label>
                <input
                  type="text"
                  value={profileForm.invoiceHeader}
                  onChange={(e) => setProfileForm({ ...profileForm, invoiceHeader: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Signature</label>
                <input
                  type="text"
                  value={profileForm.invoiceSignature}
                  onChange={(e) => setProfileForm({ ...profileForm, invoiceSignature: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Footer</label>
                <input
                  type="text"
                  value={profileForm.invoiceFooter}
                  onChange={(e) => setProfileForm({ ...profileForm, invoiceFooter: e.target.value })}
                  className="erp-input"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Custom Fields, Units & Warehouses */}
          <div className="pt-5 border-t border-slate-100 space-y-4">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Custom Fields, Units & Warehouses
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Custom Product Fields (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileForm.customProductFields}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, customProductFields: e.target.value })
                  }
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Custom Customer Fields (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileForm.customCustomerFields}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, customCustomerFields: e.target.value })
                  }
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Custom Units (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileForm.customUnits}
                  onChange={(e) => setProfileForm({ ...profileForm, customUnits: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expense Categories (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileForm.customExpenseCategories}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, customExpenseCategories: e.target.value })
                  }
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Warehouses / Locations {isDeveloper ? '(comma-separated)' : '(Read-only)'}
                </label>
                <input
                  type="text"
                  value={profileForm.warehouses}
                  onChange={(e) => {
                    if (isDeveloper) {
                      setProfileForm({ ...profileForm, warehouses: e.target.value });
                    }
                  }}
                  readOnly={!isDeveloper}
                  disabled={!isDeveloper}
                  className={`erp-input ${!isDeveloper ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''}`}
                />
                {!isDeveloper && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    {language === 'bn'
                      ? 'লোকেশন শুধুমাত্র প্ল্যাটফর্ম ডেভেলপার যোগ বা পরিবর্তন করতে পারবেন।'
                      : 'Store and warehouse locations are managed by the Platform Developer.'}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="erp-btn-primary px-5 py-2.5"
            >
              {busy ? 'Saving...' : 'Save Shop Settings'}
            </button>
          </div>
        </form>
      )}

      {/* EMPLOYEE REGISTRATION & DOCUMENT REVIEW MODAL */}
      {showEmpModal && (
        <div className="erp-modal-overlay">
          <form
            onSubmit={handleSaveEmployee}
            className="erp-modal-panel max-w-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {docReviewStep
                  ? 'Review Uploaded Employee Documents & Save'
                  : empForm.id
                    ? 'Edit Employee Profile'
                    : 'Register New Employee'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEmpModal(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            {!docReviewStep ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Employee Name"
                  value={empForm.name}
                  onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                  className="erp-input"
                  required
                />
                <input
                  type="text"
                  placeholder="Mobile Number"
                  value={empForm.mobile}
                  onChange={(e) => setEmpForm({ ...empForm, mobile: e.target.value })}
                  className="erp-input"
                  required
                />
                <input
                  type="text"
                  placeholder="Emergency Contact"
                  value={empForm.emergencyContact}
                  onChange={(e) => setEmpForm({ ...empForm, emergencyContact: e.target.value })}
                  className="erp-input"
                />
                <input
                  type="text"
                  placeholder="National ID (NID) Number"
                  value={empForm.nidNumber}
                  onChange={(e) => setEmpForm({ ...empForm, nidNumber: e.target.value })}
                  className="erp-input font-mono-num"
                />
                <input
                  type="text"
                  placeholder="Designation"
                  value={empForm.designation}
                  onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                  className="erp-input"
                />
                <input
                  type="text"
                  placeholder="Department (e.g. Sales, Kitchen)"
                  value={empForm.department}
                  onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })}
                  className="erp-input"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Basic Salary (৳)"
                  value={empForm.basicSalary || ''}
                  onChange={(e) => setEmpForm({ ...empForm, basicSalary: Number(e.target.value) || 0 })}
                  className="erp-input font-mono-num"
                />
                <select
                  value={empForm.status}
                  onChange={(e) =>
                    setEmpForm({ ...empForm, status: e.target.value as Employee['status'] })
                  }
                  className="erp-select"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="inactive">Inactive</option>
                </select>
                <input
                  type="text"
                  placeholder="Present Address"
                  value={empForm.presentAddress}
                  onChange={(e) => setEmpForm({ ...empForm, presentAddress: e.target.value })}
                  className="erp-input"
                />
                <input
                  type="text"
                  placeholder="Permanent Address"
                  value={empForm.permanentAddress}
                  onChange={(e) => setEmpForm({ ...empForm, permanentAddress: e.target.value })}
                  className="erp-input"
                />
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">NID Card Image Upload</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await compressImageFileToDataUrl(f, 400, 0.7);
                      setEmpForm((p) => ({ ...p, nidImageUrl: url }));
                    }}
                    className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Birth Certificate Upload</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await compressImageFileToDataUrl(f, 400, 0.7);
                      setEmpForm((p) => ({ ...p, birthCertUrl: url }));
                    }}
                    className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-700">
                  Confirm details for <strong>{empForm.name}</strong> · NID:{' '}
                  <span className="font-mono-num">{empForm.nidNumber || 'N/A'}</span> · Salary:{' '}
                  <span className="font-mono-num">{formatBDT(empForm.basicSalary, language)}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {empForm.nidImageUrl && (
                    <div>
                      <div className="text-[11px] text-slate-500 mb-1">NID Preview</div>
                      <img src={empForm.nidImageUrl} alt="NID" className="rounded-lg border border-slate-200 max-h-32" />
                    </div>
                  )}
                  {empForm.birthCertUrl && (
                    <div>
                      <div className="text-[11px] text-slate-500 mb-1">Birth Certificate Preview</div>
                      <img src={empForm.birthCertUrl} alt="Birth Cert" className="rounded-lg border border-slate-200 max-h-32" />
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              {docReviewStep && (
                <button
                  type="button"
                  onClick={() => setDocReviewStep(false)}
                  className="erp-btn-secondary"
                >
                  Back & Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowEmpModal(false)}
                className="erp-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="erp-btn-primary"
              >
                {!docReviewStep && (empForm.nidImageUrl || empForm.birthCertUrl)
                  ? 'Review Documents'
                  : 'Save Employee Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT STAFF ROLE & PERMISSIONS MODAL */}
      {editingStaff && (
        <div className="erp-modal-overlay">
          <form
            onSubmit={handleUpdateStaff}
            className="erp-modal-panel max-w-lg space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Edit Staff Permissions — {editingStaff.username}
                </h3>
                <p className="text-xs text-slate-500">
                  Update role, granted permissions, account status, or reset login password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={editStaffForm.name}
                  onChange={(e) => setEditStaffForm({ ...editStaffForm, name: e.target.value })}
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile</label>
                <input
                  type="text"
                  value={editStaffForm.mobile}
                  onChange={(e) => setEditStaffForm({ ...editStaffForm, mobile: e.target.value })}
                  className="erp-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={editStaffForm.role}
                  onChange={(e) => {
                    const r = e.target.value as StaffRole;
                    setEditStaffForm({
                      ...editStaffForm,
                      role: r,
                      permissions: [...DEFAULT_ROLE_PERMISSIONS[r]],
                    });
                  }}
                  className="erp-select"
                >
                  {Object.keys(DEFAULT_ROLE_PERMISSIONS).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Status</label>
                <select
                  value={editStaffForm.status}
                  onChange={(e) =>
                    setEditStaffForm({
                      ...editStaffForm,
                      status: e.target.value as StaffMember['status'],
                    })
                  }
                  className="erp-select"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive (Disabled)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reset Password (leave blank to keep current)
              </label>
              <input
                type="password"
                placeholder="New password (min 4 characters)"
                value={editStaffForm.newPassword}
                onChange={(e) => setEditStaffForm({ ...editStaffForm, newPassword: e.target.value })}
                className="erp-input"
              />
            </div>

            <div className="border border-slate-200 rounded-lg p-3 max-h-60 overflow-y-auto space-y-1.5 bg-slate-50/50">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-700">
                  Permissions ({editStaffForm.permissions.length}/{ALL_PERMISSIONS.length})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setEditStaffForm({
                        ...editStaffForm,
                        permissions: ALL_PERMISSIONS.map((p) => p.key),
                      })
                    }
                    className="text-emerald-700 hover:underline font-medium"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditStaffForm({ ...editStaffForm, permissions: [] })}
                    className="text-slate-500 hover:underline font-medium"
                  >
                    Clear
                  </button>
                </div>
              </div>
              {ALL_PERMISSIONS.map((perm) => (
                <label key={perm.key} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editStaffForm.permissions.includes(perm.key)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...editStaffForm.permissions, perm.key]
                        : editStaffForm.permissions.filter((k) => k !== perm.key);
                      setEditStaffForm({ ...editStaffForm, permissions: next });
                    }}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>{perm.label}</span>
                  <span className="text-[10px] text-slate-400 ml-auto">{perm.group}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="erp-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="erp-btn-primary"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
