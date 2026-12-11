import { Link } from 'react-router-dom';
import { BadgeCheck, Calendar, MapPin, MessageSquareReply, Package } from 'lucide-react';
import { Skeleton } from '@/components/ui/Feedback';
import { BUSINESS_TYPES } from '@/lib/constants';

export function SupplierAvatar({ name, className = 'size-14 text-lg' }) {
  const initials = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-navy-800 to-brand-blue font-extrabold text-white ${className}`} aria-hidden>
      {initials}
    </div>
  );
}

export function SupplierCard({ supplier }) {
  return (
    <article className="card flex h-full flex-col p-5 transition hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-start gap-4">
        <SupplierAvatar name={supplier.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            
            <span className="rounded bg-navy-50 px-1.5 py-0.5 text-[11px] font-semibold text-navy-800">{BUSINESS_TYPES[supplier.businessType]}</span>
          </div>
          <h3 className="mt-1 text-base leading-snug font-bold text-ink">
            <Link to={`/supplier/${supplier.slug}`} className="hover:text-navy-800">{supplier.name}</Link>
            {supplier.verified && <BadgeCheck className="ml-1 inline size-4 text-brand-blue" aria-label="Verified" />}
          </h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted"><MapPin className="size-3.5" aria-hidden /> {supplier.city}, {supplier.state}</p>
        </div>
      </div>
      {supplier.about && <p className="mt-4 line-clamp-2 text-sm text-gray-600">{supplier.about}</p>}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {supplier.categories?.slice(0, 3).map((c) => (
          <Link key={c.slug} to={`/category/${c.slug}`} className="rounded-full border border-line px-2.5 py-1 text-xs text-ink hover:border-navy-800 hover:text-navy-800">{c.name}</Link>
        ))}
      </div>
      <div className="flex-1" aria-hidden />
      <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
        <div><dt className="sr-only">Products</dt><dd className="flex flex-col items-center text-xs text-muted"><Package className="mb-1 size-4 text-navy-800" />{supplier.productCount} products</dd></div>
        <div><dt className="sr-only">Established</dt><dd className="flex flex-col items-center text-xs text-muted"><Calendar className="mb-1 size-4 text-navy-800" />Since {supplier.yearEstablished || '—'}</dd></div>
        <div><dt className="sr-only">Response rate</dt><dd className="flex flex-col items-center text-xs text-muted"><MessageSquareReply className="mb-1 size-4 text-navy-800" />{supplier.responseRate ? `${supplier.responseRate}% reply` : '—'}</dd></div>
      </dl>
    </article>
  );
}

export function SupplierCardSkeleton() {
  return (
    <div className="card space-y-3 p-5">
      <div className="flex gap-4"><Skeleton className="size-14 rounded-xl" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></div></div>
      <Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-12 w-full" />
    </div>
  );
}
