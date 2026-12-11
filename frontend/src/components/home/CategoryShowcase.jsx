import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { SmartImage } from '@/components/ui/SmartImage';

function ShowcaseCard({ category }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white transition hover:shadow-[var(--shadow-lift)]">
      <Link to={`/category/${category.slug}`} className="block aspect-[4/3] overflow-hidden" tabIndex={-1} aria-hidden>
        <SmartImage src={category.image} alt="" className="size-full object-cover transition duration-500 group-hover:scale-105" />
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-base font-bold text-navy-800">
          <Link to={`/category/${category.slug}`} className="hover:text-cta">{category.name}</Link>
        </h3>
        <p className="text-xs text-muted">{category.productCount} products</p>
        <ul className="mt-3 space-y-1">
          {category.children.slice(0, 5).map((ch) => (
            <li key={ch.slug}>
              <Link to={`/category/${category.slug}/${ch.slug}`} className="flex items-center justify-between rounded-md py-1.5 text-sm text-gray-700 hover:text-navy-800">
                <span className="flex items-center gap-1.5"><ChevronRight className="size-3.5 text-cta" aria-hidden />{ch.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link to={`/category/${category.slug}`} className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-cta hover:underline">
          View All <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </article>
  );
}

export function CategoryShowcase({ sections = [] }) {
  if (!sections.length) return null;
  return (
    <div className="bg-cream">
      {sections.map((section, i) => (
        <section key={section.title} className={`container-page py-10 sm:py-12 ${i > 0 ? 'border-t border-[#F3E6D3]' : ''}`} aria-labelledby={`showcase-${i}`}>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 id={`showcase-${i}`} className="section-title">{section.title}</h2>
              {section.subtitle && <p className="mt-1 text-sm text-muted">{section.subtitle}</p>}
            </div>
            <Link to="/categories" className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-cta hover:underline sm:flex">
              All categories <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
            {section.categories.map((c) => <ShowcaseCard key={c.slug} category={c} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
