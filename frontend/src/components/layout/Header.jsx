import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, ClipboardList, LayoutDashboard, LogIn, LogOut, Menu, Search, ShoppingBag, ShoppingCart, Store, User, UserPlus } from 'lucide-react';
import { useCart } from '@/services/shop';
import { useAuthStore } from '@/store/authStore';
import { authService } from '@/services/auth';
import { Logo } from '@/components/brand/Logo';
import { useUiStore } from '@/store/uiStore';
import { cn } from '@/lib/formatters';

function SearchBar({ className, idPrefix }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [scope, setScope] = useState(pathname.startsWith('/suppliers') ? 'suppliers' : 'products');
  const [q, setQ] = useState(params.get('q') || '');

  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    if (scope === 'suppliers') navigate(term ? `/suppliers?q=${encodeURIComponent(term)}` : '/suppliers');
    else navigate(term ? `/search?q=${encodeURIComponent(term)}` : '/search');
  };

  return (
    <form role="search" onSubmit={submit} className={cn('flex h-11 w-full items-stretch overflow-hidden rounded-lg border-2 border-navy-800 bg-white', className)}>
      <label htmlFor={`${idPrefix}-scope`} className="sr-only">Search in</label>
      <select
        id={`${idPrefix}-scope`}
        value={scope}
        onChange={(e) => setScope(e.target.value)}
        className="hidden border-r border-line bg-gray-50 pr-2 pl-3 text-sm font-medium text-ink focus:outline-none sm:block"
      >
        <option value="products">Products</option>
        <option value="suppliers">Suppliers</option>
      </select>
      <label htmlFor={`${idPrefix}-q`} className="sr-only">Search</label>
      <input
        id={`${idPrefix}-q`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={scope === 'suppliers' ? 'Search sellers and brands…' : 'Search products, brands and more…'}
        className="min-w-0 flex-1 px-3 text-sm placeholder:text-gray-400 focus:outline-none"
        autoComplete="off"
      />
      <button type="submit" className="flex items-center gap-2 bg-navy-800 px-4 text-sm font-semibold text-white transition hover:bg-navy-700 sm:px-6">
        <Search className="size-4" aria-hidden />
        <span className="hidden sm:inline">Search</span>
        <span className="sr-only sm:hidden">Search</span>
      </button>
    </form>
  );
}

function LoginMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const item = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink hover:bg-navy-50 hover:text-navy-800';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-ink hover:bg-gray-50"
      >
        {user ? (
          <span className="grid size-8 place-items-center rounded-full bg-navy-800 text-xs font-bold text-white" aria-hidden>{user.name[0]?.toUpperCase()}</span>
        ) : (
          <span className="grid size-8 place-items-center rounded-full bg-navy-50 text-navy-800"><User className="size-4" aria-hidden /></span>
        )}
        <span className="hidden max-w-28 truncate xl:inline">{user ? user.name.split(' ')[0] : 'Login'}</span>
        <ChevronDown className={cn('size-4 text-muted transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div role="menu" onClick={() => setOpen(false)} className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-line bg-white p-2 shadow-[var(--shadow-lift)]">
          {user ? (
            <>
              <div className="px-3 pt-2 pb-3">
                <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                <p className="truncate text-xs text-muted">{user.email}</p>
              </div>
              <Link role="menuitem" to="/orders" className={item}><ShoppingBag className="size-4" /> My orders</Link>
              <Link role="menuitem" to="/buyer" className={item}><LayoutDashboard className="size-4" /> Buyer dashboard</Link>
              {user.roles.includes('seller') && <Link role="menuitem" to="/seller" className={item}><Store className="size-4" /> Seller centre</Link>}
              <Link role="menuitem" to="/post-requirement" className={item}><ClipboardList className="size-4" /> Post a requirement</Link>
              <div className="my-1 border-t border-line" />
              <button type="button" role="menuitem" className={cn(item, 'w-full text-red-600 hover:bg-red-50 hover:text-red-700')} onClick={async () => { await authService.logout(); navigate('/'); }}>
                <LogOut className="size-4" /> Sign out
              </button>
            </>
          ) : (
            <>
              <div className="px-3 pt-2 pb-3">
                <p className="text-sm font-semibold text-ink">Welcome to ZorinMart</p>
                <p className="text-xs text-muted">Sign in to manage enquiries & quotes</p>
              </div>
              <Link role="menuitem" to="/login" className={item}><LogIn className="size-4" /> Sign in</Link>
              <Link role="menuitem" to="/register" className={item}><UserPlus className="size-4" /> Create buyer account</Link>
              <Link role="menuitem" to="/become-a-vendor" className={item}><Store className="size-4" /> Become a vendor</Link>
              <div className="my-1 border-t border-line" />
              <Link role="menuitem" to="/post-requirement" className={item}><ClipboardList className="size-4" /> Post a requirement</Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CartLink() {
  const { data } = useCart();
  const n = data?.count || 0;
  return (
    <Link to="/cart" aria-label={`Cart, ${n} items`} className="relative flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-ink hover:bg-gray-50">
      <ShoppingCart className="size-5" aria-hidden />
      <span className="hidden xl:inline">Cart</span>
      {n > 0 && <span className="absolute top-1 left-6 grid min-w-5 place-items-center rounded-full bg-cta px-1 text-[11px] font-bold text-white">{n > 99 ? '99+' : n}</span>}
    </Link>
  );
}

export function Header() {
  const openDrawer = useUiStore((s) => s.openDrawer);
  return (
    <header className="border-b border-line bg-white">
      <div className="container-page flex h-[72px] items-center gap-3 lg:gap-6">
        <button type="button" onClick={openDrawer} className="-ml-1 rounded-lg p-2 text-navy-800 hover:bg-navy-50 lg:hidden" aria-label="Open menu">
          <Menu className="size-6" />
        </button>
        <Logo />
        <SearchBar className="mx-auto hidden max-w-[620px] flex-1 md:flex" idPrefix="hdr" />
        <nav className="ml-auto flex items-center gap-1 md:ml-0 lg:gap-2" aria-label="Account">
          <Link to="/post-requirement" className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap text-navy-800 hover:bg-navy-50 xl:flex">
            <ClipboardList className="size-[18px]" aria-hidden /> Post Requirement
          </Link>
          <LoginMenu />
          <CartLink />
          <Link
            to="/become-a-vendor"
            className="hidden h-11 items-center gap-2 rounded-lg bg-cta px-4 text-sm font-bold whitespace-nowrap text-white shadow-sm shadow-cta/30 transition hover:bg-cta-600 sm:flex"
          >
            <Store className="size-[18px]" aria-hidden /> Become a Vendor
          </Link>
        </nav>
      </div>
      <div className="container-page pb-3 md:hidden">
        <SearchBar idPrefix="mob" />
      </div>
    </header>
  );
}
