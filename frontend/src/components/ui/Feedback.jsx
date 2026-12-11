import { AlertTriangle, PackageSearch } from 'lucide-react';
import { cn } from '@/lib/formatters';
import { Button } from './Button';

export function Skeleton({ className }) {
  return <div className={cn('relative overflow-hidden rounded-md bg-gray-100 before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.4s_infinite] before:bg-gradient-to-r before:from-transparent before:via-white/70 before:to-transparent', className)} aria-hidden />;
}

export function EmptyState({ icon: Icon = PackageSearch, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-gray-50/60 px-6 py-14 text-center', className)}>
      <div className="mb-4 grid size-14 place-items-center rounded-full bg-white shadow-sm"><Icon className="size-7 text-navy-800" aria-hidden /></div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center rounded-xl border border-red-100 bg-red-50/60 px-6 py-10 text-center', className)}>
      <AlertTriangle className="mb-3 size-8 text-red-500" aria-hidden />
      <p className="font-semibold text-ink">We couldn't load this section</p>
      <p className="mt-1 text-sm text-muted">{error?.message || 'Please try again.'}</p>
      {onRetry && <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

