import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BadgeCheck, Building2, Calendar, ClipboardList, MapPin, MessageSquareReply, Package, Send, Share2, ShieldCheck, Users } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Breadcrumbs } from '@/components/ui/Navigation';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { ProductGallery } from '@/components/product/ProductGallery';
import { BuyBox, ListingDetails } from '@/components/shop/BuyBox';
import { PlaceOrderButton } from '@/components/shop/PlaceOrder';
import { ProductGrid } from '@/components/product/ProductGrid';
import { SupplierAvatar } from '@/components/product/SupplierCard';
import { NotFound } from '@/pages/errors/Errors';
import { catalogKeys, catalogService } from '@/services/catalog';
import { useUiStore } from '@/store/uiStore';
import { BUSINESS_TYPES, SITE_URL } from '@/lib/constants';
import { formatDate, formatPrice } from '@/lib/formatters';

function DetailSkeleton() {
  return (
    <div className="container-page grid gap-8 py-8 lg:grid-cols-[1fr_1fr_320px]">
      <Skeleton className="aspect-square rounded-xl" />
      <div className="space-y-4"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-2/3" /><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40 w-full" /></div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}

async function share(title) {
  const url = window.location.href;
  try {
    if (navigator.share) await navigator.share({ title, url });
    else {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied to clipboard');
    }
  } catch {
    /* user cancelled */
  }
}

export default function ProductDetail() {
  const { slug } = useParams();
  const openEnquiry = useUiStore((s) => s.openEnquiry);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: catalogKeys.product(slug), queryFn: () => catalogService.product(slug) });
  const [colour, setColour] = useState({ slug: null, images: [] });

  if (isLoading) return <DetailSkeleton />;
  if (isError && error?.status === 404) return <NotFound />;
  if (isError) return <div className="container-page py-10"><ErrorState error={error} onRetry={refetch} /></div>;

  const { product: p, seller, related, breadcrumbs } = data;
  const price = formatPrice(p.priceMinor, p.currency);
  const card = { id: p.id, title: p.title, slug: p.slug, image: p.images[0], priceMinor: p.priceMinor, priceUnit: p.priceUnit, moq: p.moq, moqUnit: p.moqUnit, seller: { name: seller.name, slug: seller.slug } };
  const mrp = p.mrpMinor > p.priceMinor ? formatPrice(p.mrpMinor, p.currency) : null;
  const off = mrp ? Math.round((1 - p.priceMinor / p.mrpMinor) * 100) : 0;
  const stock = p.stockQty;
  const plural = (n, u) => `${n} ${u}${n > 1 && !/s$/.test(u) ? 's' : ''}`;

  return (
    <>
      <Seo
        title={p.seo?.title || `${p.title} | ${seller.name}`}
        description={p.seo?.description || p.shortDescription}
        image={p.images[0]?.url}
        type="product"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.title,
          description: p.shortDescription,
          image: p.images.map((i) => `${SITE_URL}${i.url}`),
          category: p.category.name,
          brand: p.brand ? { '@type': 'Brand', name: p.brand.name } : undefined,
          ...(p.priceMinor != null && {
            offers: { '@type': 'Offer', priceCurrency: p.currency, price: (p.priceMinor / 100).toFixed(2), availability: stock === 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock', seller: { '@type': 'Organization', name: seller.name } },
          }),
        }}
      />
      <div className="container-page pt-5"><Breadcrumbs items={[...breadcrumbs, { name: p.title, href: `/product/${p.slug}` }]} /></div>

      <div className="container-page grid gap-8 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_320px]">
        {(() => {
          const shown = colour.slug === p.slug && colour.images.length ? colour.images.map((url) => ({ url, alt: p.title })) : p.images;
          return <ProductGallery key={shown.map((i) => i.url).join('|')} images={shown} title={p.title} representative={p.representativeImages && shown === p.images} />;
        })()}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            
            <Link to={`/category/${p.category.slug}${p.subcategory ? `/${p.subcategory.slug}` : ''}`} className="rounded bg-navy-50 px-2 py-0.5 text-xs font-semibold text-navy-800 hover:bg-navy-800 hover:text-white">
              {p.subcategory?.name || p.category.name}
            </Link>
            {p.childCategory && <span className="rounded bg-navy-50 px-2 py-0.5 text-xs font-semibold text-navy-800">{p.childCategory.name}</span>}
            {p.productType && <span className="rounded border border-cta/40 bg-cta/5 px-2 py-0.5 text-xs font-semibold text-cta-600">Type: {p.productType}</span>}
            {p.brand && <Link to={`/brand/${p.brand.slug}`} className="rounded border border-line px-2 py-0.5 text-xs font-semibold text-ink hover:border-navy-800">Brand: {p.brand.name}</Link>}
          </div>
          <h1 className="mt-3 text-2xl leading-tight font-extrabold text-ink sm:text-[28px]">{p.title}</h1>
          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2 rounded-xl bg-gradient-to-r from-navy-50 to-white p-4">
            <div>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-3xl font-extrabold text-ink">{price || 'Price on request'}</span>
                {mrp && <span className="text-base text-muted line-through">MRP {mrp}</span>}
                {off >= 5 && <span className="rounded-md bg-red-600 px-2 py-0.5 text-sm font-bold text-white">{off}% OFF</span>}
              </p>
              {price && <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>}
            </div>
            <div>
              {stock === 0 ? <p className="text-sm font-bold text-red-600">Out of stock</p>
                : stock != null && stock <= 5 ? <p className="text-sm font-bold text-cta-600">Only {stock} left — order soon</p>
                : <p className="text-sm font-bold text-green-700">In stock</p>}
              {p.moq > 1 && <p className="text-xs text-muted">Min. order {plural(p.moq, p.moqUnit)}</p>}
            </div>
          </div>
          <BuyBox key={p.id} product={p} onColour={(images) => setColour({ slug: p.slug, images })} />

          {!p.buyOptions?.length && <PlaceOrderButton product={p} className="mt-5 w-full sm:h-12 sm:text-base" />}
          <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
            <Button onClick={() => openEnquiry(card)} className="px-3 sm:h-12 sm:text-base"><Send className="size-4" /> Ask Seller</Button>
            <Button variant="navy" to={`/post-requirement?title=${encodeURIComponent(p.title)}`} className="px-3 sm:h-12 sm:text-base"><ClipboardList className="size-4" /> Bulk Order</Button>
            <Button variant="outline" onClick={() => share(p.title)} aria-label="Share product" className="px-3 sm:h-12"><Share2 className="size-4" /></Button>
          </div>

          {p.specifications?.length > 0 && (
            <section className="mt-8" aria-labelledby="spec-heading">
              <h2 id="spec-heading" className="text-lg font-bold text-navy-800">Specifications</h2>
              <dl className="mt-3 overflow-hidden rounded-xl border border-line">
                {p.specifications.map((s, i) => (
                  <div key={s.label} className={`grid grid-cols-[40%_60%] text-sm ${i % 2 ? 'bg-white' : 'bg-gray-50'}`}>
                    <dt className="border-r border-line px-4 py-2.5 font-medium text-muted">{s.label}</dt>
                    <dd className="px-4 py-2.5 font-semibold text-ink">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <ListingDetails listing={p.listing} />
          <section className="mt-8" aria-labelledby="desc-heading">
            <h2 id="desc-heading" className="text-lg font-bold text-navy-800">Product description</h2>
            <div className="prose-gek mt-3 text-sm">{p.description?.split('\n\n').map((para, i) => <p key={i}>{para}</p>)}</div>
            <p className="text-xs text-muted">Last updated {formatDate(p.updatedAt)}</p>
          </section>
        </div>

        <aside className="lg:sticky lg:top-16 lg:self-start" aria-label="Supplier">
          <div className="card p-5">
            <p className="text-xs font-semibold tracking-wider text-muted uppercase">Sold by</p>
            <div className="mt-3 flex items-start gap-3">
              <SupplierAvatar name={seller.name} className="size-12 text-base" />
              <div className="min-w-0">
                <Link to={`/supplier/${seller.slug}`} className="font-bold leading-snug text-ink hover:text-navy-800">{seller.name}</Link>
                {seller.verified ? (
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-brand-blue"><BadgeCheck className="size-4" /> Verified supplier</p>
                ) : (
                  <p className="mt-0.5 text-xs text-muted">Verification not completed</p>
                )}
              </div>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-gray-700">
              <li className="flex items-center gap-2.5"><MapPin className="size-4 text-muted" /> {seller.city}, {seller.state}</li>
              <li className="flex items-center gap-2.5"><Building2 className="size-4 text-muted" /> {BUSINESS_TYPES[seller.businessType]}</li>
              {seller.yearEstablished && <li className="flex items-center gap-2.5"><Calendar className="size-4 text-muted" /> Established {seller.yearEstablished}</li>}
              {seller.employeeRange && <li className="flex items-center gap-2.5"><Users className="size-4 text-muted" /> {seller.employeeRange} employees</li>}
              {seller.responseRate && <li className="flex items-center gap-2.5"><MessageSquareReply className="size-4 text-muted" /> {seller.responseRate}% response rate</li>}
              <li className="flex items-center gap-2.5"><Package className="size-4 text-muted" /> {seller.productCount} products listed</li>
            </ul>
            <div className="mt-5 grid gap-2">
              <Button onClick={() => openEnquiry(card)}><Send className="size-4" /> Contact Supplier</Button>
              <Button variant="outline" to={`/supplier/${seller.slug}`}>View company profile</Button>
            </div>
          </div>
          <div className="mt-4 flex gap-3 rounded-xl border border-green-100 bg-green-50/70 p-4 text-xs text-green-900">
            <ShieldCheck className="size-5 shrink-0 text-green-600" aria-hidden />
            <p>Buy online only through the ZorinMart cart — payments go to the ZorinMart company account shown at checkout and are verified before the seller dispatches. Never share OTPs or pay unknown accounts.</p>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="border-t border-line bg-gray-50/60" aria-labelledby="related-heading">
          <div className="container-page py-10">
            <h2 id="related-heading" className="section-title mb-5">Similar products</h2>
            <ProductGrid products={related.slice(0, 5)} />
          </div>
        </section>
      )}
    </>
  );
}
