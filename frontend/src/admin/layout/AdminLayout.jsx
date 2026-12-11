import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ShoppingCart, BadgeCheck, BookOpen, Boxes, Building2, FileCheck2, ImageUp, ListChecks, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, CreditCard, FileText, Flag, Gauge, Images, KeyRound,
  Landmark, LayoutDashboard, LayoutTemplate, LifeBuoy, LogOut, Megaphone, Menu, MessageSquareText, Package, PackageCheck, PanelsTopLeft, Receipt, ScrollText,
  Search, Settings, Shield, ShieldCheck, Smartphone, Store, Tags, Truck, UserCog, Users, Wallet, Workflow, X,
} from 'lucide-react';
import { PageLoader } from '@/components/ui/PageLoader';
import { BrandArtwork, LogoMark } from '@/components/brand/Logo';
import { adminAuthApi, adminCan, refreshAdminSession, useAdminStore } from '@/admin/adminApi';
import { AdminChangePasswordForm } from '@/admin/auth/AdminAuthPages';
import { cn } from '@/lib/formatters';

/** Sidebar map. `perm` hides items the role cannot use (the API enforces it regardless). */
const ADMIN_NAV = [
  { group: 'Overview', items: [{ to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' }, { to: '/admin/reports', label: 'Reports', icon: Gauge, perm: 'reports.view' }] },
  {
    group: 'People',
    items: [
      { to: '/admin/users', label: 'All users', icon: Users, perm: 'users.view' },
      { to: '/admin/buyers', label: 'Buyers', icon: Users, perm: 'users.view' },
      { to: '/admin/vendor-applications', label: 'Vendor applications', icon: FileCheck2, perm: 'sellers.view' },
      { to: '/admin/sellers', label: 'Sellers / OEMs', icon: Store, perm: 'sellers.view' },
      { to: '/admin/verifications', label: 'Verifications', icon: BadgeCheck, perm: 'sellers.verify' },
      { to: '/admin/dealers', label: 'Dealer applications', icon: Building2, perm: 'support.view' },
      { to: '/admin/logistics-partners', label: 'Logistics partners', icon: Truck, perm: 'support.view' },
      { to: '/admin/service-providers', label: 'Service providers', icon: Workflow, perm: 'support.view' },
      { to: '/admin/dealer-network', label: 'Dealer network', icon: Building2, perm: 'network.manage' },
    ],
  },
  {
    group: 'Catalog',
    items: [
      { to: '/admin/products/review', label: 'Product review', icon: PackageCheck, perm: 'catalog.moderate' },
      { to: '/admin/products', label: 'Products', icon: Package, perm: 'catalog.view' },
      { to: '/admin/categories', label: 'Categories', icon: Boxes, perm: 'catalog.view' },
      { to: '/admin/form-fields', label: 'Product form fields', icon: Workflow, perm: 'catalog.manage' },
      { to: '/admin/brands', label: 'Brands', icon: Tags, perm: 'catalog.view' },
    ],
  },
  {
    group: 'Leads & deals',
    items: [
      { to: '/admin/shop-orders', label: 'Shop orders (cart)', icon: ShoppingCart, perm: ['orders.manage', 'payments.manage'] },
      { to: '/admin/requirements', label: 'Requirements (RFQ)', icon: ClipboardList, perm: 'leads.view' },
      { to: '/admin/enquiries', label: 'Enquiries', icon: MessageSquareText, perm: 'leads.view' },
      { to: '/admin/leads', label: 'Leads & bulk import', icon: Flag, perm: 'leads.view' },
      { to: '/admin/facebook-leads', label: 'Facebook leads', icon: Megaphone, perm: ['leads.view', 'payments.manage'] },
      { to: '/admin/quotations', label: 'Quotations', icon: FileText, perm: 'quotations.manage' },
      { to: '/admin/orders', label: 'Order records', icon: Receipt, perm: 'orders.manage' },
      { to: '/admin/payments', label: 'Payment approvals', icon: CreditCard, perm: 'payments.manage' },
      { to: '/admin/refunds', label: 'Refund records', icon: CreditCard, perm: 'refunds.manage' },
      { to: '/admin/disputes', label: 'Disputes', icon: LifeBuoy, perm: 'disputes.manage' },
    ],
  },
  {
    group: 'Revenue',
    items: [
      { to: '/admin/plans', label: 'Plans', icon: Wallet, perm: 'plans.view' },
      { to: '/admin/subscriptions', label: 'Subscriptions', icon: Receipt, perm: 'subscriptions.manage' },
    ],
  },
  {
    group: 'Services',
    items: [
      { to: '/admin/trucks', label: 'Trucks & bookings', icon: Truck, perm: 'logistics.view' },
      { to: '/admin/transport-bookings', label: 'Transport requests', icon: Truck, perm: 'logistics.view' },
      { to: '/admin/loan-applications', label: 'EV loan referrals', icon: Landmark, perm: 'loans.view' },
      { to: '/admin/form-options', label: 'Form options', icon: ListChecks, perm: 'settings.manage' },
      { to: '/admin/services', label: 'Service requests', icon: Workflow, perm: 'support.view' },
      { to: '/admin/support', label: 'Support inbox', icon: LifeBuoy, perm: 'support.view' },
    ],
  },
  {
    group: 'Content & app',
    items: [
      { to: '/admin/branding', label: 'Logo & branding', icon: ImageUp, perm: 'cms.manage' },
      { to: '/admin/cms/homepage', label: 'Homepage', icon: LayoutTemplate, perm: 'cms.manage' },
      { to: '/admin/banners', label: 'Banners', icon: PanelsTopLeft, perm: 'banners.manage' },
      { to: '/admin/cms/pages', label: 'Pages & FAQs', icon: BookOpen, perm: 'cms.manage' },
      { to: '/admin/media', label: 'Media library', icon: Images, perm: 'media.manage' },
      { to: '/admin/mobile-control', label: 'Mobile app control', icon: Smartphone, perm: 'mobile.manage' },
      { to: '/admin/notifications', label: 'Push notifications', icon: Megaphone, perm: 'notifications.send' },
      { to: '/admin/campaigns', label: 'Campaigns', icon: Megaphone, perm: 'notifications.send' },
      { to: '/admin/ads', label: 'Ads & promotions', icon: PanelsTopLeft, perm: 'promotions.manage' },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/admin/staff', label: 'Staff', icon: UserCog, perm: 'staff.manage' },
      { to: '/admin/roles', label: 'Roles & permissions', icon: Shield, perm: 'roles.manage' },
      { to: '/admin/audit-logs', label: 'Audit logs', icon: ScrollText, perm: 'audit.view' },
      { to: '/admin/settings', label: 'Site settings', icon: Settings, perm: 'cms.manage' },
      { to: '/admin/system-health', label: 'System health', icon: Gauge, perm: 'system.view' },
      { to: '/admin/security', label: 'My security', icon: ShieldCheck },
    ],
  },
];

const ALL_ITEMS = ADMIN_NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));

/** Guards /admin/*: restores the session from the HttpOnly cookie or redirects to /admin/login. */
export function AdminGuard() {
  const { admin, status } = useAdminStore();
  const location = useLocation();
  useEffect(() => {
    if (status === 'loading') refreshAdminSession().catch(() => {});
  }, [status]);
  if (status === 'loading') return <PageLoader />;
  if (!admin) return <Navigate to={`/admin/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <AdminLayout />;
}

function useIdleLogout(minutes, onLogout) {
  const [warning, setWarning] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    const bump = () => {
      last.current = Date.now();
      setWarning(false);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      const idle = (Date.now() - last.current) / 60000;
      if (idle >= minutes) onLogout('idle');
      else if (idle >= minutes - 2) setWarning(true);
    }, 15000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(t);
    };
  }, [minutes, onLogout]);
  return warning;
}

function AdminLayout() {
  const { admin, idleMinutes } = useAdminStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorageGet('gek-admin-collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mustChange, setMustChange] = useState(admin?.mustChangePassword);

  const logout = useCallback(async (reason) => {
    await adminAuthApi.logout();
    useAdminStore.getState().clear();
    navigate(`/admin/login${reason === 'idle' ? '?next=/admin/dashboard' : ''}`, { replace: true });
  }, [navigate]);
  const idleWarning = useIdleLogout(idleMinutes || 30, logout);

  useEffect(() => {
    const onForce = () => setMustChange(true);
    window.addEventListener('admin:password-change-required', onForce);
    return () => window.removeEventListener('admin:password-change-required', onForce);
  }, []);

  const current = ALL_ITEMS.filter((i) => location.pathname.startsWith(i.to)).sort((a, b) => b.to.length - a.to.length)[0];

  const sidebar = (compact) => (
    <nav aria-label="Admin" className="flex h-full flex-col bg-[#061B45] text-white">
      <div className={cn('flex h-16 shrink-0 items-center gap-2.5 border-b border-white/10', compact ? 'justify-center px-2' : 'px-5')}>
        {compact ? (
          <LogoMark onDark className="size-9 shrink-0 rounded-lg" />
        ) : (
          <>
            <span className="flex min-w-0 flex-1 items-center rounded-lg bg-white px-2 py-1.5"><BrandArtwork size="compact" className="max-h-9" /></span>
            {adminCan(admin, 'cms.manage') && (
              <NavLink to="/admin/branding" title="Change logo" aria-label="Change logo" className="grid size-8 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"><ImageUp className="size-4" /></NavLink>
            )}
          </>
        )}
      </div>
      <div className="flex-1 overflow-y-auto py-3">
        {ADMIN_NAV.map((g) => {
          const items = g.items.filter((i) => !i.perm || adminCan(admin, ...[].concat(i.perm)));
          if (!items.length) return null;
          return (
            <div key={g.group} className="mb-2">
              {!compact && <p className="px-5 pt-2 pb-1 text-[10.5px] font-bold tracking-wider text-white/40 uppercase">{g.group}</p>}
              <ul className={cn('space-y-0.5', compact ? 'px-2' : 'px-3')}>
                {items.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/admin/products'}
                      title={compact ? label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) => cn('flex items-center gap-3 rounded-lg py-2 text-[13.5px] font-medium transition', compact ? 'justify-center px-2' : 'px-3', isActive ? 'bg-[#1D4ED8] text-white shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white')}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      {!compact && <span className="truncate">{label}</span>}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setCollapsed((c) => { localStorageSet('gek-admin-collapsed', c ? '0' : '1'); return !c; })}
        className="hidden h-11 items-center justify-center border-t border-white/10 text-white/60 hover:text-white lg:flex"
        aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {compact ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
      </button>
    </nav>
  );

  return (
    <div className={cn('min-h-dvh bg-[#F4F6FB] lg:grid', collapsed ? 'lg:grid-cols-[72px_1fr]' : 'lg:grid-cols-[260px_1fr]')}>
      <meta name="robots" content="noindex, nofollow" />
      <aside className="sticky top-0 hidden h-dvh lg:block">{sidebar(collapsed)}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72">{sidebar(false)}</aside>
          <button type="button" onClick={() => setMobileOpen(false)} className="absolute top-4 left-[300px] rounded-lg bg-white p-2" aria-label="Close menu"><X className="size-5" /></button>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-[#08245A] hover:bg-gray-100 lg:hidden" aria-label="Open admin menu"><Menu className="size-5" /></button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-2">
            <Link to="/" target="_blank" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 sm:block">View site</Link>
            <div className="relative">
              <button type="button" onClick={() => setMenuOpen((o) => !o)} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-gray-100" aria-haspopup="menu" aria-expanded={menuOpen}>
                <span className="grid size-9 place-items-center rounded-full bg-[#08245A] text-sm font-bold text-white">{admin?.name?.[0]?.toUpperCase()}</span>
                <span className="hidden text-left sm:block"><span className="block text-sm font-semibold text-gray-900">{admin?.name}</span><span className="block text-xs text-gray-500">{admin?.roleName}</span></span>
                <ChevronDown className="size-4 text-gray-500" />
              </button>
              {menuOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-xl" onMouseLeave={() => setMenuOpen(false)}>
                  <p className="truncate px-4 py-2 text-xs text-gray-500">{admin?.email}</p>
                  <Link role="menuitem" to="/admin/security" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-gray-50"><KeyRound className="size-4" /> Security & sessions</Link>
                  <button role="menuitem" type="button" onClick={() => logout('manual')} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"><LogOut className="size-4" /> Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        {idleWarning && (
          <div role="status" className="flex items-center justify-between gap-3 bg-amber-50 px-6 py-2 text-sm text-amber-900">
            You'll be signed out soon due to inactivity.
            <button type="button" className="font-semibold underline" onClick={() => refreshAdminSession().catch(() => {})}>Stay signed in</button>
          </div>
        )}
        <main id="main" className="p-4 sm:p-6 lg:p-8">
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-xs text-gray-500">
            <Link to="/admin/dashboard" className="hover:text-gray-800">Admin</Link>
            {current && <><ChevronRight className="size-3" /><span>{current.group}</span><ChevronRight className="size-3" /><span className="font-semibold text-gray-800">{current.label}</span></>}
          </nav>
          {mustChange ? (
            <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-6">
              <h1 className="text-xl font-extrabold text-[#08245A]">Set your own password</h1>
              <p className="mt-1 mb-5 text-sm text-gray-600">You signed in with a temporary password. Choose a new one to continue.</p>
              <AdminChangePasswordForm onDone={async () => { setMustChange(false); const me = await adminAuthApi.me(); useAdminStore.getState().setAdmin(me); }} />
            </div>
          ) : (
            <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
          )}
        </main>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const go = (e) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    // Phone/email → users; otherwise products.
    const dest = /@|^\d{6,}$/.test(term) ? '/admin/users' : '/admin/products';
    navigate(`${dest}?q=${encodeURIComponent(term)}&status=`);
  };
  return (
    <form onSubmit={go} className="relative hidden w-full max-w-md md:block" role="search">
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products, or users by phone/email" aria-label="Global search" className="h-10 w-full rounded-xl border border-gray-200 bg-gray-50 pr-3 pl-9 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white" />
    </form>
  );
}

function localStorageGet(k) {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
}
function localStorageSet(k, v) {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
}

