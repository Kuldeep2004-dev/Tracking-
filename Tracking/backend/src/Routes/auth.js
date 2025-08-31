/**
 * src/routes/auth.routes.js
 *
 * Authentication routes for FieldOps Manager backend.
 * - POST /api/auth/register
 * - POST /api/auth/login
 * - POST /api/auth/refresh  (protected)
 * - POST /api/auth/logout   (protected, optional)
 *
 * Routes are intentionally thin: they validate input and delegate to auth.controller.
 */

import express from 'express';
import { body, validationResult } from 'express-validator';
import auth from '../../../src/middleware/auth.js';
import * as authController from '../controllers/auth.controller.js';

const router = express.Router();

/**
 * Fail-fast if JWT secret missing (auth middleware also checks this).
 */
if (!process.env.JWT_SECRET) {
  throw new Error('Missing JWT_SECRET environment variable. Set JWT_SECRET in your .env or environment.');
}

/**
 * Simple async wrapper to forward errors to Express error handler.
 * @param {Function} fn async route handler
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
 * Lightweight rate limiter used only in production to reduce brute-force attempts.
 * This is intentionally simple; for production-grade rate limiting use packages
 * like 'express-rate-limit' or an API gateway / WAF.
 *
 * Usage: apply to login/register endpoints when NODE_ENV === 'production'
 */
const createSimpleRateLimiter = ({ windowMs = 60_000, max = 10 } = {}) => {
  const hits = new Map(); // key: ip, value: { count, expiresAt }
  return (req, res, next) => {
    if (process.env.NODE_ENV !== 'production') return next();

    const ip = req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = hits.get(ip) || { count: 0, expiresAt: now + windowMs };
    if (now > entry.expiresAt) {
      entry.count = 0;
      entry.expiresAt = now + windowMs;
    }
    entry.count += 1;
    hits.set(ip, entry);

    if (entry.count > max) {
      return res.status(429).json({ error: 'Too many requests, please try again later.' });
    }
    return next();
  };
};

const rateLimit = createSimpleRateLimiter({ windowMs: 60_000, max: 10 });

/**
 * POST /register
 * - name: required
 * - email: required, valid email
 * - password: required, min length 6
 *
 * Note: controller.register should NOT log the plaintext password.
 */
router.post(
  '/register',
  // apply rate limiting in production
  rateLimit,
  // validations
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validateRequest,
  asyncHandler((req, res, next) => authController.register(req, res, next))
);

/**
 * POST /login
 * - email: required, valid email
 * - password: required
 *
 * Note: controller.login should avoid logging passwords and should return tokens safely.
 */
router.post(
  '/login',
  rateLimit,
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').exists().withMessage('Password is required'),
  validateRequest,
  asyncHandler((req, res, next) => authController.login(req, res, next))
);

/**
 * POST /refresh
 * Protected route; requires a valid JWT. Controller may issue a new token or refresh JWT.
 */
router.post(
  '/refresh',
  auth(), // any authenticated user
  asyncHandler((req, res, next) => authController.refreshToken(req, res, next))
);

/**
 * POST /logout (optional)
 * Protected route; controller may revoke refresh tokens / clear cookies.
 */
router.post(
  '/logout',
  auth(),
  asyncHandler((req, res, next) => authController.logout(req, res, next))
);

export default router;