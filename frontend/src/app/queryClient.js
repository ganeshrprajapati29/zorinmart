import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Do not retry client errors (404/400/401); retry transient failures once.
      retry: (count, error) => (error?.status && error.status < 500 ? false : count < 1),
    },
  },
});
