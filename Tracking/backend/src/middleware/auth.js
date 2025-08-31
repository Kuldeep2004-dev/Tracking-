/**
 * src/middleware/auth.js
 *
 * JWT authentication + optional role-based access control middleware.
 *
 * Usage:
 *   import auth from '../middleware/auth.js';
 *   router.get('/secure', auth(), controller.secureEndpoint);           // any authenticated user
 *   router.post('/admin', auth(['admin']), controller.adminOnly);      // only admin role
 *
 * Behavior:
 *  - Reads token from Authorization: Bearer <token> header, or from cookies
 *    (req.cookies.token | req.cookies.auth_token | req.cookies.access_token) if present.
 *  - Verifies token using JWT_SECRET from env.
 *  - Attaches decoded payload to req.user.
 *  - If allowedRoles array is provided, enforces role membership, else allows any authenticated user.
 *  - Returns JSON error responses: { error: "message" } with 401 or 403 status codes.
 */

import jwt from 'jsonwebtoken';

const { JWT_SECRET } = process.env;

if (!JWT_SECRET) {
  // Fail fast so developers notice missing configuration at startup.
  throw new Error('Missing required environment variable JWT_SECRET. Set JWT_SECRET in your .env or environment.');
}

/**
 * Create auth middleware.
 * @param {Array<string>} [allowedRoles] - optional array of allowed role names (e.g., ['admin','manager']).
 *                                        If omitted or null, any valid authenticated user is allowed.
 * @returns {import('express').RequestHandler}
 */
export default function auth(allowedRoles) {
  return async (req, res, next) => {
    try {
      // 1) Extract token from Authorization header
      const authHeader = req.headers && req.headers.authorization;
      let token = undefined;

      if (authHeader && typeof authHeader === 'string') {
        const parts = authHeader.split(' ');
        if (parts.length === 2 && /^Bearer$/i.test(parts[0])) {
          token = parts[1];
        }
      }

      // 2) Fallback: check common cookie names (requires cookie-parser upstream if using cookies)
      if (!token && req.cookies) {
        token = req.cookies.token || req.cookies.auth_token || req.cookies.access_token;
      }

      // 3) No token found -> 401
      if (!token) {
        return res.status(401).json({ error: 'Authentication token missing. Provide Authorization: Bearer <token>.' });
      }

      // 4) Verify token
      let payload;
      try {
        // jwt.verify will throw for invalid/expired tokens
        payload = jwt.verify(token, JWT_SECRET);
      } catch (err) {
        // Provide clear error messages for common JWT errors
        if (err.name === 'TokenExpiredError') {
          return res.status(401).json({ error: 'Authentication token expired.' });
        }
        if (err.name === 'JsonWebTokenError') {
          return res.status(401).json({ error: 'Invalid authentication token.' });
        }
        // Generic failure
        return res.status(401).json({ error: 'Failed to authenticate token.' });
      }

      // 5) Ensure payload contains minimal expected claims
      // Normalize to helpful properties but keep full payload available
      const user = {
        // prefer standard "sub" claim; fall back to common alternatives
        sub: payload.sub || payload.id || payload.userId || null,
        role: payload.role || null,
        email: payload.email || null,
        // include entire payload in case controllers need extra claims
        claims: payload
      };

      if (!user.sub || !user.role || !user.email) {
        // We require these claims for proper auth/authorization decisions.
        return res.status(401).json({
          error:
            'Invalid token payload. Token must include sub (user id), role, and email claims.'
        });
      }

      // 6) Attach to request
      req.user = user;

      // 7) Role enforcement (if allowedRoles provided)
      if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
        // case-insensitive role comparison
        const userRole = String(user.role).toLowerCase();
        const allowed = allowedRoles.map((r) => String(r).toLowerCase());
        if (!allowed.includes(userRole)) {
          return res.status(403).json({ error: 'Forbidden. Insufficient permissions.' });
        }
      }

      // proceed
      return next();
    } catch (err) {
      // Unexpected error
      // Keep response generic to avoid leaking sensitive details
      // but log server-side (if a logger is available, replace console.error)
      // eslint-disable-next-line no-console
      console.error('Authentication middleware error:', err);
      return res.status(500).json({ error: 'Internal server error during authentication.' });
    }
  };
}