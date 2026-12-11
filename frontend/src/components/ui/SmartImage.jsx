import { useState } from 'react';
import { cn } from '@/lib/formatters';

const FALLBACK = '/images/placeholders/product.svg';

/** Lazy image with a graceful fallback when the source fails. */
export function SmartImage({ src, alt, className, fallback = FALLBACK, eager, ...props }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={failed || !src ? fallback : src}
      alt={alt || ''}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={cn('block', className)}
      {...props}
    />
  );
}
