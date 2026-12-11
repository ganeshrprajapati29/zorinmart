import { create } from 'zustand';

/**
 * Access token lives in memory only; the refresh token is an HttpOnly cookie the
 * browser sends to /api/v1/auth. `status` is 'loading' until the boot refresh settles.
 */
export const useAuthStore = create((set) => ({
  user: null,
  accessToken: null,
  status: 'loading',
  setSession: ({ user, accessToken }) => set({ user, accessToken, status: 'ready' }),
  setUser: (user) => set({ user }),
  clear: () => set({ user: null, accessToken: null, status: 'ready' }),
}));

export const hasRole = (user, role) => !!user?.roles?.some((r) => r === role || r === 'superadmin');

/** Default landing area after sign-in. */
export function homeFor(user) {
  if (user?.roles?.includes('seller')) return '/seller';
  return '/buyer';
}
