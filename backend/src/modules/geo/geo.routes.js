import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { STATE_NAMES, canonicalState, citiesOf, lookupPincode, searchPlaces } from '../../services/geo.js';

/** Public all-India location data for every state / city / PIN field (website + app). */
export const geoRouter = Router();

const cacheDay = (res) => res.set('Cache-Control', 'public, max-age=86400');

geoRouter.get('/geo/states', (_req, res) => {
  cacheDay(res);
  ok(res, STATE_NAMES);
});

geoRouter.get(
  '/geo/cities',
  validate(z.object({ state: z.string().trim().min(2).max(80) }), 'query'),
  asyncHandler(async (req, res) => {
    const state = canonicalState(req.validatedQuery.state);
    if (!state) throw ApiError.badRequest('Unknown state');
    cacheDay(res);
    ok(res, { state, cities: citiesOf(state) });
  }),
);

geoRouter.get(
  '/geo/pincode/:pincode',
  asyncHandler(async (req, res) => {
    if (!/^[1-9]\d{5}$/.test(req.params.pincode)) throw ApiError.badRequest('Enter a valid 6-digit PIN code');
    const hit = lookupPincode(req.params.pincode);
    if (!hit) throw ApiError.notFound('This PIN code was not found. Choose the state and city instead.');
    cacheDay(res);
    ok(res, hit);
  }),
);

geoRouter.get(
  '/geo/search',
  validate(z.object({ q: z.string().trim().min(2).max(80), state: z.string().trim().max(80).optional(), limit: z.coerce.number().int().min(1).max(50).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, state, limit } = req.validatedQuery;
    res.set('Cache-Control', 'public, max-age=3600');
    ok(res, searchPlaces(q, state, limit || 20));
  }),
);
