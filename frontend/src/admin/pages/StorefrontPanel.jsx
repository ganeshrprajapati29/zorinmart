import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/admin/adminApi';
import { Panel } from '@/admin/components/AdminUI';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { cn, formatDate } from '@/lib/formatters';

/** Admin override of a seller's storefront: sections shown, business categories and contact buttons. */
export function StorefrontPanel({ sellerId, canEdit }) {
  const q = useQuery({ queryKey: ['admin', 'storefront', sellerId], queryFn: () => adminApi.get(`/sellers/${sellerId}/storefront`), refetchOnWindowFocus: false });
  return (
    <Panel title="Storefront — what dealers see" className="lg:col-span-3" description="The vendor chose these while registering and can change them in Seller Hub → My Storefront. Call / WhatsApp buttons show only while a membership or the free trial is active.">
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isLoading ? <Skeleton className="h-48" /> : <StorefrontEditor sellerId={sellerId} data={q.data} canEdit={canEdit} />}
    </Panel>
  );
}

function StorefrontEditor({ sellerId, data, canEdit }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ display: data.display, vendorCategories: data.vendorCategories, contact: data.contact, offerings: data.offerings.join('\n') });
  const [busy, setBusy] = useState(false);
  const status = data.status;
  const save = async () => {
    setBusy(true);
    try {
      await adminApi.patch(`/sellers/${sellerId}/storefront`, {
        display: f.display,
        vendorCategories: f.vendorCategories,
        contact: f.contact,
        offerings: f.offerings.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      toast.success('Storefront updated');
      qc.invalidateQueries({ queryKey: ['admin', 'storefront', sellerId] });
    } catch (e) {
      toast.error(e.details?.[0]?.message || e.message);
    } finally {
      setBusy(false);
    }
  };
  const toggleCat = (k) => setF({ ...f, vendorCategories: f.vendorCategories.includes(k) ? f.vendorCategories.filter((x) => x !== k) : [...f.vendorCategories, k] });
  return (
    <div className="space-y-5">
      <p className={cn('rounded-lg p-3 text-sm', status.subscriber ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900')}>
        {status.subscriber ? `${status.kind === 'trial' ? 'Free trial' : 'Membership'} active${status.until ? ` until ${formatDate(status.until)}` : ''} — full storefront with Call & WhatsApp.` : 'No active membership — the page shows the enquiry form only. Assign a plan in Memberships to enable direct contact.'}
      </p>
      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900">Sections shown</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(data.sections).map(([k, s]) => (
            <label key={k} className={cn('flex items-center gap-2 rounded-lg border px-3 py-2 text-sm', f.display[k] ? 'border-green-300 bg-green-50' : 'border-gray-200')}>
              <input type="checkbox" disabled={!canEdit} checked={!!f.display[k]} onChange={(e) => setF({ ...f, display: { ...f.display, [k]: e.target.checked } })} /> {s.label}
            </label>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900">Business categories</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(data.vendorCategoryLabels).map(([k, label]) => (
            <button key={k} type="button" disabled={!canEdit} onClick={() => toggleCat(k)} aria-pressed={f.vendorCategories.includes(k)} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', f.vendorCategories.includes(k) ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[['phone', 'Call number'], ['whatsapp', 'WhatsApp number'], ['email', 'Business email'], ['website', 'Website']].map(([k, label]) => (
          <Field key={k} label={label}>{(a) => <Input {...a} disabled={!canEdit} value={f.contact[k] || ''} onChange={(e) => setF({ ...f, contact: { ...f.contact, [k]: e.target.value.trim() } })} />}</Field>
        ))}
      </div>
      <Field label="What they offer (one per line)">{(a) => <Textarea {...a} rows={4} disabled={!canEdit} value={f.offerings} onChange={(e) => setF({ ...f, offerings: e.target.value })} />}</Field>
      <p className="text-xs text-gray-500">{data.gallery.length} photos · {data.videos.length} videos (managed by the vendor).</p>
      {canEdit && <Button onClick={save} loading={busy}>Save storefront</Button>}
    </div>
  );
}
