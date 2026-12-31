import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express from 'express';
import { accountRoutes, publicAccountRoutes } from './accounts.js';
import { authenticate } from './auth.js';
import { CallHub } from './callHub.js';
import { CallRecorder } from './callRecorder.js';
import { callRoutes } from './calls.js';
import type { Config } from './config.js';
import { ApiError, errorHandler, notFound } from './errors.js';
import { mockRouter } from './mock.js';
import { projectRoutes } from './projects.js';
import { RateLimiter } from './rateLimit.js';
import { routeRoutes } from './routes.js';
import { transferRoutes } from './transfer.js';

/** Monta a API sem abrir porta. `close` encerra o que ela mantém vivo. */
export function createApp(prisma: PrismaClient, config: Config) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const limits = {
    login: new RateLimiter(10, 15 * 60 * 1000),
    register: new RateLimiter(5, 60 * 60 * 1000),
  };
  const hub = new CallHub();
  const recorder = new CallRecorder(prisma, hub);

  // Antes da conferência de origem: o mock atende qualquer site
  app.use('/mock', mockRouter(prisma, recorder));

  app.use((_req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
  const isAllowed = (origin: string | undefined) => !origin || config.allowedOrigins.includes(origin);
  app.use(cors({ origin: (origin, callback) => callback(null, isAllowed(origin)), exposedHeaders: 'Content-Disposition' }));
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
  app.use(publicAccountRoutes(prisma, config, limits));

  // Daqui para baixo, tudo exige sessão
  app.use(authenticate(prisma, config.jwtSecret));
  app.use(accountRoutes(prisma, config, hub));
  app.use(transferRoutes(prisma));
  app.use(projectRoutes(prisma, projectId => {
    hub.closeProject(projectId);
    recorder.forget(projectId);
  }));
  app.use(routeRoutes(prisma));
  app.use(callRoutes(prisma, hub, recorder));
  app.use(() => { throw notFound(); });
  app.use(errorHandler);

  const close = async () => {
    hub.close();
    limits.login.close();
    limits.register.close();
    await recorder.close();
  };
  return { app, hub, recorder, close };
}
