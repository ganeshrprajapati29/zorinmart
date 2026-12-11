import { useQuery } from '@tanstack/react-query';
import { Seo } from '@/components/ui/Seo';
import { ErrorState } from '@/components/ui/Feedback';
import { HeroBannerGrid } from '@/components/home/HeroBannerGrid';
import { BrowseByCategory } from '@/components/home/BrowseByCategory';
import { CategoryShowcase } from '@/components/home/CategoryShowcase';
import { CategorySections } from '@/components/home/CategorySections';
import { RegionCarousel } from '@/components/home/RegionCarousel';
import { HowItWorks } from '@/components/home/HowItWorks';
import { RequirementSection } from '@/components/home/RequirementSection';
import { catalogKeys, catalogService } from '@/services/catalog';
import { SITE_URL } from '@/lib/constants';

function MarketplaceIntro({ intro }) {
  if (!intro) return null;
  const [before, after] = intro.highlight && intro.title.includes(intro.highlight) ? intro.title.split(intro.highlight) : [intro.title, ''];
  return (
    <div className="container-page pt-10 text-center sm:pt-12">
      <h1 className="mx-auto max-w-3xl text-[26px] leading-tight font-extrabold tracking-tight text-ink sm:text-[34px]">
        {before}
        {intro.highlight && after !== undefined && <span className="text-navy-800 underline decoration-cta decoration-4 underline-offset-[6px]">{intro.highlight}</span>}
        {after}
      </h1>
      {intro.subtitle && <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted sm:text-base">{intro.subtitle}</p>}
    </div>
  );
}

export default function Home() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.home, queryFn: catalogService.home, staleTime: 60_000 });
  const home = data?.home || {};

  return (
    <>
      <Seo
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'ZorinMart',
          url: SITE_URL,
          potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/search?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
        }}
      />
      <div className="container-page pt-4 sm:pt-5">
        {isError ? <ErrorState error={error} onRetry={refetch} /> : <HeroBannerGrid banners={data?.banners} loading={isLoading} />}
      </div>
      <MarketplaceIntro intro={home.intro} />
      <BrowseByCategory categories={data?.categories} trust={home.trust} />
      {data?.categorySections ? <CategorySections sections={data.categorySections} /> : <CategoryShowcase sections={data?.showcase} />}
      <RegionCarousel regions={data?.regions} title={home.regions?.title} subtitle={home.regions?.subtitle} />
      <HowItWorks steps={home.steps} />
      <RequirementSection rfq={home.rfq} />
    </>
  );
}
