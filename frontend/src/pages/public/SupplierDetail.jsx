import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { BadgeCheck, Building2, Calendar, CheckCircle2, ExternalLink, Factory, FileBadge, Globe, Images, LayoutGrid, Mail, MapPin, MessageCircle, Package, Phone, PlayCircle, Search, Send, Users, X } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Breadcrumbs } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Honeypot, Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ProductGrid } from '@/components/product/ProductGrid';
import { SupplierAvatar } from '@/components/product/SupplierCard';
import { NotFound } from '@/pages/errors/Errors';
import { catalogKeys, catalogService, formsService } from '@/services/catalog';
import { BUSINESS_TYPES } from '@/lib/constants';
import { cn, formatDate } from '@/lib/formatters';
import { emailOptional, nameSchema, phoneSchema } from '@/lib/validators';

const schema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  email: emailOptional,
  message: z.string().trim().min(10, 'Please describe your requirement (min 10 characters)').max(2000),
  website: z.string().optional(),
});

function ContactSupplier({ supplier }) {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { message: '' } });
  const onSubmit = async (values) => {
    try {
      await formsService.sendEnquiry({ ...values, sellerSlug: supplier.slug });
      setSent(true);
      reset();
      toast.success('Enquiry sent');
    } catch (e) {
      toast.error(e.message);
    }
  };
  if (sent) {
    return (
      <div className="py-6 text-center" role="status">
        <CheckCircle2 className="mx-auto size-12 text-green-600" />
        <p className="mt-3 font-semibold">Enquiry sent to {supplier.name}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setSent(false)}>Send another</Button>
      </div>
    );
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative space-y-3">
      <Honeypot register={register} />
      <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
      <Field label="Mobile number" required error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} placeholder="10-digit mobile" {...register('phone')} />}</Field>
      <Field label="Email" error={errors.email?.message}>{(a) => <Input {...a} type="email" {...register('email')} />}</Field>
      <Field label="Your requirement" required error={errors.message?.message}>{(a) => <Textarea {...a} rows={3} placeholder="Products, quantity, delivery location…" {...register('message')} />}</Field>
      <Button type="submit" loading={isSubmitting} className="w-full">Send Enquiry</Button>
    </form>
  );
}

const waLink = (number, name) => `https://wa.me/91${number}?text=${encodeURIComponent(`Hello ${name}, I found you on ZorinMart and want to know more about your products.`)}`;

function Fact({ icon: Icon, label, children }) {
  if (!children) return null;
  return (
    <div className="flex gap-3 rounded-xl border border-line bg-white p-3.5">
      <Icon className="mt-0.5 size-5 shrink-0 text-cta" aria-hidden />
      <div className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 text-sm font-medium break-words text-ink">{children}</dd></div>
    </div>
  );
}

export default function SupplierDetail() {
  const { slug } = useParams();
  const [tab, setTab] = useState('products');
  const [cat, setCat] = useState('');
  const [term, setTerm] = useState('');
  const [contactOpen, setContactOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.supplier(slug), queryFn: () => catalogService.supplier(slug) });

  const products = useMemo(() => data?.products || [], [data]);
  const catChips = useMemo(() => {
    const counts = new Map();
    for (const p of products) if (p.category) counts.set(p.category.slug, { ...p.category, count: (counts.get(p.category.slug)?.count || 0) + 1 });
    return [...counts.values()];
  }, [products]);

  if (isLoading) return <div className="container-page space-y-4 py-8"><Skeleton className="h-40 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>;
  if (isError && error?.status === 404) return <NotFound />;
  if (isError) return <div className="container-page py-10"><ErrorState error={error} onRetry={refetch} /></div>;

  const s = data.supplier;
  const sf = s.storefront || { display: {}, vendorCategories: [], offerings: [], gallery: [], videos: [], serviceStates: [] };
  const show = (k) => sf.display?.[k] !== false;
  const q = term.trim().toLowerCase();
  const shown = products.filter((p) => (!cat || p.category?.slug === cat) && (!q || p.title.toLowerCase().includes(q)));
  const years = s.yearEstablished ? Math.max(1, new Date().getFullYear() - s.yearEstablished) : null;
  const tabs = [
    show('products') && ['products', `Products (${s.productCount})`, Package],
    (sf.vendorCategories.length || sf.offerings.length || catChips.length) && ['categories', 'Categories', LayoutGrid],
    ['about', 'About', Building2],
    sf.gallery.length && ['photos', `Photos (${sf.gallery.length})`, Images],
    sf.videos.length && ['videos', `Videos (${sf.videos.length})`, PlayCircle],
  ].filter(Boolean);
  const active = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  const openTab = (key) => { setTab(key); document.getElementById('storefront-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  return (
    <>
      <Seo title={`${s.name} — ${BUSINESS_TYPES[s.businessType]} in ${s.city}`} description={s.about} jsonLd={{ '@context': 'https://schema.org', '@type': 'Organization', name: s.name, address: { '@type': 'PostalAddress', addressLocality: s.city, addressRegion: s.state, addressCountry: 'IN' } }} />
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-blue">
        <div className="absolute -right-20 -bottom-24 size-96 rounded-full bg-cta/20 blur-3xl" aria-hidden />
        <div className="container-page relative py-6 sm:py-8">
          <Breadcrumbs items={[{ name: 'Suppliers', href: '/suppliers' }, { name: s.name, href: `/supplier/${s.slug}` }]} className="text-white/70 [&_a:hover]:text-white [&_span[aria-current]]:text-white" />
          <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {s.logo ? <img src={s.logo} alt="" className="size-20 shrink-0 rounded-2xl bg-white object-contain p-1.5 ring-4 ring-white/20 sm:size-24" /> : <SupplierAvatar name={s.name} className="size-20 text-2xl ring-4 ring-white/20 sm:size-24" />}
              <div className="min-w-0">
                <h1 className="text-2xl leading-tight font-extrabold text-white sm:text-3xl">{s.name}</h1>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80">
                  <span className="flex items-center gap-1.5"><MapPin className="size-4" /> {s.city}, {s.state}</span>
                  {years && <span className="flex items-center gap-1.5"><Calendar className="size-4" /> {years} yrs</span>}
                  <span>{BUSINESS_TYPES[s.businessType]}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {s.verified ? <span className="flex items-center gap-1 rounded bg-white px-2 py-0.5 text-xs font-bold text-brand-blue"><BadgeCheck className="size-3.5" /> GST Verified</span> : <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-white/70">Verification pending</span>}
                  {sf.subscriber && <span className="flex items-center gap-1 rounded bg-cta px-2 py-0.5 text-xs font-bold text-white"><CheckCircle2 className="size-3.5" /> {sf.membership === 'trial' ? 'New member' : 'ZorinMart member'}</span>}
                  {sf.origin && <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">{{ indian: 'Made in India', imported: 'Imported', both: 'Indian & imported' }[sf.origin]}</span>}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 lg:w-[440px]">
              <Button onClick={() => setContactOpen(true)} className="px-2 sm:px-4"><Send className="size-4 shrink-0" /> Contact</Button>
              {sf.whatsapp ? <Button href={waLink(sf.whatsapp, s.name)} target="_blank" rel="noopener noreferrer" variant="outline" className="border-white bg-white px-2 text-green-700 hover:bg-green-50 sm:px-4"><MessageCircle className="size-4 shrink-0" /> WhatsApp</Button> : <span />}
              {sf.phone ? <Button href={`tel:+91${sf.phone}`} variant="outline" className="border-white bg-white px-2 text-navy-800 hover:bg-navy-50 sm:px-4"><Phone className="size-4 shrink-0" /> Call Now</Button> : <span />}
            </div>
          </div>
        </div>
      </section>

      <nav id="storefront-tabs" aria-label="Supplier sections" className="sticky top-0 z-20 scroll-mt-0 border-b border-line bg-white/95 backdrop-blur lg:top-[52px]">
        <div className="container-page no-scrollbar flex gap-1 overflow-x-auto">
          {tabs.map(([key, label, Icon]) => (
            <button key={key} type="button" onClick={() => setTab(key)} aria-current={active === key ? 'page' : undefined}
              className={cn('flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold whitespace-nowrap', active === key ? 'border-cta text-navy-800' : 'border-transparent text-muted hover:text-navy-800')}>
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
      </nav>

      <div className="container-page grid gap-8 py-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {active === 'products' && (
            <section aria-label="Products" className="space-y-4">
              <div className="relative max-w-xl">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <label htmlFor="sf-search" className="sr-only">Search this supplier's products</label>
                <input id="sf-search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={`Search in ${s.name}`} className="field-input pr-9 pl-9" />
                {term && <button type="button" onClick={() => setTerm('')} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted" aria-label="Clear search"><X className="size-4" /></button>}
              </div>
              {catChips.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setCat('')} aria-pressed={!cat} className={cn('rounded-full border px-3 py-1 text-sm', !cat ? 'border-navy-800 bg-navy-800 text-white' : 'border-line hover:border-navy-800')}>All ({products.length})</button>
                  {catChips.map((c) => <button key={c.slug} type="button" onClick={() => setCat(c.slug)} aria-pressed={cat === c.slug} className={cn('rounded-full border px-3 py-1 text-sm', cat === c.slug ? 'border-navy-800 bg-navy-800 text-white' : 'border-line hover:border-navy-800')}>{c.name} ({c.count})</button>)}
                </div>
              )}
              {shown.length ? <ProductGrid products={shown} columns={3} /> : <EmptyState title={q || cat ? 'No matching products' : 'No products listed yet'} description={q ? 'Try another word, or send an enquiry — the supplier may still have it.' : undefined} />}
            </section>
          )}

          {active === 'categories' && (
            <section aria-label="Categories" className="space-y-6">
              {sf.vendorCategories.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold text-navy-800">Business categories</h2>
                  <div className="mt-3 flex flex-wrap gap-2">{sf.vendorCategories.map((c) => <span key={c.key} className="rounded-full bg-navy-50 px-3 py-1.5 text-sm font-semibold text-navy-800">{c.label}</span>)}</div>
                </div>
              )}
              {sf.offerings.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold text-navy-800">What we offer</h2>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{sf.offerings.map((o) => <li key={o} className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm"><CheckCircle2 className="size-4 shrink-0 text-cta" /> {o}</li>)}</ul>
                </div>
              )}
              {catChips.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold text-navy-800">Product categories</h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">{catChips.map((c) => <button key={c.slug} type="button" onClick={() => { setCat(c.slug); openTab('products'); }} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2.5 text-left text-sm font-medium hover:border-navy-800">{c.name}<span className="text-xs text-muted">{c.count} products</span></button>)}</div>
                </div>
              )}
            </section>
          )}

          {active === 'about' && (
            <section aria-label="About" className="space-y-6">
              {s.about && <div><h2 className="text-lg font-bold text-navy-800">About {s.name}</h2><p className="mt-2 text-sm leading-7 whitespace-pre-line text-gray-700">{s.about}</p></div>}
              <dl className="grid gap-3 sm:grid-cols-2">
                <Fact icon={Building2} label="Business type">{BUSINESS_TYPES[s.businessType]}</Fact>
                <Fact icon={Calendar} label="Year established">{s.yearEstablished}</Fact>
                <Fact icon={Users} label="Team size">{s.employeeRange}</Fact>
                <Fact icon={FileBadge} label="GST number">{sf.gstin}</Fact>
                <Fact icon={MapPin} label="Office address">{sf.address && <>{[sf.address.line, sf.address.city, sf.address.state].filter(Boolean).join(', ')}{sf.address.mapLink && <a href={sf.address.mapLink} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 text-cta hover:underline"><ExternalLink className="size-3.5" /> Open in Google Maps</a>}</>}</Fact>
                <Fact icon={Factory} label="Factory / warehouse">{sf.factory && [sf.factory.address, sf.factory.city, sf.factory.state].filter(Boolean).join(', ') + (sf.factory.capacity ? ` · Capacity ${sf.factory.capacity}/month` : '')}</Fact>
                <Fact icon={Globe} label="Service area">{(sf.serviceArea || sf.serviceStates.length > 0) && [sf.serviceArea, sf.serviceStates.join(', ')].filter(Boolean).join(' · ')}</Fact>
                <Fact icon={Globe} label="Website">{sf.website && <a href={sf.website} target="_blank" rel="noopener noreferrer" className="text-cta hover:underline">{sf.website.replace(/^https?:\/\//, '')}</a>}</Fact>
                <Fact icon={Mail} label="Email">{sf.email && <a href={`mailto:${sf.email}`} className="text-cta hover:underline">{sf.email}</a>}</Fact>
                <Fact icon={Calendar} label="On ZorinMart since">{formatDate(s.memberSince, { month: 'short', year: 'numeric' })}</Fact>
              </dl>
              {sf.team && (
                <div>
                  <h2 className="text-lg font-bold text-navy-800">Team contacts</h2>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {[['md', 'Managing director'], ['sales', 'Sales'], ['service', 'Service']].filter(([k]) => sf.team[k]).map(([k, label]) => (
                      <div key={k} className="rounded-xl border border-line bg-white p-3.5 text-sm">
                        <p className="text-xs text-muted">{label}</p>
                        <p className="font-semibold text-ink">{sf.team[k].name}</p>
                        {sf.team[k].mobile && <a href={`tel:+91${sf.team[k].mobile}`} className="block text-cta hover:underline">+91 {sf.team[k].mobile}</a>}
                        {sf.team[k].email && <a href={`mailto:${sf.team[k].email}`} className="block truncate text-cta hover:underline">{sf.team[k].email}</a>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {s.brands.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold text-navy-800">Brands</h2>
                  <div className="mt-3 flex flex-wrap gap-2">{s.brands.map((b) => <Link key={b.slug} to={`/brand/${b.slug}`} className="flex items-center gap-1.5 rounded-full bg-navy-50 px-3 py-1 text-sm font-semibold text-navy-800"><Building2 className="size-3.5" /> {b.name}</Link>)}</div>
                </div>
              )}
            </section>
          )}

          {active === 'photos' && (
            <section aria-label="Photos" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {sf.gallery.map((src) => (
                <button key={src} type="button" onClick={() => setPhoto(src)} className="aspect-square overflow-hidden rounded-xl border border-line bg-white">
                  <img src={src} alt={`${s.name} photo`} loading="lazy" className="size-full object-cover transition hover:scale-105" />
                </button>
              ))}
            </section>
          )}

          {active === 'videos' && (
            <section aria-label="Videos" className="grid gap-4 sm:grid-cols-2">
              {sf.videos.map((v) => (
                <div key={v.id} className="aspect-video overflow-hidden rounded-xl border border-line bg-black">
                  <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}`} title={`${s.name} video`} loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen className="size-full" />
                </div>
              ))}
            </section>
          )}
        </div>

        <aside id="contact" className="scroll-mt-28 lg:sticky lg:top-32 lg:self-start" aria-label="Contact supplier">
          <div className="card overflow-hidden">
            <div className="bg-navy-800 px-5 py-4"><h2 className="font-bold text-white">Contact {s.name}</h2><p className="text-xs text-white/70">Get a quotation directly from the supplier</p></div>
            <div className="p-5"><ContactSupplier supplier={s} /></div>
          </div>
        </aside>
      </div>

      {contactOpen && <Modal open onClose={() => setContactOpen(false)} title={`Contact ${s.name}`} className="max-w-md"><ContactSupplier supplier={s} /></Modal>}
      {photo && (
        <Modal open onClose={() => setPhoto(null)} title={s.name} className="max-w-3xl">
          <img src={photo} alt={`${s.name} photo`} className="max-h-[75vh] w-full rounded-lg object-contain" />
        </Modal>
      )}
    </>
  );
}
