/**
 * src/server.js
 *
 * Bootstraps the FieldOps Manager backend:
 * - loads environment
 * - validates required variables
 * - connects to MongoDB
 * - configures Express middleware and routes
 * - initializes WebSocket realtime layer and wires eventBus -> ws broadcast
 *
 * Keep this file lean: actual implementations are delegated to config, routes,
 * middleware and realtime modules under src/.
 */

import 'dotenv/config'; // loads .env into process.env
import http from 'http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';

import { validateRequiredEnv } from './config/env.js'; // should throw or return errors
import { connectDB } from './config/db.js';

import errorHandler from './middleware/error.js';

import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import tasksRoutes from './routes/tasks.routes.js';
import geofenceRoutes from './routes/geofence.routes.js';
import sosRoutes from './routes/sos.routes.js';
import attendanceRoutes from './routes/attendance.routes.js';
import locationsRoutes from './routes/locations.routes.js';
import mapplsRoutes from './Routes/mappls.routes.js';

import { initWebSocket } from './realtime/ws.js';
import eventBus from './realtime/eventBus.js'; // eventEmitter for server-side events

// Validate envs (throw helpful errors early)
validateRequiredEnv({
  required: [
    'PORT',
    'MONGO_URI',
    'JWT_SECRET'
  ],
  // Mappls credentials may be provided as API key or client id/secret
  alternatives: [
    ['MAPPLS_API_KEY'],
    ['MAPPLS_CLIENT_ID', 'MAPPLS_CLIENT_SECRET']
  ]
});

/**
 * Create and configure Express app
 */
function createApp() {
  const app = express();

  // Basic security and headers
  app.use(helmet());

  // CORS: allow origins from env CORS_ALLOWED_ORIGINS (comma separated) or fallback to *
  const origins = process.env.CORS_ALLOWED_ORIGINS
    ? process.env.CORS_ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean)
    : ['*'];

  const corsOptions = origins.includes('*') ? {} : { origin: origins };
  app.use(cors(corsOptions));

  // HTTP request logging
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan(process.env.LOG_FORMAT || 'dev'));
  }

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Mount API routes under /api
  app.use('/api/auth', authRoutes);

  // Expose users router under both /api/users and /api/staff for compatibility.
  // If you prefer separate staff-specific routes, create src/routes/staff.routes.js and mount it.
  app.use('/api/users', usersRoutes);
  app.use('/api/staff', usersRoutes);

  app.use('/api/tasks', tasksRoutes);
  app.use('/api/geofences', geofenceRoutes);
  app.use('/api/sos', sosRoutes);
  app.use('/api/attendance', attendanceRoutes);
  // The locations router file created earlier is locations.routes.js
  app.use('/api/location', locationsRoutes);
  app.use('/api/mappls', mapplsRoutes);

  // Health check
  app.get('/health', (req, res) => res.json({ ok: true }));

  // Centralized error handler (should be last)
  app.use(errorHandler);

  return app;
}

/**
 * Start server: connect DB -> start HTTP server -> init WebSocket -> wire event bus
 */
async function startServer() {
  try {
    const PORT = Number(process.env.PORT) || 3000;
    const MONGO_URI = process.env.MONGO_URI;

    console.info('Starting FieldOps Manager backend...');
    console.info(`Environment: ${process.env.NODE_ENV || 'development'}`);

    // Connect to MongoDB
    console.info('Connecting to MongoDB...');
    await connectDB(MONGO_URI);
    console.info('Connected to MongoDB');

    // Create express app
    const app = createApp();

    // Create raw HTTP server to attach WebSocket server to it
    const server = http.createServer(app);

    // Initialize WebSocket layer (module should attach to the provided server)
    // initWebSocket should return an object that exposes a broadcast method (best-effort).
    const wsServer = initWebSocket(server);
    if (!wsServer) {
      console.warn('WebSocket server initialization returned falsy value. Real-time features may be unavailable.');
    } else {
      console.info('WebSocket server initialized');
    }

    // Wire eventBus -> broadcast to connected websocket clients.
    // The eventBus module is expected to be an EventEmitter.
    // We listen for a "broadcast" event (domain choice) and forward payload to WS clients.
    if (eventBus && typeof eventBus.on === 'function') {
      // Generic listener: forward payloads emitted with the "broadcast" event.
      eventBus.on('broadcast', (payload) => {
        try {
          if (wsServer && typeof wsServer.broadcast === 'function') {
            wsServer.broadcast(payload);
          } else if (wsServer && typeof wsServer.sendToAll === 'function') {
            // alternate API name
            wsServer.sendToAll(payload);
          } else {
            // best-effort: if wsServer exposes 'wss' (ws.Server) object, broadcast manually
            if (wsServer && wsServer.wss && typeof wsServer.wss.clients !== 'undefined') {
              const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
              wsServer.wss.clients.forEach((client) => {
                if (client.readyState === 1) client.send(data);
              });
            } else {
              // nothing we can do; log for operator visibility
              console.debug('EventBus emit received but no broadcast channel available', payload);
            }
          }
        } catch (err) {
          console.error('Error broadcasting event from eventBus to WS clients', err);
        }
      });
      console.info('Wired eventBus -> WebSocket broadcaster (listening for "broadcast" events).');
    } else {
      console.warn('eventBus not available or does not implement .on(). Skipping WS wiring.');
    }

    // Start listening
    server.listen(PORT, () => {
      const host = process.env.HOST || '0.0.0.0';
      console.info(`Server listening on http://${host}:${PORT} (env: ${process.env.NODE_ENV || 'development'})`);
    });

    // Graceful shutdown handlers
    process.on('SIGTERM', () => {
      console.info('SIGTERM received: shutting down gracefully');
      server.close(() => {
        console.info('HTTP server closed');
        process.exit(0);
      });
      // optional: close DB connection, ws server, etc.
    });

    process.on('SIGINT', () => {
      console.info('SIGINT received: shutting down gracefully');
      server.close(() => {
        console.info('HTTP server closed');
        process.exit(0);
      });
    });

    // Catch unhandled errors
    process.on('unhandledRejection', (reason) => {
      console.error('Unhandled Rejection:', reason);
    });
    process.on('uncaughtException', (err) => {
      console.error('Uncaught Exception:', err);
      process.exit(1); // let process manager restart
    });

    // Export app/server for tests or other modules if required
    return { app: app, server, wsServer };
  } catch (err) {
    console.error('Fatal error during server startup:', err);
    // Exit with failure code after logging so orchestrators detect failure
    process.exit(1);
  }
}

// If this file is run directly, start the server.
// Also allow importers to call startServer() programmatically.
if (process.env.NODE_ENV !== 'test') {
  // top-level await isn't universally desirable in entry scripts, so call startServer()
  startServer();
}

export default startServer;