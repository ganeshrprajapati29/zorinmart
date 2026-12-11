import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useBranding } from '@/hooks/useBranding';
import { cn } from '@/lib/formatters';

/** Points the browser-tab icon at the admin-uploaded favicon (render once near the app root). */
export function BrandFavicon() {
  const { favicon } = useBranding();
  useEffect(() => {
    if (!favicon) return;
    for (const link of document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')) link.setAttribute('href', favicon);
  }, [favicon]);
  return null;
}

/** The ZorinMart app-icon tile (globe + bag + "Z" + cart on brand blue), or the uploaded square icon. */
export function LogoMark({ className }) {
  const { icon } = useBranding();
  return <img src={icon || '/brand/zm-mark.png'} alt="" aria-hidden="true" className={cn('rounded-[22%] object-contain', className)} />;
}

/**
 * The full logo without a link, for any surface. `size` picks the slot:
 * header (top bar), compact (narrow sidebars), plate / large (hero or dark surfaces).
 * `dark` = placed on a blue/dark background (white "Zorin").
 */
export function BrandArtwork({ size = 'header', dark = false, className }) {
  const { logo } = useBranding();
  if (logo) {
    const cls = { header: 'h-9 w-auto max-w-[200px] sm:h-11 sm:max-w-[260px]', compact: 'h-auto max-h-12 w-full max-w-[208px]', plate: 'h-14 w-auto max-w-[240px]', large: 'h-20 w-auto max-w-[320px]' }[size];
    return <img src={logo} alt="ZorinMart" className={cn('object-contain object-left', cls, className)} />;
  }
  const tagline = dark ? '/brand/zm-wordmark-tagline-dark.png' : '/brand/zm-wordmark-tagline.png';
  const word = dark ? '/brand/zm-wordmark-dark.png' : '/brand/zm-wordmark.png';
  if (size === 'plate' || size === 'large') {
    return <img src={dark ? '/brand/zm-lockup-dark.png' : '/brand/zm-lockup.png'} alt="ZorinMart — Shop Global • Live Better" className={cn(size === 'large' ? 'h-20' : 'h-14', 'w-auto', className)} />;
  }
  if (size === 'compact') {
    return (
      <span className={cn('flex min-w-0 items-center gap-2', className)}>
        <LogoMark className="size-9 shrink-0" />
        <img src={tagline} alt="ZorinMart — Shop Global • Live Better" className="h-auto w-[150px] max-w-full min-w-0" />
      </span>
    );
  }
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <LogoMark className="size-8 sm:size-10" />
      <img src={word} alt="ZorinMart" className="h-[18px] w-auto min-[400px]:h-[20px] sm:hidden" />
      <img src={tagline} alt="ZorinMart — Shop Global • Live Better" className="hidden h-[34px] w-auto sm:block lg:h-[38px]" />
    </span>
  );
}

/** Logo linking to the home page. `inverted` = dark background, `compact` = narrow container. */
export function Logo({ inverted, compact, className }) {
  return (
    <Link to="/" className={cn('flex min-w-0 shrink-0 items-center', className)} aria-label="ZorinMart home">
      {inverted ? <BrandArtwork size="plate" dark /> : <BrandArtwork size={compact ? 'compact' : 'header'} />}
    </Link>
  );
}
