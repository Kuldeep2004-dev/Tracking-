/**
 * src/routes/geofence.routes.js
 *
 * Geofence management and check endpoints for FieldOps Manager backend.
 *
 * Routes:
 *  - GET    /api/geofence/        -> list all geofences (admin/manager)
 *  - GET    /api/geofence/:id     -> get a single geofence (admin/manager)
 *  - POST   /api/geofence/        -> create geofence (admin/manager)
 *  - PATCH  /api/geofence/:id     -> update geofence (admin/manager)
 *  - DELETE /api/geofence/:id     -> delete geofence (admin/manager)
 *  - POST   /api/geofence/check   -> check point against a geofence (authenticated users; staff allowed for self-checks)
 *
 * Routes are intentionally thin: validate inputs, enforce auth/RBAC, and delegate business logic
 * to src/controllers/geofence.controller.js.
 */

import express from 'express';
import { body, param, validationResult } from 'express-validator';
import auth from '../../../src/middleware/auth.js';
import requireRole from '../middleware/requireRole.js';
import * as geofenceController from '../controllers/geofence.controller.js';

const router = express.Router();

const TYPE_ENUM = ['polygon', 'circle'];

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
 * Helpers for validating polygon vertices and circle params
 */
const validatePolygonVertices = (vertices) => {
  if (!Array.isArray(vertices)) return false;
  if (vertices.length < 3) return false;
  for (const v of vertices) {
    if (!v || typeof v !== 'object') return false;
    const lat = Number(v.lat);
    const lng = Number(v.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) return false;
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) return false;
  }
  return true;
};

const validateCenter = (center) => {
  if (!center || typeof center !== 'object') return false;
  const lat = Number(center.lat);
  const lng = Number(center.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return false;
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) return false;
  return true;
};

/**
 * GET / - list all geofences (admin/manager only)
 */
router.get(
  '/',
  auth(),
  requireRole(['admin', 'manager']),
  asyncHandler((req, res, next) => geofenceController.list(req, res, next))
);

/**
 * GET /:id - get a single geofence by id (admin/manager only)
 */
router.get(
  '/:id',
  auth(),
  requireRole(['admin', 'manager']),
  param('id').isMongoId().withMessage('Invalid geofence id'),
  validateRequest,
  asyncHandler((req, res, next) => geofenceController.get(req, res, next))
);

/**
 * POST / - create a new geofence (admin/manager only)
 *
 * Body shape:
 *  - name: string (required)
 *  - type: 'polygon' | 'circle' (required)
 *  - vertices: [{ lat, lng }, ...]            // required when type === 'polygon'
 *  - center: { lat, lng } and radius: number  // required when type === 'circle'
 *  - externalId: string (optional)            // e.g., Mappls geofence id
 */
router.post(
  '/',
  auth(),
  requireRole(['admin', 'manager']),
  body('name').trim().notEmpty().withMessage('name is required'),
  body('type').exists().isIn(TYPE_ENUM).withMessage(`type must be one of: ${TYPE_ENUM.join(', ')}`),
  // vertices (optional here; validated in custom)
  body('vertices')
    .optional()
    .custom((v, { req }) => {
      if (req.body.type === 'polygon') {
        if (!validatePolygonVertices(v)) {
          throw new Error('vertices must be an array of at least 3 { lat, lng } points with valid coords');
        }
      }
      return true;
    }),
  // center + radius for circle
  body('center')
    .optional()
    .custom((c, { req }) => {
      if (req.body.type === 'circle') {
        if (!validateCenter(c)) {
          throw new Error('center must be an object with valid lat and lng for circle geofence');
        }
      }
      return true;
    }),
  body('radius')
    .optional()
    .custom((r, { req }) => {
      if (req.body.type === 'circle') {
        const radius = Number(r);
        if (!Number.isFinite(radius) || radius <= 0) {
          throw new Error('radius must be a positive number (meters) for circle geofence');
        }
      }
      return true;
    }),
  body('externalId').optional().trim(),
  validateRequest,
  asyncHandler((req, res, next) => geofenceController.create(req, res, next))
);

/**
 * PATCH /:id - update geofence details (admin/manager only)
 * Accepts partial updates and re-validates fields similar to POST.
 */
router.patch(
  '/:id',
  auth(),
  requireRole(['admin', 'manager']),
  param('id').isMongoId().withMessage('Invalid geofence id'),
  body('name').optional().trim().notEmpty().withMessage('name cannot be empty'),
  body('type').optional().isIn(TYPE_ENUM).withMessage(`type must be one of: ${TYPE_ENUM.join(', ')}`),
  body('vertices')
    .optional()
    .custom((v, { req }) => {
      if (req.body.type === 'polygon' || (req.body.type === undefined && v !== undefined)) {
        if (!validatePolygonVertices(v)) {
          throw new Error('vertices must be an array of at least 3 { lat, lng } points with valid coords');
        }
      }
      return true;
    }),
  body('center')
    .optional()
    .custom((c, { req }) => {
      if (req.body.type === 'circle' || (req.body.type === undefined && c !== undefined)) {
        if (!validateCenter(c)) {
          throw new Error('center must be an object with valid lat and lng for circle geofence');
        }
      }
      return true;
    }),
  body('radius')
    .optional()
    .custom((r, { req }) => {
      if (req.body.type === 'circle' || (req.body.type === undefined && r !== undefined)) {
        const radius = Number(r);
        if (!Number.isFinite(radius) || radius <= 0) {
          throw new Error('radius must be a positive number (meters) for circle geofence');
        }
      }
      return true;
    }),
  body('externalId').optional().trim(),
  validateRequest,
  asyncHandler((req, res, next) => geofenceController.update(req, res, next))
);

/**
 * DELETE /:id - delete a geofence (admin/manager only)
 */
router.delete(
  '/:id',
  auth(),
  requireRole(['admin', 'manager']),
  param('id').isMongoId().withMessage('Invalid geofence id'),
  validateRequest,
  asyncHandler((req, res, next) => geofenceController.delete(req, res, next))
);

/**
 * POST /check - Check whether a point is inside a geofence
 *
 * Body:
 *  - lat (required), lng (required)
 *  - geofenceId (optional, server geofence _id) OR externalId (optional, Mappls external id)
 *
 * Notes:
 *  - This endpoint is available to authenticated users (staff may call it for their own location checks).
 *  - If both geofenceId and externalId are omitted the request will be rejected.
 *  - Controller may optionally call Mappls APIs for authoritative checks when externalId is provided.
 */
router.post(
  '/check',
  auth(),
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
  body('geofenceId').optional().isMongoId().withMessage('geofenceId must be a valid id'),
  body('externalId').optional().trim(),
  body()
    .custom((_, { req }) => {
      if (!req.body.geofenceId && !req.body.externalId) {
        throw new Error('Either geofenceId or externalId is required');
      }
      return true;
    })
    .withMessage('Either geofenceId or externalId must be provided'),
  validateRequest,
  asyncHandler((req, res, next) => geofenceController.check(req, res, next))
);

export default router;