import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, ShieldCheck, Truck, Undo2 } from 'lucide-react';
import { cn } from '@/lib/formatters';

const ART = (name) => `/images/products/${name}.svg`;
const SLIDE_MS = 6000;

/**
 * Built-in ZorinMart hero slides. Slide 1 takes its words and link from the admin "hero-center" banner,
 * so the main offer stays editable from Admin → Banners.
 */
const SLIDES = [
  {
    key: 'savings',
    eyebrow: 'Mega Sale is live',
    title: ['Big Savings', 'Up to 70% OFF'],
    subtitle: 'Top deals on earbuds, headphones, smartwatches and more from verified sellers.',
    cta: 'Shop Now',
    href: '/category/electronics',
    badge: ['70%', 'OFF'],
    bg: 'from-[#02123f] via-[#073a98] to-[#0a47c2]',
    glow: 'bg-[#ff7a00]/35',
    art: [
      { src: ART('headphones-blue'), cls: 'right-[30%] top-[8%] w-[38%]', float: 'zm-float', delay: 0, rot: '-6deg' },
      { src: ART('watch-black'), cls: 'right-[4%] top-[14%] w-[26%]', float: 'zm-float-slow', delay: 0.6, rot: '8deg' },
      { src: ART('earbuds-white'), cls: 'right-[8%] bottom-[10%] w-[30%]', float: 'zm-float', delay: 1.2, rot: '4deg' },
      { src: ART('speaker-orange'), cls: 'right-[40%] bottom-[6%] w-[24%]', float: 'zm-float-slow', delay: 1.8, rot: '-4deg' },
    ],
  },
  {
    key: 'fashion',
    eyebrow: 'Fashion Week',
    title: ['Style that', 'speaks for you'],
    subtitle: 'Kurtis, sneakers, denims and accessories — minimum 50% off on top styles.',
    cta: 'Explore Fashion',
    href: '/category/fashion',
    badge: ['50%', 'OFF'],
    bg: 'from-[#c2410c] via-[#f57300] to-[#ff9a2e]',
    glow: 'bg-[#073a98]/35',
    art: [
      { src: ART('kurti-pink'), cls: 'right-[30%] top-[6%] w-[34%]', float: 'zm-float', delay: 0, rot: '-4deg' },
      { src: ART('shoes-navy'), cls: 'right-[3%] top-[20%] w-[32%]', float: 'zm-float-slow', delay: 0.6, rot: '-10deg' },
      { src: ART('sunglasses-black'), cls: 'right-[10%] bottom-[8%] w-[26%]', float: 'zm-float', delay: 1.2, rot: '6deg' },
      { src: ART('backpack-orange'), cls: 'right-[42%] bottom-[4%] w-[22%]', float: 'zm-float-slow', delay: 1.8, rot: '-6deg' },
    ],
  },
  {
    key: 'brand',
    eyebrow: 'Welcome to ZorinMart',
    title: ['Shop Global', 'Live Better'],
    subtitle: 'Mobiles, electronics, fashion and home essentials — secure payments and tracked delivery across India.',
    cta: 'Start Shopping',
    href: '/categories',
    logo: true,
    bg: 'from-[#04256b] via-[#073a98] to-[#f57300]',
    glow: 'bg-white/25',
    art: [
      { src: ART('phone-blue'), cls: 'right-[50%] top-[12%] w-[20%]', float: 'zm-float', delay: 0.3, rot: '-8deg' },
      { src: ART('laptop-grey'), cls: 'right-[3%] bottom-[10%] w-[36%]', float: 'zm-float-slow', delay: 0.9, rot: '0deg' },
      { src: ART('airfryer-black'), cls: 'right-[40%] bottom-[5%] w-[22%]', float: 'zm-float', delay: 1.5, rot: '4deg' },
    ],
  },
];

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

function Slide({ s }) {
  return (
    <div className={cn('absolute inset-0 isolate overflow-hidden bg-gradient-to-br', s.bg)}>
      {/* Brand backdrop: grid, rotating rings, drifting glows */}
      <svg className="absolute inset-0 -z-10 h-full w-full opacity-[0.10]" aria-hidden>
        <defs><pattern id={`zm-grid-${s.key}`} width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="white" strokeWidth="1" /></pattern></defs>
        <rect width="100%" height="100%" fill={`url(#zm-grid-${s.key})`} />
      </svg>
      <div className={cn('zm-drift absolute -top-24 -right-16 -z-10 size-80 rounded-full blur-3xl', s.glow)} aria-hidden />
      <div className="zm-drift absolute -bottom-28 left-1/4 -z-10 size-72 rounded-full bg-white/10 blur-3xl [animation-delay:-4s]" aria-hidden />
      <div className="zm-spin-slow absolute top-1/2 right-[12%] -z-10 hidden size-[420px] -translate-y-1/2 rounded-full border-2 border-dashed border-white/15 md:block" aria-hidden />
      <div className="zm-spin-slow absolute top-1/2 right-[20%] -z-10 hidden size-[280px] -translate-y-1/2 rounded-full border border-white/20 [animation-direction:reverse] md:block" aria-hidden />

      <div className="relative grid h-full items-center p-6 sm:p-8 md:grid-cols-[1.05fr_1fr] lg:p-10">
        <div className="relative z-10 max-w-md text-white lg:max-w-[300px] xl:max-w-sm">
          {s.logo ? (
            <img src="/brand/zm-lockup-dark.png" alt="ZorinMart" className="zm-rise mb-4 h-10 w-auto sm:h-12" />
          ) : (
            <span className="zm-rise inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-wide uppercase ring-1 ring-white/25 backdrop-blur-sm">
              <span className="size-2 rounded-full bg-[#ff9a2e] zm-pulse" aria-hidden /> {s.eyebrow}
            </span>
          )}
          <h2 className="mt-4 text-[30px] leading-[1.05] font-extrabold tracking-tight sm:text-[40px] lg:text-[32px] xl:text-[38px]">
            <span className="zm-rise block [animation-delay:.1s]">{s.title[0]}</span>
            <span className={cn('zm-rise block [animation-delay:.22s]', s.key === 'fashion' ? 'text-[#04256b]' : 'text-[#ff9a2e]')}>{s.title[1]}</span>
          </h2>
          <p className="zm-rise mt-3 text-sm leading-6 text-white/85 [animation-delay:.34s] sm:text-[15px]">{s.subtitle}</p>
          <div className="zm-rise mt-6 flex flex-wrap items-center gap-3 [animation-delay:.46s]">
            <Link
              to={s.href}
              className={cn(
                'zm-sheen inline-flex h-12 items-center gap-2 rounded-xl px-6 text-sm font-bold shadow-lg transition hover:-translate-y-0.5',
                s.key === 'fashion' ? 'bg-[#073a98] text-white shadow-[#073a98]/40 hover:bg-[#04256b]' : 'bg-[#ff7a00] text-white shadow-[#ff7a00]/40 hover:bg-[#e06200]',
              )}
            >
              {s.cta} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <div className={cn("zm-rise mt-5 hidden items-center gap-4 text-xs font-semibold whitespace-nowrap text-white/80 [animation-delay:.58s]", !s.logo && "sm:flex lg:hidden xl:flex")}>
            <span className="inline-flex items-center gap-1"><ShieldCheck className="size-4" aria-hidden /> Secure pay</span>
            <span className="inline-flex items-center gap-1"><Truck className="size-4" aria-hidden /> Free delivery</span>
            <span className="inline-flex items-center gap-1"><Undo2 className="size-4" aria-hidden /> Easy returns</span>
          </div>
        </div>

        {/* Floating product art */}
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[55%] md:block" aria-hidden>
          {s.art.map((a, i) => (
            <div key={a.src} className={cn('zm-art-in absolute', a.cls)} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
              <div className="rounded-3xl bg-white/95 p-3 shadow-2xl shadow-black/25 ring-1 ring-white/60">
                <img src={a.src} alt="" className={cn('aspect-square w-full object-contain', a.float)} style={{ animationDelay: `${a.delay}s`, '--zm-rot': a.rot }} />
              </div>
            </div>
          ))}
          {s.badge && (
            <div className="zm-pop absolute top-[6%] right-[62%] grid size-24 place-items-center rounded-full bg-[#ff7a00] text-center leading-none font-extrabold text-white shadow-xl ring-4 ring-white/80 [animation-delay:.5s] lg:size-28">
              <span className="zm-pulse absolute inset-0 rounded-full" />
              <span>
                <span className="block text-[11px] tracking-widest uppercase">Up to</span>
                <span className="block text-3xl lg:text-4xl">{s.badge[0]}</span>
                <span className="block text-xs tracking-widest">{s.badge[1]}</span>
              </span>
            </div>
          )}
          {s.logo && (
            <div className="zm-pop absolute top-[8%] right-[6%] rounded-3xl bg-white p-3 shadow-2xl [animation-delay:.4s]">
              <img src="/brand/zm-mark.png" alt="" className="zm-float-slow size-20 rounded-2xl lg:size-24" />
            </div>
          )}
        </div>

        {/* Mobile: compact art strip */}
        <div className="pointer-events-none mt-6 flex justify-end gap-2 md:hidden" aria-hidden>
          {s.art.slice(0, 3).map((a, i) => (
            <div key={a.src} className="zm-art-in rounded-2xl bg-white/95 p-2 shadow-lg" style={{ animationDelay: `${0.2 + i * 0.12}s` }}>
              <img src={a.src} alt="" className={cn('size-16 object-contain', a.float)} style={{ animationDelay: `${a.delay}s` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Animated, auto-playing ZorinMart hero carousel (pauses on hover/focus, honours reduced motion). */
export function AnimatedHero({ banner }) {
  const reduced = useReducedMotion();
  const slides = SLIDES.map((s, i) => (i === 0 && banner?.title && !banner.poster
    ? { ...s, subtitle: banner.subtitle || s.subtitle, href: banner.ctaHref || s.href, cta: banner.ctaLabel || s.cta }
    : s));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const go = useCallback((n) => setIndex((n + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (paused || reduced) return undefined;
    const t = setTimeout(() => go(index + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, paused, reduced, go]);

  const s = slides[index];
  return (
    <section
      className="group/hero relative h-[440px] overflow-hidden rounded-2xl shadow-[var(--shadow-lift)] sm:h-[400px] lg:h-full lg:min-h-[400px]"
      aria-roledescription="carousel"
      aria-label="ZorinMart offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div key={s.key} role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}: ${s.title.join(' ')}`} className="absolute inset-0">
        <Slide s={s} />
      </div>

      <button type="button" onClick={() => go(index - 1)} aria-label="Previous offer" className="absolute top-1/2 left-3 z-20 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white opacity-0 ring-1 ring-white/30 backdrop-blur transition group-hover/hero:opacity-100 hover:bg-white/35 focus-visible:opacity-100">
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <button type="button" onClick={() => go(index + 1)} aria-label="Next offer" className="absolute top-1/2 right-3 z-20 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white opacity-0 ring-1 ring-white/30 backdrop-blur transition group-hover/hero:opacity-100 hover:bg-white/35 focus-visible:opacity-100">
        <ChevronRight className="size-5" aria-hidden />
      </button>

      <div className="absolute bottom-4 left-6 z-20 flex items-center gap-2 sm:left-8 lg:left-10">
        {slides.map((x, i) => (
          <button key={x.key} type="button" onClick={() => go(i)} aria-label={`Show offer ${i + 1}`} aria-current={i === index} className={cn('relative h-1.5 overflow-hidden rounded-full bg-white/35 transition-all', i === index ? 'w-10' : 'w-4 hover:bg-white/60')}>
            {i === index && <span key={`${index}-${paused}`} className={cn('absolute inset-0 rounded-full bg-white', !paused && !reduced && 'zm-progress')} style={{ animationDuration: `${SLIDE_MS}ms` }} />}
          </button>
        ))}
      </div>
    </section>
  );
}
