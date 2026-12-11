import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Package, Store } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Breadcrumbs } from '@/components/ui/Navigation';
import { ProductListing } from '@/components/product/ProductListing';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { NotFound } from '@/pages/errors/Errors';
import { catalogKeys, catalogService } from '@/services/catalog';
import { useRegions } from '@/hooks/useCatalog';

export default function Region() {
  const { stateSlug } = useParams();
  const { data: r, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.region(stateSlug), queryFn: () => catalogService.region(stateSlug) });
  const { data: regions = [] } = useRegions();
  if (isError && error?.status === 404) return <NotFound />;
  if (isError) return <div className="container-page py-10"><ErrorState error={error} onRetry={refetch} /></div>;

  return (
    <>
      {r && <Seo title={`Shop from sellers in ${r.name}`} description={`Shop products from verified sellers in ${r.name}. ${r.tagline || ''}`} image={r.image} />}
      {isLoading ? <Skeleton className="h-56 rounded-none" /> : (
        <section className="relative isolate overflow-hidden bg-navy-900">
          <img src={r.image} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover object-top opacity-70 md:w-1/2" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950/95 via-navy-900/80 to-transparent" aria-hidden />
          <div className="container-page py-10 sm:py-14">
            <Breadcrumbs items={[{ name: 'Regions', href: '/' }, { name: r.name, href: `/regions/${r.slug}` }]} className="text-white/70 [&_a:hover]:text-white [&_span[aria-current]]:text-white" />
            <p className="mt-6 flex items-center gap-1.5 text-sm font-semibold text-cta"><MapPin className="size-4" /> {r.tagline}</p>
            <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">Sellers in {r.name}</h1>
            <div className="mt-5 flex flex-wrap gap-3 text-sm text-white">
              <span className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 ring-1 ring-white/15"><Package className="size-4" /> {r.productCount} products</span>
              <span className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 ring-1 ring-white/15"><Store className="size-4" /> {r.supplierCount} suppliers</span>
              <Button to={`/suppliers?state=${r.slug}`} variant="white" size="sm" className="h-auto py-2">View suppliers</Button>
            </div>
          </div>
        </section>
      )}
      <div className="container-page py-6 sm:py-8"><ProductListing key={stateSlug} base={{ state: stateSlug }} regions={regions} hideState /></div>
    </>
  );
}
