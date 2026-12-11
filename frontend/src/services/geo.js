import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/apiClient';
import { INDIA_STATES } from '@/lib/constants';

/** All-India city list for one state (major cities first, then every district) — cached for the session. */
export function useCities(state) {
  const { data } = useQuery({
    queryKey: ['geo', 'cities', state],
    queryFn: () => get('/geo/cities', { state }),
    enabled: !!state,
    staleTime: Infinity,
    gcTime: 60 * 60_000,
  });
  return data?.cities || INDIA_STATES[state] || [];
}

/** { pincode, state, district, city, areas[] } or throws when the PIN is unknown. */
export const lookupPincode = (pin) => get(`/geo/pincode/${pin}`);
