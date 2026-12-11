import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Skeleton } from '@/components/ui/Feedback';
import { cn } from '@/lib/formatters';
import { AnimatedHero } from './AnimatedHero';

/** Product art for text banners that have no uploaded image (by placement). */
const DEFAULT_ART = {
  'hero-left-top': '/images/products/kurti-pink.svg',
  'hero-left-bottom': '/images/products/phone-blue.svg',
  'hero-right-top': '/images/products/airfryer-black.svg',
  'hero-right-bottom': '/brand/zm-mark.png',
};

const THEMES = {
  navy: { bg: 'bg-gradient-to-br from-navy-900 via-brand-blue to-[#04256B]', text: 'text-white', sub: 'text-white/75', chip: 'bg-white/12 text-white ring-1 ring-white/20' },
  orange: { bg: 'bg-gradient-to-br from-[#E06200] via-[#FF7A00] to-[#FF9A2E]', text: 'text-white', sub: 'text-white/85', chip: 'bg-white/20 text-white' },
  cream: { bg: 'bg-gradient-to-br from-[#EEF5FF] via-cream to-[#FFF1E3]', text: 'text-navy-800', sub: 'text-gray-600', chip: 'bg-navy-800 text-white' },
  green: { bg: 'bg-gradient-to-br from-[#04256B] via-[#073A98] to-[#F57300]', text: 'text-white', sub: 'text-white/80', chip: 'bg-white/15 text-white' },
  blue: { bg: 'bg-gradient-to-br from-brand-blue via-[#2563EB] to-[#38BDF8]', text: 'text-white', sub: 'text-white/80', chip: 'bg-white/15 text-white' },
  dark: { bg: 'bg-gradient-to-br from-gray-950 to-gray-800', text: 'text-white', sub: 'text-white/70', chip: 'bg-white/10 text-white' },
};

function BannerLink({ href, className, children, label, style }) {
  const external = /^https?:\/\//.test(href || '');
  if (external) return <a href={href} className={className} style={style} aria-label={label} target="_blank" rel="noopener noreferrer">{children}</a>;
  return <Link to={href || '/'} className={className} style={style} aria-label={label}>{children}</Link>;
}

/** Admin "Full poster" banner: the uploaded image is the whole tile, never cropped (its own text stays readable). */
function Poster({ banner, className, eager }) {
  return (
    <BannerLink href={banner.ctaHref} label={banner.title} className={cn('group relative block overflow-hidden rounded-2xl bg-white ring-1 ring-gray-200 transition hover:shadow-[var(--shadow-lift)]', className)}>
      <img src={banner.image} alt={banner.imageAlt || banner.title} className="absolute inset-0 size-full object-contain transition duration-500 group-hover:scale-[1.02]" loading={eager ? 'eager' : 'lazy'} {...(eager ? { fetchPriority: 'high' } : {})} />
    </BannerLink>
  );
}

function SideTile({ banner, className, delay = 0 }) {
  if (!banner) return <div className={cn('rounded-2xl bg-gray-100', className)} />;
  if (banner.poster && banner.image) return <Poster banner={banner} className={cn('aspect-[16/13] lg:aspect-auto lg:h-full', className)} />;
  const t = THEMES[banner.theme] || THEMES.navy;
  const art = banner.image || DEFAULT_ART[banner.placement];
  return (
    <BannerLink
      style={{ animationDelay: `${delay}s` }}
      href={banner.ctaHref}
      label={`${banner.title} — ${banner.ctaLabel || 'Learn more'}`}
      className={cn('zm-rise group relative isolate flex min-h-[170px] overflow-hidden rounded-2xl p-4 transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)] sm:p-5', t.bg, className)}
    >
      <div className="zm-drift absolute -right-6 -bottom-10 -z-10 size-40 rounded-full bg-white/15" aria-hidden />
      <div className="zm-spin-slow absolute -right-10 -bottom-14 -z-10 size-48 rounded-full border border-dashed border-white/25" aria-hidden />
      <div className="relative z-10 flex max-w-[62%] flex-col">
        {banner.eyebrow && <span className={cn('w-fit rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase', t.chip)}>{banner.eyebrow}</span>}
        <h3 className={cn('mt-2 text-[17px] leading-tight font-extrabold sm:text-lg', t.text)}>{banner.title}</h3>
        {banner.subtitle && <p className={cn('mt-1 text-xs leading-snug', t.sub)}>{banner.subtitle}</p>}
        <span className={cn('mt-auto inline-flex items-center gap-1 pt-3 text-xs font-bold', t.text)}>
          {banner.ctaLabel} <ArrowRight className="size-3.5 transition group-hover:translate-x-1" aria-hidden />
        </span>
      </div>
      {banner.image ? (
        <img src={banner.image} alt={banner.imageAlt || ''} className="absolute right-0 bottom-0 h-[78%] max-w-[58%] object-contain object-right-bottom transition duration-500 group-hover:scale-105" loading="eager" />
      ) : art && (
        <div className="absolute right-3 bottom-3 rounded-2xl bg-white/95 p-2 shadow-xl ring-1 ring-white/60 transition duration-500 group-hover:scale-110 group-hover:-rotate-3" aria-hidden>
          <img src={art} alt="" className="zm-float size-20 object-contain sm:size-24" style={{ animationDelay: `${delay * 2}s` }} />
        </div>
      )}
    </BannerLink>
  );
}

function CenterBanner({ banner }) {
  if (banner?.poster && banner.image) return <Poster banner={banner} eager className="aspect-[16/9]" />;
  return <AnimatedHero banner={banner} />;
}

/** Previous static centre banner, kept for admin themes that opt out of the animated hero. */
export function StaticCenterBanner({ banner }) {
  if (!banner) return <div className="min-h-[360px] rounded-2xl bg-gray-100" />;
  const t = THEMES[banner.theme] || THEMES.navy;
  return (
    <div className={cn('relative isolate flex min-h-[380px] flex-col overflow-hidden rounded-2xl', t.bg)}>
      <svg className="absolute inset-0 -z-10 h-full w-full opacity-[0.12]" aria-hidden>
        <defs><pattern id="hero-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="white" strokeWidth="1" /></pattern></defs>
        <rect width="100%" height="100%" fill="url(#hero-grid)" />
      </svg>
      <div className="absolute -top-24 -right-24 -z-10 size-72 rounded-full bg-cta/30 blur-3xl" aria-hidden />
      <div className="grid flex-1 items-center gap-2 p-6 sm:p-8 md:grid-cols-[1.05fr_1fr]">
        <div className="relative z-10">
          {banner.eyebrow && (
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold', t.chip)}>
              <Sparkles className="size-3.5 text-cta" aria-hidden /> {banner.eyebrow}
            </span>
          )}
          <h2 className={cn('mt-4 text-[28px] leading-[1.1] font-extrabold tracking-tight sm:text-[34px]', t.text)}>{banner.title}</h2>
          {banner.subtitle && <p className={cn('mt-3 max-w-md text-sm leading-6', t.sub)}>{banner.subtitle}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <BannerLink href={banner.ctaHref} className="inline-flex h-11 items-center gap-2 rounded-lg bg-cta px-5 text-sm font-bold text-white shadow-lg shadow-cta/30 transition hover:bg-cta-600">
              {banner.ctaLabel} <ArrowRight className="size-4" aria-hidden />
            </BannerLink>
            <Link to="/packages" className="inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold text-white/90 ring-1 ring-white/30 transition hover:bg-white/10">
              View plans
            </Link>
          </div>
        </div>
        {banner.image && (
          <picture className="relative -mr-4 hidden md:block">
            <img src={banner.image} alt={banner.imageAlt || ''} className="w-full drop-shadow-2xl" loading="eager" fetchPriority="high" />
          </picture>
        )}
      </div>
      {banner.metrics?.length > 0 && (
        <dl className="mx-4 mb-4 grid grid-cols-3 divide-x divide-white/15 rounded-xl bg-white/10 py-3 ring-1 ring-white/15 backdrop-blur-sm sm:mx-6 sm:mb-6">
          {banner.metrics.map((m) => (
            <div key={m.label} className="px-2 text-center">
              <dt className="sr-only">{m.label}</dt>
              <dd className="text-lg font-extrabold text-white sm:text-xl">{m.value}</dd>
              <dd className="text-[11px] text-white/70 sm:text-xs">{m.label}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function HeroBannerGrid({ banners, loading }) {
  if (loading) {
    return (
      <div className="grid gap-3 lg:grid-cols-[1fr_2.15fr_1fr] lg:gap-4">
        <div className="hidden gap-4 lg:grid"><Skeleton className="h-[190px] rounded-2xl" /><Skeleton className="h-[190px] rounded-2xl" /></div>
        <Skeleton className="h-[380px] rounded-2xl" />
        <div className="hidden gap-4 lg:grid"><Skeleton className="h-[190px] rounded-2xl" /><Skeleton className="h-[190px] rounded-2xl" /></div>
      </div>
    );
  }
  const b = banners || {};
  const sides = ['hero-left-top', 'hero-left-bottom', 'hero-right-top', 'hero-right-bottom'].map((k) => (b[k] ? { ...b[k], placement: k } : null));
  const center = b['hero-center'];
  // Poster centre (eB2Bmart style): 1 : 3 : 1 columns, 16:9 centre, side posters fill half its height each
  const posterLayout = !!(center?.poster && center?.image);
  return (
    <section aria-label="Featured promotions">
      {/* Desktop: asymmetric five-banner composition */}
      <div className={cn('hidden gap-4 lg:grid', posterLayout ? 'lg:grid-cols-[1fr_3fr_1fr]' : 'lg:grid-cols-[1fr_2.15fr_1fr]')}>
        <div className="grid grid-rows-2 gap-4"><SideTile banner={sides[0]} delay={0.1} /><SideTile banner={sides[1]} delay={0.25} /></div>
        <CenterBanner banner={center} />
        <div className="grid grid-rows-2 gap-4"><SideTile banner={sides[2]} delay={0.4} /><SideTile banner={sides[3]} delay={0.55} /></div>
      </div>
      {/* Mobile/tablet: main banner then a swipeable row of promos */}
      <div className="lg:hidden">
        <CenterBanner banner={center} />
        <div className="no-scrollbar -mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:scroll-px-6 sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0">
          {sides.map((s, i) => (
            <SideTile key={s?.id || i} banner={s} delay={0.1 + i * 0.12} className="w-[78%] shrink-0 snap-start sm:w-[46%] md:w-auto" />
          ))}
        </div>
      </div>
    </section>
  );
}
