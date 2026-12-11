import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BadgeCheck, Banknote, BarChart3, Check, ChevronDown, FileText, Globe, Handshake, Landmark, LayoutDashboard, Megaphone,
  MessagesSquare, Route, Scale, ShieldCheck, Store, Truck, Upload, Users, Warehouse,
} from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { Button } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { LeadForm } from '@/components/forms/LeadForm';
import { LoanForm, TransportForm } from '@/components/forms/ServiceForms';
import { NotFound } from '@/pages/errors/Errors';
import { catalogKeys, catalogService } from '@/services/catalog';
import { formatPrice } from '@/lib/formatters';
import { cn } from '@/lib/formatters';

function FeatureGrid({ items, cols = 3 }) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2', cols === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
      {items.map(([Icon, title, text]) => (
        <div key={title} className="card p-5">
          <span className="grid size-11 place-items-center rounded-xl bg-cta-50 text-cta"><Icon className="size-5" aria-hidden /></span>
          <h3 className="mt-4 font-bold text-navy-800">{title}</h3>
          <p className="mt-1.5 text-sm leading-6 text-muted">{text}</p>
        </div>
      ))}
    </div>
  );
}

function SplitHero({ eyebrow, title, text, image, children }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-blue">
      <div className="absolute -top-24 -right-24 size-96 rounded-full bg-cta/25 blur-3xl" aria-hidden />
      <div className="container-page relative grid items-center gap-8 py-12 md:grid-cols-2 lg:py-16">
        <div>
          <p className="text-xs font-bold tracking-wider text-cta uppercase">{eyebrow}</p>
          <h1 className="mt-3 text-3xl leading-tight font-extrabold text-white sm:text-[42px]">{title}</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-white/75">{text}</p>
          <div className="mt-7 flex flex-wrap gap-3">{children}</div>
        </div>
        {image && <img src={image} alt="" className="mx-auto w-full max-w-md drop-shadow-2xl" />}
      </div>
    </section>
  );
}

// ---------------- Sell ----------------
export function Sell() {
  return (
    <>
      <Seo title="Sell on ZorinMart" description="Register as a seller, list your products and reach customers across India. Secure payouts and order management in one place." />
      <SplitHero eyebrow="For brands, makers & retailers" title="Sell your products to customers across India" text="Register as a vendor in 5 steps, get verified by the ZorinMart team and start selling to customers across India." image="/images/hero/free-listing.svg">
        <Button to="/become-a-vendor" size="lg">Become a Vendor</Button>
        <Button to="/packages" variant="white" size="lg">Compare plans</Button>
      </SplitHero>
      <section className="container-page py-12">
        <h2 className="section-title text-center">Why sell on ZorinMart?</h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-muted">One storefront, customers across India, secure payments and order tracking built in.</p>
        <div className="mt-8">
          <FeatureGrid items={[
            [Store, 'Free business mini-site', 'A public company profile with your catalogue, brands and contact options.'],
            [Users, 'Qualified buy-leads', 'Requirements matched to your categories and service locations.'],
            [MessagesSquare, 'Chat & quotations', 'Reply to enquiries, send structured quotations and negotiate in one place.'],
            [Handshake, 'Order desk', 'Confirm, pack and ship orders with courier tracking for every customer.'],
            [BarChart3, 'Analytics', 'Track product views, enquiries and conversion from your dashboard.'],
            [BadgeCheck, 'Verified badge', 'Complete GST & document verification to earn buyer trust.'],
          ]} />
        </div>
      </section>
      <section className="bg-cream">
        <div className="container-page py-12">
          <h2 className="section-title text-center">Start selling in 5 steps</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[[Store, 'Choose category', 'Mobiles, fashion, electronics, home…'], [FileText, 'Business details', 'Company, team contacts and locations'], [BadgeCheck, 'Verification', 'GST, PAN and licences checked by our team'], [Upload, 'Upload products', 'Prices, specifications and photos'], [LayoutDashboard, '15-day free trial', 'Start receiving orders']].map(([Icon, t, d], i) => (
              <li key={t} className="card relative p-5">
                <span className="absolute top-4 right-4 text-3xl font-extrabold text-navy-50">{i + 1}</span>
                <Icon className="size-6 text-cta" aria-hidden />
                <h3 className="mt-3 font-bold text-navy-800">{t}</h3>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 text-center"><Button to="/become-a-vendor" size="lg">Start vendor registration</Button></div>
        </div>
      </section>
    </>
  );
}

// ---------------- Packages ----------------
export function Packages() {
  const [audience, setAudience] = useState('seller');
  const { data: plans = [], isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.plans(audience), queryFn: () => catalogService.plans(audience), refetchInterval: 60000 });
  const provisional = plans.some((p) => p.isProvisional);
  return (
    <>
      <Seo title="Seller Membership Plans" description="Compare ZorinMart seller plans — listings, priority placement and promotion tools." />
      <PageHero breadcrumbs={[{ name: 'Membership Plans', href: '/packages' }]} title="Membership Plans" description="Vendor membership for OEMs, manufacturers and service providers, and dealer membership for EV showrooms." />
      <div className="container-page py-10">
        <div className="mb-6 flex flex-wrap justify-center gap-2">{[['seller', 'Vendors / sellers'], ['buyer', 'Buyers / customers'], ['logistics', 'Logistics'], ['provider', 'Service providers']].map(([key, label]) => <Button key={key} size="sm" variant={audience === key ? 'primary' : 'outline'} onClick={() => setAudience(key)}>{label}</Button>)}</div>
        {provisional && (
          <p className="mx-auto mb-8 max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
            Provisional plans may change. Your exact total is confirmed before you receive payment instructions.
          </p>
        )}
        {isError ? <ErrorState error={error} onRetry={refetch} /> : (
          <div className="mx-auto grid max-w-4xl items-start gap-5 md:grid-cols-2">
            {isLoading ? Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-[460px] rounded-2xl" />) : plans.map((p) => (
              <article key={p.slug} className={cn('relative flex h-full flex-col rounded-2xl border bg-white p-6', p.highlighted ? 'border-cta shadow-[0_20px_50px_-20px_rgb(255_81_0/0.45)] md:-mt-3' : 'border-line')}>
                {p.highlighted && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-cta px-3 py-1 text-xs font-bold text-white">Most popular</span>}
                <h2 className="text-xl font-extrabold text-navy-800">{p.name}</h2>
                <p className="text-sm text-muted">{p.tagline}</p>
                <p className="mt-5 text-4xl font-extrabold text-ink">{p.priceMinor === 0 ? 'Free' : formatPrice(p.priceMinor)}</p>
                <p className="text-xs text-muted">{p.priceMinor === 0 ? 'forever' : `per ${p.durationDays <= 31 ? 'month' : p.durationDays >= 365 ? 'year' : `${p.durationDays} days`} + ${p.taxPercent}% GST`}</p>
                {p.trialDays > 0 && <p className="mt-2 inline-flex w-fit rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-800">{p.trialDays}-day free trial</p>}
                <p className="mt-3 font-semibold">{(p.leadQuota?.quantity || 0) + (p.freeLeads || 0)} included leads / {p.leadQuota?.period || 'term'}{p.freeLeads ? ` (${p.freeLeads} bonus free)` : ''}</p>
                <ul className="mt-6 flex-1 space-y-3">
                  {(p.displayFeatures || p.features).map((f) => <li key={f} className="flex gap-2.5 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden /> {f}</li>)}
                </ul>
                <Button to={p.priceMinor > 0 ? `/checkout/${p._id}` : '/leads'} variant={p.highlighted ? 'primary' : 'outline'} className="mt-6 w-full">{p.priceMinor > 0 ? `Buy ${p.name}` : 'Use free membership'}</Button>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ---------------- Advertise ----------------
export function Advertise() {
  return (
    <>
      <Seo title="Advertise on ZorinMart" description="Promote your brand with homepage banners, category spotlights and featured listings." />
      <SplitHero eyebrow="Advertising" title="Put your brand in front of active shoppers" text="Homepage hero banners, category spotlights and featured product placements reach dealers and fleet buyers when they are sourcing." image="/images/hero/network.svg">
        <Button href="#advertise-form" size="lg">Enquire now</Button>
      </SplitHero>
      <section className="container-page py-12">
        <FeatureGrid cols={4} items={[
          [Megaphone, 'Homepage hero banner', 'Premium placement in the five-banner hero, scheduled by date.'],
          [LayoutDashboard, 'Category spotlight', 'Top-of-page banner inside a chosen category.'],
          [BadgeCheck, 'Featured listings', 'Boost selected products in search and category grids.'],
          [Globe, 'Regional campaigns', 'Target buyers browsing specific states and clusters.'],
        ]} />
      </section>
      <section id="advertise-form" className="scroll-mt-20 bg-gray-50/70">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="section-title">Request a media kit</h2>
            <p className="mt-2 text-muted">Tell us about your brand and goals. Placement availability and rates are shared on request.</p>
          </div>
          <div className="card p-6"><LeadForm topic="advertise" lockTopic subject="Advertising enquiry" submitLabel="Request media kit" /></div>
        </div>
      </section>
    </>
  );
}

// ---------------- Contact ----------------
export function Contact() {
  const [params] = useSearchParams();
  const { data: site } = useQuery({ queryKey: catalogKeys.site, queryFn: catalogService.site, staleTime: 600_000 });
  const topic = params.get('topic') || 'general';
  return (
    <>
      <Seo title="Contact ZorinMart" description="Get in touch with the ZorinMart team for buying, selling, advertising and partnership enquiries." />
      <PageHero breadcrumbs={[{ name: 'Contact', href: '/contact' }]} title="Contact Us" description="We usually respond within one business day." />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1.5fr_1fr]">
        <div className="card p-6"><LeadForm topic={topic} subject={params.get('subject') || ''} /></div>
        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="font-bold text-navy-800">Support hours</h2>
            <p className="mt-1 text-sm text-muted">{site?.contact?.hours}</p>
            {site?.contact?.email && <p className="mt-3 text-sm">Email: <a className="font-semibold text-navy-800" href={`mailto:${site.contact.email}`}>{site.contact.email}</a></p>}
            {site?.contact?.phone && <p className="mt-1 text-sm">Phone: <a className="font-semibold text-navy-800" href={`tel:${site.contact.phone}`}>{site.contact.phone}</a></p>}
          </div>
          <div className="card p-5">
            <h2 className="font-bold text-navy-800">Quick links</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              <li><Link className="text-cta hover:underline" to="/post-requirement">Post a buy requirement</Link></li>
              <li><Link className="text-cta hover:underline" to="/sell">Start selling</Link></li>
              <li><Link className="text-cta hover:underline" to="/faq">Read FAQs</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}

// ---------------- FAQ ----------------
export function FAQ() {
  const { data = [], isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.faqs, queryFn: catalogService.faqs });
  const [open, setOpen] = useState(null);
  const groups = data.reduce((acc, f) => ((acc[f.group] ||= []).push(f), acc), {});
  return (
    <>
      <Seo title="Frequently Asked Questions" jsonLd={data.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: data.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) } : undefined} />
      <PageHero breadcrumbs={[{ name: 'FAQ', href: '/faq' }]} title="Frequently Asked Questions" description="Answers for buyers, sellers and service partners." />
      <div className="container-page max-w-3xl py-10">
        {isError ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <Skeleton className="h-80 rounded-xl" /> : Object.entries(groups).map(([group, items]) => (
          <section key={group} className="mb-8">
            <h2 className="mb-3 text-lg font-bold text-navy-800">{group}</h2>
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {items.map((f) => {
                const isOpen = open === f._id;
                return (
                  <div key={f._id}>
                    <h3>
                      <button type="button" onClick={() => setOpen(isOpen ? null : f._id)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-ink hover:bg-gray-50">
                        {f.question}<ChevronDown className={cn('size-4 shrink-0 text-muted transition', isOpen && 'rotate-180')} aria-hidden />
                      </button>
                    </h3>
                    {isOpen && <p className="px-5 pb-4 text-sm leading-6 text-gray-700">{f.answer}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <p className="text-center text-sm text-muted">Still have questions? <Link to="/contact" className="font-semibold text-cta hover:underline">Contact us</Link></p>
      </div>
    </>
  );
}

// ---------------- CMS pages (about, legal) ----------------
/** Paragraphs separated by blank lines; consecutive "• " paragraphs render as one bulleted list. */
function LegalBody({ text }) {
  const blocks = [];
  for (const para of text.split('\n\n')) {
    const bullet = para.startsWith('• ') ? para.slice(2) : null;
    const last = blocks.at(-1);
    if (bullet !== null && Array.isArray(last)) last.push(bullet);
    else blocks.push(bullet !== null ? [bullet] : para);
  }
  return (
    <div className="prose-gek space-y-3 leading-relaxed text-gray-700">
      {blocks.map((b, i) => (Array.isArray(b)
        ? <ul key={i} className="list-disc space-y-1.5 pl-5">{b.map((li, j) => <li key={j}>{li}</li>)}</ul>
        : <p key={i}>{b}</p>))}
    </div>
  );
}

export function CmsPage() {
  const slug = useLocation().pathname.replace(/^\//, '');
  const { data: page, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.cms(slug), queryFn: () => catalogService.cms(slug) });
  if (isError && error?.status === 404) return <NotFound />;
  if (isError) return <div className="container-page py-10"><ErrorState error={error} onRetry={refetch} /></div>;
  return (
    <>
      {page && <Seo title={page.seo?.title || page.title} description={page.seo?.description || page.summary} />}
      {isLoading ? <div className="container-page py-10"><Skeleton className="h-64 rounded-xl" /></div> : (
        <>
          <PageHero breadcrumbs={[{ name: page.title, href: `/${slug}` }]} title={page.title} description={page.summary} />
          <article className="container-page max-w-3xl py-10">
            {slug === 'about' && (
              <img src="/brand/zm-banner-960.webp" alt="ZorinMart — Shop Global, Live Better" width="1600" height="900" className="mb-10 w-full rounded-2xl border border-line shadow-sm" />
            )}
            {page.sections.map((s) => (
              <section key={s.heading} className="mb-8">
                <h2 className="mb-2 text-xl font-bold text-navy-800">{s.heading}</h2>
                <LegalBody text={s.body} />
              </section>
            ))}
            <p className="text-xs text-muted">Last updated {new Date(page.updatedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</p>
          </article>
        </>
      )}
    </>
  );
}

// ---------------- Services / Logistics / Loans ----------------
const SERVICES = [
  { slug: 'digital-marketing', icon: Megaphone, title: 'Digital Marketing', text: 'Lead-generation campaigns, social media and SEO for EV brands and dealers.' },
  { slug: 'legal-compliance', icon: Scale, title: 'Legal & Compliance', text: 'Company registration, trademarks, dealer agreements and homologation documentation support.' },
  { slug: 'dealer-network', icon: Handshake, title: 'Dealer Network Development', text: 'Find and onboard dealers and distributors in target states.' },
  { slug: 'ev-finance', icon: Banknote, title: 'EV Finance Assistance', text: 'Referrals to lending partners for vehicle and working-capital loans.' },
  { slug: 'logistics', icon: Truck, title: 'Logistics & Transport', text: 'Truck and container booking for vehicles, batteries and CKD kits.' },
  { slug: 'oem-manufacturing', icon: Warehouse, title: 'OEM & CKD Setup', text: 'Connect with contract manufacturers and CKD assembly partners.' },
];

export function Services() {
  const { pathname } = useLocation();
  const slug = pathname.split('/')[2];
  const service = SERVICES.find((s) => s.slug === slug);
  if (slug && !service) return <NotFound />;
  if (slug === 'logistics') return <Logistics />;
  if (slug === 'ev-finance') return <Loans />;
  if (service) {
    return (
      <>
        <Seo title={`${service.title} for EV businesses`} description={service.text} />
        <PageHero breadcrumbs={[{ name: 'Services', href: '/services' }, { name: service.title, href: pathname }]} title={service.title} description={service.text} />
        <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-3 text-sm leading-7 text-gray-700">
            <p>Share your requirement and our team will connect you with a suitable service provider from the ZorinMart partner network.</p>
            <p className="rounded-lg border border-line bg-gray-50 p-4 text-xs text-muted">Service-provider listings and online proposals open in a later release. Until then requests are handled by our team.</p>
          </div>
          <div className="card p-6"><LeadForm topic="services" lockTopic subject={service.title} submitLabel="Request a callback" /></div>
        </div>
      </>
    );
  }
  return (
    <>
      <Seo title="Business Services for EV Companies" description="Marketing, legal, finance, logistics and dealer-network services for EV manufacturers and dealers." />
      <PageHero breadcrumbs={[{ name: 'Services', href: '/services' }]} title="Business Services" description="Everything around the deal — from logistics to legal — for EV businesses." />
      <div className="container-page grid gap-4 py-10 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICES.map(({ slug: s, icon: Icon, title, text }) => (
          <Link key={s} to={s === 'logistics' ? '/logistics' : s === 'ev-finance' ? '/loans' : `/services/${s}`} className="card group p-6 transition hover:shadow-[var(--shadow-lift)]">
            <span className="grid size-12 place-items-center rounded-xl bg-navy-50 text-navy-800 transition group-hover:bg-cta group-hover:text-white"><Icon className="size-6" aria-hidden /></span>
            <h2 className="mt-4 text-lg font-bold text-navy-800">{title}</h2>
            <p className="mt-1.5 text-sm leading-6 text-muted">{text}</p>
          </Link>
        ))}
      </div>
    </>
  );
}

export function Logistics() {
  return (
    <>
      <Seo title="EV Logistics & Transport Booking" description="Book trucks and containers for EVs, batteries and CKD kits with registered logistics partners." />
      <SplitHero eyebrow="Logistics" title="Move EVs, batteries & CKD kits across India" text="Submit a transport request and registered logistics partners will quote. Compare and book the best option." image="/images/hero/logistics.svg">
        <Button to="/trucks" size="lg">Search & book trucks</Button>
        <Button href="#transport-form" size="lg" variant="white">Request transport quote</Button>
        <Button to="/seller/trucks" variant="white" size="lg">List your truck</Button>
      </SplitHero>
      <section className="container-page py-12">
        <FeatureGrid items={[
          [Route, 'Pan-India routes', 'Full-truck and part-load options between manufacturing hubs and dealer cities.'],
          [ShieldCheck, 'Battery-safe handling', 'Partners declare capability for lithium battery transport requirements.'],
          [Truck, 'Track every booking', 'Quote, confirmation and delivery updates in your dashboard, app and email.'],
        ]} />
      </section>
      <section id="transport-form" className="scroll-mt-20 bg-gray-50/70">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="section-title">Book a truck</h2>
            <p className="mt-2 text-muted">Tell us the route, what you are shipping and when. Our logistics desk confirms availability and shares a quote — usually the same day.</p>
          </div>
          <div className="card p-6"><TransportForm /></div>
        </div>
      </section>
    </>
  );
}

export function Loans() {
  return (
    <>
      <Seo title="EV Loan Assistance" description="Get connected with lending partners for EV purchase and dealer working-capital loans. ZorinMart does not approve loans." />
      <SplitHero eyebrow="EV finance assistance" title="Finance your EV purchase or dealership" text="We connect buyers and dealers with lending partners for vehicle loans and working capital. Approval decisions are made solely by the lender." image="/images/hero/loans.svg">
        <Button href="#loan-form" size="lg">Request loan assistance</Button>
      </SplitHero>
      <section className="container-page py-12">
        <FeatureGrid items={[
          [Landmark, 'Lending partners', 'Requests are shared with relevant banks/NBFCs only with your consent.'],
          [FileText, 'Document guidance', 'Know which KYC and business documents lenders typically ask for.'],
          [ShieldCheck, 'No approval promises', 'ZorinMart is a referral platform and never guarantees or approves loans.'],
        ]} />
      </section>
      <section id="loan-form" className="scroll-mt-20 bg-gray-50/70">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="section-title">EV loan enquiry</h2>
            <p className="mt-2 text-muted">Please do not upload or type sensitive documents (PAN, Aadhaar, bank statements) here. A partner will request them securely if needed.</p>
          </div>
          <div className="card p-6"><LoanForm /></div>
        </div>
      </section>
    </>
  );
}

/** Public account-deletion instructions (linked from the Play Store listing). */
export function DeleteAccountInfo() {
  const { data: site } = useQuery({ queryKey: catalogKeys.site, queryFn: catalogService.site, staleTime: 600_000 });
  const email = site?.contact?.email || 'support@zorinmart.in';
  const mailto = `mailto:${email}?subject=${encodeURIComponent('Delete my ZorinMart account')}&body=${encodeURIComponent('Please delete my ZorinMart account and personal data.\n\nRegistered mobile number:\nRegistered email:\n')}`;
  return (
    <>
      <Seo title="Delete your ZorinMart account" description="How to permanently delete your ZorinMart account and the personal data linked to it, from the app, the website or by email." />
      <PageHero breadcrumbs={[{ name: 'Delete account', href: '/delete-account' }]} title="Delete your ZorinMart account" description="You can permanently delete your ZorinMart account and personal data at any time — from the app, the website or by email." />
      <article className="container-page max-w-3xl py-10 text-gray-700">
        <p>This page applies to the <strong>ZorinMart</strong> Android/iOS app and the website zorinmart.in, operated by ZorinMart.</p>

        <h2 className="mt-8 text-xl font-bold text-navy-800">Option 1 — In the ZorinMart app</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5">
          <li>Open the app and sign in.</li>
          <li>Go to <strong>Account</strong> → <strong>Delete account</strong>.</li>
          <li>Type <strong>DELETE</strong> and confirm. Your account is deleted immediately and you are signed out.</li>
        </ol>

        <h2 className="mt-8 text-xl font-bold text-navy-800">Option 2 — On the website</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5">
          <li>Sign in at zorinmart.in.</li>
          <li>Open <strong>Account settings</strong> from your dashboard.</li>
          <li>Under <strong>Delete account</strong>, type DELETE and confirm.</li>
        </ol>
        <div className="mt-4"><Button to="/login?next=/buyer/settings">Sign in to delete my account</Button></div>

        <h2 className="mt-8 text-xl font-bold text-navy-800">Option 3 — By email (if you can’t sign in)</h2>
        <p className="mt-3">Email <a href={mailto} className="font-semibold text-brand-blue hover:underline">{email}</a> from your registered email address with the subject “Delete my ZorinMart account” and your registered mobile number. We verify that the request comes from the account holder and complete it within 7 days (and in any case within 30 days), then confirm by email.</p>

        <h2 className="mt-8 text-xl font-bold text-navy-800">What is deleted</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>Your name, email address, mobile number and password — erased immediately.</li>
          <li>All app sessions and push-notification tokens, and your in-app notifications.</li>
          <li>Seller accounts: your products are taken down and your business profile is deactivated.</li>
          <li>Your contact details are removed from EV loan and transport requests you submitted.</li>
        </ul>

        <h2 className="mt-8 text-xl font-bold text-navy-800">What is kept, and for how long</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>Enquiries and requirements you already sent stay with the businesses you contacted (they received them when you sent them). On our side they are no longer linked to an identifiable account, and are deleted or anonymised within 3 years.</li>
          <li>Records we must keep by law, such as tax invoices and payment records, are kept for the period required by law (usually 8 years) and then deleted.</li>
          <li>Security logs are kept for up to 180 days.</li>
        </ul>

        <p className="mt-8 text-sm">Want to remove only some data instead of the whole account? Most details can be edited or removed under Account settings, or email us and we will help. See our <Link to="/privacy" className="font-semibold text-brand-blue hover:underline">Privacy Policy</Link> for more.</p>
      </article>
    </>
  );
}

// ---------------- Photo credits (CC attribution) ----------------
export function PhotoCredits() {
  const { data = [], isLoading } = useQuery({ queryKey: catalogKeys.photoCredits, queryFn: catalogService.photoCredits, staleTime: 600_000 });
  return (
    <>
      <Seo title="Photo credits" description="Credits and licences for openly licensed product photos used on ZorinMart." />
      <PageHero breadcrumbs={[{ name: 'Photo credits', href: '/photo-credits' }]} title="Photo credits" description="Some catalogue photos are openly licensed images from Wikimedia Commons. We thank the photographers listed below; each photo is used under the licence shown." />
      <section className="container-page py-10">
        {isLoading ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : data.length === 0 ? (
          <p className="text-muted">All photos on ZorinMart are supplied by the sellers themselves.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((p) => (
              <li key={p.url} className="flex gap-3 rounded-xl border border-line bg-white p-3">
                <img src={p.url} alt={p.alt || ''} loading="lazy" className="size-20 shrink-0 rounded-lg object-cover" />
                <p className="text-xs leading-relaxed text-gray-700">
                  {p.creditUrl ? <a href={p.creditUrl} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-navy-800 hover:underline">{p.credit}</a> : p.credit}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
