import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { FORM_FIELDS, FORM_TITLES } from '@/components/dashboard/listingFormFields';
import { cn } from '@/lib/formatters';

const blankForm = () => ({ hidden: [], required: {}, extra: [] });
const slug = (s) => `x_${String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'field'}`;

/**
 * Admin → Product form fields: for each seller product form, show / hide built-in fields, make
 * them required or optional, and add extra fields (text, number or dropdown). Sellers see the
 * change immediately; values already saved on listings are kept.
 */
export function FormFieldsPage() {
  const admin = useAdminStore((s) => s.admin);
  const canEdit = adminCan(admin, 'catalog.manage');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'listing-form-config'], queryFn: () => adminApi.get('/listing-form-config') });
  const [formKey, setFormKey] = useState('ev-2w');
  const [draft, setForms] = useState(null);
  const [busy, setBusy] = useState(false);
  // Until the admin edits something, the saved configuration is shown.
  const forms = draft ?? q.data?.forms ?? null;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (!forms) return <Skeleton className="h-96" />;

  const cfg = { ...blankForm(), ...(forms[formKey] || {}) };
  const put = (next) => setForms({ ...forms, [formKey]: { ...cfg, ...next } });
  const fields = FORM_FIELDS[formKey];
  const toggleHidden = (k) => put({ hidden: cfg.hidden.includes(k) ? cfg.hidden.filter((x) => x !== k) : [...cfg.hidden, k] });
  const setRequired = (k, def, v) => { const required = { ...cfg.required }; if (v === def) delete required[k]; else required[k] = v; put({ required }); };
  const setExtra = (i, patch) => put({ extra: cfg.extra.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const addExtra = () => {
    const label = window.prompt('Name of the new field (e.g. "Water resistance")');
    if (!label?.trim()) return;
    let key = slug(label);
    while (cfg.extra.some((x) => x.key === key) || fields.some(([k]) => k === key)) key = `${key}_2`.slice(0, 42);
    put({ extra: [...cfg.extra, { key, label: label.trim().slice(0, 60), type: 'text', options: [], unit: '', required: false, hidden: false }] });
  };
  const save = async () => {
    setBusy(true);
    try {
      const clean = Object.fromEntries(Object.entries(forms).map(([k, v]) => [k, { hidden: v.hidden || [], required: v.required || {}, extra: (v.extra || []).map((x) => ({ ...x, options: x.type === 'select' ? x.options.filter(Boolean) : [] })) }]));
      const saved = await adminApi.put('/listing-form-config', { forms: clean });
      setForms(saved.forms || {});
      qc.invalidateQueries({ queryKey: ['admin', 'listing-form-config'] });
      qc.invalidateQueries({ queryKey: ['listing-form-config'] });
      toast.success('Saved — sellers see the updated form now');
    } catch (e) {
      toast.error(e.details?.map((d) => `${d.path}: ${d.message}`).join(' · ') || e.message);
    } finally { setBusy(false); }
  };

  return (
    <>
      <AdminHeader title="Product form fields" description="Choose which fields sellers fill when they upload a product, which are required, and add your own fields. Data already saved on listings is kept when a field is hidden." actions={canEdit && <Button onClick={save} loading={busy}>Save changes</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {Object.entries(FORM_TITLES).map(([k, l]) => <button key={k} type="button" onClick={() => setFormKey(k)} className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold', formKey === k ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>{l}</button>)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Built-in fields" description="Hide a field to remove it from the seller form. Switch Required on or off.">
          <table className="w-full text-sm">
            <thead className="bg-gray-50"><tr><th className={thCls}>Field</th><th className={thCls}>Shown</th><th className={thCls}>Required</th></tr></thead>
            <tbody className="divide-y">
              {fields.map(([k, label, def]) => {
                const hidden = cfg.hidden.includes(k);
                const req = cfg.required[k] ?? def;
                return (
                  <tr key={k} className={cn(hidden && 'bg-gray-50 text-gray-400')}>
                    <td className={tdCls}>{label}{cfg.required[k] !== undefined && <span className="ml-1 text-[10px] font-semibold text-amber-700 uppercase">changed</span>}</td>
                    <td className={tdCls}><button type="button" disabled={!canEdit} onClick={() => toggleHidden(k)} className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', hidden ? 'bg-gray-200 text-gray-600' : 'bg-green-100 text-green-800')}>{hidden ? <><EyeOff className="size-3.5" /> Hidden</> : <><Eye className="size-3.5" /> Shown</>}</button></td>
                    <td className={tdCls}><label className="inline-flex items-center gap-2"><input type="checkbox" disabled={!canEdit || hidden} checked={!hidden && req} onChange={(e) => setRequired(k, def, e.target.checked)} /> {req ? 'Required' : 'Optional'}</label></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel title="Extra fields" description="Shown to sellers under “More details”. Values appear on the product page." actions={canEdit && <Button size="sm" variant="outline" onClick={addExtra}><Plus className="size-4" /> Add field</Button>}>
          {!cfg.extra.length ? <p className="text-sm text-gray-500">No extra fields yet.</p> : (
            <div className="space-y-3">
              {cfg.extra.map((x, i) => (
                <div key={x.key} className={cn('rounded-lg border p-3', x.hidden ? 'border-gray-200 bg-gray-50' : 'border-gray-300')}>
                  <div className="grid gap-2 sm:grid-cols-[1.4fr_120px_90px]">
                    <Input aria-label="Field name" value={x.label} maxLength={60} disabled={!canEdit} onChange={(e) => setExtra(i, { label: e.target.value })} />
                    <Select aria-label="Field type" value={x.type} disabled={!canEdit} onChange={(e) => setExtra(i, { type: e.target.value })}><option value="text">Text</option><option value="number">Number</option><option value="select">Dropdown</option></Select>
                    <Input aria-label="Unit" placeholder="Unit" value={x.unit} maxLength={15} disabled={!canEdit} onChange={(e) => setExtra(i, { unit: e.target.value })} />
                  </div>
                  {x.type === 'select' && <Input className="mt-2" aria-label="Dropdown options" placeholder="Options, separated by commas (sellers can also type their own)" value={x.options.join(', ')} disabled={!canEdit} onChange={(e) => setExtra(i, { options: e.target.value.split(',').map((o) => o.trim()).slice(0, 40) })} />}
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={x.required} onChange={(e) => setExtra(i, { required: e.target.checked })} /> Required</label>
                    <label className="flex items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={x.hidden} onChange={(e) => setExtra(i, { hidden: e.target.checked })} /> Hidden</label>
                    <span className="text-xs text-gray-400">{x.key}</span>
                    {canEdit && <Button size="sm" variant="ghost" className="ml-auto text-red-600" onClick={() => window.confirm(`Remove the field “${x.label}”? Saved values stay on old listings but are no longer shown in the form.`) && put({ extra: cfg.extra.filter((_, j) => j !== i) })}><Trash2 className="size-4" /> Remove</Button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
      <p className="mt-4 text-xs text-gray-500">Sellers can always add their own name / value rows under “Extra specifications” on any product.</p>
    </>
  );
}
