import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, LayoutGrid } from 'lucide-react';
import { ProductGrid } from '@/components/product/ProductGrid';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { catalogKeys, catalogService } from '@/services/catalog';
import { iconFor } from '@/lib/icons';
import { cn } from '@/lib/formatters';

export function TrustHighlights({ items = [] }) {
  if (!items.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-4">
      {items.map((t) => {
        const Icon = iconFor(t.icon);
        return (
          <li key={t.title} className="flex items-center gap-3 bg-white px-3 py-3 sm:px-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-cta-50 text-cta sm:size-10"><Icon className="size-5" aria-hidden /></span>
            <span className="min-w-0">
              <span className="block text-[13px] leading-tight font-bold text-navy-800 sm:text-sm">{t.title}</span>
              <span className="hidden truncate text-xs text-muted sm:block" title={t.text}>{t.text}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function CategorySidebar({ categories, active, onSelect }) {
  const row = (isActive) =>
    cn(
      'flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition',
      isActive ? 'bg-navy-50 font-semibold text-navy-800 shadow-[inset_3px_0_0_var(--color-cta)]' : 'text-ink hover:bg-gray-50 hover:text-navy-800',
    );
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden overflow-hidden rounded-xl border border-line bg-white lg:block" aria-label="Product categories">
        <h3 className="flex items-center gap-2 bg-navy-800 px-4 py-3.5 text-sm font-bold text-white"><LayoutGrid className="size-4" aria-hidden /> All Categories</h3>
        <ul className="divide-y divide-line">
          <li>
            <button type="button" className={row(!active)} aria-pressed={!active} onClick={() => onSelect('')}>
              <span className="grid size-7 place-items-center rounded-md bg-cta-50 text-cta"><LayoutGrid className="size-4" aria-hidden /></span>
              <span className="flex-1">Featured Products</span>
              <ChevronRight className="size-4 text-gray-300" aria-hidden />
            </button>
          </li>
          {categories.map((c) => {
            const Icon = iconFor(c.icon);
            return (
              <li key={c.slug}>
                <button type="button" className={row(active === c.slug)} aria-pressed={active === c.slug} onClick={() => onSelect(c.slug)}>
                  <span className="grid size-7 place-items-center rounded-md bg-gray-100 text-navy-800"><Icon className="size-4" aria-hidden /></span>
                  <span className="flex-1">{c.name}</span>
                  <span className="text-xs text-muted">{c.productCount}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <Link to="/categories" className="flex items-center justify-center gap-1 border-t border-line py-3 text-sm font-semibold text-cta hover:bg-cta-50">
          View all categories <ArrowRight className="size-4" aria-hidden />
        </Link>
      </aside>
      {/* Mobile chips */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden" role="group" aria-label="Filter by category">
        {[{ slug: '', name: 'Featured' }, ...categories].map((c) => (
          <button
            key={c.slug || 'all'}
            type="button"
            aria-pressed={active === c.slug}
            onClick={() => onSelect(c.slug)}
            className={cn('shrink-0 rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap', active === c.slug ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white text-ink')}
          >
            {c.name}
          </button>
        ))}
      </div>
    </>
  );
}

export function BrowseByCategory({ categories = [], trust }) {
  const [active, setActive] = useState('');
  const params = active ? { category: active, limit: 9 } : { featured: true, limit: 9 };
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: catalogKeys.products(params),
    queryFn: () => catalogService.products(params),
    placeholderData: keepPreviousData,
  });
  const activeCat = categories.find((c) => c.slug === active);

  return (
    <section className="container-page py-10 sm:py-12" aria-labelledby="browse-heading">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="browse-heading" className="section-title">Browse By Category</h2>
          <p className="mt-1 text-sm text-muted">Top deals from verified sellers</p>
        </div>
        <Link to={active ? `/category/${active}` : '/search'} className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-cta hover:underline sm:flex">
          View all {activeCat ? activeCat.name : 'products'} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="min-w-0 lg:sticky lg:top-16 lg:self-start">
          <CategorySidebar categories={categories} active={active} onSelect={setActive} />
        </div>
        <div className="min-w-0 space-y-4">
          <TrustHighlights items={trust} />
          {isError ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : !isLoading && data?.data?.length === 0 ? (
            <EmptyState title="No products in this category yet" description="Be the first to tell suppliers what you need." action={<Link to="/post-requirement" className="font-semibold text-cta">Post a requirement →</Link>} />
          ) : (
            <div className={cn('transition-opacity', isFetching && !isLoading && 'opacity-60')} aria-busy={isFetching}>
              <ProductGrid products={data?.data} loading={isLoading} skeletonCount={9} withCta />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
