import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ClipboardList, LogIn, Store, UserPlus, X } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { useUiStore } from '@/store/uiStore';
import { catalogKeys, catalogService } from '@/services/catalog';
import { iconFor } from '@/lib/icons';
import { cn } from '@/lib/formatters';

const LINKS = [
  ['All Categories', '/categories'], ['Brands', '/brands'], ['Sellers', '/suppliers'], ['My Orders', '/orders'],
  ['Sell on ZorinMart', '/sell'], ['Seller Plans', '/packages'], ['Advertise', '/advertise'],
  ['About', '/about'], ['Contact', '/contact'], ['FAQ', '/faq'],
];

export function MobileDrawer() {
  const { drawerOpen, closeDrawer } = useUiStore();
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(null);
  const { data: all = [] } = useQuery({ queryKey: catalogKeys.categories, queryFn: catalogService.categories, staleTime: 60_000 });
  const categories = all.filter((c) => c.showInNav !== false);

  useEffect(() => { closeDrawer(); }, [pathname, closeDrawer]);
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && closeDrawer();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawerOpen, closeDrawer]);

  return (
    <div className={cn('fixed inset-0 z-50 lg:hidden', drawerOpen ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!drawerOpen}>
      <div className={cn('absolute inset-0 bg-navy-950/50 transition-opacity', drawerOpen ? 'opacity-100' : 'opacity-0')} onClick={closeDrawer} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Main menu"
        inert={!drawerOpen}
        className={cn('absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300', drawerOpen ? 'translate-x-0' : '-translate-x-full')}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <Logo compact />
          <button type="button" onClick={closeDrawer} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close menu"><X className="size-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <div className="grid grid-cols-2 gap-2 px-1">
            <Link to="/login" className="flex items-center justify-center gap-2 rounded-lg border border-line py-2.5 text-sm font-semibold"><LogIn className="size-4" /> Sign in</Link>
            <Link to="/register" className="flex items-center justify-center gap-2 rounded-lg border border-line py-2.5 text-sm font-semibold"><UserPlus className="size-4" /> Register</Link>
            <Link to="/post-requirement" className="flex items-center justify-center gap-2 rounded-lg bg-navy-800 py-2.5 text-sm font-semibold text-white"><ClipboardList className="size-4" /> Post RFQ</Link>
            <Link to="/become-a-vendor" className="flex items-center justify-center gap-2 rounded-lg bg-cta py-2.5 text-sm font-semibold text-white"><Store className="size-4" /> Become a Vendor</Link>
          </div>

          <p className="mt-6 mb-2 px-2 text-xs font-semibold tracking-wider text-muted uppercase">Categories</p>
          <ul>
            {categories.map((c) => {
              const Icon = iconFor(c.icon);
              const isOpen = expanded === c.slug;
              return (
                <li key={c.slug}>
                  <div className="flex items-center">
                    <Link to={`/category/${c.slug}`} className="flex flex-1 items-center gap-3 rounded-lg px-2 py-2.5 text-sm font-medium hover:bg-navy-50">
                      <Icon className="size-4 text-cta" aria-hidden /> {c.name}
                    </Link>
                    <button type="button" onClick={() => setExpanded(isOpen ? null : c.slug)} className="rounded-lg p-2.5 hover:bg-gray-100" aria-expanded={isOpen} aria-label={`Show ${c.name} subcategories`}>
                      <ChevronDown className={cn('size-4 transition', isOpen && 'rotate-180')} />
                    </button>
                  </div>
                  {isOpen && (
                    <ul className="mb-2 ml-9 border-l border-line pl-3">
                      {c.children.map((ch) => (
                        <li key={ch.slug}><Link to={`/category/${c.slug}/${ch.slug}`} className="block py-1.5 text-sm text-muted hover:text-navy-800">{ch.name}</Link></li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="mt-6 mb-2 px-2 text-xs font-semibold tracking-wider text-muted uppercase">Explore</p>
          <ul>
            {LINKS.map(([label, to]) => (
              <li key={to}><Link to={to} className="block rounded-lg px-2 py-2.5 text-sm font-medium hover:bg-navy-50">{label}</Link></li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
