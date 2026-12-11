import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, FileText, KeyRound, Pencil, Search, Store, Trash2, UserPlus } from 'lucide-react';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { RecordActions } from '@/admin/components/RecordEditor';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { cn, formatDate, formatPrice } from '@/lib/formatters';
import { PROFILE_SECTIONS } from '@/pages/vendor/vendorConfig';

const STATUS = { new: ['New', 'bg-blue-50 text-blue-800'], in_review: ['In review', 'bg-amber-50 text-amber-800'], approved: ['Approved', 'bg-green-50 text-green-800'], rejected: ['Rejected', 'bg-red-50 text-red-700'] };
const PLAN = { 'vendor-monthly': 'Vendor ₹999/month', 'dealer-monthly': 'Dealer ₹499/month' };
const BUSINESS_KIND_LABEL = { oem: 'OEM / Brand owner', manufacturer: 'Manufacturer', dealer: 'Dealer', distributor: 'Distributor', importer: 'Importer', trader: 'Trader / Wholesaler', service: 'Service provider' };
const SPEC_LABEL = { motorPower: 'Motor power', motorCompany: 'Motor company', controller: 'Controller', controllerCurrent: 'Controller current', batteryType: 'Battery type', batteryVoltage: 'Battery voltage', batteryCapacity: 'Battery capacity', chargingTime: 'Charging time', topSpeed: 'Top speed', range: 'Range', brakeType: 'Brakes', suspension: 'Suspension', tyreSize: 'Tyre size', frontBrake: 'Front brake', rearBrake: 'Rear brake', frontSuspension: 'Front suspension', rearSuspension: 'Rear suspension', frontTyre: 'Front tyre size', rearTyre: 'Rear tyre size', chassisWeight: 'Chassis weight', loadCapacity: 'Load capacity', bodyMaterial: 'Body material' };
const human = (k) => SPEC_LABEL[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const rupee = (n) => (n || n === 0 ? formatPrice(Number(n) * 100) : '—');

function StatusBadge({ value }) {
  const [label, cls] = STATUS[value] || [value, 'bg-gray-100 text-gray-700'];
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-semibold', cls)}>{label}</span>;
}

function Rows({ rows }) {
  return (
    <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
      {rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-gray-100 py-1"><dt className="text-gray-500">{k}</dt><dd className="text-right font-medium break-words">{v}</dd></div>
      ))}
    </dl>
  );
}

function Block({ title, children }) {
  return (
    <div>
      <p className="mb-2 text-sm font-bold text-[#08245A]">{title}</p>
      {children}
    </div>
  );
}

function EditForm({ app, onSaved, onCancel }) {
  const [f, setF] = useState({
    company: { name: app.company?.name || '', brandName: app.company?.brandName || '', gstNumber: app.company?.gstNumber || '', website: app.company?.website || '' },
    contactPerson: { name: app.contactPerson?.name || '', mobile: app.contactPerson?.mobile || '', email: app.contactPerson?.email || '', designation: app.contactPerson?.designation || '' },
    headOffice: { state: app.headOffice?.state || '', city: app.headOffice?.city || '', address: app.headOffice?.address || '' },
  });
  const [busy, setBusy] = useState(false);
  const set = (g, k) => (e) => setF({ ...f, [g]: { ...f[g], [k]: e.target.value } });
  const save = async () => {
    setBusy(true);
    try {
      await adminApi.patch(`/vendor-applications/${app._id}`, f);
      toast.success('Application updated');
      onSaved();
    } catch (e) {
      toast.error(e.details?.[0]?.message || e.message);
    } finally {
      setBusy(false);
    }
  };
  const input = (g, k, label) => <Field label={label}>{(a) => <Input {...a} value={f[g][k]} onChange={set(g, k)} />}</Field>;
  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {input('company', 'name', 'Company name')}{input('company', 'brandName', 'Brand name')}{input('company', 'gstNumber', 'GSTIN')}{input('company', 'website', 'Website')}
        {input('contactPerson', 'name', 'Contact name')}{input('contactPerson', 'designation', 'Designation')}{input('contactPerson', 'mobile', 'Mobile')}{input('contactPerson', 'email', 'Email')}
        {input('headOffice', 'state', 'State')}{input('headOffice', 'city', 'City')}
      </div>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button onClick={save} loading={busy}>Save changes</Button></div>
    </div>
  );
}

function CreateSeller({ app, onDone, onCancel }) {
  const [password, setPassword] = useState(() => `Gek-${Math.random().toString(36).slice(2, 8)}${Math.floor(Math.random() * 90 + 10)}`);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await adminApi.post(`/vendor-applications/${app._id}/create-seller`, { password, verified });
      toast.success(r.existingUser ? 'Seller profile added to the existing account' : 'Seller account created');
      onDone(r);
    } catch (e) {
      toast.error(e.details?.[0]?.message || e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-xl border border-green-200 bg-green-50/60 p-4 text-sm">
      <p>Creates a seller login for <strong>{app.contactPerson?.email}</strong> / +91 {app.contactPerson?.mobile} and a storefront for <strong>{app.company?.brandName || app.company?.name}</strong>. The application is marked approved.</p>
      <Field label="Temporary password (share it with the vendor by phone)" hint="If this email or mobile already has an account, the existing password stays.">
        {(a) => <Input {...a} value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-4" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> Documents checked — show the Verified badge</label>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button onClick={go} loading={busy}><UserPlus className="size-4" /> Create seller account</Button></div>
    </div>
  );
}

function VendorDrawer({ id, onClose }) {
  const admin = useAdminStore((s) => s.admin);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'vendor-application', id], queryFn: () => adminApi.get(`/vendor-applications/${id}`), enabled: !!id });
  const [mode, setMode] = useState(null);
  const [note, setNote] = useState(null);
  const canManage = adminCan(admin, 'sellers.manage');
  const app = q.data;
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const close = () => { setMode(null); setNote(null); onClose(); };

  const setStatus = async (status) => {
    try {
      await adminApi.patch(`/vendor-applications/${id}`, { status, ...(note !== null ? { adminNote: note } : {}) });
      toast.success('Status updated');
      refresh();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const saveNote = async () => {
    try {
      await adminApi.patch(`/vendor-applications/${id}`, { adminNote: note ?? '' });
      toast.success('Note saved');
      setNote(null);
      refresh();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete the application from ${app.company?.name} and all its documents? This cannot be undone.`)) return;
    try {
      await adminApi.remove(`/vendor-applications/${id}`);
      toast.success('Application deleted');
      refresh();
      close();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const open = (d) => adminApi.openFile(`/vendor-applications/${id}/files/${d.fileId}`).catch((e) => toast.error(e.message));

  const groups = {};
  for (const it of app?.items || []) (groups[it.group || 'Items'] ||= []).push(it);

  return (
    <Modal open={!!id} onClose={close} title={app ? `${app.company?.name} · ${app.reference}` : 'Vendor application'} className="sm:max-w-4xl">
      {q.isLoading ? <Skeleton className="h-64" /> : q.isError ? <ErrorState error={q.error} /> : app && (
        <div className="max-h-[75vh] space-y-6 overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={app.status} />
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">{app.categoryLabel}</span>
            {app.businessType && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">{BUSINESS_KIND_LABEL[app.businessType] || app.businessType}</span>}
            <span className="text-xs text-gray-500">Submitted {formatDate(app.createdAt)}{app.reviewedBy ? ` · reviewed by ${app.reviewedBy.name}` : ''}</span>
            {app.sellerId && <Link to={`/admin/sellers/${app.sellerId._id}`} className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-[#1D4ED8]" onClick={close}><Store className="size-4" /> {app.sellerId.publicName}</Link>}
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Select aria-label="Status" className="h-9 w-40" value={app.status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select>
              <Button size="sm" variant="outline" onClick={() => setMode(mode === 'edit' ? null : 'edit')}><Pencil className="size-4" /> Edit</Button>
              {!app.sellerId && <Button size="sm" onClick={() => setMode(mode === 'seller' ? null : 'seller')}><KeyRound className="size-4" /> Create seller account</Button>}
              <Button size="sm" variant="ghost" className="ml-auto text-red-600 hover:bg-red-50" onClick={remove}><Trash2 className="size-4" /> Delete</Button>
            </div>
          )}
          {mode === 'edit' && <EditForm app={app} onSaved={() => { setMode(null); refresh(); }} onCancel={() => setMode(null)} />}
          {mode === 'seller' && <CreateSeller app={app} onDone={() => { setMode(null); refresh(); }} onCancel={() => setMode(null)} />}

          <Block title="Admin note">
            <Textarea aria-label="Admin note" rows={2} value={note ?? app.adminNote ?? ''} onChange={(e) => setNote(e.target.value)} disabled={!canManage} placeholder="Call notes, verification remarks…" />
            {note !== null && <div className="mt-2 flex justify-end"><Button size="sm" onClick={saveNote}>Save note</Button></div>}
          </Block>

          <Block title="Company">
            <Rows rows={[['Registered name', app.company?.name], ['Brand', app.company?.brandName], ['Established', app.company?.establishedYear], ['GSTIN', app.company?.gstNumber], ['Website', app.company?.website && <a key="w" href={app.company.website} target="_blank" rel="noopener noreferrer" className="text-[#1D4ED8]">{app.company.website}</a>], ['Organisation type', app.registrationType], ['Brand origin', app.origin], ['Plan', PLAN[app.plan]], ['Pickup facility', app.pickupFacility], ['Financer available', app.financerAvailable ? 'Yes' : undefined]]} />
            {app.company?.profile && <p className="mt-2 text-sm whitespace-pre-line text-gray-700">{app.company.profile}</p>}
          </Block>

          <Block title="Categories">
            <p className="mb-2 text-sm font-semibold text-gray-900">{app.categoryLabel}</p>
            <div className="flex flex-wrap gap-1.5">{[...(app.subCategories || []), app.otherCategory].filter(Boolean).map((s) => <span key={s} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">{s}</span>)}</div>
          </Block>

          {app.profileDisplay && (
            <Block title="Profile page — what the vendor wants dealers to see">
              <div className="flex flex-wrap gap-1.5">
                {PROFILE_SECTIONS.map(([k, label]) => <span key={k} className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', app.profileDisplay[k] ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-400 line-through')}>{label}</span>)}
              </div>
              <p className="mt-2 text-xs text-gray-500">Copied to the seller's storefront when you create the seller. Change later in Sellers → seller → Storefront.</p>
            </Block>
          )}

          <Block title="Contacts">
            <Rows rows={[
              ['Applicant', `${app.contactPerson?.name}${app.contactPerson?.designation ? ` (${app.contactPerson.designation})` : ''}`],
              ['Mobile', app.contactPerson?.mobile && <a key="m" href={`tel:+91${app.contactPerson.mobile}`} className="text-[#1D4ED8]">+91 {app.contactPerson.mobile}</a>],
              ['WhatsApp', app.contactPerson?.whatsapp && <a key="wa" href={`https://wa.me/91${app.contactPerson.whatsapp}`} target="_blank" rel="noopener noreferrer" className="text-[#1D4ED8]">+91 {app.contactPerson.whatsapp}</a>],
              ['Email', app.contactPerson?.email && <a key="e" href={`mailto:${app.contactPerson.email}`} className="text-[#1D4ED8]">{app.contactPerson.email}</a>],
              ...[['md', 'Managing director'], ['sales', 'Sales'], ['service', 'Service']].filter(([k]) => app.team?.[k]?.name || app.team?.[k]?.mobile).map(([k, l]) => [l, [app.team[k].name, app.team[k].mobile && `+91 ${app.team[k].mobile}`, app.team[k].email].filter(Boolean).join(' · ')]),
            ]} />
          </Block>

          <Block title="Locations">
            <Rows rows={[
              ['Head office', [app.headOffice?.address, app.headOffice?.city, app.headOffice?.state].filter(Boolean).join(', ')],
              ['Map', app.headOffice?.mapLink && <a key="map" href={app.headOffice.mapLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#1D4ED8]">Open <ExternalLink className="size-3" /></a>],
              ['Factory', [app.factory?.address, app.factory?.city, app.factory?.state].filter(Boolean).join(', ')],
              ['Capacity', app.factory?.capacity],
              ['Service area', app.serviceArea],
            ]} />
          </Block>

          <Block title={`Documents (${app.documents?.length || 0})`}>
            {app.documents?.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {app.documents.map((d) => (
                  <li key={d.fileId}>
                    <button type="button" onClick={() => open(d)} className="flex w-full items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-left text-sm hover:border-[#1D4ED8]">
                      <FileText className="size-4 shrink-0 text-[#1D4ED8]" />
                      <span className="min-w-0 flex-1"><span className="block font-semibold">{d.label || d.type}</span><span className="block truncate text-xs text-gray-500">{d.name}</span></span>
                      <ExternalLink className="size-3.5 text-gray-400" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-400">No documents uploaded</p>}
          </Block>

          {app.products?.length > 0 && (
            <Block title="Products">
              <div className="space-y-3">
                {app.products.map((p, i) => (
                  <div key={i} className="rounded-xl border border-gray-200 p-3">
                    <p className="font-semibold">{[p.brandName, p.modelName, p.variant].filter(Boolean).join(' · ') || `Product ${i + 1}`}</p>
                    <Rows rows={[['Ex-factory price', p.exFactoryPrice && rupee(p.exFactoryPrice)], ['Dealer price', p.dealerPrice && rupee(p.dealerPrice)], ['MRP', p.mrp && rupee(p.mrp)], ['Colours', p.colors], ['Launch year', p.launchYear], ...Object.entries(p.specs || {}).map(([k, v]) => [human(k), v])]} />
                    {p.pricing?.length > 0 && <ul className="mt-2 space-y-0.5 text-sm">{p.pricing.map((r) => <li key={r.label} className="flex justify-between gap-3"><span className="text-gray-600">{r.label}</span><span className="font-medium">{rupee(r.price)}</span></li>)}</ul>}
                  </div>
                ))}
              </div>
            </Block>
          )}

          {Object.keys(groups).length > 0 && (
            <Block title="Products, parts & services">
              <div className="space-y-3">
                {Object.entries(groups).map(([g, list]) => (
                  <div key={g}>
                    <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{g}</p>
                    <ul className="mt-1 grid gap-x-6 text-sm sm:grid-cols-2">
                      {list.map((it, j) => <li key={j} className="flex justify-between gap-3 border-b border-gray-100 py-1"><span>{it.name}{it.note ? <span className="text-gray-500"> · {it.note}</span> : ''}</span><span className="text-right font-medium">{[it.moq ? `MOQ ${it.moq}` : '', it.price || it.price === 0 ? `${rupee(it.price)}${it.unit ? ` ${it.unit.toLowerCase()}` : ''}` : ''].filter(Boolean).join(' · ') || '✓'}</span></li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </Block>
          )}

          {app.details && Object.keys(app.details).length > 0 && <Block title="Other details"><Rows rows={Object.entries(app.details).map(([k, v]) => [human(k), Array.isArray(v) ? v.join(', ') : String(v)])} /></Block>}
          {app.notes && <Block title="Applicant notes"><p className="text-sm whitespace-pre-line text-gray-700">{app.notes}</p></Block>}
        </div>
      )}
    </Modal>
  );
}

export function VendorApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const [qText, setQText] = useState(params.get('q') || '');
  const status = params.get('status') || '';
  const category = params.get('category') || '';
  const page = Number(params.get('page') || 1);
  const openId = params.get('open');
  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v ? next.set(k, v) : next.delete(k));
    if (!('page' in patch)) next.delete('page');
    setParams(next);
  };
  const list = useQuery({
    queryKey: ['admin', 'vendor-applications', status, category, params.get('q') || '', page],
    queryFn: () => adminApi.list('/vendor-applications', { status: status || undefined, category: category || undefined, q: params.get('q') || undefined, page }),
    placeholderData: keepPreviousData,
  });
  const meta = list.data?.meta || {};
  const counts = meta.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <>
      <AdminHeader title="Vendor applications" description="'Become a Vendor' registrations from the website — review documents, update status, create the seller account or delete." actions={<><RecordActions resource="vendor-applications" create /><Button to="/become-a-vendor" variant="outline" target="_blank"><ExternalLink className="size-4" /> Open public form</Button></>} />
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {[['', `All (${total})`], ...Object.entries(STATUS).map(([k, [l]]) => [k, `${l} (${counts[k] || 0})`])].map(([k, l]) => (
            <button key={k || 'all'} type="button" onClick={() => update({ status: k })} className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', status === k ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-200 bg-white')}>{l}</button>
          ))}
          <Select aria-label="Category" className="h-9 w-56" value={category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {Object.entries(meta.categories || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
          <form className="relative ml-auto" onSubmit={(e) => { e.preventDefault(); update({ q: qText.trim() }); }}>
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-gray-400" />
            <Input aria-label="Search applications" className="h-9 w-64 pl-8" placeholder="Company, contact, reference, city" value={qText} onChange={(e) => setQText(e.target.value)} />
          </form>
        </div>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isLoading ? <Skeleton className="h-64" /> : !list.data.data.length ? (
          <EmptyState icon={Store} title="No vendor applications" description="Applications submitted at /become-a-vendor appear here." />
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="border-y border-gray-100 bg-gray-50"><tr><th className={thCls}>Company</th><th className={thCls}>Category</th><th className={thCls}>Contact</th><th className={thCls}>City</th><th className={thCls}>Docs</th><th className={thCls}>Status</th><th className={thCls}>Submitted</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {list.data.data.map((a) => (
                  <tr key={a._id} className="cursor-pointer hover:bg-gray-50" onClick={() => update({ open: a._id, page: String(page) })}>
                    <td className={tdCls}><p className="font-semibold text-[#08245A]">{a.company?.name}</p><p className="text-xs text-gray-500">{a.reference}{a.company?.brandName ? ` · ${a.company.brandName}` : ''}</p></td>
                    <td className={tdCls}>{a.categoryLabel}<p className="text-xs text-gray-500">{(a.subCategories || []).slice(0, 2).join(', ')}{a.subCategories?.length > 2 ? ` +${a.subCategories.length - 2}` : ''}</p></td>
                    <td className={tdCls}>{a.contactPerson?.name}<p className="text-xs text-gray-500">+91 {a.contactPerson?.mobile}</p></td>
                    <td className={tdCls}>{[a.headOffice?.city, a.headOffice?.state].filter(Boolean).join(', ') || '—'}</td>
                    <td className={tdCls}>{a.documentCount}</td>
                    <td className={tdCls}><StatusBadge value={a.status} />{a.sellerId && <p className="mt-1 text-xs text-green-700">Seller created</p>}</td>
                    <td className={tdCls}>{formatDate(a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta.totalPages > 1 && <Pagination className="mt-4" page={page} totalPages={meta.totalPages} onChange={(p) => update({ page: String(p) })} />}
      </Panel>
      <VendorDrawer id={openId} onClose={() => update({ open: '', page: page > 1 ? String(page) : '' })} />
    </>
  );
}
