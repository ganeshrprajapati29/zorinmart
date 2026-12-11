import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, Lock, MessageCircle, Phone, ShoppingCart } from 'lucide-react';
import { Select } from '@/components/ui/Field';
import { useCategories } from '@/hooks/useCatalog';
import { get, getEnvelope, post } from '@/lib/apiClient';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PageTitle } from '@/pages/buyer/BuyerPages';
import { cn, formatDate } from '@/lib/formatters';

export function MembershipCard() {
  const user = useAuthStore((s) => s.user);
  const query = useQuery({ queryKey: ['membership', user?.id || user?._id], queryFn: () => get('/membership'), refetchInterval: 60000 });
  if (query.isPending) return <Skeleton className="h-36 rounded-xl" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const m = query.data;
  return <section className="card p-5"><p className="text-sm text-muted">Lead membership</p><h2 className="mt-1 text-lg font-bold">{m.plan?.name || 'No active plan'}</h2><p className="mt-2 text-sm">{m.quota} leads / {m.plan?.leadQuota?.period || 'term'}</p><p className="text-xs text-muted">{m.allocated} bought · {m.remaining} left to buy</p><Button to="/leads" variant="outline" size="sm" className="mt-3">View leads</Button></section>;
}

const SOURCES = { facebook: 'Facebook', instagram: 'Instagram', google: 'Google', website: 'Website', whatsapp: 'WhatsApp', indiamart: 'IndiaMART', tradeindia: 'TradeIndia', other: 'Other' };
const leadCats = (l) => [...(l.categoryIds?.length ? l.categoryIds : [l.categoryId]).filter(Boolean).map((c) => c.name), l.categoryOther].filter(Boolean).join(', ') || 'General';

/** Leads in the client's sheet format: Lead For, Category, Date, Title, Name, Phone, E-mail, City, State, Pin code, Message, Source, Page link. */
export function LeadsTable({ leads, onBuy, busy, canBuy }) {
  const th = 'px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-navy-800';
  const td = 'px-3 py-2 align-top';
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[1200px] text-sm">
        <thead className="bg-navy-50"><tr>{['Lead For', 'Category', 'Date', 'Title', 'Name', 'Phone', 'E-Mail', 'City', 'State', 'Pin Code', 'Message', 'Source', 'Page Link', ''].map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {leads.map((l) => (
            <tr key={l._id} className={cn(l.unlocked && 'bg-green-50/50')}>
              <td className={td}>{l.leadFor ? (l.leadFor === 'dealer' ? 'Dealer' : 'Manufacturer') : '—'}</td>
              <td className={td}>{leadCats(l)}</td>
              <td className={cn(td, 'whitespace-nowrap')}>{formatDate(l.leadDate || l.createdAt)}</td>
              <td className={td}>{l.salutation || '—'}</td>
              <td className={cn(td, 'font-semibold')}>{l.contact?.name || '—'}</td>
              <td className={cn(td, 'whitespace-nowrap')}>{l.unlocked ? (l.contact?.phone ? <span className="flex flex-col gap-1"><a href={`tel:+91${l.contact.phone}`} className="font-semibold text-cta"><Phone className="mr-1 inline size-3.5" />+91 {l.contact.phone}</a><a href={`https://wa.me/91${l.contact.phone}`} target="_blank" rel="noopener noreferrer" className="text-xs text-green-700"><MessageCircle className="mr-1 inline size-3" />WhatsApp</a></span> : '—') : <span className="flex items-center gap-1 text-muted"><Lock className="size-3.5" />{l.contact?.phone ? `+91 ${l.contact.phone}` : '—'}</span>}</td>
              <td className={cn(td, 'break-all')}>{l.unlocked && l.contact?.email ? <a href={`mailto:${l.contact.email}`} className="text-blue-700">{l.contact.email}</a> : l.contact?.email || '—'}</td>
              <td className={td}>{l.city || '—'}</td>
              <td className={td}>{l.state || '—'}</td>
              <td className={td}>{l.pincode || '—'}</td>
              <td className={td}><p className="line-clamp-3 max-w-64 whitespace-pre-line" title={l.message}>{l.message || l.title}</p></td>
              <td className={td}>{SOURCES[l.leadSource] || '—'}</td>
              <td className={td}>{l.pageLink && l.pageLink !== 'hidden' ? <a href={l.pageLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-700"><ExternalLink className="size-3.5" /> View</a> : l.pageLink === 'hidden' ? <span className="flex items-center gap-1 text-muted"><Lock className="size-3.5" /> After buying</span> : '—'}</td>
              <td className={cn(td, 'whitespace-nowrap')}>{l.unlocked ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Bought</span> : onBuy ? <Button size="sm" loading={busy === l._id} variant={canBuy ? 'primary' : 'outline'} onClick={() => onBuy(l)}><ShoppingCart className="size-4" /> {canBuy ? 'Buy lead' : 'Upgrade'}</Button> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MemberLeads() {
  const [page, setPage] = useState(1);
  const [view, setView] = useState('all');
  const [busy, setBusy] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const { data: categories = [] } = useCategories();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['member-leads', user?.id || user?._id, view, page, categoryId], queryFn: () => getEnvelope('/leads', { page, limit: 20, view, ...(categoryId ? { categoryId } : {}) }), refetchInterval: 60000 });
  const m = query.data?.meta.membership;
  const buy = async (lead) => {
    if (!m?.remaining) { window.location.assign('/packages'); return; }
    if (!window.confirm(`Buy this lead? 1 of your ${m.remaining} remaining leads will be used.`)) return;
    setBusy(lead._id);
    try {
      await post(`/leads/${lead._id}/unlock`);
      toast.success('Lead bought — name and number are now visible');
      await query.refetch();
      qc.invalidateQueries({ queryKey: ['membership'] });
    } catch (err) {
      toast.error(err.message);
      if (err.code === 'LEAD_LIMIT' || err.code === 'PLAN_REQUIRED') query.refetch();
    } finally {
      setBusy('');
    }
  };
  return <>
    <PageTitle title="Leads" description="Read every requirement for free. Customer name and number stay hidden until you buy the lead — each purchase uses 1 lead from your plan." action={<Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>Refresh</Button>} />
    {query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : query.isPending ? <Skeleton className="h-72 rounded-xl" /> : <>
      <section className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 className="font-bold">{m.plan?.name || 'No active plan'}</h2><p className="text-sm">{m.quota} leads / {m.plan?.leadQuota?.period || 'term'} · <strong>{m.allocated} bought</strong> · <strong className="text-green-700">{m.remaining} left to buy</strong></p>{m.resetsAt && <p className="text-xs text-muted">Allowance resets: {formatDate(m.resetsAt)}{m.expiresAt ? ` · Plan expires: ${formatDate(m.expiresAt)}` : ''}</p>}</div><Button to="/packages" variant="outline">Upgrade plan</Button></section>
      <div className="mb-4 flex flex-wrap items-center gap-2">{[['all', 'All leads'], ['unlocked', 'My bought leads']].map(([k, l]) => <button key={k} type="button" onClick={() => { setView(k); setPage(1); }} className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', view === k ? 'border-navy-800 bg-navy-800 text-white' : 'border-line')}>{l}</button>)}<Select aria-label="Category" className="ml-auto h-9 w-56" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}><option value="">All my categories</option>{categories.flatMap((c) => [c, ...(c.children || []).map((x) => ({ ...x, name: `— ${x.name}` }))]).map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}</Select></div>
      {!query.data.data.length ? <EmptyState title={view === 'unlocked' ? 'You have not bought any lead yet' : 'No leads right now'} description={view === 'unlocked' ? 'Open "All leads" and tap Buy lead on a requirement that fits your business.' : 'New requirements in your categories appear here as soon as they are approved.'} /> : <LeadsTable leads={query.data.data} busy={busy} canBuy={m.remaining > 0} onBuy={buy} />}
      <Pagination page={page} totalPages={query.data.meta.totalPages} onChange={setPage} className="mt-5" />
    </>}
  </>;
}
