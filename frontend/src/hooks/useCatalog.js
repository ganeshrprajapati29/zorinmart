import { useQuery } from '@tanstack/react-query';
import { catalogKeys, catalogService } from '@/services/catalog';

export const useRegions = () => useQuery({ queryKey: catalogKeys.regions, queryFn: catalogService.regions, staleTime: 10 * 60_000 });
export const useCategories = () => useQuery({ queryKey: catalogKeys.categories, queryFn: catalogService.categories, staleTime: 5 * 60_000 });
