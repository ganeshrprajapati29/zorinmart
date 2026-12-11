import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Filter, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { ProductGrid } from './ProductGrid';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Navigation';
import { Input, Select } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { catalogKeys, catalogService } from '@/services/catalog';
import { SORT_OPTIONS } from '@/lib/constants';
import { cn, formatNumber } from '@/lib/formatters';

const FILTER_KEYS = ['state', 'minPrice', 'maxPrice', 'moqMax', 'verified', 'sub', 'child', 'brand', 'type'];

function FilterPanel({ params, setParam, regions, subcategories, childCategories, facets, fixedBrand, onApply, clear }) {
  const [price, setPrice] = useState({ min: params.get('minPrice') || '', max: params.get('maxPrice') || '' });
  const radio = (name, value, label, current) => (
    <label key={value || 'any'} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-ink">
      <input type="radio" name={name} className="size-4 accent-[var(--color-navy-800)]" checked={(current || '') === value} onChange={() => setParam(name, value)} />
      {label}
    </label>
  );
  return (
    <div className="space-y-6">
      {subcategories?.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-navy-800">Subcategory</legend>
          {radio('sub', '', 'All', params.get('sub'))}
          {subcategories.map((s) => radio('sub', s.slug, `${s.name} (${s.productCount})`, params.get('sub')))}
        </fieldset>
      )}
      {childCategories?.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-navy-800">Child category</legend>
          {radio('child', '', 'All', params.get('child'))}
          {childCategories.map((s) => radio('child', s.slug, `${s.name} (${s.productCount})`, params.get('child')))}
        </fieldset>
      )}
      {!fixedBrand && facets?.brands?.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-navy-800">Brand</legend>
          {radio('brand', '', 'All brands', params.get('brand'))}
          {facets.brands.map((b) => radio('brand', b.slug, `${b.name} (${b.count})`, params.get('brand')))}
        </fieldset>
      )}
      {facets?.productTypes?.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-navy-800">Product type</legend>
          {radio('type', '', 'All types', params.get('type'))}
          {facets.productTypes.map((t) => radio('type', t.name, `${t.name} (${t.count})`, params.get('type')))}
        </fieldset>
      )}
      {regions.length > 0 && (
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-navy-800">Location</legend>
        <label htmlFor="flt-state" className="sr-only">State</label>
        <Select id="flt-state" value={params.get('state') || ''} onChange={(e) => setParam('state', e.target.value)}>
          <option value="">All states</option>
          {regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
        </Select>
      </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-navy-800">Price (₹)</legend>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setParam({ minPrice: price.min, maxPrice: price.max });
            onApply?.();
          }}
        >
          <Input aria-label="Minimum price" type="number" min={0} placeholder="Min" value={price.min} onChange={(e) => setPrice((p) => ({ ...p, min: e.target.value }))} />
          <span className="text-muted">–</span>
          <Input aria-label="Maximum price" type="number" min={0} placeholder="Max" value={price.max} onChange={(e) => setPrice((p) => ({ ...p, max: e.target.value }))} />
          <Button type="submit" variant="navy" size="sm" className="h-[42px]">Go</Button>
        </form>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-navy-800">Minimum order (MOQ)</legend>
        {[['', 'Any MOQ'], ['1', '1 unit'], ['5', 'Up to 5'], ['25', 'Up to 25'], ['100', 'Up to 100']].map(([v, l]) => radio('moqMax', v, l, params.get('moqMax')))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-navy-800">Supplier</legend>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--color-navy-800)]" checked={params.get('verified') === 'true'} onChange={(e) => setParam('verified', e.target.checked ? 'true' : '')} />
          Verified suppliers only
        </label>
      </fieldset>
      <button type="button" onClick={clear} className="flex items-center gap-1.5 text-sm font-semibold text-cta hover:underline">
        <RotateCcw className="size-4" /> Clear all filters
      </button>
    </div>
  );
}

/**
 * Filterable, URL-driven product listing.
 * `base` holds fixed query params for the page (e.g. category, state, brand).
 */
export function ProductListing({ base = {}, regions = [], subcategories, childCategories, hideState, emptyAction }) {
  const [params, setParams] = useSearchParams();
  const [drawer, setDrawer] = useState(false);

  const query = {
    ...base,
    q: params.get('q') || undefined,
    sub: params.get('sub') || base.sub,
    child: params.get('child') || undefined,
    brand: base.brand || params.get('brand') || undefined,
    type: params.get('type') || undefined,
    state: hideState ? base.state : params.get('state') || undefined,
    minPrice: params.get('minPrice') || undefined,
    maxPrice: params.get('maxPrice') || undefined,
    moqMax: params.get('moqMax') || undefined,
    verified: params.get('verified') === 'true' || undefined,
    sort: params.get('sort') || 'relevance',
    page: Number(params.get('page')) || 1,
    limit: 20,
  };
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: catalogKeys.products(query),
    queryFn: () => catalogService.products(query),
    placeholderData: keepPreviousData,
  });
  const facetQuery = { ...query, page: undefined, limit: undefined, sort: undefined };
  const { data: facets } = useQuery({ queryKey: catalogKeys.facets(facetQuery), queryFn: () => catalogService.facets(facetQuery), placeholderData: keepPreviousData, staleTime: 60_000 });

  /** Update one or many URL params; any filter change resets to page 1. */
  const setParam = (keyOrObj, value) => {
    const updates = typeof keyOrObj === 'string' ? { [keyOrObj]: value } : keyOrObj;
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const paging = 'page' in updates;
    if (!paging) next.delete('page');
    setParams(next, { preventScrollReset: true });
    if (paging) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const clear = () => {
    const next = new URLSearchParams(params);
    FILTER_KEYS.forEach((k) => next.delete(k));
    next.delete('page');
    setParams(next);
  };
  const activeFilters = FILTER_KEYS.filter((k) => params.get(k) && !(hideState && k === 'state'));
  const regionName = (slug) => regions.find((r) => r.slug === slug)?.name || slug;
  const chipLabel = (k) => ({
    state: regionName(params.get('state')), minPrice: `Min ₹${formatNumber(params.get('minPrice'))}`, maxPrice: `Max ₹${formatNumber(params.get('maxPrice'))}`,
    moqMax: `MOQ ≤ ${params.get('moqMax')}`, verified: 'Verified only', sub: subcategories?.find((s) => s.slug === params.get('sub'))?.name || params.get('sub'),
    child: childCategories?.find((s) => s.slug === params.get('child'))?.name || params.get('child'),
    brand: facets?.brands?.find((b) => b.slug === params.get('brand'))?.name || params.get('brand'), type: params.get('type'),
  })[k];

  const panel = <FilterPanel params={params} setParam={setParam} regions={hideState ? [] : regions} subcategories={subcategories} childCategories={childCategories} facets={facets} fixedBrand={!!base.brand} clear={clear} onApply={() => setDrawer(false)} />;
  const meta = data?.meta;

  return (
    <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="card sticky top-16 p-5">
          <h2 className="mb-5 flex items-center gap-2 text-base font-bold text-ink"><SlidersHorizontal className="size-4" /> Filters</h2>
          {panel}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted" aria-live="polite">
            {meta ? <><span className="font-semibold text-ink">{formatNumber(meta.total)}</span> products found</> : 'Loading products…'}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setDrawer(true)}>
              <Filter className="size-4" /> Filters {activeFilters.length > 0 && <span className="rounded-full bg-cta px-1.5 text-xs text-white">{activeFilters.length}</span>}
            </Button>
            <label htmlFor="sort" className="sr-only">Sort by</label>
            <Select id="sort" value={query.sort} onChange={(e) => setParam('sort', e.target.value === 'relevance' ? '' : e.target.value)} className="h-9 w-auto py-1.5">
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </div>
        </div>

        {activeFilters.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {activeFilters.map((k) => (
              <button key={k} type="button" onClick={() => setParam(k, '')} className="flex items-center gap-1 rounded-full bg-navy-50 py-1 pr-2 pl-3 text-xs font-medium text-navy-800 hover:bg-navy-800 hover:text-white" aria-label={`Remove filter ${chipLabel(k)}`}>
                {chipLabel(k)} <X className="size-3.5" />
              </button>
            ))}
          </div>
        )}

        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : !isLoading && data?.data?.length === 0 ? (
          <EmptyState
            title="No products match your search"
            description="Try removing a filter or searching with a different keyword. You can also post your requirement and let suppliers reach you."
            action={emptyAction || <Link to="/post-requirement" className="font-semibold text-cta hover:underline">Post a buy requirement →</Link>}
          />
        ) : (
          <div className={cn('transition-opacity', isFetching && !isLoading && 'opacity-60')} aria-busy={isFetching}>
            <ProductGrid products={data?.data} loading={isLoading} columns={4} skeletonCount={8} />
          </div>
        )}
        <Pagination className="mt-8" page={meta?.page || 1} totalPages={meta?.totalPages} onChange={(p) => setParam('page', String(p))} />
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0 w-[86%] max-w-sm overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold">Filters</h2>
              <button type="button" onClick={() => setDrawer(false)} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close filters"><X className="size-5" /></button>
            </div>
            {panel}
            <Button className="mt-6 w-full" onClick={() => setDrawer(false)}>Show results</Button>
          </div>
        </div>
      )}
    </div>
  );
}
