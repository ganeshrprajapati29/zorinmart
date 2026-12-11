import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi, adminCan, adminHttp, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { INDIA_STATES } from '@/lib/constants';
import { cn, formatDate } from '@/lib/formatters';

const LEAD_SOURCES = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['google', 'Google'], ['website', 'Website'], ['whatsapp', 'WhatsApp'], ['indiamart', 'IndiaMART'], ['tradeindia', 'TradeIndia'], ['other', 'Other']];
const LEAD_STATUSES = [
  ['new', 'New', 'bg-green-600 text-white'], ['follow_up', 'Follow Up', 'bg-amber-400 text-amber-950'], ['in_progress', 'In Progress', 'bg-blue-600 text-white'],
  ['converted', 'Converted', 'bg-emerald-700 text-white'], ['not_interested', 'Not Interested', 'bg-red-500 text-white'], ['rejected', 'Rejected', 'bg-gray-500 text-white'],
];
const STATUS_CARD = { new: 'border-green-200 bg-green-50', follow_up: 'border-amber-200 bg-amber-50', in_progress: 'border-blue-200 bg-blue-50', converted: 'border-emerald-200 bg-emerald-50', not_interested: 'border-red-200 bg-red-50', rejected: 'border-gray-200 bg-gray-50' };
const LEAD_FOR = [['', 'All'], ['manufacturer', 'Manufacturer'], ['dealer', 'Dealer']];
const sourceLabel = Object.fromEntries(LEAD_SOURCES);
const statusOf = (s) => LEAD_STATUSES.find(([k]) => k === (s || 'new')) || LEAD_STATUSES[0];
const STATES = Object.keys(INDIA_STATES);

function useCategoryTree() {
  const q = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => adminApi.get('/categories'), staleTime: 5 * 60_000 });
  return q.data || [];
}
const leadCategories = (row) => {
  const names = (row.categoryIds?.length ? row.categoryIds : [row.categoryId]).filter(Boolean).map((c) => c.name).filter(Boolean);
  return [...names, row.categoryOther].filter(Boolean);
};

function StatusSelect({ row, canEdit, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [, label, cls] = statusOf(row.crmStatus);
  if (!canEdit) return <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', cls)}>{label}</span>;
  return (
    <select aria-label={`Status of ${row.contact?.name}`} disabled={busy} value={row.crmStatus || 'new'} className={cn('cursor-pointer rounded-full border-0 px-2.5 py-1 text-xs font-semibold', cls)}
      onChange={async (e) => {
        setBusy(true);
        try { await adminApi.patch(`/leads/${row._id}/status`, { crmStatus: e.target.value }); await onChanged(); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
      }}>
      {LEAD_STATUSES.map(([k, l]) => <option key={k} value={k} className="bg-white text-gray-900">{l}</option>)}
    </select>
  );
}

export function LeadsPage() {
  const empty = { q: '', crmStatus: '', leadSource: '', leadFor: '', categoryId: '', state: '', status: '', page: 1 };
  const [filters, setFilters] = useState(empty);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const admin = useAdminStore((s) => s.admin);
  const canEdit = adminCan(admin, 'leads.moderate');
  const qc = useQueryClient();
  const categories = useCategoryTree();
  const params = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')), [filters]);
  const query = useQuery({ queryKey: ['admin', 'leads', params], queryFn: () => adminApi.list('/leads', params), placeholderData: keepPreviousData });
  const refresh = async () => { setSelected(new Set()); await qc.invalidateQueries({ queryKey: ['admin', 'leads'] }); };
  const set = (patch) => { setSelected(new Set()); setFilters((f) => ({ ...f, ...patch, page: patch.page ?? 1 })); };
  const counts = query.data?.meta?.counts || {};
  const rows = query.data?.data || [];
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r._id));

  const exportLeads = () => adminApi.download('/leads/export', { ...params, page: undefined }, `zorinmart-leads-${new Date().toISOString().slice(0, 10)}.xlsx`).catch((e) => toast.error(e.message));
  const template = (format) => adminApi.download('/leads/import-template', format === 'facebook' ? { format } : undefined, format === 'facebook' ? 'zorinmart-facebook-lead-template.xlsx' : 'zorinmart-lead-template.xlsx').catch((e) => toast.error(e.message));
  const bulk = async (action, crmStatus) => {
    if (action === 'delete' && !window.confirm(`Delete ${selected.size} selected leads? This cannot be undone.`)) return;
    setBulkBusy(true);
    try {
      const r = await adminApi.post('/leads/bulk', { ids: [...selected], action, crmStatus });
      toast.success(action === 'delete' ? `${r.deleted} leads deleted` : `${r.updated} leads updated`);
      await refresh();
    } catch (e) { toast.error(e.message); } finally { setBulkBusy(false); }
  };
  const remove = async (row) => {
    if (!window.confirm(`Delete the lead from ${row.contact?.name}? Members will no longer see it.`)) return;
    try { await adminApi.remove(`/leads/${row._id}`); toast.success('Lead deleted'); await refresh(); } catch (err) { toast.error(err.message); }
  };

  return <>
    <AdminHeader title="Lead system — bulk lead management" description="Upload contacts from Excel, add leads manually, sort them category wise and source wise, and track each lead's status. Approved leads are shared with members within their plan allowance; Rejected and Not interested leads are not shared." actions={canEdit && <>
      <Button variant="outline" onClick={() => template()}><Download className="size-4" /> Mobile no. template</Button>
      <Button variant="outline" onClick={() => template('facebook')}><Download className="size-4" /> Facebook template</Button>
      <Button variant="outline" onClick={exportLeads}><FileSpreadsheet className="size-4" /> Export leads</Button>
      <Button variant="outline" onClick={() => setImporting(true)}><Upload className="size-4" /> Bulk upload (Excel)</Button>
      <Button onClick={() => setEditing({})}><Plus className="size-4" /> Add lead</Button>
    </>} />

    <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {LEAD_STATUSES.map(([k, label]) => (
        <button key={k} type="button" onClick={() => set({ crmStatus: filters.crmStatus === k ? '' : k })} aria-pressed={filters.crmStatus === k}
          className={cn('rounded-2xl border p-3 text-left transition hover:shadow-sm', STATUS_CARD[k], filters.crmStatus === k && 'ring-2 ring-[#08245A]')}>
          <p className="text-xs font-semibold text-gray-600">{label}</p>
          <p className="mt-1 text-2xl font-extrabold text-gray-900 tabular-nums">{counts[k] ?? '—'}</p>
        </button>
      ))}
    </div>

    <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
      <aside className="space-y-4">
        <Panel title="Lead for">
          <div className="space-y-1.5">{LEAD_FOR.map(([k, l]) => <label key={k || 'all'} className="flex items-center gap-2 text-sm"><input type="radio" name="lead-for" className="size-4" checked={filters.leadFor === k} onChange={() => set({ leadFor: k })} /> {l}</label>)}</div>
        </Panel>
        <Panel title="Category">
          <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="lead-cat" className="size-4" checked={!filters.categoryId} onChange={() => set({ categoryId: '' })} /> All categories</label>
            {categories.map((c) => <label key={c._id} className="flex items-center gap-2 text-sm"><input type="radio" name="lead-cat" className="size-4" checked={filters.categoryId === c._id} onChange={() => set({ categoryId: c._id })} /> <span className="truncate">{c.name}</span></label>)}
          </div>
          <Link to="/admin/categories" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#1D4ED8]"><Plus className="size-4" /> Add new category</Link>
        </Panel>
      </aside>

      <Panel>
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => set({ leadSource: '' })} className={cn('rounded-full border px-3 py-1 text-sm', !filters.leadSource ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>All sources</button>
          {LEAD_SOURCES.map(([k, l]) => <button key={k} type="button" onClick={() => set({ leadSource: filters.leadSource === k ? '' : k })} className={cn('rounded-full border px-3 py-1 text-sm', filters.leadSource === k ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>{l}</button>)}
        </div>
        <form className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); set({ q: search.trim() }); }}>
          <Input aria-label="Search leads" placeholder="Search by name, phone, e-mail or message" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select aria-label="Category" value={filters.categoryId} onChange={(e) => set({ categoryId: e.target.value })}><option value="">Select category</option>{categories.flatMap((c) => [c, ...(c.children || []).map((s) => ({ ...s, name: `— ${s.name}` }))]).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>
          <Select aria-label="State" value={filters.state} onChange={(e) => set({ state: e.target.value })}><option value="">Select state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Select>
          <Select aria-label="Status" value={filters.crmStatus} onChange={(e) => set({ crmStatus: e.target.value })}><option value="">Select status</option>{LEAD_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          <Button type="submit"><Search className="size-4" /> Search</Button>
        </form>
        {(filters.q || Object.entries(filters).some(([k, v]) => k !== 'page' && v)) && <button type="button" className="mb-3 text-sm font-semibold text-[#1D4ED8]" onClick={() => { setSearch(''); setFilters(empty); setSelected(new Set()); }}>Clear filters</button>}

        {canEdit && selected.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-blue-50 p-2 text-sm">
            <strong>{selected.size} selected</strong>
            <Select aria-label="Set status for selected" className="h-9 w-44" value="" disabled={bulkBusy} onChange={(e) => e.target.value && bulk('status', e.target.value)}><option value="">Set status…</option>{LEAD_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
            <Button size="sm" variant="ghost" className="text-red-600" loading={bulkBusy} onClick={() => bulk('delete')}><Trash2 className="size-4" /> Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        )}

        {query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : query.isPending ? <Skeleton className="h-64" /> : !rows.length ? <EmptyState title="No leads found" description="Upload an Excel file or add a lead manually." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-sm">
              <thead className="bg-gray-50"><tr>
                {canEdit && <th className={cn(thCls, 'w-8')}><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={() => setSelected(allOnPage ? new Set() : new Set(rows.map((r) => r._id)))} /></th>}
                {['Lead for', 'Category', 'Date', 'Title', 'Name', 'Phone', 'E-mail', 'City', 'State', 'Pin code', 'Message', 'Source', 'Page link', 'Status', ''].map((h, i) => <th key={i} className={thCls}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row._id} className={cn(selected.has(row._id) && 'bg-blue-50/50')}>
                    {canEdit && <td className={tdCls}><input type="checkbox" aria-label={`Select ${row.contact?.name}`} checked={selected.has(row._id)} onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(row._id)) n.delete(row._id); else n.add(row._id); return n; })} /></td>}
                    <td className={tdCls}>{row.leadFor ? <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', row.leadFor === 'dealer' ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-900')}>{row.leadFor === 'dealer' ? 'Dealer' : 'Manufacturer'}</span> : <span className="text-gray-400">—</span>}</td>
                    <td className={tdCls}><div className="flex max-w-40 flex-wrap gap-1">{leadCategories(row).map((c) => <span key={c} className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-900">{c}</span>)}{!leadCategories(row).length && <span className="text-gray-400">—</span>}</div></td>
                    <td className={cn(tdCls, 'whitespace-nowrap')}>{formatDate(row.leadDate || row.createdAt)}</td>
                    <td className={tdCls}>{row.salutation || '—'}</td>
                    <td className={cn(tdCls, 'font-semibold')}>{row.contact?.name}</td>
                    <td className={cn(tdCls, 'whitespace-nowrap')}>{row.contact?.phone ? <a href={`tel:+91${row.contact.phone}`} className="text-[#1D4ED8]">+91 {row.contact.phone}</a> : '—'}</td>
                    <td className={tdCls}>{row.contact?.email ? <a href={`mailto:${row.contact.email}`} className="break-all text-[#1D4ED8]">{row.contact.email}</a> : '—'}</td>
                    <td className={tdCls}>{row.city || '—'}</td>
                    <td className={tdCls}>{row.state || '—'}</td>
                    <td className={tdCls}>{row.pincode || '—'}</td>
                    <td className={tdCls}><p className="line-clamp-2 max-w-52 text-gray-700" title={row.message}>{row.message || row.title}</p></td>
                    <td className={tdCls}>{sourceLabel[row.leadSource] || (row.source === 'facebook' ? 'Facebook' : '—')}{row.source === 'facebook' && <p className="text-[10px] font-semibold text-blue-700 uppercase">FB pack</p>}</td>
                    <td className={tdCls}>{row.pageLink ? <a href={row.pageLink} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[#1D4ED8]"><ExternalLink className="size-3.5" /> View link</a> : '—'}</td>
                    <td className={tdCls}><StatusSelect row={row} canEdit={canEdit} onChanged={refresh} /></td>
                    <td className={cn(tdCls, 'whitespace-nowrap text-right')}>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setViewing(row)} aria-label="View lead">View</Button>
                        {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing(row)} aria-label="Edit lead"><Pencil className="size-4" /></Button>}
                        {canEdit && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => remove(row)} aria-label="Delete lead"><Trash2 className="size-4" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.data && <Pagination page={filters.page} totalPages={query.data.meta.totalPages} onChange={(page) => set({ page })} className="mt-4" />}
        {query.data && <p className="mt-2 text-xs text-gray-500">{query.data.meta.total} leads match these filters.</p>}
      </Panel>
    </div>
    {viewing && <LeadView row={viewing} onClose={() => setViewing(null)} />}
    {editing && <LeadEditor row={editing} categories={categories} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await refresh(); }} />}
    {importing && <ImportLeads categories={categories} onClose={() => setImporting(false)} onSaved={refresh} />}
  </>;
}

function LeadView({ row, onClose }) {
  const items = [
    ['Lead for', row.leadFor ? (row.leadFor === 'dealer' ? 'Dealer' : 'Manufacturer') : '—'], ['Status', statusOf(row.crmStatus)[1]],
    ['Name', [row.salutation, row.contact?.name].filter(Boolean).join(' ')], ['Phone', row.contact?.phone ? `+91 ${row.contact.phone}` : '—'], ['Pin code', row.pincode || '—'], ['Lead date', formatDate(row.leadDate || row.createdAt)], ['E-mail', row.contact?.email || '—'],
    ['Category', leadCategories(row).join(', ') || '—'], ['City / state', [row.city, row.state].filter(Boolean).join(', ') || '—'],
    ['Source', sourceLabel[row.leadSource] || '—'], ['Page link', row.pageLink || '—'], ['Lead title', row.title], ['Quantity', `${row.quantity} ${row.unit || ''}`],
    ['Shared with', `${row.leadAudience || 'seller'} · ${row.moderationStatus} · ${row.status}${row.source === 'facebook' ? ' · Facebook pack' : ''}`], ['Added', formatDate(row.createdAt)],
  ];
  return <Modal open title="Lead details" onClose={onClose} className="max-w-2xl">
    <dl className="grid gap-3 text-sm sm:grid-cols-2">{items.map(([k, v]) => <div key={k}><dt className="text-xs text-gray-500">{k}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl>
    {row.message && <div className="mt-4"><p className="text-xs text-gray-500">Message</p><p className="mt-1 text-sm whitespace-pre-line">{row.message}</p></div>}
  </Modal>;
}

function CategoryChecks({ categories, value, onChange }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id].slice(0, 12));
  return (
    <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
      {categories.map((c) => (
        <div key={c._id}>
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={value.includes(c._id)} onChange={() => toggle(c._id)} /> {c.name}</label>
          {(c.children || []).length > 0 && value.includes(c._id) && <div className="mt-1 mb-1 ml-6 flex flex-wrap gap-x-3 gap-y-1">{c.children.map((s) => <label key={s._id} className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={value.includes(s._id)} onChange={() => toggle(s._id)} /> {s.name}</label>)}</div>}
        </div>
      ))}
    </div>
  );
}

function LeadEditor({ row, categories, onClose, onSaved }) {
  const ids = (row.categoryIds?.length ? row.categoryIds : [row.categoryId]).filter(Boolean).map((c) => c._id || c);
  const [values, setValues] = useState({
    salutation: row.salutation || '', name: row.contact?.name || '', phone: row.contact?.phone || '', email: row.contact?.email || '', categoryIds: ids, categoryOther: row.categoryOther || '',
    city: row.city || '', state: row.state || '', message: row.message || '', leadFor: row.leadFor || '', leadSource: row.leadSource || '', pageLink: row.pageLink || '', crmStatus: row.crmStatus || 'new',
    pincode: row.pincode || '', leadDate: row.leadDate ? String(row.leadDate).slice(0, 10) : '',
    title: row.title || '', quantity: row.quantity || 1, unit: row.unit || 'Piece', leadAudience: row.leadAudience || 'seller', moderationStatus: row.moderationStatus || 'approved', status: row.status || 'open',
  });
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const bind = (key) => ({ value: values[key], onChange: (e) => setValues((v) => ({ ...v, [key]: e.target.value })) });
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const body = { ...values, quantity: Number(values.quantity) || 1, leadDate: values.leadDate ? new Date(values.leadDate).toISOString() : '' };
      if (row._id) await adminApi.patch(`/leads/${row._id}`, body); else await adminApi.post('/leads', body);
      toast.success('Lead saved'); await onSaved();
    } catch (err) { setError(err.details?.map((d) => `${d.path}: ${d.message}`).join(' · ') || err.message); } finally { setBusy(false); }
  };
  return <Modal open title={row._id ? 'Edit lead' : 'Add lead (manual)'} onClose={close} className="max-w-3xl"><form className="grid max-h-[74vh] gap-4 overflow-y-auto p-1 sm:grid-cols-2" onSubmit={save}>
    <div className="sm:col-span-2"><p className="field-label">Lead for</p><div className="flex gap-4">{[['manufacturer', 'Manufacturer'], ['dealer', 'Dealer'], ['', 'Not set']].map(([k, l]) => <label key={k || 'none'} className="flex items-center gap-2 text-sm"><input type="radio" checked={values.leadFor === k} onChange={() => setValues((v) => ({ ...v, leadFor: k }))} /> {l}</label>)}</div></div>
    <Field label="Title">{(a) => <Select {...a} {...bind('salutation')}><option value="">—</option>{['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Other'].map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
    <Field label="Name" required>{(a) => <Input {...a} {...bind('name')} required minLength={2} maxLength={120} />}</Field>
    <Field label="Phone" hint="10-digit mobile — or give a page link below">{(a) => <Input {...a} {...bind('phone')} type="tel" />}</Field>
    <Field label="E-mail">{(a) => <Input {...a} {...bind('email')} type="email" />}</Field>
    <div className="sm:col-span-2"><p className="field-label">Category (select multiple)</p><CategoryChecks categories={categories} value={values.categoryIds} onChange={(list) => setValues((v) => ({ ...v, categoryIds: list }))} /></div>
    <Field label="Other category" hint="If the category is not in the list">{(a) => <Input {...a} {...bind('categoryOther')} maxLength={120} />}</Field>
    <Field label="Source">{(a) => <Select {...a} {...bind('leadSource')}><option value="">Select source</option>{LEAD_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
    <Field label="City">{(a) => <Input {...a} {...bind('city')} maxLength={80} />}</Field>
    <Field label="Pin code">{(a) => <Input {...a} {...bind('pincode')} inputMode="numeric" maxLength={6} />}</Field>
    <Field label="Lead date">{(a) => <Input {...a} {...bind('leadDate')} type="date" />}</Field>
    <Field label="State">{(a) => <Select {...a} {...bind('state')}><option value="">Select state</option>{STATES.map((s) => <option key={s}>{s}</option>)}{values.state && !STATES.includes(values.state) && <option>{values.state}</option>}</Select>}</Field>
    <Field label="Page link" hint="Facebook / Instagram page or post link" className="sm:col-span-2">{(a) => <Input {...a} {...bind('pageLink')} type="url" placeholder="https://facebook.com/…" maxLength={500} />}</Field>
    <Field label="Message" className="sm:col-span-2">{(a) => <Textarea {...a} {...bind('message')} rows={3} maxLength={2000} />}</Field>
    <Field label="Status">{(a) => <Select {...a} {...bind('crmStatus')}>{LEAD_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
    <details className="rounded-lg border border-gray-200 p-3 sm:col-span-2">
      <summary className="cursor-pointer text-sm font-semibold">More options (lead title, quantity, who can see it)</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Lead title" className="sm:col-span-3" hint="Empty = taken from the message or category">{(a) => <Input {...a} {...bind('title')} maxLength={160} />}</Field>
        <Field label="Quantity">{(a) => <Input {...a} {...bind('quantity')} type="number" min={1} />}</Field>
        <Field label="Unit">{(a) => <Input {...a} {...bind('unit')} maxLength={40} />}</Field>
        <Field label="Visible to">{(a) => <Select {...a} {...bind('leadAudience')}>{['seller', 'all', 'buyer', 'logistics', 'provider'].map((v) => <option key={v}>{v}</option>)}</Select>}</Field>
        <Field label="Moderation">{(a) => <Select {...a} {...bind('moderationStatus')}>{['approved', 'pending', 'rejected', 'spam'].map((v) => <option key={v}>{v}</option>)}</Select>}</Field>
        <Field label="Lead state">{(a) => <Select {...a} {...bind('status')}>{['open', 'quoted', 'closed', 'expired'].map((v) => <option key={v}>{v}</option>)}</Select>}</Field>
      </div>
    </details>
    {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
    <Button type="submit" loading={busy} className="sm:col-span-2">Save lead</Button>
  </form></Modal>;
}

export function ImportLeads({ onClose, onSaved, facebook: fbDefault = false, categories: given }) {
  const fetched = useCategoryTree();
  const categories = given?.length ? given : fetched;
  const [file, setFile] = useState(null); const [preview, setPreview] = useState(null); const [skipInvalid, setSkipInvalid] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [complete, setComplete] = useState(false);
  const [facebook, setFacebook] = useState(fbDefault);
  const [leadFor, setLeadFor] = useState('manufacturer');
  const [categoryIds, setCategoryIds] = useState([]);
  const [leadSource, setLeadSource] = useState(fbDefault ? 'facebook' : '');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const reset = () => { setPreview(null); setComplete(false); setError(''); };
  const run = async (mode) => {
    setBusy(true); setError('');
    try {
      const form = new FormData(); form.append('file', file); form.append('mode', mode); form.append('skipInvalid', String(skipInvalid));
      form.append('leadFor', leadFor); form.append('categoryIds', categoryIds.join(',')); form.append('leadSource', leadSource);
      if (facebook) form.append('source', 'facebook');
      const response = await adminHttp.post('/leads/import', form, { timeout: 180000 });
      setPreview(response.data.data);
      if (mode === 'commit') {
        setComplete(true);
        const d = response.data.data.delivery;
        toast.success(`${response.data.data.inserted} leads imported${d ? ` · ${d.delivered} delivered to ${d.orders} active lead packs` : ''}`);
        await onSaved();
      }
    } catch (err) { setError(err.details?.length ? `${err.message}: ${err.details.slice(0, 3).map((d) => `row ${d.row} ${d.message}`).join(' · ')}` : err.message); } finally { setBusy(false); }
  };
  return <Modal open onClose={close} title={facebook ? 'Upload Facebook leads' : 'Bulk lead upload (Excel)'} className="max-w-3xl"><div className="max-h-[76vh] space-y-4 overflow-y-auto p-1">
    <div className="grid gap-4 sm:grid-cols-2">
      <div><p className="field-label">Lead for <span className="text-cta">*</span></p><div className="flex gap-4">{[['manufacturer', 'Manufacturer'], ['dealer', 'Dealer']].map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="radio" checked={leadFor === k} disabled={busy} onChange={() => { setLeadFor(k); reset(); }} /> {l}</label>)}</div><p className="mt-1 text-xs text-gray-500">Used when the file has no “Lead For” column.</p></div>
      <Field label="Source (when the file leaves it empty)">{(a) => <Select {...a} value={leadSource} disabled={busy} onChange={(e) => { setLeadSource(e.target.value); reset(); }}><option value="">Not set</option>{LEAD_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
    </div>
    <div><p className="field-label">Category wise (select multiple)</p><CategoryChecks categories={categories} value={categoryIds} onChange={(list) => { setCategoryIds(list); reset(); }} /><p className="mt-1 text-xs text-gray-500">Applied to rows whose Category cell is empty. Category names in the file (EV Scooter, EV Rikshaw, EV Battery…) are matched automatically.</p></div>
    <label className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm"><input type="checkbox" className="mt-0.5" checked={facebook} disabled={busy} onChange={(e) => { setFacebook(e.target.checked); reset(); }} /> <span><strong>Sell through Facebook lead packs</strong><span className="block text-xs text-gray-600">These leads are delivered to vendors who bought Facebook lead packs instead of plan allowances. Meta Leads Center exports (CSV) work too.</span></span></label>
    <div className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed border-gray-300 p-4">
      <FileSpreadsheet className="size-8 text-green-700" />
      <div className="min-w-0 flex-1"><p className="font-semibold">Upload Excel file</p><p className="text-xs text-gray-500">.xlsx or .csv · max 5 MB · up to 2,000 rows. Mobile no. format: Lead For, Category, Date, Title, Name, Phone, E-Mail, City, State, Pin Code, Message, Source, Page Link, Status. Facebook format may have only the Page Link instead of Phone.</p></div>
      <Button variant="outline" size="sm" onClick={() => adminApi.download('/leads/import-template', undefined, 'zorinmart-lead-template.xlsx').catch((err) => toast.error(err.message))}><Download className="size-4" /> Mobile no. template</Button>
      <Button variant="outline" size="sm" onClick={() => adminApi.download('/leads/import-template', { format: 'facebook' }, 'zorinmart-facebook-lead-template.xlsx').catch((err) => toast.error(err.message))}><Download className="size-4" /> Facebook template</Button>
      <Input type="file" className="w-full" accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" aria-label="Lead file" disabled={busy} onChange={(e) => { setFile(e.target.files?.[0] || null); reset(); }} />
    </div>
    <Button disabled={!file || complete} loading={busy} onClick={() => run('preview')}>Check file & preview</Button>
    {preview && <div className="space-y-3"><p className="font-semibold">{preview.total} rows · {preview.valid} new valid · {preview.duplicates} duplicates · {preview.invalid} invalid{complete ? ` · ${preview.inserted} imported` : ''}</p>
      {!!preview.errors.length && <div className="max-h-40 overflow-y-auto rounded-lg bg-red-50 p-3 text-sm text-red-700">{preview.errors.map((item) => <p key={item.row}>Row {item.row}: {item.message}</p>)}</div>}
      {preview.preview.length > 0 && <div className="max-h-52 overflow-auto rounded-lg border text-sm"><table className="w-full"><thead className="bg-gray-50 text-left text-xs"><tr><th className="p-2">Name</th><th className="p-2">Phone</th><th className="p-2">City</th><th className="p-2">Source</th><th className="p-2">Status</th><th className="p-2">Lead title</th></tr></thead>
        <tbody>{preview.preview.map((row, i) => <tr key={i} className="border-t"><td className="p-2">{[row.salutation, row.contact.name].filter(Boolean).join(' ')}</td><td className="p-2">{row.contact.phone}</td><td className="p-2">{row.city}</td><td className="p-2">{sourceLabel[row.leadSource] || '—'}</td><td className="p-2">{statusOf(row.crmStatus)[1]}</td><td className="p-2">{row.title}</td></tr>)}</tbody></table></div>}
      {!!preview.invalid && !complete && <label className="flex gap-2 text-sm"><input type="checkbox" checked={skipInvalid} onChange={(e) => setSkipInvalid(e.target.checked)} /> Import valid rows and skip invalid rows</label>}
      {!complete && <Button disabled={!preview.valid || (!!preview.invalid && !skipInvalid)} loading={busy} onClick={() => run('commit')}>Import {preview.valid} leads</Button>}
    </div>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </div></Modal>;
}
