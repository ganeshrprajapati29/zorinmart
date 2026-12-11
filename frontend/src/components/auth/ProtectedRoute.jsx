import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';
import { hasRole, useAuthStore } from '@/store/authStore';

/** Guards a route subtree. UI-only convenience — the API enforces every permission server-side. */
export function ProtectedRoute({ role }) {
  const { user, status } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (role && !hasRole(user, role)) return <Navigate to="/unauthorized" replace />;
  return <Outlet />;
}
