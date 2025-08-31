/**
 * src/routes/tasks.routes.js
 *
 * Task management routes for FieldOps Manager backend.
 *
 * Endpoints:
 *  - GET    /api/tasks/         -> list tasks (admin/manager: all, staff: only assigned)
 *  - GET    /api/tasks/:id      -> get task by id (admin/manager or assigned staff)
 *  - POST   /api/tasks/         -> create task (admin/manager)
 *  - PATCH  /api/tasks/:id      -> update task (admin/manager or assigned staff for status)
 *  - DELETE /api/tasks/:id      -> delete task (admin/manager)
 *
 * Routes are thin: they validate inputs, enforce authentication/authorization,
 * and delegate business logic to src/controllers/tasks.controller.js.
 */

import express from 'express';
import { body, param, validationResult } from 'express-validator';
import auth from '../../../src/middleware/auth.js';
import requireRole from '../middleware/requireRole.js';
import * as tasksController from '../controllers/tasks.controller.js';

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

/** Allowed enums kept in sync with src/models/Task.js */
const STATUS_ENUM = ['assigned', 'in-progress', 'done', 'cancelled'];
const PRIORITY_ENUM = ['low', 'medium', 'high'];

/**
 * GET / - list tasks
 * - Admin/Manager: should receive all tasks (controller will implement filtering/pagination)
 * - Staff: should receive only tasks assigned to them (controller uses req.user.sub)
 */
router.get(
  '/',
  auth(),
  asyncHandler((req, res, next) => tasksController.list(req, res, next))
);

/**
 * GET /:id - get a single task by id
 * Access control: admin/manager or assigned staff. Controller should enforce ownership checks.
 */
router.get(
  '/:id',
  auth(),
  param('id').isMongoId().withMessage('Invalid task id'),
  validateRequest,
  asyncHandler((req, res, next) => tasksController.get(req, res, next))
);

/**
 * POST / - create a new task (admin/manager only)
 */
router.post(
  '/',
  auth(),
  requireRole(['admin', 'manager']),
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').optional().trim(),
  body('assigneeId').isMongoId().withMessage('assigneeId must be a valid user id'),
  body('status').optional().isIn(STATUS_ENUM).withMessage(`Status must be one of: ${STATUS_ENUM.join(', ')}`),
  body('priority').optional().isIn(PRIORITY_ENUM).withMessage(`Priority must be one of: ${PRIORITY_ENUM.join(', ')}`),
  body('dueDate').optional().isISO8601().toDate().withMessage('dueDate must be a valid ISO8601 date'),
  // location may be an object with lat/lng; validate basic shape if provided
  body('location').optional().custom((loc) => {
    if (typeof loc !== 'object' || loc === null) throw new Error('location must be an object with lat and lng');
    if (loc.lat === undefined || loc.lng === undefined) throw new Error('location must include lat and lng');
    const lat = Number(loc.lat);
    const lng = Number(loc.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('location.lat must be a valid latitude');
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new Error('location.lng must be a valid longitude');
    return true;
  }),
  validateRequest,
  asyncHandler((req, res, next) => tasksController.create(req, res, next))
);

/**
 * PATCH /:id - update task details or status
 * - Admin/Manager: can update any fields
 * - Staff: allowed to update status for tasks assigned to them (controller enforces)
 */
router.patch(
  '/:id',
  auth(),
  param('id').isMongoId().withMessage('Invalid task id'),
  // Allow updating title, description, assigneeId (admin/manager), status, priority, dueDate, location, meta
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
  body('description').optional().trim(),
  body('assigneeId').optional().isMongoId().withMessage('assigneeId must be a valid user id'),
  body('status').optional().isIn(STATUS_ENUM).withMessage(`Status must be one of: ${STATUS_ENUM.join(', ')}`),
  body('priority').optional().isIn(PRIORITY_ENUM).withMessage(`Priority must be one of: ${PRIORITY_ENUM.join(', ')}`),
  body('dueDate').optional().isISO8601().toDate().withMessage('dueDate must be a valid ISO8601 date'),
  body('location').optional().custom((loc) => {
    if (typeof loc !== 'object' || loc === null) throw new Error('location must be an object with lat and lng');
    if (loc.lat === undefined || loc.lng === undefined) throw new Error('location must include lat and lng');
    const lat = Number(loc.lat);
    const lng = Number(loc.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('location.lat must be a valid latitude');
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new Error('location.lng must be a valid longitude');
    return true;
  }),
  validateRequest,
  asyncHandler((req, res, next) => tasksController.update(req, res, next))
);

/**
 * DELETE /:id - delete a task (admin/manager only)
 */
router.delete(
  '/:id',
  auth(),
  requireRole(['admin', 'manager']),
  param('id').isMongoId().withMessage('Invalid task id'),
  validateRequest,
  asyncHandler((req, res, next) => tasksController.delete(req, res, next))
);

export default router;
