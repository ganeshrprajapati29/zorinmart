import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ShoppingBag, BadgeCheck, Bell, ClipboardList, Home, Inbox, Landmark, LayoutDashboard, LayoutTemplate, LogOut, Megaphone, Mail, Menu, MessageSquareText, Package, Send, Settings, Store, Truck, User, Users, X } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/apiClient';
import { PageLoader } from '@/components/ui/PageLoader';
import { authService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/formatters';

const NAV = {
  buyer: [
    { to: '/buyer', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/orders', label: 'My Orders', icon: ShoppingBag },
    { to: '/buyer/requirements', label: 'My Requirements', icon: ClipboardList },
    { to: '/buyer/leads', label: 'My Leads & Plan', icon: Users },
    { to: '/payments', label: 'My Payments', icon: Landmark },
    { to: '/buyer/enquiries', label: 'My Enquiries', icon: MessageSquareText },
    { to: '/buyer/truck-bookings', label: 'Truck Bookings', icon: Truck },
    { to: '/buyer/services', label: 'Parcel & Loans', icon: Landmark },
    { to: '/buyer/notifications', label: 'Notifications', icon: Bell },
    { to: '/buyer/settings', label: 'Account', icon: Settings },
  ],
  seller: [
    { to: '/seller', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/seller/products', label: 'Products', icon: Package },
    { to: '/seller/orders', label: 'Orders', icon: ShoppingBag },
    { to: '/seller/enquiries', label: 'Enquiry Inbox', icon: Inbox },
    { to: '/seller/leads', label: 'My Leads & Plan', icon: Users },
    { to: '/seller/facebook-leads', label: 'Buy Facebook Leads', icon: Megaphone },
    { to: '/seller/storefront', label: 'My Storefront', icon: LayoutTemplate },
    { to: '/seller/trucks', label: 'My Trucks (logistics)', icon: Truck, transporter: true },
    { to: '/seller/truck-bookings', label: 'Truck Bookings', icon: ClipboardList, transporter: true },
    { to: '/trucks', label: 'Book a Truck', icon: Truck },
    { to: '/seller/parcel', label: 'Parcel Pickup', icon: Package },
    { to: '/seller/loans', label: 'Loan Apply', icon: Landmark },
    { to: '/payments', label: 'My Payments', icon: Landmark },
    { to: '/seller/company', label: 'Company Profile', icon: Store },
    { to: '/seller/notifications', label: 'Notifications', icon: Bell },
    { to: '/seller/settings', label: 'Account', icon: Settings },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/products', label: 'Products', icon: Package },
    { to: '/admin/sellers', label: 'Sellers', icon: BadgeCheck },
    { to: '/admin/requirements', label: 'Requirements', icon: ClipboardList },
    { to: '/admin/enquiries', label: 'Enquiries', icon: MessageSquareText },
    { to: '/admin/loans', label: 'EV Loans', icon: Landmark },
    { to: '/admin/logistics', label: 'Logistics', icon: Truck },
    { to: '/admin/contacts', label: 'Contact requests', icon: Mail },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/notify', label: 'Push notification', icon: Send },
  ],
};

export function DashboardLayout({ area }) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // Truck listing is for transporters (logistics vendors) only — OEMs book trucks instead (client, Nov 2026).
  const caps = useQuery({ queryKey: ['seller', 'capabilities'], queryFn: () => get('/seller/capabilities'), enabled: area === 'seller', staleTime: 5 * 60_000 });
  const items = NAV[area].filter((i) => !i.transporter || caps.data?.transporter);
  const otherArea = area === 'admin' ? null : area === 'seller' ? { to: '/buyer', label: 'Buyer dashboard' } : user?.roles?.includes('seller') ? { to: '/seller', label: 'Seller dashboard' } : null;

  const logout = async () => {
    await authService.logout();
    navigate('/', { replace: true });
  };

  const sidebar = (
    <nav aria-label="Dashboard" className="flex h-full flex-col">
      <div className="px-5 py-5"><Logo compact /></div>
      <p className="px-5 pb-2 text-[11px] font-bold tracking-wider text-muted uppercase">{area === 'admin' ? 'Admin panel' : area === 'seller' ? 'Seller centre' : 'Buyer centre'}</p>
      <ul className="space-y-1 px-3">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink to={to} end={end} onClick={() => setOpen(false)} className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition', isActive ? 'bg-navy-800 text-white' : 'text-ink hover:bg-navy-50 hover:text-navy-800')}>
              <Icon className="size-[18px]" aria-hidden /> {label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="mt-auto space-y-1 border-t border-line p-3">
        {otherArea && <Link to={otherArea.to} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink hover:bg-gray-50"><User className="size-[18px]" /> {otherArea.label}</Link>}
        <Link to="/" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink hover:bg-gray-50"><Home className="size-[18px]" /> Marketplace</Link>
        <button type="button" onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-red-600 hover:bg-red-50"><LogOut className="size-[18px]" /> Sign out</button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh bg-gray-50/80 lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-white lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Dashboard menu">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl">
            <button type="button" onClick={() => setOpen(false)} className="absolute top-4 right-3 rounded-lg p-2 hover:bg-gray-100" aria-label="Close menu"><X className="size-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-navy-800 hover:bg-navy-50 lg:hidden" aria-label="Open dashboard menu"><Menu className="size-5" /></button>
          <Link to="/post-requirement" className="hidden items-center gap-2 text-sm font-semibold text-navy-800 hover:underline sm:flex"><ClipboardList className="size-4" /> Post requirement</Link>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-ink">{user?.name}</p>
              <p className="text-xs text-muted">{user?.email}</p>
            </div>
            <span className="grid size-9 place-items-center rounded-full bg-navy-800 text-sm font-bold text-white" aria-hidden>{user?.name?.[0]?.toUpperCase()}</span>
          </div>
        </header>
        <main id="main" className="p-4 sm:p-6 lg:p-8">
          <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, tone = 'navy', hint }) {
  const tones = { navy: 'bg-navy-50 text-navy-800', orange: 'bg-cta-50 text-cta', green: 'bg-green-50 text-green-700', blue: 'bg-blue-50 text-brand-blue' };
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className={cn('grid size-10 place-items-center rounded-xl', tones[tone])}><Icon className="size-5" aria-hidden /></span>
      </div>
      <p className="mt-3 text-3xl font-extrabold text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
