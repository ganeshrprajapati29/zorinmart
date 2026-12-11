import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/formatters';

export function Breadcrumbs({ items, className }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('text-sm text-muted', className)}>
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <Link to="/" className="flex items-center hover:text-navy-800" aria-label="Home"><Home className="size-4" /></Link>
        </li>
        {items.filter((i) => i.href !== '/').map((item, i, arr) => (
          <li key={item.href || item.name} className="flex items-center gap-1.5">
            <ChevronRight className="size-3.5 text-gray-300" aria-hidden />
            {i === arr.length - 1 ? (
              <span aria-current="page" className="font-medium text-ink">{item.name}</span>
            ) : (
              <Link to={item.href} className="hover:text-navy-800">{item.name}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Numbered pagination with ellipses; calls onChange(page). */
export function Pagination({ page, totalPages, onChange, className }) {
  if (!totalPages || totalPages <= 1) return null;
  const pages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  const btn = 'grid h-10 min-w-10 place-items-center rounded-lg border px-3 text-sm font-medium transition';
  return (
    <nav aria-label="Pagination" className={cn('flex items-center justify-center gap-1.5', className)}>
      <button type="button" className={cn(btn, 'border-line bg-white hover:border-navy-800 disabled:opacity-40')} onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
        <ChevronLeft className="size-4" />
      </button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`e${i}`} className="px-1 text-muted">…</span>
        ) : (
          <button
            type="button"
            key={p}
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(btn, p === page ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white hover:border-navy-800')}
          >
            {p}
          </button>
        ),
      )}
      <button type="button" className={cn(btn, 'border-line bg-white hover:border-navy-800 disabled:opacity-40')} onClick={() => onChange(page + 1)} disabled={page >= totalPages} aria-label="Next page">
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}
