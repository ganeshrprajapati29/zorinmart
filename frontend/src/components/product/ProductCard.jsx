import { Link } from 'react-router-dom';
import { BadgeCheck, Building2, ClipboardList, Send } from 'lucide-react';
import { SmartImage } from '@/components/ui/SmartImage';
import { Skeleton } from '@/components/ui/Feedback';
import { useUiStore } from '@/store/uiStore';
import { formatPrice } from '@/lib/formatters';
import { QuickAddToCart } from '@/components/shop/BuyBox';

export function ProductCard({ product }) {
  const openEnquiry = useUiStore((s) => s.openEnquiry);
  const price = formatPrice(product.priceMinor, product.currency);
  const mrp = product.mrpMinor > product.priceMinor ? formatPrice(product.mrpMinor, product.currency) : null;
  const off = mrp ? Math.round((1 - product.priceMinor / product.mrpMinor) * 100) : 0;
  const outOfStock = product.inStock === false;
  const href = `/product/${product.slug}`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition duration-200 hover:-translate-y-0.5 hover:border-navy-800/20 hover:shadow-[var(--shadow-lift)]">
      <Link to={href} className="relative block aspect-square overflow-hidden bg-gray-50" tabIndex={-1} aria-hidden>
        <SmartImage src={product.image?.url} alt="" className="size-full object-cover transition duration-300 group-hover:scale-[1.04]" />
        {off >= 5 && <span className="absolute top-2 left-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{off}% OFF</span>}
        {outOfStock && <span className="absolute inset-x-0 bottom-0 bg-ink/75 py-1 text-center text-xs font-semibold text-white">Out of stock</span>}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 min-h-10 text-sm leading-5 font-semibold text-ink">
          <Link to={href} className="hover:text-navy-800 focus:outline-none focus-visible:underline" title={product.title}>{product.title}</Link>
        </h3>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 leading-tight">
          {price ? (
            <>
              <span className="text-base font-extrabold text-ink">{price}</span>
              {mrp && <span className="text-xs text-muted line-through">{mrp}</span>}
              {off >= 5 && <span className="text-xs font-bold text-red-600">{off}% OFF</span>}
            </>
          ) : (
            <span className="text-sm font-bold text-navy-800">Price on request</span>
          )}
        </p>
        {product.seller && (
          <Link to={`/supplier/${product.seller.slug}`} className="mt-2 flex items-center gap-1.5 text-xs font-medium text-ink hover:text-navy-800">
            <Building2 className="size-3.5 shrink-0 text-muted" aria-hidden />
            <span className="truncate">{product.seller.name}</span>
            {product.seller.verified && <BadgeCheck className="size-4 shrink-0 text-brand-blue" aria-label="Verified seller" />}
          </Link>
        )}
        <div className="flex-1" aria-hidden />
        <div className="mt-3">
          {price && !outOfStock ? (
            <QuickAddToCart product={product} label="Add to Cart" />
          ) : (
            <button
              type="button"
              onClick={() => openEnquiry(product)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-navy-800 text-sm font-semibold text-navy-800 transition hover:bg-navy-800 hover:text-white"
              aria-label={`Ask the seller about ${product.title}`}
            >
              <Send className="size-4" aria-hidden /> {outOfStock ? 'Notify / Ask seller' : 'Ask the seller'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
      <Skeleton className="aspect-square rounded-none" />
      <div className="space-y-2 p-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="mt-2 h-10 w-full" />
      </div>
    </div>
  );
}

/** "Can't find what you are looking for?" CTA tile that sits inside product grids. */
export function RequirementCtaCard() {
  return (
    <div className="relative col-span-2 flex h-full min-h-52 flex-col overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br sm:col-span-1 sm:min-h-72 from-navy-800 via-navy-700 to-brand-blue p-5 text-white">
      <div className="absolute -top-10 -right-10 size-36 rounded-full bg-white/10" aria-hidden />
      <div className="absolute -bottom-14 -left-8 size-40 rounded-full bg-cta/25" aria-hidden />
      <div className="relative grid size-12 place-items-center rounded-xl bg-white/15"><ClipboardList className="size-6" aria-hidden /></div>
      <h3 className="relative mt-5 text-lg leading-snug font-bold">Can't find what you are looking for?</h3>
      <p className="relative mt-2 text-sm text-white/75">Tell us what you need and verified sellers will get back with offers.</p>
      <div className="flex-1" aria-hidden />
      <Link to="/post-requirement" className="relative mt-6 flex h-10 items-center justify-center rounded-lg bg-cta px-3 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-cta-600">
        Post Buy Requirement
      </Link>
    </div>
  );
}
