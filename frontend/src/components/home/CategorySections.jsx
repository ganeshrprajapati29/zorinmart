import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { SmartImage } from '@/components/ui/SmartImage';

/** One sub-category card: picture, name, a few products and "View All". */
function SubCard({ card }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white transition hover:shadow-[var(--shadow-lift)]">
      <Link to={card.href} className="block aspect-square overflow-hidden bg-white p-2 sm:aspect-[4/3]" tabIndex={-1} aria-hidden>
        <SmartImage src={card.image} alt="" className="size-full object-contain transition duration-500 group-hover:scale-105" />
      </Link>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="text-[13px] leading-snug font-bold text-navy-800 sm:text-base">
          <Link to={card.href} className="hover:text-cta">{card.name}</Link>
        </h3>
        <p className="text-[11px] text-muted sm:text-xs">{card.productCount} {card.productCount === 1 ? 'product' : 'products'}</p>
        {card.items.length > 0 && (
          <ul className="mt-2 space-y-0.5">
            {card.items.map((p) => (
              <li key={p.slug}>
                <Link to={`/product/${p.slug}`} className="line-clamp-1 text-[11px] text-gray-600 hover:text-navy-800 sm:text-[13px]">{p.title}</Link>
              </li>
            ))}
          </ul>
        )}
        <Link to={card.href} className="mt-auto inline-flex items-center gap-0.5 pt-3 text-xs font-semibold text-cta hover:underline sm:text-sm">
          View All <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  );
}

/** Homepage catalogue: a separate section for every category, its sub-categories as picture cards. */
export function CategorySections({ sections = [] }) {
  if (!sections.length) return null;
  return (
    <div className="bg-cream">
      {sections.map((section, i) => (
        <section key={section.slug} className={`container-page py-8 sm:py-12 ${i > 0 ? 'border-t border-[#F3E6D3]' : ''}`} aria-labelledby={`cat-section-${section.slug}`}>
          <div className="mb-4 flex items-end justify-between gap-4 sm:mb-6">
            <div className="min-w-0">
              <h2 id={`cat-section-${section.slug}`} className="section-title">
                <Link to={section.href} className="hover:text-cta">{section.name}</Link>
              </h2>
              {section.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{section.description}</p>}
            </div>
            <Link to={section.href} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-cta hover:underline">
              View all <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {section.cards.map((card) => <SubCard key={card.slug} card={card} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
