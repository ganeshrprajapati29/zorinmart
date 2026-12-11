import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { Banner } from '../../models/Banner.js';
import { CmsPage, Faq, Plan, Region, Setting } from '../../models/Content.js';
import { Product } from '../../models/Product.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Brand } from '../../models/Brand.js';
import { env } from '../../config/env.js';
import { getMobileConfig } from '../../services/mobileConfig.js';
import { getFormOptions } from '../../services/formOptions.js';
import { brandingCache } from '../../services/branding.js';
import { getCategoryTree, listRegions } from '../catalog/catalog.service.js';

export const contentRouter = Router();

async function getSetting(key, fallback = {}) {
  const doc = await Setting.findOne({ key }).lean();
  return doc?.value ?? fallback;
}

function activeBannerFilter() {
  const now = new Date();
  return {
    isActive: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gte: now } }] },
    ],
  };
}

const HERO_SLOTS = ['hero-center', 'hero-left-top', 'hero-left-bottom', 'hero-right-top', 'hero-right-bottom'];
/** Banners keyed by placement; first active banner (by sortOrder) wins each slot. */
async function getHeroBanners() {
  const banners = await Banner.find(activeBannerFilter()).sort({ sortOrder: 1, createdAt: -1 }).lean();
  const slots = {};
  const extra = [];
  for (const b of banners) {
    if (!slots[b.placement]) slots[b.placement] = { ...b, id: b._id };
    else extra.push(b);
  }
  // Two banners saved in the same slot used to hide one of them and leave another slot empty
  // (Nov 2026). Extra banners now fill the empty hero slots, the big centre banner first.
  for (const p of HERO_SLOTS) if (!slots[p] && extra.length) { const b = extra.shift(); slots[p] = { ...b, placement: p, id: b._id }; }
  return slots;
}

/** Everything the homepage needs in one round trip; all of it is admin-managed data. */
/**
 * Homepage: one section per top-level category flagged "Homepage showcase" (admin → Categories, in
 * category order). Each sub-category is a card with its image (or its newest product photo, or the
 * parent image) and up to five product names. A category without sub-categories becomes one card.
 */
async function buildCategorySections(tree) {
  // No category flagged yet (fresh install) → every category gets its section.
  const flagged = tree.filter((c) => c.showcase);
  const tops = flagged.length ? flagged : tree;
  if (!tops.length) return [];
  const ids = tops.flatMap((c) => (c.children.length ? c.children.map((ch) => ch._id) : [c._id]));
  const rows = await Product.aggregate([
    { $match: { status: 'published', $or: [{ subcategoryId: { $in: ids } }, { categoryId: { $in: ids } }] } },
    { $sort: { isFeatured: -1, createdAt: -1 } },
    { $project: { title: 1, slug: 1, image: { $first: '$images.url' }, key: { $cond: [{ $in: ['$subcategoryId', ids] }, '$subcategoryId', '$categoryId'] } } },
    { $group: { _id: '$key', items: { $push: { title: '$title', slug: '$slug', image: '$image' } } } },
    { $project: { items: { $slice: ['$items', 5] } } },
  ]);
  const byKey = new Map(rows.map((r) => [String(r._id), r.items]));
  const card = (node, href, fallbackImage) => {
    const items = byKey.get(String(node._id)) || [];
    return {
      id: node._id, name: node.name, slug: node.slug, href, productCount: node.productCount || 0,
      image: node.image || items.find((p) => p.image)?.image || fallbackImage || null,
      items: items.map(({ title, slug }) => ({ title, slug })),
    };
  };
  return tops.map((c) => ({
    id: c._id, name: c.name, slug: c.slug, description: c.description || '', href: `/category/${c.slug}`,
    cards: c.children.length ? c.children.map((ch) => card(ch, `/category/${c.slug}/${ch.slug}`, c.image)) : [card(c, `/category/${c.slug}`, c.image)],
  }));
}

contentRouter.get(
  '/home',
  asyncHandler(async (_req, res) => {
    const [home, banners, tree, regions] = await Promise.all([
      getSetting('home'),
      getHeroBanners(),
      getCategoryTree(),
      listRegions(),
    ]);
    const bySlug = new Map(tree.map((c) => [c.slug, c]));
    const toCard = (c) => ({
      id: c._id,
      name: c.name,
      slug: c.slug,
      image: c.image,
      productCount: c.productCount,
      children: c.children.map((ch) => ({ id: ch._id, name: ch.name, slug: ch.slug, productCount: ch.productCount })),
    });
    // Sections are configured in the "home" setting; fall back to categories flagged for showcase.
    const configured = home.showcaseSections?.length ? home.showcaseSections : [];
    // Categories flagged "Homepage showcase" in admin that no configured section lists yet
    // (e.g. a category added after the home layout was set) still appear, in their own section.
    const listed = new Set(configured.flatMap((s) => s.categorySlugs));
    const extra = tree.filter((c) => c.showcase && !listed.has(c.slug)).map((c) => c.slug);
    const sections = [...configured, ...(extra.length ? [{ title: configured.length ? 'More EV Categories' : 'Explore EV Categories', categorySlugs: extra }] : [])];
    const showcase = sections
      .map((s) => ({ title: s.title, subtitle: s.subtitle, categories: s.categorySlugs.map((slug) => bySlug.get(slug)).filter(Boolean).map(toCard) }))
      .filter((s) => s.categories.length);
    ok(res, { home, banners, categories: tree, showcase, categorySections: await buildCategorySections(tree), regions });
  }),
);

/** Public mobile app config (version rules, maintenance, announcement, feature flags). */
contentRouter.get(
  '/mobile/config',
  asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=60');
    ok(res, await getMobileConfig());
  }),
);

contentRouter.get(
  '/banners',
  asyncHandler(async (_req, res) => ok(res, await getHeroBanners())),
);

contentRouter.get(
  '/settings/site',
  asyncHandler(async (_req, res) => {
    const b = brandingCache();
    ok(res, { ...(await getSetting('site')), branding: { logo: b.logo, icon: b.icon, favicon: b.favicon, updatedAt: b.updatedAt } });
  }),
);

contentRouter.get(
  '/cms/:slug',
  validate(z.object({ slug: z.string().regex(/^[a-z0-9-]{1,80}$/) }), 'params'),
  asyncHandler(async (req, res) => {
    const page = await CmsPage.findOne({ slug: req.params.slug, isPublished: true }).lean();
    if (!page) throw ApiError.notFound('Page not found');
    ok(res, page);
  }),
);

contentRouter.get(
  '/faqs',
  asyncHandler(async (_req, res) => ok(res, await Faq.find({ isActive: true }).sort({ group: 1, sortOrder: 1 }).lean())),
);

contentRouter.get(
  '/plans',
  asyncHandler(async (req, res) => {
    const audience = ['buyer', 'seller', 'logistics', 'provider'].includes(req.query.audience) ? req.query.audience : 'seller';
    const plans = await Plan.find({ isActive: true, audience: { $in: [audience, 'all'] } }).sort({ sortOrder: 1 }).lean();
    ok(res, plans.map((plan) => ({ ...plan, leadAllowance: (plan.leadQuota?.quantity || 0) + (plan.freeLeads || 0),
      // Numeric lead allowances come from structured fields, never stale marketing copy.
      displayFeatures: plan.features.filter((feature) => !( /\d/.test(feature) && /\bleads?\b/i.test(feature) )),
    })));
  }),
);

/** Dropdown options for the loan and truck booking forms (admin-editable). */
contentRouter.get(
  '/form-options',
  asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=60');
    ok(res, await getFormOptions());
  }),
);

/** Attribution for openly licensed product photos (required by CC BY / CC BY-SA). */
contentRouter.get(
  '/photo-credits',
  asyncHandler(async (_req, res) => {
    const items = await Product.aggregate([
      { $match: { status: 'published', 'images.credit': { $exists: true, $ne: '' } } },
      { $unwind: '$images' },
      { $match: { 'images.credit': { $exists: true, $ne: '' } } },
      { $group: { _id: '$images.url', credit: { $first: '$images.credit' }, creditUrl: { $first: '$images.creditUrl' }, alt: { $first: '$images.alt' } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, url: '$_id', credit: 1, creditUrl: 1, alt: 1 } },
    ]);
    const regions = await Region.find({ isActive: true, imageCredit: { $exists: true, $ne: '' } }).select('name image imageCredit imageCreditUrl').sort({ name: 1 }).lean();
    res.set('Cache-Control', 'public, max-age=600');
    ok(res, [...items, ...regions.map((r) => ({ url: r.image, credit: r.imageCredit, creditUrl: r.imageCreditUrl, alt: `${r.name} (state photo)` }))]);
  }),
);

/** XML sitemap of public, indexable URLs. Served at /sitemap.xml by the reverse proxy. */
contentRouter.get(
  '/sitemap.xml',
  asyncHandler(async (_req, res) => {
    const base = env.PUBLIC_SITE_URL.replace(/\/$/, '');
    const [tree, products, sellers, brands, regions] = await Promise.all([
      getCategoryTree({ withCounts: false }),
      Product.find({ status: 'published' }).select('slug updatedAt').lean(),
      SellerProfile.find({ status: 'active' }).select('slug updatedAt').lean(),
      Brand.find({ status: 'active' }).select('slug updatedAt').lean(),
      Region.find({ isActive: true }).select('slug').lean(),
    ]);
    const urls = ['/', '/categories', '/suppliers', '/brands', '/sell', '/packages', '/post-requirement', '/about', '/faq', '/contact'].map((p) => ({ loc: p }));
    for (const c of tree) {
      urls.push({ loc: `/category/${c.slug}` });
      for (const ch of c.children) urls.push({ loc: `/category/${c.slug}/${ch.slug}` });
    }
    products.forEach((p) => urls.push({ loc: `/product/${p.slug}`, lastmod: p.updatedAt }));
    sellers.forEach((s) => urls.push({ loc: `/supplier/${s.slug}`, lastmod: s.updatedAt }));
    brands.forEach((b) => urls.push({ loc: `/brand/${b.slug}`, lastmod: b.updatedAt }));
    regions.forEach((r) => urls.push({ loc: `/regions/${r.slug}` }));
    const body = urls
      .map((u) => `<url><loc>${base}${u.loc}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`)
      .join('');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
  }),
);
