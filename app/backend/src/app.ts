import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express from 'express';
import { accountRoutes, publicAccountRoutes } from './accounts.js';
import { authenticate, currentUser } from './auth.js';
import { BodyBudget } from './bodyBudget.js';
import { CallHub } from './callHub.js';
import { CallRecorder } from './callRecorder.js';
import { callRoutes } from './calls.js';
import type { Config } from './config.js';
import { ApiError, errorHandler, notFound } from './errors.js';
import { identityRoutes, publicIdentityRoutes } from './identities.js';
import { mockRouter } from './mock.js';
import { projectRoutes } from './projects.js';
import { RateLimiter } from './rateLimit.js';
import { routeRoutes } from './routes.js';
import { clientKey, isProbe, Shield } from './shield.js';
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
  const quota = config.limits;
  const perMinute = (max: number | undefined) => (max === undefined ? undefined : new RateLimiter(max, 60_000));
  const apiCalls = perMinute(quota?.apiPerMinute);
  const mockCalls = perMinute(quota?.mockPerMinute);
  const imports = quota && new RateLimiter(quota.importsPerHour, 60 * 60 * 1000);
  const shield = quota && new Shield();
  const budget = new BodyBudget(32 * 1024 * 1024, 11 * 1024 * 1024);
  const hub = new CallHub();
  const recorder = new CallRecorder(prisma, hub, { keepBytes: quota?.callBytes });

  if (shield) app.use((req, res, next) => {
    const key = clientKey(req);
    if (!req.path.startsWith('/mock/') && isProbe(req.path)) shield.strike(key, 50, 'probing');
    const seconds = shield.blockedFor(key);
    if (seconds === 0) return next();
    res.set('Retry-After', String(seconds)).status(429).json({ error: 'Too many attempts. Try again later.', code: 'RATE_LIMITED' });
  });

  // Antes da conferência de origem: o mock atende qualquer site
  app.use('/mock', mockRouter(prisma, recorder, quota, mockCalls));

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
  const isFull = async () => config.maxAccounts !== undefined && await prisma.user.count() >= config.maxAccounts;
  app.use(publicAccountRoutes(prisma, config, limits, isFull, shield));
  app.use(publicIdentityRoutes(prisma, config, limits, isFull, shield));

  // Daqui para baixo, tudo exige sessão
  app.use(authenticate(prisma, config.jwtSecret));
  app.use((req, res, next) => {
    if (apiCalls?.hit(String(currentUser(res).id))) {
      shield?.strike(clientKey(req), 1, 'requests');
      throw new ApiError('RATE_LIMITED', 'Too many requests. Wait a minute.');
    }
    if (!budget.take(req, res)) throw new ApiError('RATE_LIMITED', 'The server is receiving too much data. Try again.');
    next();
  });
  app.use(accountRoutes(prisma, config, hub, recorder));
  app.use(identityRoutes(prisma, config));
  app.use(transferRoutes(prisma, quota, imports));
  app.use(projectRoutes(prisma, projectId => {
    hub.closeProject(projectId);
    recorder.forget(projectId);
  }, quota));
  app.use(routeRoutes(prisma, quota));
  app.use(callRoutes(prisma, hub, recorder, quota));
  app.use(() => { throw notFound(); });
  app.use(errorHandler);

  const close = async () => {
    hub.close();
    limits.login.close();
    limits.register.close();
    for (const open of [apiCalls, mockCalls, imports, shield]) open?.close();
    await recorder.close();
  };
  return { app, hub, recorder, close };
}
