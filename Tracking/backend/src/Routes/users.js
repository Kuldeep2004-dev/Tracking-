/**
 * src/routes/users.routes.js
 *
 * User management routes for FieldOps Manager backend.
 *
 * Endpoints:
 *  - GET    /api/users/         -> list all users (admin/manager)
 *  - GET    /api/users/:id      -> get user by id (admin/manager or self)
 *  - POST   /api/users/         -> create user (admin)
 *  - PATCH  /api/users/:id      -> update user (admin/manager or self; role changes admin-only)
 *  - DELETE /api/users/:id      -> delete user (admin)
 *  - GET    /api/users/me       -> get current user's profile
 *  - PATCH  /api/users/me       -> update current user's profile
 *
 * Routes are intentionally thin: validators + auth/authorization middleware,
 * then delegate to users.controller.js for actual logic.
 */

import express from 'express';
import { body, param, validationResult } from 'express-validator';
import auth from '../../../src/middleware/auth.js';
import requireRole from '../middleware/requireRole.js';
import * as usersController from '../controllers/users.controller.js';

const router = express.Router();

/**
 * Async wrapper to forward errors to centralized error handling middleware
 */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Validation result handler. Returns 400 with { errors: [...] } if validation failed.
 */
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  return next();
};

/**
 * Middleware: allow access if the requester is the resource owner (req.user.sub === :id)
 * OR if the requester has one of the allowed roles.
 *
 * Usage: allowSelfOrRoles(['admin','manager'])
 */
const allowSelfOrRoles = (roles = []) => (req, res, next) => {
  const requesterId = req.user && req.user.sub;
  const targetId = req.params && req.params.id;
  const userRole = (req.user && req.user.role) || '';
  if (requesterId && targetId && requesterId === targetId) return next();
  // Role check (case-insensitive)
  const allowed = roles.map((r) => String(r).toLowerCase());
  if (allowed.includes(String(userRole).toLowerCase())) return next();
  return res.status(403).json({ error: 'Forbidden. Insufficient permissions.' });
};

/**
 * Middleware: prevent non-admins from changing the role field.
 * If req.body.role is present and the authenticated user is not an admin -> 403.
 */
const forbidRoleChangeUnlessAdmin = (req, res, next) => {
  if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'role')) {
    const userRole = (req.user && req.user.role) || '';
    if (String(userRole).toLowerCase() !== 'admin') {
      return res.status(403).json({ error: 'Forbidden. Only admins may change user roles.' });
    }
  }
  return next();
};

/** Allowed roles for validation */
const ALLOWED_ROLES = ['admin', 'manager', 'staff'];

/**
 * GET / - list users (admin or manager)
 */
router.get(
  '/',
  auth(),
  requireRole(['admin', 'manager']),
  asyncHandler((req, res, next) => usersController.list(req, res, next))
);

/**
 * GET /:id - get a single user by id (admin/manager or self)
 */
router.get(
  '/:id',
  auth(),
  param('id').isMongoId().withMessage('Invalid user id'),
  validateRequest,
  allowSelfOrRoles(['admin', 'manager']),
  asyncHandler((req, res, next) => usersController.get(req, res, next))
);

/**
 * POST / - create a new user (admin only)
 */
router.post(
  '/',
  auth(),
  requireRole(['admin']),
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').optional().isIn(ALLOWED_ROLES).withMessage(`Role must be one of: ${ALLOWED_ROLES.join(', ')}`),
  validateRequest,
  asyncHandler((req, res, next) => usersController.create(req, res, next))
);

/**
 * PATCH /:id - update user details (admin/manager or self)
 * - Role changes are only allowed for admins (guarded by forbidRoleChangeUnlessAdmin)
 */
router.patch(
  '/:id',
  auth(),
  param('id').isMongoId().withMessage('Invalid user id'),
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body('email').optional().trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('role').optional().isIn(ALLOWED_ROLES).withMessage(`Role must be one of: ${ALLOWED_ROLES.join(', ')}`),
  validateRequest,
  allowSelfOrRoles(['admin', 'manager']),
  forbidRoleChangeUnlessAdmin,
  asyncHandler((req, res, next) => usersController.update(req, res, next))
);

/**
 * DELETE /:id - delete a user (admin only)
 */
router.delete(
  '/:id',
  auth(),
  requireRole(['admin']),
  param('id').isMongoId().withMessage('Invalid user id'),
  validateRequest,
  asyncHandler((req, res, next) => usersController.delete(req, res, next))
);

/**
 * GET /me - get current authenticated user's profile
 */
router.get(
  '/me',
  auth(),
  asyncHandler((req, res, next) => usersController.profile(req, res, next))
);

/**
 * PATCH /me - update current authenticated user's profile
 * - allow updating name, email, phone, avatarUrl, password (password handled by controller)
 * - do not allow role changes here
 */
router.patch(
  '/me',
  auth(),
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body('email').optional().trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('phone').optional().trim(),
  body('avatarUrl').optional().isURL().withMessage('avatarUrl must be a valid URL'),
  body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  // explicitly forbid role changes via /me
  body('role').not().exists().withMessage('Role cannot be changed via this endpoint'),
  validateRequest,
  asyncHandler((req, res, next) => usersController.update(req, res, next))
);

export default router;