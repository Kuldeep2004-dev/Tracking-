/**
 * src/app.js
 *
 * Configure and export the Express application used by src/server.js.
 * Responsibilities:
 *  - load environment (dotenv)
 *  - create express app
 *  - register global middleware (helmet, cors, morgan, body parsers)
 *  - mount route modules under /api/*
 *  - provide a basic /health endpoint
 *  - register centralized error handler
 *
 * Keep this file focused on wiring and configuration only.
 */

import 'dotenv/config'; // loads process.env from .env when present
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';

import errorHandler from './middleware/error.js';

import authRoutes from './routes/auth.routes.js';
import staffRoutes from './routes/staff.routes.js';
import taskRoutes from './routes/task.routes.js';
import geofenceRoutes from './routes/geofence.routes.js';
import sosRoutes from './routes/sos.routes.js';
import attendanceRoutes from './routes/attendance.routes.js';
import locationRoutes from './routes/location.routes.js';
import mapplsRoutes from './Routes/mappls.routes.js';

/**
 * Create and configure Express application
 */
function createApp() {
  const app = express();

  // Security headers
  app.use(helmet());

  // CORS: read comma-separated origins from env or default to allow-all
  const rawOrigins = process.env.CORS_ALLOWED_ORIGINS || '';
  const origins = rawOrigins
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (origins.length === 0 || origins.includes('*')) {
    // Allow all origins (useful for local dev); override in production with env var
    app.use(cors());
  } else {
    app.use(
      cors({
        origin: function (origin, callback) {
          // allow requests with no origin (e.g. mobile apps, curl)
          if (!origin) return callback(null, true);
          if (origins.indexOf(origin) !== -1) {
            return callback(null, true);
          } else {
            return callback(new Error('CORS policy: origin not allowed'), false);
          }
        },
      })
    );
  }

  // HTTP request logging (skip in tests)
  if (process.env.NODE_ENV !== 'test') {
    const format = process.env.LOG_FORMAT || (process.env.NODE_ENV === 'production' ? 'combined' : 'dev');
    app.use(morgan(format));
  }

  // Body parsers
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Mount API routes under /api/*
  app.use('/api/auth', authRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/geofences', geofenceRoutes);
  app.use('/api/sos', sosRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/location', locationRoutes);
  app.use('/api/mappls', mapplsRoutes);

  // Health check
  app.get('/health', (req, res) => res.json({ ok: true }));

  // Centralized error handler (should be last middleware)
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
