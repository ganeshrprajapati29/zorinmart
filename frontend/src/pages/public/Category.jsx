import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { ProductListing } from '@/components/product/ProductListing';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { NotFound } from '@/pages/errors/Errors';
import { catalogKeys, catalogService } from '@/services/catalog';
import { useRegions } from '@/hooks/useCatalog';
import { SITE_URL } from '@/lib/constants';
import { cn } from '@/lib/formatters';

/** Handles both /category/:slug and /category/:slug/:subslug. */
export default function Category() {
  const { slug, subslug } = useParams();
  const [sp] = useSearchParams();
  const child = sp.get('child');
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.category(slug, subslug), queryFn: () => catalogService.category(slug, subslug) });
  const { data: regions = [] } = useRegions();

  if (isError && error?.status === 404) return <NotFound />;
  // /category/<sub-slug> resolves to its parent on the API; show the canonical URL.
  if (!subslug && data?.parent) return <Navigate to={`/category/${data.parent.slug}/${data.category.slug}`} replace />;
  if (isError) return <div className="container-page py-10"><ErrorState error={error} onRetry={refetch} /></div>;

  const cat = data?.category;
  const parentSlug = subslug ? slug : cat?.slug;
  const title = cat ? (subslug ? `${cat.name} — ${data.parent.name}` : cat.name) : '';

  return (
    <>
      {cat && (
        <Seo
          title={cat.seo?.title || `${title} Suppliers & Manufacturers in India`}
          description={cat.seo?.description || cat.description || `Shop ${cat.name} online at the best prices on ZorinMart. Secure payments and order tracking.`}
          image={cat.image || data.parent?.image}
          jsonLd={{
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: data.breadcrumbs.map((b, i) => ({ '@type': 'ListItem', position: i + 1, name: b.name, item: `${SITE_URL}${b.href}` })),
          }}
        />
      )}
      {isLoading ? (
        <div className="container-page space-y-3 py-8"><Skeleton className="h-4 w-48" /><Skeleton className="h-8 w-80" /><Skeleton className="h-4 w-full max-w-xl" /></div>
      ) : (
        <PageHero breadcrumbs={data.breadcrumbs} title={cat.name} description={cat.description || (subslug ? `Browse ${cat.name.toLowerCase()} under ${data.parent.name}.` : undefined)} image={subslug ? undefined : cat.image}>
          {data.children.length > 0 && (
            <nav aria-label="Subcategories" className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              <Link to={`/category/${parentSlug}`} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap', !subslug ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white hover:border-navy-800')}>
                All
              </Link>
              {data.children.map((c) => (
                <Link key={c.slug} to={`/category/${parentSlug}/${c.slug}`} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap', subslug === c.slug ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white hover:border-navy-800')}>
                  {c.name} <span className="opacity-60">({c.productCount})</span>
                </Link>
              ))}
            </nav>
          )}
          {subslug && data.childCategories?.length > 0 && (
            <nav aria-label="Child categories" className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {data.childCategories.map((c) => (
                <Link key={c.slug} to={`/category/${slug}/${subslug}?child=${c.slug}`} className={cn('shrink-0 rounded-lg border px-3 py-1 text-xs font-semibold whitespace-nowrap', child === c.slug ? 'border-cta bg-cta text-white' : 'border-line bg-white text-ink hover:border-cta')}>
                  {c.name} <span className="opacity-60">({c.productCount})</span>
                </Link>
              ))}
            </nav>
          )}
        </PageHero>
      )}
      <div className="container-page py-6 sm:py-8">
        <ProductListing key={`${slug}/${subslug || ''}`} base={{ category: slug, sub: subslug }} regions={regions} childCategories={data?.childCategories} />
      </div>
    </>
  );
}
