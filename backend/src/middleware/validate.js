import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req[part] against a Zod schema and replaces it with the parsed value.
 * Express 5 makes req.query a getter, so parsed query values are stored on req.validatedQuery.
 */
export const validate = (schema, part = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[part] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return next(ApiError.badRequest('Validation failed', details));
  }
  if (part === 'query') req.validatedQuery = result.data;
  else req[part] = result.data;
  next();
};
