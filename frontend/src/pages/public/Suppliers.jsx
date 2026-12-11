import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, Store } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { SupplierCard, SupplierCardSkeleton } from '@/components/product/SupplierCard';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Navigation';
import { Select } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { catalogKeys, catalogService } from '@/services/catalog';
import { useCategories, useRegions } from '@/hooks/useCatalog';
import { BUSINESS_TYPES } from '@/lib/constants';
import { formatNumber } from '@/lib/formatters';

export default function Suppliers() {
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState(params.get('q') || '');
  const { data: regions = [] } = useRegions();
  const { data: categories = [] } = useCategories();

  const query = {
    q: params.get('q') || undefined,
    state: params.get('state') || undefined,
    category: params.get('category') || undefined,
    type: params.get('type') || undefined,
    verified: params.get('verified') === 'true' || undefined,
    page: Number(params.get('page')) || 1,
    limit: 12,
  };
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.suppliers(query), queryFn: () => catalogService.suppliers(query), placeholderData: keepPreviousData });

  const set = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <>
      <Seo title="Sellers on ZorinMart" description="Explore verified sellers and brand stores on ZorinMart." />
      <PageHero breadcrumbs={[{ name: 'Suppliers', href: '/suppliers' }]} title="Seller Directory" description="Manufacturers, OEMs, importers, distributors and dealers across India's EV supply chain.">
        <form
          role="search"
          className="mt-5 flex max-w-xl overflow-hidden rounded-lg border-2 border-navy-800 bg-white"
          onSubmit={(e) => {
            e.preventDefault();
            set('q', term.trim());
          }}
        >
          <label htmlFor="sup-q" className="sr-only">Search suppliers</label>
          <input id="sup-q" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Company name or city" className="min-w-0 flex-1 px-3 py-2.5 text-sm focus:outline-none" />
          <button type="submit" className="flex items-center gap-2 bg-navy-800 px-5 text-sm font-semibold text-white"><Search className="size-4" /> Search</button>
        </form>
      </PageHero>

      <div className="container-page py-6 sm:py-8">
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select aria-label="Filter by state" value={query.state || ''} onChange={(e) => set('state', e.target.value)}>
            <option value="">All states</option>
            {regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
          </Select>
          <Select aria-label="Filter by category" value={query.category || ''} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </Select>
          <Select aria-label="Filter by business type" value={query.type || ''} onChange={(e) => set('type', e.target.value)}>
            <option value="">All business types</option>
            {Object.entries(BUSINESS_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <label className="flex items-center gap-2.5 rounded-lg border border-line bg-white px-3 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--color-navy-800)]" checked={!!query.verified} onChange={(e) => set('verified', e.target.checked ? 'true' : '')} />
            Verified only
          </label>
        </div>
        {data?.meta && <p className="mb-4 text-sm text-muted" aria-live="polite"><span className="font-semibold text-ink">{formatNumber(data.meta.total)}</span> suppliers</p>}

        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : !isLoading && data?.data.length === 0 ? (
          <EmptyState icon={Store} title="No suppliers found" description="Try a different filter, or post your requirement so suppliers can find you." action={<Button to="/post-requirement">Post requirement</Button>} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {isLoading ? Array.from({ length: 6 }, (_, i) => <SupplierCardSkeleton key={i} />) : data.data.map((s) => <SupplierCard key={s.id} supplier={s} />)}
          </div>
        )}
        <Pagination className="mt-8" page={data?.meta?.page || 1} totalPages={data?.meta?.totalPages} onChange={(p) => set('page', String(p))} />
      </div>
    </>
  );
}
