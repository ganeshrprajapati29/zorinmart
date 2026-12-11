import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import { catalogKeys, catalogService } from '@/services/catalog';
import { iconFor } from '@/lib/icons';
import { cn } from '@/lib/formatters';

const EXTRA_LINKS = [
  { label: 'Top Deals', to: '/search' },
  { label: 'Brands', to: '/brands' },
  { label: 'Sellers', to: '/suppliers' },
  { label: 'Sell on ZorinMart', to: '/sell' },
];

function MegaMenu({ categories, onNavigate }) {
  const [active, setActive] = useState(0);
  const current = categories[active];
  return (
    <div className="absolute top-full left-0 z-40 mt-2 flex w-[760px] overflow-hidden rounded-xl border border-line bg-white shadow-[var(--shadow-lift)]">
      <ul className="w-64 shrink-0 border-r border-line bg-gray-50/70 py-2">
        {categories.map((c, i) => {
          const Icon = iconFor(c.icon);
          return (
            <li key={c.slug}>
              <Link
                to={`/category/${c.slug}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={onNavigate}
                className={cn('flex items-center gap-3 px-4 py-2.5 text-sm font-medium', i === active ? 'bg-white text-navy-800' : 'text-ink hover:text-navy-800')}
              >
                <Icon className="size-4 text-cta" aria-hidden />
                <span className="flex-1">{c.name}</span>
                <ChevronRight className="size-4 text-gray-300" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      {current && (
        <div className="flex flex-1 gap-5 p-5">
          <div className="flex-1">
            <p className="text-xs font-semibold tracking-wider text-muted uppercase">{current.name}</p>
            <ul className="mt-3 grid grid-cols-1 gap-1">
              {current.children.map((ch) => (
                <li key={ch.slug}>
                  <Link to={`/category/${current.slug}/${ch.slug}`} onClick={onNavigate} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm text-ink hover:bg-navy-50 hover:text-navy-800">
                    {ch.name}
                    <span className="text-xs text-muted">{ch.productCount}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link to={`/category/${current.slug}`} onClick={onNavigate} className="mt-3 inline-flex items-center gap-1 px-2 text-sm font-semibold text-cta hover:underline">
              View all {current.name} <ChevronRight className="size-4" />
            </Link>
          </div>
          {current.image && <img src={current.image} alt="" className="h-44 w-52 self-start rounded-lg border border-line object-cover" loading="lazy" />}
        </div>
      )}
    </div>
  );
}

export function CategoryNav() {
  const { data: all = [] } = useQuery({ queryKey: catalogKeys.categories, queryFn: catalogService.categories, staleTime: 60_000 });
  // "Show in top menu" (admin) controls the menu; hidden-from-menu categories stay reachable from /categories.
  const categories = all.filter((c) => c.showInNav !== false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const scroller = useRef(null);
  const wrap = useRef(null);


  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const update = () => setCanScroll({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [categories.length]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDoc = (e) => !wrap.current?.contains(e.target) && setMenuOpen(false);
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const scrollBy = (dir) => scroller.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  const linkCls = ({ isActive }) =>
    cn('shrink-0 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition', isActive ? 'bg-navy-50 text-navy-800' : 'text-ink hover:text-navy-800');

  return (
    <div className="sticky top-0 z-30 hidden border-b border-line bg-white/95 backdrop-blur lg:block">
      <div className="container-page flex h-[52px] items-center gap-3">
        <div ref={wrap} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            className="flex h-10 items-center gap-2 rounded-lg bg-navy-800 px-4 text-sm font-semibold text-white hover:bg-navy-700"
          >
            <LayoutGrid className="size-4" aria-hidden /> All Category
            <ChevronDown className={cn('size-4 transition', menuOpen && 'rotate-180')} aria-hidden />
          </button>
          {menuOpen && categories.length > 0 && <MegaMenu categories={categories} onNavigate={() => setMenuOpen(false)} />}
        </div>

        <div className="relative min-w-0 flex-1">
          {canScroll.left && (
            <button type="button" onClick={() => scrollBy(-1)} className="absolute top-1/2 left-0 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border border-line bg-white shadow-sm hover:border-navy-800" aria-label="Scroll categories left">
              <ChevronLeft className="size-4" />
            </button>
          )}
          <nav ref={scroller} aria-label="Categories" className="no-scrollbar flex items-center gap-1 overflow-x-auto scroll-smooth px-1">
            {categories.map((c) => (
              <NavLink key={c.slug} to={`/category/${c.slug}`} className={linkCls}>{c.name}</NavLink>
            ))}
            <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />
            {EXTRA_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={linkCls}>{l.label}</NavLink>
            ))}
          </nav>
          {canScroll.right && (
            <button type="button" onClick={() => scrollBy(1)} className="absolute top-1/2 right-0 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border border-line bg-white shadow-sm hover:border-navy-800" aria-label="Scroll categories right">
              <ChevronRight className="size-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
