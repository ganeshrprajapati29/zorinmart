import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, History, ImagePlus, Pencil, Plus, RotateCcw, Save, Send, Trash2, X } from 'lucide-react';
import { adminApi } from '@/admin/adminApi';
import { AdminHeader, ImageInput, Panel, Toggle } from '@/admin/components/AdminUI';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { cn, formatDate } from '@/lib/formatters';

const when = (d) => formatDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fail = (e) => toast.error(e.message);

function Revisions({ revisions, onRestored }) {
  if (!revisions?.length) return <p className="text-sm text-gray-500">No published versions yet.</p>;
  return (
    <ul className="divide-y divide-gray-100 text-sm">
      {revisions.map((r) => (
        <li key={r._id} className="flex items-center justify-between gap-2 py-2">
          <span><span className="font-semibold">v{r.version}</span> · {r.note || 'Saved'} <span className="block text-xs text-gray-500">{r.authorEmail} · {when(r.createdAt)}</span></span>
          <Button size="sm" variant="ghost" onClick={async () => { if (!window.confirm(`Restore version ${r.version}? It goes live immediately.`)) return; try { await adminApi.post(`/cms/revisions/${r._id}/restore`); toast.success('Restored'); onRestored(); } catch (e) { fail(e); } }}><RotateCcw className="size-4" /> Restore</Button>
        </li>
      ))}
    </ul>
  );
}

// ================================================================ Homepage CMS

const blankHome = { intro: { title: '', highlight: '', subtitle: '' }, trust: [], showcaseSections: [], regions: { title: '', subtitle: '' }, steps: { title: '', subtitle: '', items: [] }, rfq: { titleLines: ['', ''], benefits: [] } };

function ItemList({ items, onChange, fields, max }) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-[1fr_1fr_2fr_auto]">
          {fields.map(([k, label]) => <Input key={k} placeholder={label} aria-label={label} value={it[k] || ''} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />)}
          <Button size="sm" variant="ghost" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove"><X className="size-4" /></Button>
        </div>
      ))}
      {items.length < max && <Button size="sm" variant="outline" onClick={() => onChange([...items, {}])}><Plus className="size-4" /> Add</Button>}
    </div>
  );
}

export function HomepageCmsPage() {
  const q = useQuery({ queryKey: ['admin', 'cms-home'], queryFn: () => adminApi.get('/cms/homepage') });
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  return <HomepageEditor key={q.dataUpdatedAt} data={q.data} />;
}

function HomepageEditor({ data }) {
  const qc = useQueryClient();
  const [doc, setDoc] = useState(() => structuredClone({ ...blankHome, ...(data.draft || data.published) }));
  const [busy, setBusy] = useState(false);
  const q = { data };
  const up = (fn) => setDoc((d) => { const n = structuredClone(d); fn(n); return n; });
  const saveDraft = async () => {
    setBusy(true);
    try {
      await adminApi.put('/cms/homepage/draft', doc);
      toast.success('Draft saved (not live yet)');
      qc.invalidateQueries({ queryKey: ['admin', 'cms-home'] });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const publish = async () => {
    const note = window.prompt('Note for this version (optional)', 'Homepage update');
    if (note === null) return;
    setBusy(true);
    try {
      await adminApi.put('/cms/homepage/draft', doc);
      const r = await adminApi.post('/cms/homepage/publish', { note });
      toast.success(`Published version ${r.version} — live on website and app`);
      qc.invalidateQueries({ queryKey: ['admin', 'cms-home'] });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <AdminHeader
        title="Homepage content"
        description="Edits are saved as a draft and only go live (website + app) when you publish. Icons use Lucide names, e.g. BadgeCheck, Truck, Zap."
        actions={<><Button variant="outline" onClick={saveDraft} loading={busy}><Save className="size-4" /> Save draft</Button><Button onClick={publish} loading={busy}><Send className="size-4" /> Publish</Button></>}
      />
      {q.data.draft && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900">You are editing an unpublished draft. The live site still shows the last published version.</p>}
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel title="Intro">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Heading" className="sm:col-span-2">{(a) => <Input {...a} value={doc.intro.title} onChange={(e) => up((d) => { d.intro.title = e.target.value; })} />}</Field>
              <Field label="Highlighted words">{(a) => <Input {...a} value={doc.intro.highlight || ''} onChange={(e) => up((d) => { d.intro.highlight = e.target.value; })} />}</Field>
              <Field label="Sub-heading" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} value={doc.intro.subtitle || ''} onChange={(e) => up((d) => { d.intro.subtitle = e.target.value; })} />}</Field>
            </div>
          </Panel>
          <Panel title="Trust blocks"><ItemList items={doc.trust} max={8} fields={[['icon', 'Icon'], ['title', 'Title'], ['text', 'Text']]} onChange={(v) => up((d) => { d.trust = v; })} /></Panel>
          <Panel title="Category sections" description="The homepage shows one section per category, with its sub-categories as picture cards (like a catalogue).">
            <p className="text-sm text-gray-600">Manage them in <Link to="/admin/categories" className="font-semibold text-[#1D4ED8] hover:underline">Catalog → Categories</Link>: turn on <strong>Own section on the homepage</strong> for a category, set the order with the arrows, and upload a picture for each sub-category. New categories get their own section automatically.</p>
          </Panel>
          <Panel title="“How it works” steps">
            <div className="mb-3 grid gap-2 sm:grid-cols-2"><Input placeholder="Title" value={doc.steps?.title || ''} onChange={(e) => up((d) => { d.steps.title = e.target.value; })} /><Input placeholder="Subtitle" value={doc.steps?.subtitle || ''} onChange={(e) => up((d) => { d.steps.subtitle = e.target.value; })} /></div>
            <ItemList items={doc.steps?.items || []} max={6} fields={[['icon', 'Icon'], ['title', 'Title'], ['text', 'Text']]} onChange={(v) => up((d) => { d.steps.items = v; })} />
          </Panel>
          <Panel title="Requirement (RFQ) section">
            <div className="mb-3 grid gap-2 sm:grid-cols-2">{[0, 1].map((i) => <Input key={i} placeholder={`Heading line ${i + 1}`} value={doc.rfq?.titleLines?.[i] || ''} onChange={(e) => up((d) => { d.rfq.titleLines[i] = e.target.value; })} />)}</div>
            <ItemList items={(doc.rfq?.benefits || []).map((b) => ({ ...b, title: b.text }))} max={6} fields={[['icon', 'Icon'], ['title', 'Benefit']]} onChange={(v) => up((d) => { d.rfq.benefits = v.map((b) => ({ icon: b.icon, text: b.title })); })} />
          </Panel>
          <Panel title="Regions section"><div className="grid gap-2 sm:grid-cols-2"><Input placeholder="Title" value={doc.regions?.title || ''} onChange={(e) => up((d) => { d.regions.title = e.target.value; })} /><Input placeholder="Subtitle" value={doc.regions?.subtitle || ''} onChange={(e) => up((d) => { d.regions.subtitle = e.target.value; })} /></div></Panel>
        </div>
        <Panel title="Version history" description="Every publish is saved; restore any version." actions={<History className="size-4 text-gray-400" />}>
          <Revisions revisions={q.data.revisions} onRestored={() => qc.invalidateQueries({ queryKey: ['admin', 'cms-home'] })} />
        </Panel>
      </div>
    </>
  );
}

// ================================================================ Banners

const PLACEMENTS = { 'hero-center': 'Hero — centre (large)', 'hero-left-top': 'Hero — left top', 'hero-left-bottom': 'Hero — left bottom', 'hero-right-top': 'Hero — right top', 'hero-right-bottom': 'Hero — right bottom' };

export function BannersPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'banners'], queryFn: () => adminApi.get('/banners') });
  const [edit, setEdit] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'banners'] });
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const toggle = async (b) => {
    try {
      await adminApi.patch(`/banners/${b._id}`, { isActive: !b.isActive });
      toast.success(b.isActive ? 'Unpublished' : 'Published — live on website and app');
      refresh();
    } catch (e) {
      fail(e);
    }
  };
  return (
    <>
      <AdminHeader title="Banners" description="Five hero slots on the website (also the app's carousel). Drafts are never shown; the first published banner per slot (by order) wins. Optional start/end dates schedule campaigns." actions={<Button onClick={() => setEdit({})}><Plus className="size-4" /> New banner</Button>} />
      {q.data?.length > 0 && (() => {
        const live = q.data.filter((b) => b.isActive);
        const twice = Object.keys(PLACEMENTS).filter((p) => live.filter((b) => b.placement === p).length > 1);
        const empty = Object.keys(PLACEMENTS).filter((p) => !live.some((b) => b.placement === p));
        if (!twice.length && !empty.length) return null;
        return <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{twice.length > 0 && <>More than one live banner in: <strong>{twice.map((p) => PLACEMENTS[p]).join(', ')}</strong>. The extra ones are shown in empty slots{empty.length ? '' : ' only when a slot is free'}. </>}{empty.length > 0 && <>No banner chosen for: <strong>{empty.map((p) => PLACEMENTS[p]).join(', ')}</strong>. Edit a banner and pick that slot to control what shows there.</>}</p>;
      })()}
      {q.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : !q.data.length ? <EmptyState title="No banners" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data.map((b) => (
            <div key={b._id} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
              <div className="relative aspect-[16/7] bg-gradient-to-br from-[#08245A] to-[#1D4ED8]">
                {b.poster && b.image ? <img src={b.image} alt="" className="absolute inset-0 size-full object-cover" /> : b.image && <img src={b.image} alt="" className="absolute right-2 bottom-0 h-full object-contain" />}
                {!(b.poster && b.image) && <div className="relative p-4 text-white"><p className="text-[10px] font-bold tracking-wider uppercase opacity-80">{b.eyebrow}</p><p className="max-w-[60%] text-lg leading-tight font-extrabold">{b.title}</p></div>}
                <span className={cn('absolute top-2 right-2 rounded-full px-2 py-0.5 text-xs font-bold', b.isActive ? 'bg-green-500 text-white' : 'bg-white text-gray-700')}>{b.isActive ? 'Live' : 'Draft'}</span>
              </div>
              <div className="flex items-center justify-between gap-2 p-3 text-sm">
                <span className="text-gray-600">{PLACEMENTS[b.placement]}{b.startsAt || b.endsAt ? ` · ${b.startsAt ? formatDate(b.startsAt) : '…'}–${b.endsAt ? formatDate(b.endsAt) : '…'}` : ''}</span>
                <span className="flex gap-1">
                  <Button size="sm" variant={b.isActive ? 'outline' : 'primary'} onClick={() => toggle(b)}>{b.isActive ? 'Unpublish' : 'Publish'}</Button>
                  <Button size="sm" variant="outline" onClick={() => setEdit(b)} aria-label="Edit"><Pencil className="size-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={async () => { if (window.confirm('Delete this banner?')) { await adminApi.remove(`/banners/${b._id}`).catch(fail); refresh(); } }} aria-label="Delete"><Trash2 className="size-4 text-red-600" /></Button>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <BannerModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
    </>
  );
}

const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 16) : '');

function BannerModal({ value, onClose, onSaved }) {
  const isNew = !value._id;
  const [f, setF] = useState({ placement: value.placement || 'hero-center', eyebrow: value.eyebrow || '', title: value.title || '', subtitle: value.subtitle || '', ctaLabel: value.ctaLabel || '', ctaHref: value.ctaHref || '', image: value.image || '', imageAlt: value.imageAlt || '', poster: value._id ? !!value.poster : true, theme: value.theme || 'navy', sortOrder: value.sortOrder ?? 0, startsAt: dateInput(value.startsAt), endsAt: dateInput(value.endsAt), isActive: value.isActive ?? false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    const body = { ...f, sortOrder: Number(f.sortOrder), startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null, endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null };
    try {
      if (isNew) await adminApi.post('/banners', body);
      else await adminApi.patch(`/banners/${value._id}`, body);
      toast.success(f.isActive ? 'Saved and live' : 'Saved as draft');
      onSaved();
    } catch (err) {
      fail(err);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'New banner' : 'Edit banner'} className="max-w-2xl">
      <form onSubmit={save} className="grid max-h-[72vh] gap-3 overflow-y-auto p-1 sm:grid-cols-2">
        <Field label="Slot">{(a) => <Select {...a} value={f.placement} onChange={set('placement')}>{Object.entries(PLACEMENTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="Colour theme">{(a) => <Select {...a} value={f.theme} onChange={set('theme')}>{['navy', 'blue', 'green', 'cream', 'orange', 'dark'].map((t) => <option key={t}>{t}</option>)}</Select>}</Field>
        <Field label="Small label (eyebrow)">{(a) => <Input {...a} maxLength={60} value={f.eyebrow} onChange={set('eyebrow')} />}</Field>
        <Field label="Order in slot">{(a) => <Input {...a} type="number" min={0} value={f.sortOrder} onChange={set('sortOrder')} />}</Field>
        <Field label="Title" required className="sm:col-span-2" hint={f.poster ? 'Not shown on a poster — used for screen readers and search' : undefined}>{(a) => <Input {...a} maxLength={140} value={f.title} onChange={set('title')} />}</Field>
        <Field label="Subtitle" className="sm:col-span-2">{(a) => <Input {...a} maxLength={240} value={f.subtitle} onChange={set('subtitle')} />}</Field>
        <Field label="Button text">{(a) => <Input {...a} maxLength={40} value={f.ctaLabel} onChange={set('ctaLabel')} />}</Field>
        <Field label="Button link" hint="Site path like /category/ev-batteries or https:// link">{(a) => <Input {...a} value={f.ctaHref} onChange={set('ctaHref')} />}</Field>
        <div className="sm:col-span-2"><Toggle label="Full poster" description="The image is a ready-made poster with its own text — it fills the whole banner. Suggested size: centre 1600 × 900 (16:9), the four side tiles 800 × 650." checked={f.poster} onChange={(v) => setF({ ...f, poster: v })} /></div>
        <div className="sm:col-span-2"><ImageInput label={f.poster ? 'Poster image (JPG / PNG / WebP)' : 'Banner artwork (transparent PNG/WebP works best)'} value={f.image} onChange={(image) => setF({ ...f, image })} /></div>
        <Field label="Image description (alt text)" className="sm:col-span-2">{(a) => <Input {...a} value={f.imageAlt} onChange={set('imageAlt')} />}</Field>
        <Field label="Show from (optional)">{(a) => <Input {...a} type="datetime-local" value={f.startsAt} onChange={set('startsAt')} />}</Field>
        <Field label="Show until (optional)">{(a) => <Input {...a} type="datetime-local" value={f.endsAt} onChange={set('endsAt')} />}</Field>
        <div className="sm:col-span-2"><Toggle label="Published" description="Off = draft, not visible anywhere" checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} /></div>
        <div className="sm:col-span-2"><Button type="submit" className="w-full">Save banner</Button></div>
      </form>
    </Modal>
  );
}

// ================================================================ Pages & FAQs

export function PagesFaqsPage() {
  const qc = useQueryClient();
  const pages = useQuery({ queryKey: ['admin', 'cms-pages'], queryFn: () => adminApi.get('/cms/pages') });
  const faqs = useQuery({ queryKey: ['admin', 'cms-faqs'], queryFn: () => adminApi.get('/cms/faqs') });
  const [page, setPage] = useState(null);
  const [faq, setFaq] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  return (
    <>
      <AdminHeader title="Pages & FAQs" description="About, privacy, terms, refund and shipping pages and the FAQ list — used by the website and the app." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Pages" actions={<Button size="sm" onClick={() => setPage({ sections: [{ heading: '', body: '' }] })}><Plus className="size-4" /> New page</Button>}>
          {pages.isLoading ? <Skeleton className="h-40" /> : <ul className="divide-y divide-gray-100">{pages.data?.map((p) => <li key={p._id} className="flex items-center justify-between py-2.5 text-sm"><span><span className="font-semibold">{p.title}</span> <span className="font-mono text-xs text-gray-400">/{p.slug}</span>{!p.isPublished && <span className="ml-2 text-xs text-amber-700">draft</span>}</span><Button size="sm" variant="outline" onClick={() => setPage(p)}><Pencil className="size-4" /></Button></li>)}</ul>}
        </Panel>
        <Panel title="FAQs" actions={<Button size="sm" onClick={() => setFaq({})}><Plus className="size-4" /> New FAQ</Button>}>
          {faqs.isLoading ? <Skeleton className="h-40" /> : <ul className="divide-y divide-gray-100">{faqs.data?.map((f) => <li key={f._id} className={cn('flex items-start justify-between gap-2 py-2.5 text-sm', !f.isActive && 'opacity-50')}><span><span className="text-xs text-gray-500">{f.group}</span><br />{f.question}</span><Button size="sm" variant="outline" onClick={() => setFaq(f)}><Pencil className="size-4" /></Button></li>)}</ul>}
        </Panel>
      </div>
      {page && <PageModal value={page} onClose={() => setPage(null)} onSaved={() => { setPage(null); refresh(); }} />}
      {faq && <FaqModal value={faq} onClose={() => setFaq(null)} onSaved={() => { setFaq(null); refresh(); }} />}
    </>
  );
}

function PageModal({ value, onClose, onSaved }) {
  const isNew = !value._id;
  const [f, setF] = useState({ slug: value.slug || '', title: value.title || '', summary: value.summary || '', sections: value.sections?.length ? value.sections : [{ heading: '', body: '' }], seo: value.seo || { title: '', description: '' }, isPublished: value.isPublished ?? true });
  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, sections: f.sections.filter((s) => s.body?.trim()) };
      if (isNew) await adminApi.post('/cms/pages', body);
      else await adminApi.patch(`/cms/pages/${value._id}`, body);
      toast.success('Page saved');
      onSaved();
    } catch (err) {
      fail(err);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'New page' : `Edit ${value.title}`} className="max-w-3xl">
      <form onSubmit={save} className="max-h-[72vh] space-y-3 overflow-y-auto p-1">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" required>{(a) => <Input {...a} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
          <Field label="URL slug" hint="e.g. about → zorinmart.in/about">{(a) => <Input {...a} disabled={!isNew} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} />}</Field>
        </div>
        <Field label="Summary">{(a) => <Input {...a} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />}</Field>
        {f.sections.map((s, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-gray-200 p-3">
            <div className="flex gap-2"><Input placeholder="Section heading" value={s.heading || ''} onChange={(e) => setF({ ...f, sections: f.sections.map((x, j) => (j === i ? { ...x, heading: e.target.value } : x)) })} /><Button size="sm" variant="ghost" onClick={() => setF({ ...f, sections: f.sections.filter((_, j) => j !== i) })} aria-label="Remove section"><X className="size-4" /></Button></div>
            <Textarea rows={5} placeholder="Text (plain text; blank lines make paragraphs)" value={s.body || ''} onChange={(e) => setF({ ...f, sections: f.sections.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)) })} />
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => setF({ ...f, sections: [...f.sections, { heading: '', body: '' }] })}><Plus className="size-4" /> Add section</Button>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="SEO title">{(a) => <Input {...a} maxLength={70} value={f.seo.title || ''} onChange={(e) => setF({ ...f, seo: { ...f.seo, title: e.target.value } })} />}</Field>
          <Field label="SEO description">{(a) => <Input {...a} maxLength={160} value={f.seo.description || ''} onChange={(e) => setF({ ...f, seo: { ...f.seo, description: e.target.value } })} />}</Field>
        </div>
        <Toggle label="Published" checked={f.isPublished} onChange={(v) => setF({ ...f, isPublished: v })} />
        <Button type="submit" className="w-full">Save page</Button>
      </form>
    </Modal>
  );
}

function FaqModal({ value, onClose, onSaved }) {
  const isNew = !value._id;
  const [f, setF] = useState({ question: value.question || '', answer: value.answer || '', group: value.group || 'General', sortOrder: value.sortOrder ?? 0, isActive: value.isActive ?? true });
  const save = async (e) => {
    e.preventDefault();
    try {
      if (isNew) await adminApi.post('/cms/faqs', { ...f, sortOrder: Number(f.sortOrder) });
      else await adminApi.patch(`/cms/faqs/${value._id}`, { ...f, sortOrder: Number(f.sortOrder) });
      toast.success('FAQ saved');
      onSaved();
    } catch (err) {
      fail(err);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'New FAQ' : 'Edit FAQ'} className="max-w-xl">
      <form onSubmit={save} className="space-y-3">
        <Field label="Group">{(a) => <Select {...a} value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })}>{['General', 'Buyers', 'Sellers', 'Logistics', 'Payments'].map((g) => <option key={g}>{g}</option>)}</Select>}</Field>
        <Field label="Question" required>{(a) => <Input {...a} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} />}</Field>
        <Field label="Answer" required>{(a) => <Textarea {...a} rows={4} value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} />}</Field>
        <Field label="Order">{(a) => <Input {...a} type="number" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value })} />}</Field>
        <Toggle label="Visible" checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} />
        <div className="flex gap-2">
          <Button type="submit" className="flex-1">Save</Button>
          {!isNew && <Button variant="outline" onClick={async () => { if (window.confirm('Delete FAQ?')) { await adminApi.remove(`/cms/faqs/${value._id}`).catch(fail); onSaved(); } }}><Trash2 className="size-4 text-red-600" /></Button>}
        </div>
      </form>
    </Modal>
  );
}

// ================================================================ Media library

export function MediaPage() {
  const qc = useQueryClient();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['admin', 'media'], queryFn: () => adminApi.list('/media', { limit: 100 }) });
  const upload = async (files) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      await adminApi.upload('/media', [...files].slice(0, 6));
      toast.success('Uploaded');
      qc.invalidateQueries({ queryKey: ['admin', 'media'] });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <AdminHeader title="Media library" description="Images are converted to WebP (max 2400px, metadata removed). Use them in banners, categories, brands and products." actions={<Button onClick={() => ref.current?.click()} loading={busy}><ImagePlus className="size-4" /> Upload</Button>} />
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
      {q.isLoading ? <Skeleton className="h-64 rounded-2xl" /> : !q.data?.data.length ? <EmptyState title="No files yet" description="Upload banner artwork, category images and brand logos." /> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
          {q.data.data.map((m) => (
            <figure key={m._id} className="group overflow-hidden rounded-xl border border-gray-200 bg-white">
              <img src={m.url} alt={m.alt || ''} className="aspect-square w-full bg-gray-50 object-contain" loading="lazy" />
              <figcaption className="flex items-center justify-between gap-1 p-2 text-xs">
                <span className="truncate text-gray-500">{formatDate(m.createdAt)}</span>
                <span className="flex">
                  <button type="button" className="rounded p-1 hover:bg-gray-100" aria-label="Copy URL" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}${m.url}`); toast.success('URL copied'); }}><Copy className="size-3.5" /></button>
                  <button type="button" className="rounded p-1 text-red-600 hover:bg-red-50" aria-label="Delete" onClick={async () => { if (!window.confirm('Delete this file?')) return; try { await adminApi.remove(`/media/${m._id}`); qc.invalidateQueries({ queryKey: ['admin', 'media'] }); } catch (e) { fail(e); } }}><Trash2 className="size-3.5" /></button>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </>
  );
}

// ================================================================ Mobile app control centre

export function MobileControlPage() {
  const q = useQuery({ queryKey: ['admin', 'mobile'], queryFn: () => adminApi.get('/mobile/config') });
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  return <MobileEditor key={q.dataUpdatedAt} data={q.data} />;
}

function MobileEditor({ data }) {
  const qc = useQueryClient();
  const q = { data };
  const [c, setC] = useState(() => structuredClone(data.config));
  const [newFlag, setNewFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const up = (fn) => setC((d) => { const n = structuredClone(d); fn(n); return n; });
  const save = async () => {
    const note = window.prompt('Note for this change', 'Mobile config update');
    if (note === null) return;
    setBusy(true);
    try {
      await adminApi.put('/mobile/config', { ...c, note });
      toast.success('Saved — apps pick this up within a minute');
      qc.invalidateQueries({ queryKey: ['admin', 'mobile'] });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const platform = (p, label) => (
    <Panel title={label} description={`${q.data.devices?.[p] || 0} devices registered for push`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Minimum supported version" hint="Older apps must update (blocking screen)">{(a) => <Input {...a} value={c[p].minVersion} onChange={(e) => up((d) => { d[p].minVersion = e.target.value; })} />}</Field>
        <Field label="Latest version" hint="Older apps see an optional update prompt">{(a) => <Input {...a} value={c[p].latestVersion} onChange={(e) => up((d) => { d[p].latestVersion = e.target.value; })} />}</Field>
        <Field label="Store link" className="sm:col-span-2">{(a) => <Input {...a} value={c[p].storeUrl} onChange={(e) => up((d) => { d[p].storeUrl = e.target.value; })} />}</Field>
        <Field label="Release notes" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} value={c[p].releaseNotes || ''} onChange={(e) => up((d) => { d[p].releaseNotes = e.target.value; })} />}</Field>
      </div>
    </Panel>
  );
  return (
    <>
      <AdminHeader title="Mobile app control centre" description="Remote settings read by the Android and iOS apps on launch. Native code changes still need a new store release." actions={<Button onClick={save} loading={busy}><Save className="size-4" /> Save & publish</Button>} />
      <div className="grid gap-6 xl:grid-cols-2">
        {platform('android', 'Android')}
        {platform('ios', 'iOS')}
        <Panel title="Maintenance mode" description="Shows a full-screen maintenance message in the apps.">
          <Toggle label="Enable maintenance mode" checked={c.maintenance.enabled} onChange={(v) => up((d) => { d.maintenance.enabled = v; })} />
          <Field label="Message">{(a) => <Textarea {...a} rows={2} value={c.maintenance.message} onChange={(e) => up((d) => { d.maintenance.message = e.target.value; })} />}</Field>
        </Panel>
        <Panel title="Announcement bar" description="A dismissible strip on the app home screen.">
          <Toggle label="Show announcement" checked={c.announcement.enabled} onChange={(v) => up((d) => { d.announcement.enabled = v; })} />
          <Field label="Text">{(a) => <Input {...a} maxLength={200} value={c.announcement.text} onChange={(e) => up((d) => { d.announcement.text = e.target.value; })} />}</Field>
          <Field label="Link (optional)" hint="App/site path, e.g. /plans">{(a) => <Input {...a} value={c.announcement.link || ''} onChange={(e) => up((d) => { d.announcement.link = e.target.value; })} />}</Field>
        </Panel>
        <Panel title="Feature flags" description="Turn app features on or off without a release.">
          {Object.entries(c.featureFlags).map(([k, v]) => <Toggle key={k} label={k} checked={v} onChange={(nv) => up((d) => { d.featureFlags[k] = nv; })} />)}
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (/^[a-z][a-zA-Z0-9_]{1,40}$/.test(newFlag)) { up((d) => { d.featureFlags[newFlag] = false; }); setNewFlag(''); } else toast.error('Use camelCase letters, e.g. dealerNetwork'); }}>
            <Input placeholder="newFlagName" value={newFlag} onChange={(e) => setNewFlag(e.target.value)} aria-label="New flag" />
            <Button type="submit" variant="outline" size="md">Add</Button>
          </form>
        </Panel>
        <Panel title="Support contact in app">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Phone">{(a) => <Input {...a} value={c.supportPhone || ''} onChange={(e) => up((d) => { d.supportPhone = e.target.value; })} />}</Field>
            <Field label="Email">{(a) => <Input {...a} type="email" value={c.supportEmail || ''} onChange={(e) => up((d) => { d.supportEmail = e.target.value; })} />}</Field>
          </div>
        </Panel>
        <Panel title="Version history"><Revisions revisions={q.data.revisions} onRestored={() => qc.invalidateQueries({ queryKey: ['admin', 'mobile'] })} /></Panel>
      </div>
    </>
  );
}

// ================================================================ Site settings

export function SiteSettingsPage() {
  const q = useQuery({ queryKey: ['admin', 'site'], queryFn: () => adminApi.get('/cms/site') });
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  return <SiteEditor key={q.dataUpdatedAt} data={q.data} />;
}

function SiteEditor({ data }) {
  const [s, setS] = useState(() => ({ name: 'ZorinMart', contact: {}, social: {}, announcement: { enabled: false, text: '', link: '' }, ...structuredClone(data || {}) }));
  const [busy, setBusy] = useState(false);
  const up = (fn) => setS((d) => { const n = structuredClone(d); fn(n); return n; });
  const save = async () => {
    setBusy(true);
    try {
      await adminApi.put('/cms/site', s);
      toast.success('Site settings saved — footer and contact details are live');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <AdminHeader title="Site settings" description="Brand name, contact details, social links and the announcement strip. Used in the website footer, contact page and app." actions={<Button onClick={save} loading={busy}><Save className="size-4" /> Save</Button>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Brand">
          <Field label="Site name">{(a) => <Input {...a} value={s.name} onChange={(e) => up((d) => { d.name = e.target.value; })} />}</Field>
          <Field label="Tagline" className="mt-3">{(a) => <Input {...a} value={s.tagline || ''} onChange={(e) => up((d) => { d.tagline = e.target.value; })} />}</Field>
          <Field label="About (footer)" className="mt-3">{(a) => <Textarea {...a} rows={3} value={s.about || ''} onChange={(e) => up((d) => { d.about = e.target.value; })} />}</Field>
        </Panel>
        <Panel title="Contact">
          <div className="grid gap-3 sm:grid-cols-2">
            {[['email', 'Email'], ['phone', 'Phone'], ['whatsapp', 'WhatsApp'], ['hours', 'Business hours']].map(([k, l]) => <Field key={k} label={l}>{(a) => <Input {...a} value={s.contact?.[k] || ''} onChange={(e) => up((d) => { d.contact = { ...d.contact, [k]: e.target.value }; })} />}</Field>)}
            <Field label="Address" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} value={s.contact?.address || ''} onChange={(e) => up((d) => { d.contact = { ...d.contact, address: e.target.value }; })} />}</Field>
          </div>
        </Panel>
        <Panel title="Social links" description="Full https:// links">
          <div className="grid gap-3 sm:grid-cols-2">{['facebook', 'instagram', 'linkedin', 'youtube', 'x'].map((k) => <Field key={k} label={k === 'x' ? 'X (Twitter)' : k[0].toUpperCase() + k.slice(1)}>{(a) => <Input {...a} value={s.social?.[k] || ''} onChange={(e) => up((d) => { d.social = { ...d.social, [k]: e.target.value }; })} />}</Field>)}</div>
        </Panel>
        <Panel title="Website announcement strip">
          <Toggle label="Show announcement" checked={!!s.announcement?.enabled} onChange={(v) => up((d) => { d.announcement = { ...d.announcement, enabled: v }; })} />
          <Field label="Text">{(a) => <Input {...a} value={s.announcement?.text || ''} onChange={(e) => up((d) => { d.announcement = { ...d.announcement, text: e.target.value }; })} />}</Field>
          <Field label="Link" className="mt-3">{(a) => <Input {...a} value={s.announcement?.link || ''} onChange={(e) => up((d) => { d.announcement = { ...d.announcement, link: e.target.value }; })} />}</Field>
        </Panel>
      </div>
    </>
  );
}

