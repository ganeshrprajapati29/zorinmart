import { useCallback, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { formatDate, formatPrice } from '@/lib/formatters';

export function OperationsRecordsPage({ module }) {
  return <Records key={module} module={module} />;
}

function Records({ module }) {
  const [filters, setFilters] = useState({ q: '', status: '', page: 1 });
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const qc = useQueryClient();
  const endpoint = `/operations/${module}`;
  const query = useQuery({ queryKey: ['admin', 'operations', module, filters], queryFn: () => adminApi.list(endpoint, filters), placeholderData: keepPreviousData });
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (query.isPending) return <Skeleton className="h-72 rounded-2xl" />;
  const config = query.data.meta.config;
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const remove = async (row) => {
    if (!window.confirm(`Permanently delete “${row.title}”?`)) return;
    setDeleting(row._id);
    try {
      await adminApi.remove(`${endpoint}/${row._id}`);
      if (query.data.data.length === 1 && filters.page > 1) setFilters((f) => ({ ...f, page: f.page - 1 }));
      await refresh(); toast.success('Record deleted');
    } catch (err) { toast.error(err.message); } finally { setDeleting(null); }
  };
  return <>
    <AdminHeader title={config.title} description={config.description} actions={<Button onClick={() => setEditing({})}><Plus className="size-4" /> Add record</Button>} />
    <Panel>
      <div className="mb-4 flex flex-wrap gap-3">
        <Select aria-label="Filter status" className="w-48" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}>
          <option value="">All statuses</option>{config.statuses.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
        </Select>
        <form className="ml-auto flex gap-2" onSubmit={(e) => { e.preventDefault(); setFilters({ ...filters, q: term, page: 1 }); }}>
          <Input aria-label="Search records" placeholder="Search title, reference or party" value={term} onChange={(e) => setTerm(e.target.value)} />
          <Button variant="outline" type="submit" aria-label="Search"><Search className="size-4" /></Button>
        </form>
      </div>
      {!query.data.data.length ? <EmptyState title="No matching records" description="Add a record to get started, or change the filters." /> : <div className="overflow-x-auto">
        <table className="w-full min-w-[750px] text-sm">
          <thead><tr><th className={thCls}>Record</th><th className={thCls}>Party</th><th className={thCls}>Status</th>{config.money && <th className={thCls}>Amount</th>}<th className={thCls}>Updated</th><th className={thCls}>Actions</th></tr></thead>
          <tbody className="divide-y divide-gray-100">{query.data.data.map((row) => <tr key={row._id}>
            <td className={tdCls}><p className="font-semibold">{row.title}</p><p className="text-xs text-gray-500">{row.reference}</p>{row.notes && <p className="mt-1 max-w-sm whitespace-pre-line text-xs text-gray-600">{row.notes}</p>}
              {config.fields.filter((key) => row.details?.[key]).map((key) => <p key={key} className="mt-1 max-w-sm whitespace-pre-line text-xs text-gray-500"><span className="font-semibold">{key}:</span> {row.details[key]}</p>)}
            </td>
            <td className={tdCls}>{row.party || '—'}</td><td className={`${tdCls} capitalize`}>{row.status.replaceAll('_', ' ')}</td>
            {config.money && <td className={tdCls}>{row.amountMinor != null ? formatPrice(row.amountMinor) : '—'}</td>}
            <td className={tdCls}>{formatDate(row.updatedAt)}</td>
            <td className={tdCls}><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setEditing(row)} aria-label={`Edit ${row.title}`}><Pencil className="size-4" /> Edit</Button><Button size="sm" variant="ghost" className="text-red-600" loading={deleting === row._id} onClick={() => remove(row)} aria-label={`Delete ${row.title}`}><Trash2 className="size-4" /></Button></div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <Pagination page={filters.page} totalPages={query.data.meta.totalPages} onChange={(page) => setFilters({ ...filters, page })} className="mt-4" />
      <p className="mt-2 text-xs text-gray-500">{query.data.meta.total} total records</p>
    </Panel>
    {editing && <Editor config={config} row={editing} endpoint={endpoint} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); setFilters({ q: '', status: '', page: 1 }); setTerm(''); await refresh(); }} />}
  </>;
}

function Editor({ config, row, endpoint, onClose, onSaved }) {
  const [values, setValues] = useState({ title: row.title || '', reference: row.reference || '', party: row.party || '', status: row.status || config.statuses[0], amount: row.amountMinor == null ? '' : row.amountMinor / 100, notes: row.notes || '', details: Object.fromEntries(config.fields.map((key) => [key, row.details?.[key] || ''])) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const input = (key) => ({ value: values[key], onChange: (e) => setValues({ ...values, [key]: e.target.value }) });
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    const { amount, ...body } = values;
    if (config.money) body.amountMinor = amount === '' ? null : Math.round(Number(amount) * 100);
    try {
      if (row._id) await adminApi.patch(`${endpoint}/${row._id}`, body);
      else await adminApi.post(endpoint, body);
      await onSaved(); toast.success('Record saved');
    } catch (err) { setError(err.details?.map((d) => `${d.path}: ${d.message}`).join(' · ') || err.message); } finally { setBusy(false); }
  };
  return <Modal open title={row._id ? 'Edit record' : 'Add record'} onClose={close} className="max-w-2xl">
    <form onSubmit={save} className="grid max-h-[72vh] gap-4 overflow-y-auto p-1 sm:grid-cols-2">
      <Field label="Title" required>{(a) => <Input {...a} {...input('title')} required minLength={2} maxLength={160} />}</Field>
      <Field label="Reference">{(a) => <Input {...a} {...input('reference')} maxLength={120} />}</Field>
      <Field label="Customer / business">{(a) => <Input {...a} {...input('party')} maxLength={160} />}</Field>
      <Field label="Status">{(a) => <Select {...a} {...input('status')}>{config.statuses.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</Select>}</Field>
      {config.money && <Field label="Amount (INR)">{(a) => <Input {...a} {...input('amount')} type="number" min={0} max={10000000000} step="0.01" />}</Field>}
      {config.fields.map((key) => <Field key={key} label={key}>{(a) => <Textarea {...a} rows={2} maxLength={2000} value={values.details[key]} onChange={(e) => setValues({ ...values, details: { ...values.details, [key]: e.target.value } })} />}</Field>)}
      <Field label="Notes" className="sm:col-span-2">{(a) => <Textarea {...a} {...input('notes')} rows={3} maxLength={4000} />}</Field>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
    </form>
  </Modal>;
}
