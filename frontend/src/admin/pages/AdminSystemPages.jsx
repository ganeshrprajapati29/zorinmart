import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Copy, Download, KeyRound, Lock, LogOut, Plus, ShieldCheck, Unlock, UserPlus, XCircle } from 'lucide-react';
import { adminApi, adminAuthApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { DeleteRecordButton, RecordActions } from '@/admin/components/RecordEditor';
import { AdminChangePasswordForm } from '@/admin/auth/AdminAuthPages';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Navigation';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { cn, formatDate, formatNumber } from '@/lib/formatters';

const when = (d) => (d ? formatDate(d, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const fail = (e) => toast.error(e.message);

// ================================================================ Staff

export function StaffPage() {
  const me = useAdminStore((s) => s.admin);
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: ['admin', 'staff'], queryFn: () => adminApi.get('/staff') });
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => adminApi.get('/roles') });
  const [inviting, setInviting] = useState(false);
  const [invited, setInvited] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'staff'] });
  const act = async (fn, msg) => {
    try {
      await fn();
      toast.success(msg);
      refresh();
    } catch (e) {
      fail(e);
    }
  };
  if (staff.isError) return <ErrorState error={staff.error} onRetry={staff.refetch} />;
  const roleList = roles.data?.roles || [];
  return (
    <>
      <AdminHeader title="Staff" description="People with access to this console. Each person signs in with their own email and password." actions={<Button onClick={() => setInviting(true)}><UserPlus className="size-4" /> Invite staff</Button>} />
      {staff.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[920px] text-sm">
            <thead className="border-b border-gray-200 bg-gray-50"><tr><th className={thCls}>Person</th><th className={thCls}>Role</th><th className={thCls}>Security</th><th className={thCls}>Last sign-in</th><th className={thCls} /></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {staff.data.map((s) => (
                <tr key={s.id} className={cn(s.status === 'disabled' && 'opacity-60')}>
                  <td className={tdCls}><p className="font-semibold">{s.name}{String(s.id) === String(me.id) && <span className="ml-1 text-xs text-gray-500">(you)</span>}</p><p className="text-xs text-gray-500">{s.email}</p></td>
                  <td className={tdCls}>
                    <Select className="w-52" value={s.role} disabled={String(s.id) === String(me.id)} onChange={(e) => act(() => adminApi.patch(`/staff/${s.id}`, { roleKey: e.target.value }), 'Role updated')} aria-label={`Role for ${s.name}`}>
                      {roleList.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                    </Select>
                  </td>
                  <td className={tdCls}>
                    <p className={cn('flex items-center gap-1 text-xs font-semibold', s.mfaEnabled ? 'text-green-700' : 'text-amber-700')}>{s.mfaEnabled ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />} {s.mfaEnabled ? '2FA on' : 'Password sign-in'}</p>
                    {s.mustChangePassword && <p className="text-xs text-amber-700">Temporary password</p>}
                    {s.locked && <p className="text-xs font-semibold text-red-600">Locked (failed attempts)</p>}
                    <p className="text-xs text-gray-500">{s.activeSessions} active sessions</p>
                  </td>
                  <td className={tdCls}>{when(s.lastLoginAt)}</td>
                  <td className={tdCls}>
                    {String(s.id) !== String(me.id) && (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <RecordActions resource="staff" row={{ ...s, _id: s.id }} />
                        <DeleteRecordButton resource="staff" id={s.id} name={`${s.name}'s staff access`} permission="staff.manage" />
                        {s.locked && <Button size="sm" variant="outline" onClick={() => act(() => adminApi.post(`/staff/${s.id}/unlock`), 'Unlocked')}><Unlock className="size-4" /></Button>}
                        <Button size="sm" variant="outline" onClick={() => act(() => adminApi.post(`/staff/${s.id}/revoke-sessions`), 'Signed out everywhere')} aria-label="Sign out everywhere"><LogOut className="size-4" /></Button>
                        {me.role === 'super_admin' && s.mfaEnabled && <Button size="sm" variant="outline" onClick={() => window.confirm(`Reset 2FA for ${s.name}? They will set it up again at next sign-in.`) && act(() => adminApi.post(`/staff/${s.id}/reset-mfa`), '2FA reset')}>Reset 2FA</Button>}
                        <Button size="sm" variant="ghost" onClick={() => act(() => adminApi.patch(`/staff/${s.id}`, { status: s.status === 'disabled' ? 'active' : 'disabled' }), s.status === 'disabled' ? 'Access restored' : 'Access disabled')}>{s.status === 'disabled' ? 'Enable' : 'Disable'}</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <InviteModal open={inviting} roles={roleList} onClose={() => setInviting(false)} onInvited={(r) => { setInviting(false); setInvited(r); refresh(); }} />
      <Modal open={!!invited} onClose={() => setInvited(null)} title="Invitation created" className="max-w-lg">
        {invited && (
          <div className="space-y-3 text-sm">
            <p>{invited.emailed ? 'An invitation email was sent.' : 'Email is not configured, so share these details securely (not over public chat):'}</p>
            <div className="rounded-xl bg-gray-50 p-4 font-mono text-xs leading-6">Login: {invited.loginUrl}<br />Email: {invited.email}<br />Temporary password: {invited.tempPassword}</div>
            <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(`Login: ${invited.loginUrl}\nEmail: ${invited.email}\nTemporary password: ${invited.tempPassword}`); toast.success('Copied'); }}><Copy className="size-4" /> Copy</Button>
            <p className="text-xs text-gray-500">This password is shown only once. On first sign-in they must set a new password.</p>
          </div>
        )}
      </Modal>
    </>
  );
}

function InviteModal({ open, roles, onClose, onInvited }) {
  const [f, setF] = useState({ name: '', email: '', roleKey: 'support_agent' });
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Invite staff member" className="max-w-lg">
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { onInvited(await adminApi.post('/staff', f)); setF({ name: '', email: '', roleKey: 'support_agent' }); } catch (err) { fail(err); } finally { setBusy(false); } }}>
        <Field label="Full name" required>{(a) => <Input {...a} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <Field label="Work email" required>{(a) => <Input {...a} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
        <Field label="Role" hint={roles.find((r) => r.key === f.roleKey)?.description}>{(a) => <Select {...a} value={f.roleKey} onChange={(e) => setF({ ...f, roleKey: e.target.value })}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select>}</Field>
        <Button type="submit" loading={busy} className="w-full">Create invitation</Button>
      </form>
    </Modal>
  );
}

// ================================================================ Roles & permission matrix

export function RolesPage() {
  const admin = useAdminStore((s) => s.admin);
  const canEdit = adminCan(admin, 'roles.manage');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => adminApi.get('/roles') });
  const [creating, setCreating] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  const { roles, permissions } = q.data;
  const toggle = async (role, perm) => {
    const next = role.permissions.includes(perm) ? role.permissions.filter((p) => p !== perm) : [...role.permissions, perm];
    try {
      await adminApi.patch(`/roles/${role.key}`, { permissions: next });
      qc.invalidateQueries({ queryKey: ['admin', 'roles'] });
    } catch (e) {
      fail(e);
    }
  };
  return (
    <>
      <AdminHeader title="Roles & permissions" description="Permission matrix enforced by the API on every request. Super admin always has everything. Changes apply within 30 seconds." actions={canEdit && <Button onClick={() => setCreating(true)}><Plus className="size-4" /> Custom role</Button>} />
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="text-xs">
          <thead className="sticky top-0 bg-gray-50">
            <tr>
              <th className="sticky left-0 z-10 min-w-56 bg-gray-50 px-4 py-3 text-left font-semibold text-gray-600">Permission</th>
              {roles.map((r) => <th key={r.key} className="min-w-28 px-2 py-3 text-center font-semibold text-gray-700">{r.name}<span className="block font-normal text-gray-400">{r.members} staff</span>{!r.system && <><Button size="sm" variant="outline" disabled={!canEdit} onClick={() => setEditingRole(r)}>Edit</Button><DeleteRecordButton resource="roles" id={r.key} name={r.name} permission="roles.manage" /></>}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {Object.entries(permissions).map(([perm, label]) => (
              <tr key={perm}>
                <td className="sticky left-0 bg-white px-4 py-2"><span className="font-medium text-gray-800">{label}</span><span className="block font-mono text-[10px] text-gray-400">{perm}</span></td>
                {roles.map((r) => (
                  <td key={r.key} className="px-2 py-2 text-center">
                    <input type="checkbox" aria-label={`${r.name}: ${label}`} className="size-4 accent-[#F57300]" checked={r.key === 'super_admin' || r.permissions.includes(perm)} disabled={!canEdit || r.key === 'super_admin'} onChange={() => toggle(r, perm)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CreateRole open={creating} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); qc.invalidateQueries({ queryKey: ['admin', 'roles'] }); }} />
      {editingRole && <CreateRole open role={editingRole} onClose={() => setEditingRole(null)} onCreated={() => { setEditingRole(null); qc.invalidateQueries({ queryKey: ['admin', 'roles'] }); }} />}
    </>
  );
}

function CreateRole({ open, onClose, onCreated, role }) {
  const [f, setF] = useState({ key: role?.key || '', name: role?.name || '', description: role?.description || '' });
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={role ? 'Edit custom role' : 'New custom role'} className="max-w-lg">
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { if (role) await adminApi.patch(`/roles/${role.key}`, { name: f.name, description: f.description }); else await adminApi.post('/roles', { ...f, permissions: ['dashboard.view'] }); toast.success(role ? 'Role updated' : 'Role created — tick its permissions in the matrix'); onCreated(); } catch (err) { fail(err); } finally { setBusy(false); } }}>
        <Field label="Name" required>{(a) => <Input {...a} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, key: f.key || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') })} />}</Field>
        <Field label="Key" hint="lowercase_with_underscores">{(a) => <Input {...a} disabled={!!role} value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} />}</Field>
        <Field label="Description">{(a) => <Input {...a} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        <Button type="submit" loading={busy} className="w-full">{role ? 'Save' : 'Create'}</Button>
      </form>
    </Modal>
  );
}

// ================================================================ Audit logs

export function AuditLogsPage() {
  const [filters, setFilters] = useState({ q: '', action: '', outcome: '', page: 1 });
  const q = useQuery({ queryKey: ['admin', 'audit', filters], queryFn: () => adminApi.list('/audit-logs', { ...filters, q: filters.q || undefined, action: filters.action || undefined, outcome: filters.outcome || undefined }), placeholderData: keepPreviousData });
  return (
    <>
      <AdminHeader title="Audit logs" description="Every admin sign-in, failed attempt and change. Logs are append-only." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="w-64" placeholder="Actor email, summary or record id" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })} aria-label="Search" />
        <Select className="w-52" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value, page: 1 })} aria-label="Action">
          <option value="">All actions</option><option value="admin.login">Sign-ins</option><option value="admin.">Admin changes</option><option value="staff.">Staff</option><option value="report.export">Exports</option><option value="admin.mfa">2FA</option>
        </Select>
        <Select className="w-40" value={filters.outcome} onChange={(e) => setFilters({ ...filters, outcome: e.target.value, page: 1 })} aria-label="Outcome"><option value="">Any outcome</option><option value="success">Success</option><option value="failure">Failure</option></Select>
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : !q.data.data.length ? <EmptyState title="No matching events" /> : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="border-b border-gray-200 bg-gray-50"><tr><th className={thCls}>Time</th><th className={thCls}>Actor</th><th className={thCls}>Action</th><th className={thCls}>Details</th><th className={thCls}>IP</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {q.data.data.map((l) => (
                  <tr key={l._id} className={cn(l.outcome === 'failure' && 'bg-red-50/50')}>
                    <td className={cn(tdCls, 'whitespace-nowrap text-xs')}>{when(l.createdAt)}</td>
                    <td className={tdCls}><p className="text-xs font-semibold">{l.actorEmail || '—'}</p><p className="text-[11px] text-gray-500">{l.actorRole}</p></td>
                    <td className={tdCls}><span className="font-mono text-xs">{l.action}</span>{l.outcome === 'failure' && <span className="ml-1 rounded bg-red-100 px-1 text-[10px] font-bold text-red-700">FAILED</span>}</td>
                    <td className={cn(tdCls, 'text-xs text-gray-700')}>{l.summary}{l.entityId && <span className="block text-gray-400">{l.entity} {l.entityId}</span>}{l.changes && <span className="block font-mono text-[10px] text-gray-400">{JSON.stringify(l.changes)}</span>}</td>
                    <td className={cn(tdCls, 'text-xs text-gray-500')}>{l.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={filters.page} totalPages={q.data.meta.totalPages} onChange={(page) => setFilters({ ...filters, page })} className="mt-6" />
        </>
      )}
    </>
  );
}

// ================================================================ My security

export function SecurityPage() {
  const admin = useAdminStore((s) => s.admin);
  const qc = useQueryClient();
  const sessions = useQuery({ queryKey: ['admin', 'my-sessions'], queryFn: adminAuthApi.sessions });
  const [codes, setCodes] = useState(null);
  const [totp, setTotp] = useState('');
  return (
    <>
      <AdminHeader title="My security" description={`${admin.email} · ${admin.roleName}`} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Active sessions" description="Sign out devices you don't recognise.">
          {sessions.isLoading ? <Skeleton className="h-32" /> : (
            <ul className="divide-y divide-gray-100 text-sm">
              {sessions.data?.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span><span className="font-semibold">{s.ip}</span>{s.current && <span className="ml-2 rounded bg-green-100 px-1.5 text-xs font-semibold text-green-800">This device</span>}<span className="block max-w-sm truncate text-xs text-gray-500">{s.userAgent} · {when(s.createdAt)}</span></span>
                  {!s.current && <Button size="sm" variant="outline" onClick={async () => { await adminAuthApi.revokeSession(s.id).catch(fail); qc.invalidateQueries({ queryKey: ['admin', 'my-sessions'] }); }}>Sign out</Button>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {admin?.mfaEnabled && (
        <Panel title="Two-factor authentication" description="Enabled. Generate new recovery codes if you used or lost the old ones.">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-green-700"><ShieldCheck className="size-4" /> Authenticator app active</p>
          {codes ? (
            <>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-gray-50 p-3 font-mono text-sm">{codes.map((c) => <span key={c}>{c}</span>)}</div>
              <p className="mt-2 text-xs text-gray-500">Old codes no longer work. Store these safely.</p>
            </>
          ) : (
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); try { const r = await adminAuthApi.recoveryCodes(totp); setCodes(r.recoveryCodes); } catch (err) { fail(err); } }}>
              <Input placeholder="6-digit code" inputMode="numeric" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} aria-label="Authenticator code" />
              <Button type="submit" variant="outline" size="md"><KeyRound className="size-4" /> New codes</Button>
            </form>
          )}
        </Panel>
        )}
        <Panel title="Change password" description="Other sessions are signed out after a change."><AdminChangePasswordForm onDone={() => toast.success('Password changed')} /></Panel>
      </div>
    </>
  );
}

// ================================================================ System health

function Row({ k, v, ok }) {
  return <div className="flex justify-between gap-3 py-1.5 text-sm"><span className="text-gray-500">{k}</span><span className={cn('font-semibold', ok === true && 'text-green-700', ok === false && 'text-red-600')}>{v}</span></div>;
}

function Block({ title, data }) {
  return (
    <Panel title={title}>
      {!data || !Object.keys(data).length ? <p className="text-sm text-gray-400">No records</p> : <ul className="space-y-1 text-sm">{Object.entries(data).map(([k, v]) => <li key={k} className="flex justify-between"><span className="text-gray-600 capitalize">{String(k).replace('_', ' ')}</span><span className="font-semibold">{formatNumber(v)}</span></li>)}</ul>}
    </Panel>
  );
}

export function SystemHealthPage() {
  const q = useQuery({ queryKey: ['admin', 'health'], queryFn: () => adminApi.get('/system/health'), refetchInterval: 30_000 });
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-64 rounded-2xl" />;
  const h = q.data;
  return (
    <>
      <AdminHeader title="System health" description={`Checked ${when(h.checkedAt)} · auto-refreshes every 30 s`} />
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="API"><Row k="Status" v="Running" ok /><Row k="Uptime" v={`${Math.floor(h.api.uptimeSeconds / 3600)} h ${Math.floor((h.api.uptimeSeconds % 3600) / 60)} m`} /><Row k="Memory" v={`${h.api.memoryMb} MB`} /><Row k="Node" v={h.api.node} /><Row k="Environment" v={h.api.env} /></Panel>
        <Panel title="Database"><Row k="MongoDB" v="Connected" ok /><Row k="Latency" v={`${h.database.latencyMs} ms`} /><Row k="Database" v={h.database.name} /></Panel>
        <Panel title="Storage"><Row k="Media files" v={formatNumber(h.storage.mediaCount)} />{h.storage.disk && <Row k="Disk free" v={`${h.storage.disk.freeGb} / ${h.storage.disk.totalGb} GB`} ok={h.storage.disk.freeGb > 5} />}</Panel>
        <Panel title="Integrations">
          <Row k="OTP SMS (APITxT)" v={h.services.sms ? 'Active' : 'Not configured'} ok={h.services.sms} />
          <Row k="Email (SMTP)" v={h.services.email ? 'Active' : 'Not configured'} ok={h.services.email} />
          <Row k="Push (Firebase)" v={h.services.push ? 'Active' : 'Not configured'} ok={h.services.push} />
          <Row k="Payments" v={h.services.payments} ok={false} />
          <Row k="Redis" v={h.services.redis} />
        </Panel>
        <Panel title="Security"><Row k="Active admin sessions" v={h.security.activeAdminSessions} /><Row k="Failed events (24 h)" v={h.security.failedEvents24h} ok={h.security.failedEvents24h < 20} /><Row k="Idle timeout" v={`${h.security.idleTimeoutMinutes} min`} /><Row k="Max session" v={`${h.security.maxSessionHours} h`} /><Row k="2FA" v={h.security.mfaRequired ? 'Required for all staff' : 'Off (email + password)'} ok={h.security.mfaRequired} /></Panel>
      </div>
    </>
  );
}

// ================================================================ Reports & export

const DATASETS = [['users', 'Users'], ['sellers', 'Sellers'], ['products', 'Products'], ['requirements', 'Requirements (RFQ)'], ['enquiries', 'Enquiries'], ['loans', 'Loan referrals'], ['logistics', 'Truck bookings'], ['contacts', 'Contact requests']];

export function ReportsPage() {
  const admin = useAdminStore((s) => s.admin);
  const canExport = adminCan(admin, 'reports.export');
  const [range, setRange] = useState({ from: '', to: '' });
  const params = { from: range.from || undefined, to: range.to ? `${range.to}T23:59:59` : undefined };
  const q = useQuery({ queryKey: ['admin', 'reports', range], queryFn: () => adminApi.get('/reports/summary', params) });
  const [busy, setBusy] = useState('');
  const exportCsv = async (ds) => {
    setBusy(ds);
    try {
      await adminApi.download(`/reports/export/${ds}`, params, `zorinmart-${ds}.csv`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <AdminHeader title="Reports" description="Counts by status for the selected period. Exports are logged in the audit trail and need the export permission." />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Field label="From">{(a) => <Input {...a} type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />}</Field>
        <Field label="To">{(a) => <Input {...a} type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />}</Field>
        {(range.from || range.to) && <Button variant="ghost" onClick={() => setRange({ from: '', to: '' })}>All time</Button>}
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Block title="Users by status" data={q.data.users} /><Block title="Sellers by verification" data={q.data.sellers} /><Block title="Products by status" data={q.data.products} /><Block title="RFQs by moderation" data={q.data.requirements} />
          <Block title="Enquiries by status" data={q.data.enquiries} /><Block title="Loan referrals" data={q.data.loans} /><Block title="Truck bookings" data={q.data.logistics} /><Block title="Contact requests by topic" data={q.data.contacts} />
        </div>
      )}
      <Panel title="Export CSV" className="mt-6" description={canExport ? 'Opens in Excel or Google Sheets.' : 'Your role cannot export data.'}>
        <div className="flex flex-wrap gap-2">
          {DATASETS.map(([k, l]) => <Button key={k} variant="outline" size="sm" disabled={!canExport} loading={busy === k} onClick={() => exportCsv(k)}>{canExport ? <Download className="size-4" /> : <Lock className="size-4" />} {l}</Button>)}
        </div>
      </Panel>
    </>
  );
}


