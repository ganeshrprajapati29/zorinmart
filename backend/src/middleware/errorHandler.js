import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, req, res, _next) {
  let error = err;

  if (err instanceof mongoose.Error.ValidationError) {
    error = ApiError.badRequest(
      'Validation failed',
      Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })),
    );
  } else if (err instanceof mongoose.Error.CastError) {
    error = ApiError.badRequest(`Invalid ${err.path}`);
  } else if (err?.code === 11000) {
    error = ApiError.conflict(`Duplicate value for ${Object.keys(err.keyValue || {}).join(', ') || 'unique field'}`);
  } else if (err?.type === 'entity.parse.failed') {
    error = ApiError.badRequest('Malformed JSON body');
  } else if (err?.name === 'MulterError') {
    error = err.code === 'LIMIT_FILE_SIZE'
      ? new ApiError(413, 'Each image must be 8 MB or smaller', 'FILE_TOO_LARGE')
      : ApiError.badRequest(err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? 'Upload up to 6 images at a time' : 'Upload failed');
  } else if (err?.type === 'entity.too.large') {
    error = new ApiError(413, 'Payload too large', 'PAYLOAD_TOO_LARGE');
  } else if (!(err instanceof ApiError)) {
    logger.error({ err, requestId: req.id }, 'Unhandled error');
    error = new ApiError(500, 'Something went wrong. Please try again.', 'INTERNAL_ERROR');
  }

  res.status(error.status).json({
    success: false,
    error: { code: error.code, message: error.message, details: error.details, requestId: req.id },
  });
}
