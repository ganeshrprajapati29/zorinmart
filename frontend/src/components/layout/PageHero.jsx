import { Breadcrumbs } from '@/components/ui/Navigation';
import { cn } from '@/lib/formatters';

/** Consistent title band for inner pages. */
export function PageHero({ breadcrumbs, eyebrow, title, description, image, children, tone = 'light', className }) {
  const dark = tone === 'dark';
  return (
    <section className={cn('relative overflow-hidden border-b border-line', dark ? 'bg-gradient-to-br from-navy-900 via-navy-800 to-brand-blue text-white' : 'bg-gradient-to-br from-navy-50 via-white to-cream', className)}>
      {dark && <div className="absolute -top-20 -right-20 size-80 rounded-full bg-cta/25 blur-3xl" aria-hidden />}
      <div className="container-page relative grid items-center gap-6 py-6 sm:py-8 md:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          {breadcrumbs && <Breadcrumbs items={breadcrumbs} className={cn('mb-3', dark && 'text-white/70 [&_a:hover]:text-white [&_span[aria-current]]:text-white')} />}
          {eyebrow && <p className={cn('text-xs font-bold tracking-wider uppercase', dark ? 'text-cta' : 'text-cta')}>{eyebrow}</p>}
          <h1 className={cn('mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl', dark ? 'text-white' : 'text-navy-800')}>{title}</h1>
          {description && <p className={cn('mt-2 max-w-3xl text-sm leading-6 sm:text-base', dark ? 'text-white/75' : 'text-muted')}>{description}</p>}
          {children}
        </div>
        {image && <img src={image} alt="" className="hidden h-36 w-48 rounded-xl border border-line object-cover shadow-sm md:block" />}
      </div>
    </section>
  );
}
