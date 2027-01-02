import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { currentUser } from './auth.js';
import { ApiError } from './errors.js';
import { idParam, importBody, parse } from './http.js';
import type { ParsedImport, Skipped } from './import/parse.js';
import { readImport } from './import/run.js';
import type { Limits } from './limits.js';
import { withLock, withProjectLock } from './projectLock.js';
import { accountBytesOf, assertAccountRoom, assertProjectCount, assertRoom, assertRouteCount, bytesOf } from './projectSize.js';
import { ownedProject, publicProject } from './projects.js';
import { RateLimiter } from './rateLimit.js';
import { activeIndex, insertRoutes, takenRoutes } from './routeStore.js';
import { projectRoutesJson, sendPieces } from './routeStream.js';
import { importInput, type RouteInput } from './schemas.js';

/** Um arquivo no limite tem milhares de linhas para gravar. */
const TRANSACTION = { maxWait: 10_000, timeout: 60_000 };

export function transferRoutes(prisma: PrismaClient, limits?: Limits, imports?: RateLimiter) {
  const router = Router();

  /** Antes de receber o arquivo: um por vez em cada conta. */
  const importing = new Set<number>();
  const oneAtATime: RequestHandler = (_req, res, next) => {
    const { id } = currentUser(res);
    if (importing.has(id) || imports?.hit(String(id))) throw new ApiError('RATE_LIMITED', 'Too many imports. Try again later.');
    importing.add(id);
    res.once('close', () => importing.delete(id));
    next();
  };

  /** Separa o que entra do que já existe, no projeto ou no próprio arquivo. */
  const select = async (file: ParsedImport, projectId: number) => {
    const taken = await takenRoutes(prisma, projectId);
    const routes: RouteInput[] = [];
    const skipped: Skipped[] = [...file.skipped];
    for (const route of file.routes) {
      if (taken.has(route)) {
        skipped.push({ method: route.method, path: route.path, reason: 'ROUTE_EXISTS' });
      } else {
        taken.add(route);
        routes.push(route);
      }
    }
    return { routes, skipped };
  };

  router.post('/projects/import', oneAtATime, importBody, async (req, res) => {
    const input = parse(importInput, req.body);
    const file = await readImport(input.content);
    // O projeto 0 não existe: só tira repetidas do próprio arquivo
    const { routes, skipped } = await select(file, 0);
    const userId = currentUser(res).id;
    if (limits && routes.length > limits.routes) throw new ApiError('LIMIT_REACHED', 'Too many routes');
    const project = await withLock(`user ${userId}`, async () => {
      await assertProjectCount(prisma, userId, limits);
      await assertAccountRoom(prisma, userId, accountBytesOf(routes), limits);
      return prisma.$transaction(async tx => {
      const created = await tx.project.create({
        data: {
          name: input.name ?? (file.name || 'Imported project'), description: file.description,
          token: randomUUID(), userId,
        },
      });
      await insertRoutes(tx, created.id, routes);
      return created;
      }, TRANSACTION);
    });
    res.status(201).json({ project: publicProject(project), created: routes.length, skipped });
  });

  router.post('/projects/:id/import', oneAtATime, importBody, async (req, res) => {
    const project = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const file = await readImport(parse(importInput, req.body).content);
    res.json(await withProjectLock(project.id, async () => {
      const { routes, skipped } = await select(file, project.id);
      await assertRoom(prisma, project.id, bytesOf(routes.flatMap(route => route.responses)));
      await assertRouteCount(prisma, project.id, routes.length, limits);
      await assertAccountRoom(prisma, currentUser(res).id, accountBytesOf(routes), limits);
      await prisma.$transaction(tx => insertRoutes(tx, project.id, routes), TRANSACTION);
      return { project: publicProject(project), created: routes.length, skipped };
    }));
  });

  router.get('/projects/:id/export', async (req, res) => {
    const project = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const slug = project.name.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    const about = JSON.stringify({ mockingbird: 1, name: project.name, description: project.description });
    const routes = projectRoutesJson(prisma, project.id, {
      route: route => ({
        method: route.method, path: route.path, name: route.name, delay: route.delay,
        authType: route.authType, authValue: route.authValue, headers: route.headers, activeIndex: activeIndex(route),
      }),
      response: ({ name, statusCode, body }) => ({ name, statusCode, body }),
    });
    await sendPieces(res, `${about.slice(0, -1)},"routes":[\n`, routes, '\n]}\n',
      `${slug || 'project'}.mockingbird.json`);
  });

  return router;
}
