import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDown, ArrowUp, BadgeCheck, ClipboardList, Copy, ExternalLink, Eye, EyeOff, Inbox, Landmark, Mail, Package, Pencil, Plus, Store, Trash2, Truck, Users } from 'lucide-react';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, ImageInput, Panel, Toggle } from '@/admin/components/AdminUI';
import { DeleteRecordButton, RecordActions } from '@/admin/components/RecordEditor';
import { StatCard } from '@/components/layout/DashboardLayout';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/pages/buyer/BuyerPages';
import { AdminContacts, AdminSellers, AdminUsers } from '@/pages/admin/AdminPages';
import { cn, formatDate, formatNumber, formatPrice } from '@/lib/formatters';
import { catalogKeys } from '@/services/catalog';
import { StorefrontPanel } from '@/admin/pages/StorefrontPanel';

const SITE_ORIGIN = typeof window === 'undefined' ? '' : window.location.origin;
const when = (d) => formatDate(d, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// ================================================================ Dashboard

export function DashboardPage() {
  const admin = useAdminStore((s) => s.admin);
  const [days, setDays] = useState(30);
  const kpi = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => adminApi.get('/dashboard'), refetchInterval: 60_000 });
  const trends = useQuery({ queryKey: ['admin', 'trends', days], queryFn: () => adminApi.get('/dashboard/trends', { days }) });
  if (kpi.isError) return <ErrorState error={kpi.error} onRetry={kpi.refetch} />;
  if (kpi.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  const c = kpi.data.counts;
  const t = trends.data;
  const funnelTotal = t ? Object.values(t.rfqFunnel).reduce((a, b) => a + b, 0) : 0;
  return (
    <>
      <AdminHeader title={`Welcome, ${admin.name.split(' ')[0]}`} description={`Live marketplace data · refreshed ${new Date(kpi.dataUpdatedAt).toLocaleTimeString('en-IN')}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/admin/products/review"><StatCard icon={Package} label="Products awaiting review" value={c.productsPending} tone="orange" hint={`${formatNumber(c.products)} live listings`} /></Link>
        <Link to="/admin/requirements?status=pending"><StatCard icon={ClipboardList} label="RFQs to moderate" value={c.rfqPending} tone="orange" hint={`${c.rfqWeek} posted in 7 days`} /></Link>
        <Link to="/admin/verifications"><StatCard icon={BadgeCheck} label="Sellers to verify" value={c.sellersPending} tone="blue" hint={`${formatNumber(c.sellers)} active sellers`} /></Link>
        <Link to="/admin/enquiries"><StatCard icon={Inbox} label="Enquiries (7 days)" value={c.enquiriesWeek} tone="green" /></Link>
        <Link to="/admin/transport-bookings?status=requested"><StatCard icon={Truck} label="New truck requests" value={c.logisticsOpen} tone="navy" /></Link>
        <Link to="/admin/loan-applications?status=submitted"><StatCard icon={Landmark} label="New loan referrals" value={c.loansOpen} tone="navy" /></Link>
        <Link to="/admin/support?status=new"><StatCard icon={Mail} label="Open support requests" value={c.contactsNew} tone="blue" /></Link>
        <Link to="/admin/users"><StatCard icon={Users} label="Registered users" value={formatNumber(c.users)} tone="green" hint={`${formatNumber(c.devices)} app devices with push`} /></Link>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Panel
          title="Marketplace activity"
          description="New records per day (IST)"
          actions={<Select className="w-36" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Date range"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></Select>}
        >
          {trends.isLoading ? <Skeleton className="h-72 rounded-xl" /> : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={t.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="users" name="Users" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.12} />
                  <Area type="monotone" dataKey="rfqs" name="RFQs" stroke="#F57300" fill="#F57300" fillOpacity={0.12} />
                  <Area type="monotone" dataKey="enquiries" name="Enquiries" stroke="#F97316" fill="#F97316" fillOpacity={0.1} />
                  <Area type="monotone" dataKey="logistics" name="Truck requests" stroke="#7C3AED" fill="#7C3AED" fillOpacity={0.08} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
        <Panel title="RFQ moderation funnel" description={`Requirements posted in the last ${days} days`}>
          {!t ? <Skeleton className="h-40" /> : funnelTotal === 0 ? <p className="text-sm text-gray-500">No requirements in this period.</p> : (
            <ul className="space-y-3">
              {['pending', 'approved', 'rejected', 'spam'].map((k) => {
                const n = t.rfqFunnel[k] || 0;
                return (
                  <li key={k}>
                    <div className="mb-1 flex justify-between text-sm"><span className="capitalize">{k}</span><span className="font-semibold">{n}</span></div>
                    <div className="h-2 rounded-full bg-gray-100"><div className={cn('h-2 rounded-full', k === 'approved' ? 'bg-[#F57300]' : k === 'pending' ? 'bg-amber-500' : 'bg-red-400')} style={{ width: `${(n / funnelTotal) * 100}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-6 border-t border-gray-100 pt-4">
            <p className="mb-2 text-sm font-semibold text-[#08245A]">Messaging services</p>
            {[['OTP SMS', kpi.data.services.sms], ['Email', kpi.data.services.email], ['Push', kpi.data.services.push]].map(([n, okay]) => (
              <p key={n} className="flex justify-between py-1 text-sm"><span>{n}</span><span className={okay ? 'font-semibold text-green-700' : 'font-semibold text-red-600'}>{okay ? 'Active' : 'Not configured'}</span></p>
            ))}
          </div>
        </Panel>
      </div>

      {t && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title="Live products by category">
            {!t.byCategory.length ? <p className="text-sm text-gray-500">No live products yet.</p> : (
              <div className="h-64"><ResponsiveContainer><BarChart data={t.byCategory} layout="vertical" margin={{ left: 40 }}><XAxis type="number" allowDecimals={false} fontSize={11} /><YAxis type="category" dataKey="name" width={120} fontSize={11} /><Tooltip /><Bar dataKey="products" fill="#1D4ED8" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div>
            )}
          </Panel>
          <Panel title="Requirements by state" description={`Top states, last ${days} days`}>
            {!t.byState.length ? <p className="text-sm text-gray-500">No requirements in this period.</p> : (
              <ul className="divide-y divide-gray-100 text-sm">{t.byState.map((s) => <li key={s.state} className="flex justify-between py-2"><span>{s.state}</span><span className="font-semibold">{s.requirements}</span></li>)}</ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}

// ================================================================ People

export function UserDrawer({ id, onClose }) {
  const q = useQuery({ queryKey: ['admin', 'user', id], queryFn: () => adminApi.get(`/users/${id}`), enabled: !!id });
  return (
    <Modal open={!!id} onClose={onClose} title="User details" className="sm:max-w-2xl">
      {q.isLoading ? <Skeleton className="h-48" /> : q.isError ? <ErrorState error={q.error} /> : q.data && (
        <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            {[['Name', q.data.user.name], ['Login ID', [q.data.user.email, q.data.user.phone && `+91 ${q.data.user.phone}`].filter(Boolean).join(' or ') || '—'], ['Status', q.data.user.status], ['Email', q.data.user.email || '—'], ['Mobile', q.data.user.phone ? `+91 ${q.data.user.phone}${q.data.user.phoneVerifiedAt ? ' ✔' : ''}` : '—'], ['Roles', q.data.user.roles.join(', ')], ['Joined', when(q.data.user.createdAt)], ['App devices', q.data.devices]].map(([k, v]) => <p key={k}><span className="text-gray-500">{k}: </span><span className="font-medium">{v}</span></p>)}
          </div>
          {!q.data.user.staff?.roleKey && <SetPassword user={q.data.user} />}
          {q.data.seller && <p className="rounded-lg bg-blue-50 p-3">Seller: <Link to={`/admin/sellers/${q.data.seller._id}`} className="font-semibold text-[#1D4ED8]">{q.data.seller.publicName}</Link> · {q.data.seller.city} · <StatusPill value={q.data.seller.verificationStatus} /></p>}
          <List title="Requirements" items={q.data.requirements} render={(r) => `${r.title} · ${r.quantity} ${r.unit} · ${r.moderationStatus}`} />
          <List title="Enquiries" items={q.data.enquiries} render={(e) => `${e.productId?.title || 'Supplier'} → ${e.sellerId?.publicName || ''} · ${e.status}`} />
          <List title="Truck bookings" items={q.data.logistics} render={(l) => `${l.pickup.city} → ${l.drop.city} · ${l.status}`} />
          <List title="Loan referrals" items={q.data.loans} render={(l) => `${l.purpose} · ${l.status}`} />
          <List title="Admin activity on this account" items={q.data.activity} render={(a) => `${when(a.createdAt)} · ${a.action} by ${a.actorEmail || 'system'}`} />
        </div>
      )}
    </Modal>
  );
}

/** Super admin only: passwords are stored as one-way hashes, so the admin sets a new one and shares it. */
function SetPassword({ user }) {
  const me = useAdminStore((s) => s.admin);
  const [value, setValue] = useState('');
  const [shown, setShown] = useState(null);
  const [busy, setBusy] = useState(false);
  if (me?.role !== 'super_admin') return null;
  const run = async (password) => {
    if (!window.confirm(`Set a new password for ${user.name}? They will be signed out of all devices.`)) return;
    setBusy(true);
    try {
      const r = await adminApi.post(`/users/${user._id || user.id}/set-password`, { password, notify: true });
      setShown(r.password); setValue('');
      toast.success('New password set');
    } catch (err) { toast.error(err.details?.map((d) => d.message).join(' · ') || err.message); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="font-semibold text-[#08245A]">Login password (super admin)</p>
      <p className="mt-0.5 text-xs text-gray-600">Passwords are stored encrypted (one-way), so the current password can never be shown — not even to the database. Set a new one and share it with the member; they can change it later.</p>
      {shown && <p className="mt-2 flex items-center gap-2 rounded bg-white p-2 font-mono text-base">{shown}<button type="button" aria-label="Copy password" onClick={() => navigator.clipboard?.writeText(shown).then(() => toast.success('Copied'))}><Copy className="size-4 text-gray-500" /></button><span className="font-sans text-xs text-gray-500">shown once · login: {user.email || `+91 ${user.phone}`}</span></p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Input className="max-w-56" aria-label="New password" placeholder="Type a password (optional)" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="new-password" />
        <Button size="sm" loading={busy} disabled={value.length > 0 && value.length < 8} onClick={() => run(value)}>{value ? 'Set this password' : 'Generate password'}</Button>
      </div>
    </div>
  );
}

function List({ title, items, render }) {
  return (
    <div>
      <p className="mb-1 font-semibold text-[#08245A]">{title} ({items.length})</p>
      {items.length ? <ul className="list-disc space-y-0.5 pl-5 text-gray-700">{items.map((x) => <li key={x._id}>{render(x)}</li>)}</ul> : <p className="text-gray-400">None</p>}
    </div>
  );
}

export function UsersPage({ buyersOnly }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <div className="mb-2 flex justify-end"><p className="text-xs text-gray-500">Click a name to open full details.</p></div>
      <AdminUsers onOpen={setOpen} role={buyersOnly ? 'buyer' : undefined} title={buyersOnly ? 'Buyers & dealers' : 'All users'} />
      <UserDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** Pre-sets list filters through the URL once, then renders the list. */
export function WithDefaultParams({ params, children }) {
  const [sp, setSp] = useSearchParams();
  const missing = Object.entries(params).filter(([k]) => !sp.has(k));
  useEffect(() => {
    if (missing.length) setSp((p) => { const n = new URLSearchParams(p); missing.forEach(([k, v]) => n.set(k, v)); return n; }, { replace: true });
  }, [missing.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return missing.length ? null : children;
}

export function ContactTopicPage({ title, description, q }) {
  return (
    <WithDefaultParams params={{ q, status: '' }}>
      <AdminContacts title={title} description={description} />
    </WithDefaultParams>
  );
}

export function VerificationsPage() {
  return (
    <WithDefaultParams params={{ verification: 'pending' }}>
      <AdminSellers />
    </WithDefaultParams>
  );
}

export function SellerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['admin', 'seller', id], queryFn: () => adminApi.get(`/sellers/${id}`) });
  const qc = useQueryClient();
  const admin = useAdminStore((s) => s.admin);
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  const { seller: s, products, enquiries, productCounts, activity } = q.data;
  const act = async (body, msg) => {
    try {
      await adminApi.patch(`/sellers/${s._id}`, body);
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <>
      <AdminHeader
        title={s.publicName}
        description={`${s.legalName} · ${s.businessType} · ${s.city}, ${s.state} · joined ${formatDate(s.createdAt)}`}
        actions={<>
          <Button to={`/supplier/${s.slug}`} variant="outline" target="_blank">Public page</Button>
          <RecordActions resource="sellers" row={s} />
          {adminCan(admin, 'sellers.verify') && s.verificationStatus !== 'verified' && <Button onClick={() => act({ verificationStatus: 'verified' }, 'Seller verified')}><BadgeCheck className="size-4" /> Verify</Button>}
          {adminCan(admin, 'sellers.verify') && s.verificationStatus === 'pending' && <Button variant="outline" onClick={() => { const note = window.prompt('Reason sent to the seller', 'GSTIN does not match the business name.'); if (note !== null) act({ verificationStatus: 'rejected', note }, 'Verification rejected'); }}>Reject</Button>}
          {adminCan(admin, 'sellers.manage') && <Button variant="ghost" onClick={() => act({ status: s.status === 'suspended' ? 'active' : 'suspended' }, 'Updated')}>{s.status === 'suspended' ? 'Re-activate' : 'Suspend'}</Button>}
          {adminCan(admin, 'sellers.manage') && (
            <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={async () => {
              if (!window.confirm(`Permanently delete ${s.publicName}? Their login account, products, brands, applications and leads are deleted from the database, and the email can register again. This cannot be undone.`)) return;
              try {
                const r = await adminApi.remove(`/sellers/${s._id}`);
                toast.success(`Vendor deleted (${r.products} products removed)`);
                qc.invalidateQueries({ queryKey: ['admin'] });
                navigate('/admin/sellers', { replace: true });
              } catch (e) {
                toast.error(e.message);
              }
            }}><Trash2 className="size-4" /> Delete vendor</Button>
          )}
        </>}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Business & KYC" className="lg:col-span-1">
          <dl className="space-y-2 text-sm">
            {[['Verification', <StatusPill key="v" value={s.verificationStatus} />], ['Account', <StatusPill key="a" value={s.status} />], ['GSTIN', s.gstin || 'Not provided'], ['Owner', s.userId?.name], ['Email', s.userId?.email], ['Mobile', s.userId?.phone ? `+91 ${s.userId.phone}` : '—'], ['Categories', s.categoryIds.map((c) => c.name).join(', ') || '—'], ['Established', s.yearEstablished || '—']].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-gray-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
          {s.about && <p className="mt-4 text-sm text-gray-700">{s.about}</p>}
        </Panel>
        <Panel title={`Products (${Object.values(productCounts).reduce((a, b) => a + b, 0)})`} className="lg:col-span-2" actions={<Link to={`/admin/products?status=&q=`} className="text-sm font-semibold text-[#1D4ED8]">All products</Link>}>
          <p className="mb-3 text-xs text-gray-500">{Object.entries(productCounts).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'No products yet'}</p>
          <ul className="divide-y divide-gray-100">
            {products.map((p) => (
              <li key={p._id} className="flex items-center gap-3 py-2.5 text-sm">
                <img src={p.images?.[0]?.url} alt="" className="size-11 rounded-lg border bg-gray-50 object-cover" />
                <span className="flex-1 font-medium">{p.title}</span>
                <span className="text-gray-500">{p.priceMinor ? formatPrice(p.priceMinor) : 'On request'}</span>
                <StatusPill value={p.status} />
                <Link to={`/admin/products/${p._id}`} className="text-[#1D4ED8]" aria-label="Edit"><Pencil className="size-4" /></Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recent enquiries" className="lg:col-span-2">
          {!enquiries.length ? <p className="text-sm text-gray-500">None yet.</p> : <ul className="divide-y divide-gray-100 text-sm">{enquiries.map((e) => <li key={e._id} className="flex justify-between py-2"><span>{e.contact?.name} · {e.productId?.title || 'Supplier enquiry'}</span><span className="text-gray-500">{formatDate(e.createdAt)} · {e.status}</span></li>)}</ul>}
        </Panel>
        <StorefrontPanel sellerId={s._id} canEdit={adminCan(admin, 'sellers.manage')} />
        <Panel title="Audit trail">
          {!activity.length ? <p className="text-sm text-gray-500">No admin actions yet.</p> : <ul className="space-y-2 text-xs">{activity.map((a) => <li key={a._id}><span className="font-semibold">{a.action}</span> · {a.actorEmail} · {when(a.createdAt)}{a.changes?.verificationStatus ? ` → ${a.changes.verificationStatus}` : ''}</li>)}</ul>}
        </Panel>
      </div>
    </>
  );
}

// ================================================================ Categories & brands

export function CategoriesPage() {
  const admin = useAdminStore((s) => s.admin);
  const canEdit = adminCan(admin, 'catalog.manage');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => adminApi.get('/categories') });
  const [edit, setEdit] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
  const patch = async (id, body, msg) => {
    try {
      await adminApi.patch(`/categories/${id}`, body);
      if (msg) toast.success(msg);
      refresh();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const move = async (list, i, dir) => {
    const next = [...list];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    await adminApi.post('/categories/reorder', { order: next.map((c, idx) => ({ id: c._id, sortOrder: idx + 1 })) });
    refresh();
  };
  const copyLink = async (path) => {
    try {
      await navigator.clipboard.writeText(SITE_ORIGIN + path);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy — open the link and copy it from the address bar');
    }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete “${c.name}”?`)) return;
    try {
      await adminApi.remove(`/categories/${c._id}`);
      toast.success('Deleted');
      refresh();
    } catch (e) {
      toast.error(e.message);
    }
  };
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  const row = (c, list, i, parent, grand) => {
    const child = Boolean(parent);
    const path = grand ? `/category/${grand.slug}/${parent.slug}?child=${c.slug}` : parent ? `/category/${parent.slug}/${c.slug}` : `/category/${c.slug}`;
    const live = c.isActive && (!parent || parent.isActive) && (!grand || grand.isActive);
    return (
    <div key={c._id} className={cn('flex flex-wrap items-center gap-3 py-2.5', child && 'pl-10', grand && 'pl-20', !c.isActive && 'opacity-60')}>
      {canEdit && !child && (
        <span className="flex flex-col">
          <button type="button" disabled={i === 0} onClick={() => move(list, i, -1)} aria-label="Move up" className="disabled:opacity-20"><ArrowUp className="size-3.5" /></button>
          <button type="button" disabled={i === list.length - 1} onClick={() => move(list, i, 1)} aria-label="Move down" className="disabled:opacity-20"><ArrowDown className="size-3.5" /></button>
        </span>
      )}
      {c.image ? <img src={c.image} alt="" className={cn('rounded-lg border object-cover', child ? 'size-8' : 'size-10')} /> : null}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-gray-900">{c.name} <span className="font-mono text-xs font-normal text-gray-400">/{c.slug}</span></p>
        <p className="text-xs text-gray-500">{grand ? 'Child category · ' : ''}{c.productCount} products{!child && ` · ${c.children.length} sub-categories`}{child && !grand && c.children?.length ? ` · ${c.children.length} child categories` : ''}{c.showInNav && !child ? ' · in menu' : ''}{c.showcase && !child ? ' · showcase' : ''}{!live && ' · hidden from website & app'}</p>
        {live && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <a href={path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"><ExternalLink className="size-3.5" /> {SITE_ORIGIN}{path}</a>
            <button type="button" onClick={() => copyLink(path)} className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-900"><Copy className="size-3.5" /> Copy link</button>
          </p>
        )}
      </div>
      {canEdit && (
        <div className="flex gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => patch(c._id, { isActive: !c.isActive }, c.isActive ? 'Hidden' : 'Visible')} aria-label={c.isActive ? 'Hide' : 'Show'}>{c.isActive ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</Button>
          <Button size="sm" variant="outline" onClick={() => setEdit(c)}><Pencil className="size-4" /></Button>
          {!child && <Button size="sm" variant="outline" onClick={() => setEdit({ parentId: c._id, parentName: c.name, parentPath: `/category/${c.slug}` })}><Plus className="size-4" /> Sub</Button>}
          {child && !grand && <Button size="sm" variant="outline" onClick={() => setEdit({ parentId: c._id, parentName: c.name, parentPath: `/category/${parent.slug}/${c.slug}`, childLevel: true })}><Plus className="size-4" /> Child</Button>}
          <Button size="sm" variant="ghost" onClick={() => remove(c)} aria-label="Delete"><Trash2 className="size-4 text-red-600" /></Button>
        </div>
      )}
    </div>
    );
  };
  return (
    <>
      <AdminHeader title="Categories" description="Three-level category tree (main → sub → child) used by the website and app — changes show on the website within a minute and in the app the next time it is opened. Use the link under each category to check it live. Hide instead of deleting when products exist." actions={canEdit && <Button onClick={() => setEdit({})}><Plus className="size-4" /> Add category</Button>} />
      <Panel>
        <div className="divide-y divide-gray-100">
          {q.data.map((c, i) => (
            <div key={c._id}>{row(c, q.data, i)}{c.children.map((ch, j) => <div key={ch._id}>{row(ch, c.children, j, c)}{(ch.children || []).map((g, k) => row(g, ch.children, k, ch, c))}</div>)}</div>
          ))}
        </div>
      </Panel>
      {edit && <CategoryModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
    </>
  );
}

function CategoryModal({ value, onClose, onSaved }) {
  const isNew = !value._id;
  const isSub = Boolean(value.parentId || value.parentName);
  const qc = useQueryClient();
  const [f, setF] = useState({ name: value.name || '', slug: value.slug || '', description: value.description || '', image: value.image || '', showInNav: value.showInNav ?? true, showcase: value.showcase ?? true, isActive: value.isActive ?? true });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...f, slug: f.slug || undefined, ...(isNew && value.parentId ? { parentId: value.parentId } : {}) };
      if (!isNew && isSub) for (const k of ['showInNav', 'showcase']) delete body[k];
      const doc = isNew ? await adminApi.post('/categories', body) : await adminApi.patch(`/categories/${value._id}`, body);
      const path = isNew ? (value.childLevel ? `${value.parentPath}?child=${doc.slug}` : value.parentPath ? `${value.parentPath}/${doc.slug.split('/').pop()}` : `/category/${doc.slug}`) : null;
      if (path && doc.isActive) {
        toast.success(`${doc.name} is live on the website and app`, { description: SITE_ORIGIN + path, action: { label: 'Open', onClick: () => window.open(path, '_blank', 'noopener') }, duration: 10000 });
      } else toast.success('Saved');
      qc.invalidateQueries({ queryKey: catalogKeys.categories });
      qc.invalidateQueries({ queryKey: catalogKeys.home });
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? (value.parentName ? `New ${value.childLevel ? 'child' : 'sub'}-category in ${value.parentName}` : 'New category') : `Edit ${value.name}`} className="max-w-xl">
      <form onSubmit={save} className="space-y-4">
        <Field label="Name" required>{(a) => <Input {...a} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <Field label="URL slug" hint="Leave empty to generate from the name. Changing it breaks old links.">{(a) => <Input {...a} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} />}</Field>
        <Field label="Description">{(a) => <Textarea {...a} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        <ImageInput label={isSub ? 'Sub-category image (homepage card)' : 'Category image'} value={f.image} onChange={(image) => setF({ ...f, image })} />
        <Toggle label="Visible on website & app" checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} />
        {!isSub && <Toggle label="Show in top menu" checked={f.showInNav} onChange={(v) => setF({ ...f, showInNav: v })} />}
        {!isSub && <Toggle label="Own section on the homepage" checked={f.showcase} onChange={(v) => setF({ ...f, showcase: v })} />}
        <Button type="submit" loading={busy} className="w-full">Save</Button>
      </form>
    </Modal>
  );
}

export function BrandsPage() {
  const admin = useAdminStore((s) => s.admin);
  const canEdit = adminCan(admin, 'catalog.manage');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'brands'], queryFn: () => adminApi.get('/brands') });
  const [edit, setEdit] = useState(null);
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  return (
    <>
      <AdminHeader title="EV brands" description="Brands shown in the brand directory and on product pages." actions={canEdit && <Button onClick={() => setEdit({})}><Plus className="size-4" /> Add brand</Button>} />
      {q.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : !q.data.length ? <EmptyState icon={Store} title="No brands yet" description="Add the EV brands your sellers represent." /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((b) => (
            <div key={b._id} className={cn('flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4', b.status === 'hidden' && 'opacity-60')}>
              <span className="grid size-12 place-items-center overflow-hidden rounded-xl font-bold text-white" style={{ background: b.accent }}>{b.logo ? <img src={b.logo} alt="" className="size-full bg-white object-contain" /> : b.name.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1"><p className="font-semibold">{b.name}</p><p className="truncate text-xs text-gray-500">{b.sellerId?.publicName || 'No seller linked'}{b.isFeatured ? ' · featured' : ''}</p></div>
              {canEdit && <Button size="sm" variant="outline" onClick={() => setEdit(b)}><Pencil className="size-4" /></Button>}
              <DeleteRecordButton resource="brands" id={b._id} name={b.name} permission="catalog.manage" />
            </div>
          ))}
        </div>
      )}
      {edit && <BrandModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); qc.invalidateQueries({ queryKey: ['admin', 'brands'] }); }} />}
    </>
  );
}

function BrandModal({ value, onClose, onSaved }) {
  const isNew = !value._id;
  const sellers = useQuery({ queryKey: ['admin', 'sellers-all'], queryFn: () => adminApi.list('/sellers', { status: 'active', limit: 100 }) });
  const [f, setF] = useState({ name: value.name || '', description: value.description || '', logo: value.logo || '', accent: value.accent || '#073A98', sellerId: value.sellerId?._id || value.sellerId || '', isFeatured: !!value.isFeatured, status: value.status || 'active' });
  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, sellerId: f.sellerId || null };
      if (isNew) await adminApi.post('/brands', body);
      else await adminApi.patch(`/brands/${value._id}`, body);
      toast.success('Saved');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'New brand' : `Edit ${value.name}`} className="max-w-xl">
      <form onSubmit={save} className="space-y-4">
        <Field label="Brand name" required>{(a) => <Input {...a} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <Field label="Owner seller">{(a) => <Select {...a} value={f.sellerId} onChange={(e) => setF({ ...f, sellerId: e.target.value })}><option value="">None</option>{(sellers.data?.data || []).map((s) => <option key={s._id} value={s._id}>{s.publicName}</option>)}</Select>}</Field>
        <Field label="Description">{(a) => <Textarea {...a} rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        <ImageInput label="Logo" aspect="aspect-square" value={f.logo} onChange={(logo) => setF({ ...f, logo })} />
        <Field label="Accent colour">{(a) => <Input {...a} type="color" className="h-11 w-24 p-1" value={f.accent} onChange={(e) => setF({ ...f, accent: e.target.value })} />}</Field>
        <Toggle label="Featured" checked={f.isFeatured} onChange={(v) => setF({ ...f, isFeatured: v })} />
        <Toggle label="Visible in directory" checked={f.status === 'active'} onChange={(v) => setF({ ...f, status: v ? 'active' : 'hidden' })} />
        <Button type="submit" className="w-full">Save</Button>
      </form>
    </Modal>
  );
}

// ================================================================ Plans

export function PlansPage() {
  const admin = useAdminStore((s) => s.admin);
  const canEdit = adminCan(admin, 'plans.manage');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'plans'], queryFn: () => adminApi.get('/plans') });
  const [edit, setEdit] = useState(null);
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  return (
    <>
      <AdminHeader title="Subscription plans" description="Plans shown on the website and app pricing page. Online payment is not integrated yet — plans are activated manually by the team." actions={canEdit && <Button onClick={() => setEdit({})}><Plus className="size-4" /> New plan</Button>} />
      {q.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data.map((p) => (
            <div key={p._id} className={cn('rounded-2xl border bg-white p-5', p.highlighted ? 'border-[#F57300]' : 'border-gray-200', !p.isActive && 'opacity-60')}>
              <div className="flex items-start justify-between"><div><p className="text-lg font-bold">{p.name}</p><p className="text-xs text-gray-500">{p.audience} · {p.durationDays} days{p.isProvisional ? ' · provisional' : ''}</p></div>{canEdit && <Button size="sm" variant="outline" onClick={() => setEdit(p)}><Pencil className="size-4" /></Button>}</div>
              <p className="mt-3 text-2xl font-extrabold">{p.priceMinor ? formatPrice(p.priceMinor) : 'Free'} <span className="text-sm font-normal text-gray-500">+{p.taxPercent}% GST</span></p>
              <p className="mt-2 text-sm text-gray-600">{(p.leadQuota?.quantity || 0) + (p.freeLeads || 0)} leads / {p.leadQuota?.period || 'term'} ({p.freeLeads || 0} bonus free) · {p.listingLimit ?? '∞'} listings{p.isDefault ? ' · automatic free default' : ''}</p>
              <ul className="mt-3 list-disc pl-5 text-sm text-gray-700">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              {!p.isActive && <p className="mt-2 text-xs font-semibold text-red-600">Hidden from pricing page</p>}
              <DeleteRecordButton resource="plans" id={p._id} name={p.name} permission="plans.manage" />
            </div>
          ))}
        </div>
      )}
      {edit && <PlanModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); qc.invalidateQueries({ queryKey: ['admin', 'plans'] }); }} />}
    </>
  );
}

function PlanModal({ value, onClose, onSaved }) {
  const isNew = !value._id;
  const [f, setF] = useState({
    name: value.name || '', audience: value.audience || 'seller', isDefault: !!value.isDefault, tagline: value.tagline || '', price: value.priceMinor ? value.priceMinor / 100 : 0, taxPercent: value.taxPercent ?? 18, durationDays: value.durationDays || 365,
    trialDays: value.trialDays ?? 0, leadQty: value.leadQuota?.quantity ?? 5, freeLeads: value.freeLeads || 0, leadPeriod: value.leadQuota?.period || 'month', listingLimit: value.listingLimit ?? 20, features: (value.features || []).join('\n'), highlighted: !!value.highlighted, isProvisional: !!value.isProvisional, isActive: value.isActive ?? true, sortOrder: value.sortOrder ?? 0,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    const body = { name: f.name, audience: f.audience, isDefault: f.isDefault, freeLeads: Number(f.freeLeads), tagline: f.tagline, price: Number(f.price), taxPercent: Number(f.taxPercent), durationDays: Number(f.durationDays), trialDays: Number(f.trialDays), leadQuota: { quantity: Number(f.leadQty), period: f.leadPeriod }, listingLimit: Number(f.listingLimit), features: f.features.split('\n').map((x) => x.trim()).filter(Boolean), highlighted: f.highlighted, isProvisional: f.isProvisional, isActive: f.isActive, sortOrder: Number(f.sortOrder) };
    try {
      if (isNew) await adminApi.post('/plans', body);
      else await adminApi.patch(`/plans/${value._id}`, body);
      toast.success('Plan saved — website and app show it immediately');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'New plan' : `Edit ${value.name}`} className="max-w-2xl">
      <form onSubmit={save} className="grid max-h-[72vh] gap-3 overflow-y-auto p-1 sm:grid-cols-2">
        <Field label="Name" required>{(a) => <Input {...a} value={f.name} onChange={set('name')} />}</Field>
        <Field label="Audience">{(a) => <Select {...a} value={f.audience} onChange={set('audience')}><option value="all">Everyone</option><option value="buyer">Buyers / customers</option><option value="seller">Sellers / vendors</option><option value="logistics">Logistics partners</option><option value="provider">Service providers</option></Select>}</Field>
        <Field label="Tagline" className="sm:col-span-2">{(a) => <Input {...a} value={f.tagline} onChange={set('tagline')} />}</Field>
        <Field label="Price (₹, before GST)">{(a) => <Input {...a} type="number" min={0} value={f.price} onChange={set('price')} />}</Field>
        <Field label="GST %">{(a) => <Input {...a} type="number" min={0} max={28} value={f.taxPercent} onChange={set('taxPercent')} />}</Field>
        <Field label="Validity (days)">{(a) => <Input {...a} type="number" min={1} value={f.durationDays} onChange={set('durationDays')} />}</Field>
        <Field label="Free trial (days)">{(a) => <Input {...a} type="number" min={0} max={90} value={f.trialDays} onChange={set('trialDays')} />}</Field>
        <Field label="Product listing limit">{(a) => <Input {...a} type="number" min={0} value={f.listingLimit} onChange={set('listingLimit')} />}</Field>
        <Field label="Lead quota">{(a) => <Input {...a} type="number" min={0} value={f.leadQty} onChange={set('leadQty')} />}</Field>
        <Field label="Additional free leads" hint="Added to the lead quota in each allowance period.">{(a) => <Input {...a} type="number" min={0} max={100000} value={f.freeLeads} onChange={set('freeLeads')} />}</Field>
        <Field label="Per">{(a) => <Select {...a} value={f.leadPeriod} onChange={set('leadPeriod')}><option value="week">Week</option><option value="month">Month</option><option value="term">Whole term</option></Select>}</Field>
        <Field label="Features (one per line)" className="sm:col-span-2">{(a) => <Textarea {...a} rows={5} value={f.features} onChange={set('features')} />}</Field>
        <div className="sm:col-span-2">
          <Toggle label="Highlight as most popular" checked={f.highlighted} onChange={(v) => setF({ ...f, highlighted: v })} />
          <Toggle label="Mark as provisional pricing" checked={f.isProvisional} onChange={(v) => setF({ ...f, isProvisional: v })} />
          <Toggle label="Show on pricing page" checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} />
          <Toggle label="Automatic free default for this audience" description="Price must be zero. Matching users receive this plan unless an active plan is assigned." checked={f.isDefault} onChange={(v) => setF({ ...f, isDefault: v })} />
        </div>
        <div className="sm:col-span-2"><Button type="submit" className="w-full">Save plan</Button></div>
      </form>
    </Modal>
  );
}

