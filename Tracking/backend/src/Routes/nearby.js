/**
 * src/routes/nearby.routes.js
 *
 * Nearby search endpoints for FieldOps Manager:
 *  - GET /pois    -> search for nearby POIs (uses Mappls service via controller)
 *  - GET /staff   -> search for staff members within radius (restricted to admin/manager)
 *  - GET /assets  -> search for assets within radius
 *
 * Routes are intentionally thin: validate input, enforce auth/RBAC, and delegate
 * business logic to src/controllers/nearby.controller.js.
 */

import express from 'express';
import { query, validationResult } from 'express-validator';
import auth from '../../../src/middleware/auth.js';
import requireRole from '../middleware/requireRole.js';
import * as nearbyController from '../controllers/nearby.controller.js';

const router = express.Router();

/**
 * Async wrapper to forward errors to centralized error handling middleware
 * @param {Function} fn
 */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Validation result handler middleware.
 * Sends 400 with { errors: [...] } if validation fails.
 */
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  return next();
};

/**
 * Common validators for lat/lng/radius
 */
const latValidator = query('lat')
  .exists().withMessage('lat is required')
  .bail()
  .isFloat({ min: -90, max: 90 }).withMessage('lat must be a number between -90 and 90')
  .toFloat();

const lngValidator = query('lng')
  .exists().withMessage('lng is required')
  .bail()
  .isFloat({ min: -180, max: 180 }).withMessage('lng must be a number between -180 and 180')
  .toFloat();

const radiusValidator = query('radius')
  .optional()
  .isFloat({ gt: 0 }).withMessage('radius must be a positive number (meters)')
  .toFloat();

/**
 * GET /pois
 * Search for nearby points of interest.
 *
 * Query:
 *  - lat (required), lng (required)
 *  - radius (optional, meters)
 *  - category (optional)  // forwarded to controller/mappls
 *
 * Integration note: nearbyController.searchPOIs should call mappls.service.js -> getNearbyPOIs(lat,lng,radius,category)
 */
router.get(
  '/pois',
  auth(),
  latValidator,
  lngValidator,
  radiusValidator,
  query('category').optional().trim(),
  validateRequest,
  asyncHandler((req, res, next) => nearbyController.searchPOIs(req, res, next))
);

/**
 * GET /staff
 * Search for staff members within a radius.
 *
 * Query:
 *  - lat (required), lng (required)
 *  - radius (required)
 *  - limit (optional)
 *
 * Access: restrict to managers/admins who may search all staff.
 * If the system should allow staff to search nearby peers, relax this requireRole in the future
 * and enforce result filtering inside the controller.
 */
router.get(
  '/staff',
  auth(),
  requireRole(['admin', 'manager']), // restrict broad staff searches to elevated roles
  latValidator,
  lngValidator,
  radiusValidator.exists().withMessage('radius is required for staff search'),
  query('limit').optional().isInt({ min: 1, max: 1000 }).toInt(),
  validateRequest,
  asyncHandler((req, res, next) => nearbyController.searchStaff(req, res, next))
);

/**
 * GET /assets
 * Search for assets within a radius.
 *
 * Query:
 *  - lat (required), lng (required)
 *  - radius (required)
 *  - type (optional)  // asset type filter
 *
 * Access: authenticated users. Controller should enforce finer-grained permissions if needed.
 */
router.get(
  '/assets',
  auth(),
  latValidator,
  lngValidator,
  radiusValidator.exists().withMessage('radius is required for asset search'),
  query('type').optional().trim(),
  query('limit').optional().isInt({ min: 1, max: 1000 }).toInt(),
  validateRequest,
  asyncHandler((req, res, next) => nearbyController.searchAssets(req, res, next))
);

export default router;
