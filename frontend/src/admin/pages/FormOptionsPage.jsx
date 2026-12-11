import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { adminApi } from '@/admin/adminApi';
import { AdminHeader, Panel } from '@/admin/components/AdminUI';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

function OptionList({ title, description, items, onChange }) {
  const update = (i, patch) => onChange(items.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const move = (i, d) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <Panel title={title} description={description}>
      <div className="space-y-2">
        <div className="hidden grid-cols-[1fr_1fr_auto] gap-2 px-1 text-xs font-semibold text-gray-500 uppercase sm:grid"><span>Label shown to users</span><span>Link (optional — shown when this option is chosen)</span><span /></div>
        {items.map((o, i) => (
          <div key={o._id || o.key || i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input aria-label="Label" value={o.label} maxLength={80} placeholder="e.g. Business Loan"
              onChange={(e) => update(i, { label: e.target.value, ...(o.isNew ? { key: slug(e.target.value) } : {}) })} />
            <Input aria-label="Link" value={o.link || ''} maxLength={300} placeholder="https://partner-website.com/apply" onChange={(e) => update(i, { link: e.target.value })} />
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
              <Button size="sm" variant="ghost" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
              <Button size="sm" variant="ghost" aria-label="Remove" className="text-red-600" disabled={items.length <= 1} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          </div>
        ))}
      </div>
      <Button variant="outline" size="sm" className="mt-3" disabled={items.length >= 30} onClick={() => onChange([...items, { key: '', label: '', link: '', isNew: true, _id: Math.random().toString(36).slice(2) }])}><Plus className="size-4" /> Add option</Button>
    </Panel>
  );
}

function Editor({ initial }) {
  const qc = useQueryClient();
  const [loanPurposes, setLoan] = useState(initial.loanPurposes);
  const [loadTypes, setLoad] = useState(initial.loadTypes);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const clean = (l) => l.filter((o) => o.label.trim()).map((o) => ({ key: o.key || slug(o.label), label: o.label.trim(), link: (o.link || '').trim() }));
    setBusy(true);
    try {
      await adminApi.put('/form-options', { loanPurposes: clean(loanPurposes), loadTypes: clean(loadTypes) });
      toast.success('Saved — website and app show the new options now');
      qc.invalidateQueries({ queryKey: ['admin', 'form-options'] });
      qc.invalidateQueries({ queryKey: ['form-options'] });
    } catch (e) {
      toast.error(e.details?.[0]?.message || e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6">
      <OptionList title="EV loan — loan purpose" description="Dropdown on the EV Loan form (website & app)." items={loanPurposes} onChange={setLoan} />
      <OptionList title="Truck booking — what are you shipping?" description="Dropdown on the Book a Truck form (website & app)." items={loadTypes} onChange={setLoad} />
      <div className="flex justify-end"><Button onClick={save} loading={busy}>Save options</Button></div>
    </div>
  );
}

export function FormOptionsPage() {
  const q = useQuery({ queryKey: ['admin', 'form-options'], queryFn: () => adminApi.get('/form-options') });
  return (
    <>
      <AdminHeader title="Form options" description="Edit the dropdown options of the EV loan and truck booking forms. Changes go live on the website and app within a minute — no new app release needed." />
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isLoading ? <Skeleton className="h-96 rounded-2xl" /> : <Editor key={q.dataUpdatedAt} initial={q.data} />}
    </>
  );
}
