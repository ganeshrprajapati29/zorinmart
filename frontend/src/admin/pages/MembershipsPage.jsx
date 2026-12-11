import { useCallback, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/admin/adminApi';
import { AdminHeader, Panel } from '@/admin/components/AdminUI';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { formatDate } from '@/lib/formatters';

export function MembershipsPage() {
  const [filters, setFilters] = useState({ q: '', page: 1 }); const [editing, setEditing] = useState(null); const [busyId, setBusyId] = useState(null);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['admin', 'memberships', filters], queryFn: () => adminApi.list('/memberships', filters), placeholderData: keepPreviousData });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  return <>
    <AdminHeader title="Subscriptions & lead access" description="Assign or renew a member's active plan. Its live lead quota applies on the website and app. Free default plans are assigned automatically to matching users." actions={<><Button variant="outline" to="/admin/plans">Manage plans</Button><Button onClick={() => setEditing({})}>Assign plan</Button></>} />
    <Panel>
      <Input className="mb-4 max-w-sm" aria-label="Search members" placeholder="Search member name, email or phone" value={filters.q} onChange={(e) => setFilters({ q: e.target.value, page: 1 })} />
      {query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : query.isPending ? <Skeleton className="h-64" /> : !query.data.data.length ? <EmptyState title="No subscriptions yet" description="Assign a plan, or configure a free default plan under Plans." /> : <div className="space-y-3">{query.data.data.map((row) => {
        const active = row.status === 'active' && row.planId?.isActive && (!row.expiresAt || new Date(row.expiresAt) > new Date());
        return <article key={row._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div><h2 className="font-semibold">{row.userId?.name || 'Deleted user'}</h2><p className="text-sm text-gray-600">{row.userId?.email} · {row.userId?.phone}</p><p className="mt-1 text-sm">{row.planId?.name || 'Unavailable plan'} · {(row.planId?.leadQuota?.quantity || 0) + (row.planId?.freeLeads || 0)} leads / {row.planId?.leadQuota?.period || 'term'} · {active ? 'Active' : 'Inactive'} · {row.origin === 'default' ? 'Automatic free plan' : 'Assigned by admin'}</p><p className="text-xs text-gray-500">Start: {formatDate(row.startedAt)} · Expiry: {row.expiresAt ? formatDate(row.expiresAt) : 'Ongoing free membership'}</p>{row.note && <p className="text-sm">{row.note}</p>}</div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setEditing(row)}>Change / renew plan</Button>{row.status === 'active' && row.origin !== 'default' && <Button size="sm" variant="ghost" className="text-red-600" loading={busyId === row._id} onClick={async () => {
          if (!window.confirm('Cancel this assignment? The user falls back to their configured free plan, if available.')) return;
          setBusyId(row._id); try { await adminApi.remove(`/memberships/${row._id}`); await refresh(); toast.success('Subscription cancelled'); } catch (err) { toast.error(err.message); } finally { setBusyId(null); }
        }}>Cancel</Button>}</div></article>;
      })}</div>}
      {query.data && <Pagination page={filters.page} totalPages={query.data.meta.totalPages} onChange={(page) => setFilters({ ...filters, page })} className="mt-4" />}
    </Panel>
    {editing && <AssignPlan row={editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await refresh(); }} />}
  </>;
}

function AssignPlan({ row, onClose, onSaved }) {
  const [term, setTerm] = useState(row.userId?.email || ''); const [values, setValues] = useState({ userId: row.userId?._id || '', planId: row.planId?._id || '', startedAt: '', expiresAt: '', note: '' }); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const users = useQuery({ queryKey: ['admin', 'membership-users', term], queryFn: () => adminApi.get('/membership-users', { q: term }) });
  const plans = useQuery({ queryKey: ['admin', 'plans'], queryFn: () => adminApi.get('/plans') });
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const selected = users.data?.find((u) => u._id === values.userId) || row.userId;
  const audience = ['seller', 'logistics', 'provider'].find((r) => selected?.roles?.includes(r)) || 'buyer';
  const planOptions = (plans.data || []).filter((p) => p.isActive && ['all', audience].includes(p.audience));
  const set = (key) => ({ value: values[key], onChange: (e) => setValues({ ...values, [key]: e.target.value, ...(key === 'userId' ? { planId: '' } : {}) }) });
  return <Modal open onClose={close} title="Assign / renew plan" className="max-w-xl"><form className="space-y-4" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await adminApi.post('/memberships', { ...values, startedAt: values.startedAt ? new Date(values.startedAt).toISOString() : undefined, expiresAt: values.expiresAt ? new Date(values.expiresAt).toISOString() : undefined }); await onSaved(); toast.success('Plan assigned'); } catch (err) { setError(err.details?.map((d) => d.message).join(' · ') || err.message); } finally { setBusy(false); }
  }}>
    <p className="text-sm text-gray-600">Assigning or renewing starts a fresh lead allowance. Leave dates blank to start now and use the plan's duration.</p>
    <Field label="Search user">{(a) => <Input {...a} placeholder="Name, email or phone" value={term} onChange={(e) => setTerm(e.target.value)} />}</Field>
    <Field label="Member" required>{(a) => <Select {...a} {...set('userId')} required><option value="">Select user</option>{values.userId && !users.data?.some((u) => u._id === values.userId) && <option value={values.userId}>{row.userId?.name || 'Selected user'}</option>}{(users.data || []).map((u) => <option key={u._id} value={u._id}>{u.name} · {u.email || u.phone}</option>)}</Select>}</Field>
    <Field label={`Plan (${audience})`} required>{(a) => <Select {...a} {...set('planId')} required><option value="">Select plan</option>{planOptions.map((p) => <option key={p._id} value={p._id}>{p.name} · {(p.leadQuota?.quantity || 0) + (p.freeLeads || 0)} leads/{p.leadQuota?.period || 'term'}</option>)}</Select>}</Field>
    <Field label="Start (optional)">{(a) => <Input {...a} {...set('startedAt')} type="datetime-local" />}</Field><Field label="Expiry (optional)">{(a) => <Input {...a} {...set('expiresAt')} type="datetime-local" />}</Field>
    <Field label="Admin note">{(a) => <Textarea {...a} {...set('note')} maxLength={1000} />}</Field>
    {(users.isError || plans.isError) && <p className="text-red-600">{users.error?.message || plans.error?.message}</p>}{error && <p role="alert" className="text-red-600">{error}</p>}
    <Button type="submit" loading={busy}>Assign plan</Button>
  </form></Modal>;
}
