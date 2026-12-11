import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, MapPin } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { ProductListing } from '@/components/product/ProductListing';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { NotFound } from '@/pages/errors/Errors';
import { catalogKeys, catalogService } from '@/services/catalog';
import { useRegions } from '@/hooks/useCatalog';

function BrandMark({ brand, className = 'size-14 text-xl' }) {
  return (
    <div className={`grid shrink-0 place-items-center rounded-xl font-extrabold text-white ${className}`} style={{ background: `linear-gradient(135deg, ${brand.accent}, #073A98)` }} aria-hidden>
      {brand.name.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function Brands() {
  const { data = [], isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.brands, queryFn: catalogService.brands });
  return (
    <>
      <Seo title="Brands" description="Shop top brands on ZorinMart and explore their products." />
      <PageHero breadcrumbs={[{ name: 'Brands', href: '/brands' }]} title="Brands" description="Discover brands and shop their latest products." />
      <div className="container-page py-8">
        {isError ? <ErrorState error={error} onRetry={refetch} /> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {isLoading
              ? Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-52 rounded-xl" />)
              : data.map((b) => (
                  <Link key={b.slug} to={`/brand/${b.slug}`} className="card group flex flex-col p-5 transition hover:shadow-[var(--shadow-lift)]">
                    <div className="flex items-center justify-between"><BrandMark brand={b} /></div>
                    <h2 className="mt-4 text-lg font-bold text-ink group-hover:text-navy-800">{b.name}</h2>
                    <p className="mt-1 text-sm text-muted">{b.segments?.join(' · ')}</p>
                    <p className="mt-auto flex items-center justify-between pt-5 text-sm font-semibold text-cta">{b.productCount} products <ArrowRight className="size-4 transition group-hover:translate-x-1" /></p>
                  </Link>
                ))}
          </div>
        )}
      </div>
    </>
  );
}

export function BrandDetail() {
  const { slug } = useParams();
  const { data: b, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.brand(slug), queryFn: () => catalogService.brand(slug) });
  const { data: regions = [] } = useRegions();
  if (isError && error?.status === 404) return <NotFound />;
  if (isError) return <div className="container-page py-10"><ErrorState error={error} onRetry={refetch} /></div>;

  return (
    <>
      {b && <Seo title={`${b.name} products`} description={b.description} />}
      {isLoading ? <div className="container-page py-8"><Skeleton className="h-32 rounded-xl" /></div> : (
        <PageHero breadcrumbs={[{ name: 'Brands', href: '/brands' }, { name: b.name, href: `/brand/${b.slug}` }]} title={b.name} description={b.description}>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <BrandMark brand={b} className="size-12 text-lg" />
            {b.owner && (
              <div className="text-sm">
                <p className="text-muted">Brand owner</p>
                <Link to={`/supplier/${b.owner.slug}`} className="font-semibold text-navy-800 hover:underline">{b.owner.name}</Link>
                {b.owner.verified && <BadgeCheck className="ml-1 inline size-4 text-brand-blue" />}
                <span className="ml-2 inline-flex items-center gap-1 text-muted"><MapPin className="size-3.5" />{b.owner.city}</span>
              </div>
            )}
            <Button to={`/contact?topic=general&subject=${encodeURIComponent(`Dealership enquiry: ${b.name}`)}`} variant="navy" size="sm" className="sm:ml-auto">Apply for dealership</Button>
          </div>
        </PageHero>
      )}
      <div className="container-page py-6 sm:py-8"><ProductListing base={{ brand: slug }} regions={regions} /></div>
    </>
  );
}
