import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/formatters';

const VARIANTS = {
  primary: 'bg-cta text-white hover:bg-cta-600 shadow-sm shadow-cta/20',
  navy: 'bg-navy-800 text-white hover:bg-navy-700',
  outline: 'border border-line bg-white text-ink hover:border-navy-800 hover:text-navy-800',
  ghost: 'text-navy-800 hover:bg-navy-50',
  white: 'bg-white text-navy-800 hover:bg-navy-50',
};
const SIZES = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
};

/** Renders a <Link> when `to` is set, an <a> for `href`, otherwise a <button>. */
export function Button({ variant = 'primary', size = 'md', to, href, loading, className, children, disabled, ...props }) {
  const classes = cn(
    'inline-flex items-center justify-center rounded-lg font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
  const content = (
    <>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </>
  );
  if (to) return <Link to={to} className={classes} {...props}>{content}</Link>;
  if (href) return <a href={href} className={classes} {...props}>{content}</a>;
  return (
    <button type="button" className={classes} disabled={disabled || loading} {...props}>
      {content}
    </button>
  );
}
