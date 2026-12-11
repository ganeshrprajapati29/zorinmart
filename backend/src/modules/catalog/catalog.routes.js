import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, ok, parsePagination } from '../../utils/http.js';
import { getListingForms } from '../../services/listingForms.js';
import * as svc from './catalog.service.js';
import { readFileSync } from 'node:fs';

const listingFields = JSON.parse(readFileSync(new URL('../../services/listing-fields.json', import.meta.url), 'utf8'));

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,100}$/);
const bool = z.preprocess((v) => v === 'true' || v === '1' || v === true, z.boolean());
const num = z.coerce.number().nonnegative();

const productQuery = z.object({
  q: z.string().trim().max(120).optional(),
  category: slug.optional(),
  sub: slug.optional(),
  child: slug.optional(),
  type: z.string().trim().max(80).optional(),
  state: slug.optional(),
  seller: slug.optional(),
  brand: slug.optional(),
  minPrice: num.optional(),
  maxPrice: num.optional(),
  moqMax: z.coerce.number().int().positive().optional(),
  verified: bool.optional(),
  featured: bool.optional(),
  sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'popular']).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(60).optional(),
});

const supplierQuery = z.object({
  q: z.string().trim().max(120).optional(),
  state: slug.optional(),
  category: slug.optional(),
  type: z.enum(['manufacturer', 'oem', 'distributor', 'dealer', 'importer', 'trader', 'service']).optional(),
  verified: bool.optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(60).optional(),
});

const slugParams = z.object({ slug, subslug: slug.optional() });

export const catalogRouter = Router();
catalogRouter.get('/listing-fields', (_req, res) => ok(res, listingFields));
/** Admin-managed field visibility / extra fields for the seller product forms. */
catalogRouter.get('/listing-form-config', asyncHandler(async (_req, res) => ok(res, await getListingForms())));

catalogRouter.get('/categories', asyncHandler(async (_req, res) => ok(res, await svc.getCategoryTree())));

catalogRouter.get(
  '/categories/:slug{/:subslug}',
  validate(slugParams, 'params'),
  asyncHandler(async (req, res) => ok(res, await svc.getCategoryBySlug(req.params.slug, req.params.subslug))),
);

const productsHandler = asyncHandler(async (req, res) => {
  const q = req.validatedQuery;
  const { items, meta } = await svc.listProducts(q, parsePagination(q, { defaultLimit: 20, maxLimit: 60 }));
  ok(res, items, meta);
});
catalogRouter.get('/products', validate(productQuery, 'query'), productsHandler);
/** Filter options for the current listing: sub / child categories, brands and product types with counts. */
catalogRouter.get('/products/facets', validate(productQuery, 'query'), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  ok(res, await svc.productFacets(req.validatedQuery));
}));
catalogRouter.get('/search', validate(productQuery, 'query'), productsHandler);

catalogRouter.get(
  '/products/:slug',
  validate(slugParams, 'params'),
  asyncHandler(async (req, res) => ok(res, await svc.getProductBySlug(req.params.slug))),
);

catalogRouter.get(
  '/suppliers',
  validate(supplierQuery, 'query'),
  asyncHandler(async (req, res) => {
    const q = req.validatedQuery;
    const { items, meta } = await svc.listSuppliers(q, parsePagination(q, { defaultLimit: 12, maxLimit: 60 }));
    ok(res, items, meta);
  }),
);

catalogRouter.get(
  '/suppliers/:slug',
  validate(slugParams, 'params'),
  asyncHandler(async (req, res) => ok(res, await svc.getSupplierBySlug(req.params.slug))),
);

catalogRouter.get('/brands', asyncHandler(async (_req, res) => ok(res, await svc.listBrands())));
catalogRouter.get(
  '/brands/:slug',
  validate(slugParams, 'params'),
  asyncHandler(async (req, res) => ok(res, await svc.getBrandBySlug(req.params.slug))),
);

catalogRouter.get('/regions', asyncHandler(async (_req, res) => ok(res, await svc.listRegions())));
catalogRouter.get(
  '/regions/:slug',
  validate(slugParams, 'params'),
  asyncHandler(async (req, res) => ok(res, await svc.getRegionBySlug(req.params.slug))),
);
