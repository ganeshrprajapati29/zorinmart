import { useQuery } from '@tanstack/react-query';
import { catalogKeys, catalogService } from '@/services/catalog';

/**
 * Brand assets set in Admin → Logo & branding (served with the public site settings).
 * Empty values fall back to the built-in ZorinMart artwork, so the site never shows a broken logo.
 */
export function useBranding() {
  const { data } = useQuery({ queryKey: catalogKeys.site, queryFn: catalogService.site, staleTime: 60_000 });
  const b = data?.branding || {};
  // Cache-bust with the save time so a new upload shows up immediately.
  const v = b.updatedAt ? `?v=${encodeURIComponent(b.updatedAt)}` : '';
  return {
    logo: b.logo ? `${b.logo}${v}` : '',
    icon: b.icon ? `${b.icon}${v}` : '',
    favicon: b.favicon ? `${b.favicon}${v}` : '',
  };
}
