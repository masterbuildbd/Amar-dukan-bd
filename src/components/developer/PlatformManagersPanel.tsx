import React, { useMemo, useState } from 'react';
import { Edit3, KeyRound, Plus, ShieldCheck, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hashPasswordOnServer } from '../../lib/api';
import { deletePlatformUser, makeId, upsertPlatformUser } from '../../lib/firestoreService';
import {
  DEFAULT_PLATFORM_ROLE_PERMISSIONS,
  PLATFORM_PERMISSIONS_META,
} from '../../lib/shopModules';
import { useBackLayer } from '../../lib/usePortalHistory';
import { PlatformAdminRole, PlatformAdminUser, PlatformPermissionKey, Shop } from '../../types';

interface Props {
  shops: Shop[];
}

export const PlatformManagersPanel: React.FC<Props> = ({ shops }) => {
  const { platformUsers, refreshDeveloperWorkspace } = useApp();
  const realShops = useMemo(() => shops.filter((s) => !s.isDemo), [shops]);

  const [showModal, setShowModal] = useState(false);
  useBackLayer(showModal, () => setShowModal(false));
  const [editing, setEditing] = useState<PlatformAdminUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [createdCreds, setCreatedCreds] = useState<{ username: string; password: string; role: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    mobile: '',
    email: '',
    role: 'Platform Manager' as PlatformAdminRole,
    permissions: [...DEFAULT_PLATFORM_ROLE_PERMISSIONS['Platform Manager']] as PlatformPermissionKey[],
    scopeAll: true,
    assignedShopIds: [] as string[],
    status: 'active' as 'active' | 'inactive',
  });

  const openNewUser = (defaultRole: PlatformAdminRole = 'Platform Manager') => {
    setEditing(null);
    const num = platformUsers.length + 1;
    const prefix = defaultRole === 'Platform HR' ? 'hr' : 'mgr';
    setForm({
      name: '',
      username: `${prefix}${String(num).padStart(2, '0')}`,
      password: `${prefix}@${Math.floor(1000 + Math.random() * 9000)}`,
      mobile: '',
      email: '',
      role: defaultRole,
      permissions: [...DEFAULT_PLATFORM_ROLE_PERMISSIONS[defaultRole]],
      scopeAll: true,
      assignedShopIds: realShops.map((s) => s.id),
      status: 'active',
    });
    setShowModal(true);
  };

  const openEditUser = (u: PlatformAdminUser) => {
    setEditing(u);
    setForm({
      name: u.name,
      username: u.username,
      password: '',
      mobile: u.mobile,
      email: u.email || '',
      role: u.role,
      permissions: [...u.permissions],
      scopeAll: u.assignedShopIds === 'ALL',
      assignedShopIds: Array.isArray(u.assignedShopIds) ? u.assignedShopIds : [],
      status: u.status,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const uname = form.username.trim().toLowerCase();
      if (!uname) throw new Error('Username is required.');
      if (uname === 'developer' || uname === 'demo') {
        throw new Error('Reserved username. Choose another username.');
      }
      const conflict = platformUsers.find((u) => u.id !== editing?.id && u.username.toLowerCase() === uname);
      if (conflict) {
        throw new Error(`Username "${uname}" already exists.`);
      }

      let passwordHash = editing?.passwordHash || '';
      if (!editing || form.password.trim().length > 0) {
        if (form.password.trim().length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        passwordHash = await hashPasswordOnServer(form.password.trim());
      }

      const now = new Date().toISOString();
      const record: PlatformAdminUser = {
        id: editing ? editing.id : makeId('puser'),
        name: form.name.trim(),
        username: uname,
        passwordHash,
        mobile: form.mobile.trim(),
        email: form.email.trim(),
        role: form.role,
        permissions: form.permissions,
        assignedShopIds: form.scopeAll ? 'ALL' : form.assignedShopIds,
        status: form.status,
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };

      await upsertPlatformUser(record);
      await refreshDeveloperWorkspace();
      if (!editing) {
        setCreatedCreds({ username: record.username, password: form.password.trim(), role: record.role });
      }
      setNotice(`Saved ${record.role} account "${record.name}" (${record.username}).`);
      setShowModal(false);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Failed to save platform user.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (u: PlatformAdminUser) => {
    setBusy(true);
    try {
      const nextStatus = u.status === 'active' ? 'inactive' : 'active';
      await upsertPlatformUser({ ...u, status: nextStatus, updatedAt: new Date().toISOString() });
      await refreshDeveloperWorkspace();
      setNotice(`${u.name} (${u.role}) is now ${nextStatus}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (u: PlatformAdminUser) => {
    setBusy(true);
    try {
      await deletePlatformUser(u.id);
      await refreshDeveloperWorkspace();
      setNotice(`Removed ${u.role} "${u.name}".`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="erp-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Platform Managers & HR Users</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create delegated Manager or HR accounts with scoped permissions to manage/edit assigned shops. Every edit is logged to Developer Alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => openNewUser('Platform HR')} className="erp-btn-secondary">
            <Plus className="w-3.5 h-3.5" />
            <span>Create Platform HR</span>
          </button>
          <button type="button" onClick={() => openNewUser('Platform Manager')} className="erp-btn-primary">
            <Plus className="w-3.5 h-3.5" />
            <span>Create Platform Manager</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}

      {createdCreds && (
        <div className="p-4 rounded-xl bg-slate-950 text-white border border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-mono">
            New {createdCreds.role} Login · Username: <strong>{createdCreds.username}</strong> · Password:{' '}
            <span className="text-emerald-300 font-semibold">{createdCreds.password}</span>
          </div>
          <button
            type="button"
            onClick={() => setCreatedCreds(null)}
            className="px-3 py-1 text-xs bg-slate-800 rounded-md hover:bg-slate-700"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="erp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="erp-thead">
              <tr>
                <th className="erp-th">Name & Role</th>
                <th className="erp-th">Username</th>
                <th className="erp-th">Shop Scope</th>
                <th className="erp-th">Granted Permissions</th>
                <th className="erp-th">Status</th>
                <th className="erp-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {platformUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                    No Platform Manager or HR users created yet. Create one above to delegate cross-shop management.
                  </td>
                </tr>
              ) : (
                platformUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="erp-td">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-[11px] font-medium text-emerald-700">{u.role}</div>
                    </td>
                    <td className="erp-td font-mono text-xs text-slate-700">
                      <div>{u.username}</div>
                      {u.mobile && <div className="text-[11px] text-slate-400">{u.mobile}</div>}
                    </td>
                    <td className="erp-td text-xs text-slate-700">
                      {u.assignedShopIds === 'ALL'
                        ? 'All Registered Shops'
                        : `${u.assignedShopIds.length} Selected Shop(s)`}
                    </td>
                    <td className="erp-td">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {u.permissions.slice(0, 4).map((p) => (
                          <span
                            key={p}
                            className="px-1.5 py-0.5 text-[10px] bg-slate-100 border border-slate-200 rounded text-slate-700"
                          >
                            {p}
                          </span>
                        ))}
                        {u.permissions.length > 4 && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-slate-900 text-white rounded">
                            +{u.permissions.length - 4} more
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="erp-td text-xs font-semibold capitalize">
                      <span className={u.status === 'active' ? 'text-emerald-700' : 'text-amber-700'}>
                        {u.status}
                      </span>
                    </td>
                    <td className="erp-td">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                          title="Edit User & Permissions"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u)}
                          className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                          title={u.status === 'active' ? 'Deactivate' : 'Activate'}
                        >
                          {u.status === 'active' ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          className="p-1.5 border border-slate-200 rounded-md hover:bg-rose-50 text-rose-600"
                          title="Delete User"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT PLATFORM MANAGER / HR MODAL */}
      {showModal && (
        <div className="erp-modal-overlay">
          <div className="erp-modal-panel max-w-3xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <h3 className="text-base font-semibold text-slate-900">
                  {editing ? `Edit ${editing.role} · ${editing.name}` : `Create ${form.role}`}
                </h3>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Tariqul Islam"
                    className="erp-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
                  <select
                    value={form.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as PlatformAdminRole;
                      setForm({
                        ...form,
                        role: nextRole,
                        permissions: [...DEFAULT_PLATFORM_ROLE_PERMISSIONS[nextRole]],
                      });
                    }}
                    className="erp-select"
                  >
                    <option value="Platform Manager">Platform Manager</option>
                    <option value="Platform HR">Platform HR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Login Username *</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="erp-input font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {editing ? 'New Password (optional)' : 'Password *'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder={editing ? 'Leave blank to keep current' : 'Min 6 chars'}
                      className="erp-input pl-8 font-mono"
                      required={!editing}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="text"
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    placeholder="017XXXXXXXX"
                    className="erp-input font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email (optional)</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="erp-input"
                  />
                </div>
              </div>

              {/* Shop Scope */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">Shop Access Scope</span>
                  <div className="erp-segmented">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, scopeAll: true })}
                      className={`erp-segment-btn ${form.scopeAll ? 'erp-segment-active' : 'erp-segment-idle'}`}
                    >
                      Any / All Shops
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, scopeAll: false })}
                      className={`erp-segment-btn ${!form.scopeAll ? 'erp-segment-active' : 'erp-segment-idle'}`}
                    >
                      Specific Shops Only
                    </button>
                  </div>
                </div>
                {!form.scopeAll && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                    {realShops.map((s) => {
                      const checked = form.assignedShopIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setForm((prev) => ({
                                  ...prev,
                                  assignedShopIds: [...prev.assignedShopIds, s.id],
                                }));
                              } else {
                                setForm((prev) => ({
                                  ...prev,
                                  assignedShopIds: prev.assignedShopIds.filter((id) => id !== s.id),
                                }));
                              }
                            }}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          <span className="truncate font-medium text-slate-800">
                            {s.name} ({s.shopCode})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Granular Permissions */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">
                  Delegated Permissions (Developer Audited)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PLATFORM_PERMISSIONS_META.map((perm) => {
                    const checked = form.permissions.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-white border border-slate-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setForm((prev) => ({
                                ...prev,
                                permissions: [...prev.permissions, perm.key],
                              }));
                            } else {
                              setForm((prev) => ({
                                ...prev,
                                permissions: prev.permissions.filter((p) => p !== perm.key),
                              }));
                            }
                          }}
                          className="mt-0.5 rounded border-slate-300 text-emerald-700"
                        />
                        <div>
                          <div className="text-xs font-medium text-slate-900">{perm.label}</div>
                          <div className="text-[10px] text-slate-500">{perm.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="erp-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="erp-btn-primary">
                  {busy ? 'Saving...' : editing ? 'Update Account' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
