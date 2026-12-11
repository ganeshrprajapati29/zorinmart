import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { SmartImage } from '@/components/ui/SmartImage';
import { useCategories } from '@/hooks/useCatalog';

export default function Categories() {
  const { data = [], isLoading, isError, error, refetch } = useCategories();
  const [term, setTerm] = useState('');
  const t = term.trim().toLowerCase();
  const filtered = t
    ? data
        .map((c) => ({ ...c, children: c.name.toLowerCase().includes(t) ? c.children : c.children.filter((ch) => ch.name.toLowerCase().includes(t)) }))
        .filter((c) => c.name.toLowerCase().includes(t) || c.children.length)
    : data;

  return (
    <>
      <Seo title="All Categories" description="Browse every category on ZorinMart — mobiles, fashion, electronics, home & kitchen, appliances, beauty, sports and toys." />
      <PageHero breadcrumbs={[{ name: 'Categories', href: '/categories' }]} title="All Categories" description="Everything you need, from verified sellers across India.">
        <div className="relative mt-5 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="cat-search" className="sr-only">Search categories</label>
          <input id="cat-search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Find a category, e.g. chargers" className="field-input pl-9" />
        </div>
      </PageHero>
      <div className="container-page py-8 sm:py-10">
        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-72 rounded-xl" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState title={`No categories match "${term}"`} description="Try a broader word, or search products instead." action={<Link className="font-semibold text-cta" to={`/search?q=${encodeURIComponent(term)}`}>Search products for “{term}” →</Link>} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => (
              <article key={c.slug} className="card flex overflow-hidden">
                <Link to={`/category/${c.slug}`} className="w-32 shrink-0 sm:w-36" tabIndex={-1} aria-hidden>
                  <SmartImage src={c.image} alt="" className="size-full object-cover" />
                </Link>
                <div className="min-w-0 flex-1 p-4">
                  <h2 className="text-base font-bold text-navy-800"><Link to={`/category/${c.slug}`} className="hover:text-cta">{c.name}</Link></h2>
                  <p className="text-xs text-muted">{c.productCount} products</p>
                  <ul className="mt-2 space-y-0.5">
                    {c.children.map((ch) => (
                      <li key={ch.slug}>
                        <Link to={`/category/${c.slug}/${ch.slug}`} className="flex items-center gap-1 py-0.5 text-sm text-gray-700 hover:text-navy-800">
                          <ChevronRight className="size-3.5 text-cta" aria-hidden /> <span className="truncate">{ch.name}</span>
                          <span className="ml-auto text-xs text-muted">{ch.productCount}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
