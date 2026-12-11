import { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { BrandFavicon } from '@/components/brand/Logo';
import { queryClient } from './queryClient';
import { refreshSession } from '@/lib/apiClient';

/** Restores the session from the HttpOnly refresh cookie on first load. */
function AuthBootstrap() {
  useEffect(() => {
    refreshSession().catch(() => {});
  }, []);
  return null;
}

export function Providers({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap />
      {children}
      <Toaster position="top-center" richColors closeButton />
      <BrandFavicon />
    </QueryClientProvider>
  );
}
