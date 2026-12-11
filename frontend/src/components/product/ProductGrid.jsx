import { cn } from '@/lib/formatters';
import { ProductCard, ProductCardSkeleton, RequirementCtaCard } from './ProductCard';

const COLS = {
  5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  4: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  3: 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-3',
};

export function ProductGrid({ products = [], loading, skeletonCount = 10, columns = 5, withCta, className }) {
  return (
    <div className={cn('grid gap-3 sm:gap-4', COLS[columns], className)}>
      {withCta && <RequirementCtaCard />}
      {loading
        ? Array.from({ length: skeletonCount }, (_, i) => <ProductCardSkeleton key={i} />)
        : products.map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}
