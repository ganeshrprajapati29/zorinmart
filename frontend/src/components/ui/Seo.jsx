import { useLocation } from 'react-router-dom';
import { SITE_NAME, SITE_URL } from '@/lib/constants';

/**
 * Per-page metadata. React 19 hoists <title>/<meta>/<link> into <head>.
 * Public catalogue pages are also prerendered for crawlers (see IMPLEMENTATION_PLAN.md → SEO).
 */
export function Seo({ title, description, image, noindex, jsonLd, type = 'website' }) {
  const { pathname } = useLocation();
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — Shop Global • Live Better`;
  const canonical = `${SITE_URL}${pathname}`;
  const desc = description || 'Shop mobiles, fashion, electronics, home & kitchen, beauty and more from verified sellers across India. Secure payments, order tracking and easy returns.';
  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      <link rel="canonical" href={canonical} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={(image || '/brand/zm-og-image.jpg').startsWith('http') ? image : `${SITE_URL}${image || '/brand/zm-og-image.jpg'}`} />
      <meta name="twitter:card" content="summary_large_image" />
      {noindex && <meta name="robots" content="noindex,nofollow" />}
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </>
  );
}
