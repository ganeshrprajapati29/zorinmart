import { useSearchParams } from 'react-router-dom';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { ProductListing } from '@/components/product/ProductListing';
import { Button } from '@/components/ui/Button';
import { useRegions } from '@/hooks/useCatalog';

export default function Search() {
  const [params] = useSearchParams();
  const q = params.get('q')?.trim() || '';
  const { data: regions = [] } = useRegions();
  return (
    <>
      <Seo title={q ? `${q} — Search results` : 'All products'} noindex={!!q} />
      <PageHero
        breadcrumbs={[{ name: q ? `Search: ${q}` : 'All products', href: '/search' }]}
        title={q ? <>Results for “{q}”</> : 'All Products'}
        description={q ? 'Products from verified sellers matching your search.' : 'Browse the full ZorinMart catalogue.'}
      />
      <div className="container-page py-6 sm:py-8">
        <ProductListing
          regions={regions}
          emptyAction={<Button to={`/post-requirement${q ? `?title=${encodeURIComponent(q)}` : ''}`}>Post requirement for “{q || 'this product'}”</Button>}
        />
      </div>
    </>
  );
}
