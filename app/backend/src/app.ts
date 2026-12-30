import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express from 'express';
import type { Config } from './config.js';
import { ApiError, errorHandler, notFound } from './errors.js';

/** Monta a API sem abrir porta. */
export function createApp(prisma: PrismaClient, config: Config) {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
  const isAllowed = (origin: string | undefined) => !origin || config.allowedOrigins.includes(origin);
  app.use(cors({ origin: (origin, callback) => callback(null, isAllowed(origin)) }));
  app.use((req, _res, next) => {
    if (!isAllowed(req.header('Origin'))) throw new ApiError('FORBIDDEN_ORIGIN', 'Origin not allowed');
    next();
  });

  app.get('/', (_req, res) => { res.json({ message: 'Hello from Mockingbird Backend!' }); });
  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'error' });
    }
  });
  app.use(() => { throw notFound(); });
  app.use(errorHandler);

  return app;
}
