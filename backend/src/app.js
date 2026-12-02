import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import env from './config/env.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import { vehicles, drivers, partners, income, expenses, payouts } from './routes/resources.js';
import { trips, careofs, careofPayouts } from './routes/trips.js';
import { settings, meta, reports, data } from './routes/misc.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a hosting proxy (Render, etc.) trust the first hop so rate limits see the real client IP.
  if (process.env.TRUST_PROXY || env.nodeEnv === 'production') app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: env.corsOrigins, credentials: false }));
  app.use(express.json({ limit: '20mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
  });

  // public
  app.use('/api/auth', authRoutes);

  // everything below needs a logged-in owner
  const api = express.Router();
  api.use(requireAuth);
  api.use('/meta', meta);
  api.use('/settings', settings);
  api.use('/vehicles', vehicles);
  api.use('/drivers', drivers);
  api.use('/partners', partners);
  api.use('/income', income);
  api.use('/expenses', expenses);
  api.use('/payouts', payouts);
  api.use('/trips', trips);
  api.use('/careofs', careofs);
  api.use('/careof-payouts', careofPayouts);
  api.use('/reports', reports);
  api.use('/data', data);
  app.use('/api', api);
  app.use('/api', notFoundHandler);

  // In production, serve the built React app (frontend/dist) from the same server.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
  }

  app.use(errorHandler);
  return app;
}
