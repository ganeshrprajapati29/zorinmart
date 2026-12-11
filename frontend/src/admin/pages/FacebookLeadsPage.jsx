import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, Toggle, tdCls, thCls } from '@/admin/components/AdminUI';
import { ImportLeads } from '@/admin/pages/LeadsPage';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { OrderStatus } from '@/pages/seller/SellerGrowth';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

const STATUSES = [['', 'All'], ['payment_submitted', 'To verify'], ['active', 'Active'], ['awaiting_payment', 'Unpaid'], ['completed', 'Completed'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];

function SettingsEditor({ initial, canEdit, onSaved }) {
  const [f, setF] = useState({ ...initial, price: initial.pricePerLeadMinor / 100 });
  const [busy, setBusy] = useState(false);
  const setPack = (i, patch) => setF({ ...f, packs: f.packs.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const save = async () => {
    setBusy(true);
    try {
      const { price, ...rest } = f;
      await adminApi.put('/facebook-leads/settings', {
        ...rest,
        pricePerLeadMinor: Math.round(Number(price) * 100),
        taxPercent: Number(f.taxPercent),
        maxBuyersPerLead: Number(f.maxBuyersPerLead),
        packs: f.packs.map(({ key, name, leads, priceMinor }) => ({ key, name, leads: Number(leads), ...(priceMinor ? { priceMinor: Number(priceMinor) } : {}) })),
      });
      toast.success('Saved — vendors see the new packs now');
      onSaved();
    } catch (e) {
      toast.error(e.details?.[0] ? `${e.details[0].path || ''} ${e.details[0].message}` : e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <Toggle label="Packs on sale (vendors can buy)" checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Page title">{(a) => <Input {...a} disabled={!canEdit} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="₹ per lead">{(a) => <Input {...a} type="number" min={1} disabled={!canEdit} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />}</Field>
          <Field label="GST %">{(a) => <Input {...a} type="number" min={0} max={28} disabled={!canEdit} value={f.taxPercent} onChange={(e) => setF({ ...f, taxPercent: e.target.value })} />}</Field>
          <Field label="Vendors per lead" hint="Same lead shared with up to">{(a) => <Input {...a} type="number" min={1} max={20} disabled={!canEdit} value={f.maxBuyersPerLead} onChange={(e) => setF({ ...f, maxBuyersPerLead: e.target.value })} />}</Field>
        </div>
        <Field label="Description shown to vendors" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} disabled={!canEdit} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-gray-900">Packs</p>
        <div className="space-y-2">
          {f.packs.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_100px_140px_auto] items-end gap-2">
              <Field label={i === 0 ? 'Key' : undefined}>{(a) => <Input {...a} disabled={!canEdit} value={p.key} onChange={(e) => setPack(i, { key: e.target.value.toLowerCase() })} />}</Field>
              <Field label={i === 0 ? 'Name' : undefined}>{(a) => <Input {...a} disabled={!canEdit} value={p.name} onChange={(e) => setPack(i, { name: e.target.value })} />}</Field>
              <Field label={i === 0 ? 'Leads' : undefined}>{(a) => <Input {...a} type="number" min={1} disabled={!canEdit} value={p.leads} onChange={(e) => setPack(i, { leads: e.target.value })} />}</Field>
              <Field label={i === 0 ? 'Fixed price ₹ (optional)' : undefined}>{(a) => <Input {...a} type="number" min={1} disabled={!canEdit} value={p.priceMinor ? p.priceMinor / 100 : ''} placeholder={`${(Number(p.leads) || 0) * Number(f.price || 0)}`} onChange={(e) => setPack(i, { priceMinor: e.target.value ? Math.round(Number(e.target.value) * 100) : undefined })} />}</Field>
              {canEdit && <Button variant="ghost" size="sm" disabled={f.packs.length < 2} onClick={() => setF({ ...f, packs: f.packs.filter((_, j) => j !== i) })} aria-label="Remove pack"><Trash2 className="size-4 text-red-600" /></Button>}
            </div>
          ))}
        </div>
        {canEdit && f.packs.length < 8 && <Button size="sm" variant="outline" className="mt-2" onClick={() => setF({ ...f, packs: [...f.packs, { key: `fb-${Date.now().toString().slice(-4)}`, name: 'New pack', leads: 200 }] })}><Plus className="size-4" /> Add pack</Button>}
      </div>
      {canEdit && <Button onClick={save} loading={busy}>Save pricing & packs</Button>}
    </div>
  );
}

function OrderModal({ id, onClose }) {
  const q = useQuery({ queryKey: ['admin', 'fb-order', id], queryFn: () => adminApi.get(`/facebook-leads/orders/${id}`) });
  const o = q.data;
  return (
    <Modal open onClose={onClose} title={o ? `${o.reference} — ${o.packName}` : 'Lead order'} className="max-w-3xl">
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : !o ? <Skeleton className="h-48" /> : (
        <div className="space-y-4 text-sm">
          <dl className="grid gap-2 sm:grid-cols-2">
            {[['Vendor', `${o.userId?.name || 'Deleted user'} · ${o.userId?.phone ? `+91 ${o.userId.phone}` : ''} ${o.userId?.email || ''}`], ['Status', <OrderStatus key="s" status={o.status} />], ['Pack', `${o.quantity} leads · ${formatPrice(o.amountMinor)} incl. ${o.taxPercent}% GST`], ['Delivered', `${o.delivered} / ${o.quantity}`], ['Categories', o.categoryIds?.map((c) => c.name).join(', ') || 'All'], ['States', o.states?.join(', ') || 'All India'], ['UTR', o.payment?.utr ? `${o.payment.utr} (${o.payment.method}) · ${formatDate(o.payment.submittedAt)}` : '—'], ['Payer', o.payment?.payerName || '—'], ['Note', o.note || '—'], ['Review note', o.reviewNote || '—']].map(([k, v]) => <div key={k}><dt className="text-xs text-gray-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
          {o.leads?.length > 0 && (
            <div className="max-h-72 overflow-y-auto rounded-lg border">
              <table className="w-full text-sm"><thead className="bg-gray-50"><tr><th className={thCls}>Lead</th><th className={thCls}>Contact</th><th className={thCls}>Place</th></tr></thead>
                <tbody className="divide-y">{o.leads.map((l) => <tr key={l._id}><td className={tdCls}>{l.title}</td><td className={tdCls}>{l.contact?.name}<p className="text-xs text-gray-500">+91 {l.contact?.phone}</p></td><td className={tdCls}>{[l.city, l.state].filter(Boolean).join(', ')}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function FacebookLeadsPage() {
  const admin = useAdminStore((s) => s.admin);
  const canPay = adminCan(admin, 'payments.manage');
  const canEdit = adminCan(admin, 'leads.moderate');
  const qc = useQueryClient();
  const [status, setStatus] = useState('payment_submitted');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [importing, setImporting] = useState(false);
  const settings = useQuery({ queryKey: ['admin', 'fb-settings'], queryFn: () => adminApi.get('/facebook-leads/settings') });
  const orders = useQuery({ queryKey: ['admin', 'fb-orders', status, page], queryFn: () => adminApi.list('/facebook-leads/orders', { status, page }), placeholderData: keepPreviousData });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const approve = async (o) => {
    const amount = window.prompt(`Amount credited for ${o.reference} (₹, must be ${(o.amountMinor / 100).toFixed(2)})`, (o.amountMinor / 100).toFixed(2));
    if (amount === null) return;
    try {
      const r = await adminApi.post(`/facebook-leads/orders/${o._id}/approve`, { receivedAmount: Number(amount) });
      toast.success(`Activated — ${r.delivered} leads delivered now`);
      refresh();
    } catch (e) { toast.error(e.message); }
  };
  const reject = async (o) => {
    const reason = window.prompt('Reason sent to the vendor', 'Payment not found in the bank statement for this UTR.');
    if (!reason) return;
    try { await adminApi.post(`/facebook-leads/orders/${o._id}/reject`, { reason }); toast.success('Rejected'); refresh(); } catch (e) { toast.error(e.message); }
  };
  const deliver = async () => {
    try { const r = await adminApi.post('/facebook-leads/deliver'); toast.success(`${r.delivered} leads delivered to ${r.orders} active orders`); refresh(); } catch (e) { toast.error(e.message); }
  };
  const counts = orders.data?.meta?.counts || {};

  return (
    <>
      <AdminHeader title="Facebook leads" description="Sell leads from your Facebook / Instagram lead ads to vendors in packs. Import the Lead Ads export, verify pack payments, and matching leads are delivered automatically." actions={<>
        {canEdit && <Button variant="outline" onClick={deliver}><RefreshCw className="size-4" /> Deliver now</Button>}
        {canEdit && <Button onClick={() => setImporting(true)}><Upload className="size-4" /> Import Facebook leads</Button>}
      </>} />
      <div className="space-y-6">
        {settings.data && (
          <div className="grid gap-3 sm:grid-cols-3">
            {[['Facebook leads imported', settings.data.stats.facebookLeads], ['Not yet sold', settings.data.stats.unsold], ['Payments to verify', counts.payment_submitted || 0]].map(([k, v]) => <div key={k} className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">{k}</p><p className="mt-1 text-2xl font-extrabold text-gray-900">{v}</p></div>)}
          </div>
        )}
        <Panel title="Lead orders">
          <div className="mb-4 flex flex-wrap gap-2">
            {STATUSES.map(([k, label]) => <button key={k} type="button" onClick={() => { setStatus(k); setPage(1); }} className={cn('rounded-full border px-3 py-1 text-sm', status === k ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>{label}{k && counts[k] ? ` (${counts[k]})` : ''}</button>)}
          </div>
          {orders.isError ? <ErrorState error={orders.error} onRetry={orders.refetch} /> : orders.isLoading ? <Skeleton className="h-40" /> : !orders.data.data.length ? <EmptyState title="No orders here" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50"><tr><th className={thCls}>Order</th><th className={thCls}>Vendor</th><th className={thCls}>Pack</th><th className={thCls}>Payment</th><th className={thCls}>Status</th><th className={thCls} /></tr></thead>
                <tbody className="divide-y">
                  {orders.data.data.map((o) => (
                    <tr key={o._id}>
                      <td className={tdCls}>{o.reference}<p className="text-xs text-gray-500">{formatDate(o.createdAt)}</p></td>
                      <td className={tdCls}>{o.userId?.name || 'Deleted user'}<p className="text-xs text-gray-500">{o.userId?.phone ? `+91 ${o.userId.phone}` : o.userId?.email}</p></td>
                      <td className={tdCls}>{o.quantity} leads<p className="text-xs text-gray-500">{formatPrice(o.amountMinor)} · {o.delivered} delivered</p></td>
                      <td className={tdCls}>{o.payment?.utr || '—'}<p className="text-xs text-gray-500">{o.payment?.method?.toUpperCase()}</p></td>
                      <td className={tdCls}><OrderStatus status={o.status} /></td>
                      <td className={cn(tdCls, 'whitespace-nowrap text-right')}>
                        <div className="flex justify-end gap-1.5">
                          {canPay && o.status === 'payment_submitted' && <><Button size="sm" onClick={() => approve(o)}>Approve</Button><Button size="sm" variant="outline" onClick={() => reject(o)}>Reject</Button></>}
                          <Button size="sm" variant="ghost" onClick={() => setOpen(o._id)} aria-label="View"><Eye className="size-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination className="mt-4" page={page} totalPages={orders.data?.meta?.totalPages} onChange={setPage} />
        </Panel>
        <Panel title="Pricing & packs">
          {settings.isError ? <ErrorState error={settings.error} onRetry={settings.refetch} /> : settings.isLoading ? <Skeleton className="h-48" /> : <SettingsEditor key={settings.dataUpdatedAt} initial={settings.data.settings} canEdit={canEdit} onSaved={() => settings.refetch()} />}
        </Panel>
      </div>
      {open && <OrderModal id={open} onClose={() => setOpen(null)} />}
      {importing && <ImportLeads facebook onClose={() => setImporting(false)} onSaved={async () => { refresh(); }} />}
    </>
  );
}
