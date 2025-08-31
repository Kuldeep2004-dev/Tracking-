/**
 * src/routes/locations.routes.js
 *
 * Routes for location tracking:
 *  - POST   /api/location/                -> ingest a new location ping (staff only)
 *  - GET    /api/location/recent/:staffId -> recent N pings for a staff member (admin/manager or self)
 *  - GET    /api/location/within          -> pings within radius of a point (admin/manager only)
 *  - GET    /api/location/:id             -> get a single location ping by ID (admin/manager or self)
 *
 * Routes are thin: validate inputs, enforce auth/RBAC, and delegate to locations.controller.
 */

import express from 'express';
import { body, param, query, validationResult } from 'express-validator';
import auth from '../../../src/middleware/auth.js';
import requireRole from '../middleware/requireRole.js';
import * as locationsController from '../controllers/locations.controller.js';

const router = express.Router();

/** Allowed source values */
const SOURCE_ENUM = ['gps', 'wifi', 'cell', 'sensor-fusion'];

/**
 * Async wrapper to forward errors to centralized error handling middleware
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
 * allowSelfOrRoles helper
 * For endpoints that accept a staffId param: allow when requester is the same staffId OR has one of the allowed roles.
 */
const allowSelfOrRoles = (roles = []) => (req, res, next) => {
  const requesterId = req.user && req.user.sub;
  const targetId = req.params && req.params.staffId;
  if (requesterId && targetId && requesterId === targetId) return next();
  // role check (case-insensitive)
  const userRole = (req.user && req.user.role) || '';
  const allowed = roles.map((r) => String(r).toLowerCase());
  if (allowed.includes(String(userRole).toLowerCase())) return next();
  return res.status(403).json({ error: 'Forbidden. Insufficient permissions.' });
};

/**
 * POST /  - ingest a new location ping (staff only)
 * Body: lat (required), lng (required), accuracy (optional), speed (optional), heading (optional), source (optional)
 */
router.post(
  '/',
  auth(), // any authenticated user; controller should ensure only staff can ingest if necessary
  // Basic validations
  body('lat')
    .exists()
    .withMessage('lat is required')
    .bail()
    .isFloat({ min: -90, max: 90 })
    .withMessage('lat must be a number between -90 and 90')
    .toFloat(),
  body('lng')
    .exists()
    .withMessage('lng is required')
    .bail()
    .isFloat({ min: -180, max: 180 })
    .withMessage('lng must be a number between -180 and 180')
    .toFloat(),
  body('accuracy').optional().isNumeric().withMessage('accuracy must be a number').toFloat(),
  body('speed').optional().isNumeric().withMessage('speed must be a number').toFloat(),
  body('heading')
    .optional()
    .isFloat({ min: 0, max: 360 })
    .withMessage('heading must be a number between 0 and 360')
    .toFloat(),
  body('source').optional().isIn(SOURCE_ENUM).withMessage(`source must be one of: ${SOURCE_ENUM.join(', ')}`),
  body('meta').optional(),
  validateRequest,
  asyncHandler((req, res, next) => locationsController.ingest(req, res, next))
);

/**
 * GET /recent/:staffId - Get recent N pings for a staff member
 * Query: limit (optional, default 10)
 * Access: admin/manager OR self
 */
router.get(
  '/recent/:staffId',
  auth(),
  param('staffId').isMongoId().withMessage('Invalid staffId'),
  query('limit').optional().isInt({ min: 1, max: 1000 }).toInt().withMessage('limit must be an integer between 1 and 1000'),
  validateRequest,
  allowSelfOrRoles(['admin', 'manager']),
  asyncHandler((req, res, next) => locationsController.getRecent(req, res, next))
);

/**
 * GET /within - Get pings within a radius of a point
 * Query: lat, lng, radius (meters)
 * Access: admin/manager only
 */
router.get(
  '/within',
  auth(),
  requireRole(['admin', 'manager']),
  query('lat')
    .exists()
    .withMessage('lat is required')
    .bail()
    .isFloat({ min: -90, max: 90 })
    .withMessage('lat must be a number between -90 and 90')
    .toFloat(),
  query('lng')
    .exists()
    .withMessage('lng is required')
    .bail()
    .isFloat({ min: -180, max: 180 })
    .withMessage('lng must be a number between -180 and 180')
    .toFloat(),
  query('radius')
    .exists()
    .withMessage('radius is required')
    .bail()
    .isFloat({ gt: 0 })
    .withMessage('radius must be a positive number (meters)')
    .toFloat(),
  query('limit').optional().isInt({ min: 1, max: 1000 }).toInt(),
  validateRequest,
  asyncHandler((req, res, next) => locationsController.getWithinRadius(req, res, next))
);

/**
 * GET /:id - Get a single location ping by ID
 * Access: admin/manager OR self (controller should enforce ownership when ID belongs to a staff)
 *
 * Note: Ownership check for a location document requires looking up the document by ID.
 * The controller should ensure that non-elevated users can only access their own pings.
 */
router.get(
  '/:id',
  auth(),
  param('id').isMongoId().withMessage('Invalid location id'),
  validateRequest,
  asyncHandler((req, res, next) => locationsController.getById(req, res, next))
);

export default router;