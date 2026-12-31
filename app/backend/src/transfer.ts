import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { currentUser } from './auth.js';
import { idParam, importBody, parse } from './http.js';
import type { ParsedImport, Skipped } from './import/parse.js';
import { readImport } from './import/run.js';
import { withProjectLock } from './projectLock.js';
import { ownedProject, publicProject } from './projects.js';
import { insertRoutes, publicRoute, takenRoutes, withResponses } from './routeStore.js';
import { importInput, type RouteInput } from './schemas.js';

/** Um arquivo no limite tem milhares de linhas para gravar. */
const TRANSACTION = { maxWait: 10_000, timeout: 60_000 };

export function transferRoutes(prisma: PrismaClient) {
  const router = Router();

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

  router.post('/projects/import', importBody, async (req, res) => {
    const input = parse(importInput, req.body);
    const file = await readImport(input.content);
    // O projeto 0 não existe: só tira repetidas do próprio arquivo
    const { routes, skipped } = await select(file, 0);
    const project = await prisma.$transaction(async tx => {
      const created = await tx.project.create({
        data: {
          name: input.name ?? (file.name || 'Imported project'), description: file.description,
          token: randomUUID(), userId: currentUser(res).id,
        },
      });
      await insertRoutes(tx, created.id, routes);
      return created;
    }, TRANSACTION);
    res.status(201).json({ project: publicProject(project), created: routes.length, skipped });
  });

  router.post('/projects/:id/import', importBody, async (req, res) => {
    const project = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const file = await readImport(parse(importInput, req.body).content);
    res.json(await withProjectLock(project.id, async () => {
      const { routes, skipped } = await select(file, project.id);
      await prisma.$transaction(tx => insertRoutes(tx, project.id, routes), TRANSACTION);
      return { project: publicProject(project), created: routes.length, skipped };
    }));
  });

  router.get('/projects/:id/export', async (req, res) => {
    const project = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const routes = await prisma.endpoint.findMany({
      where: { projectId: project.id }, include: withResponses, orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
    const file = {
      mockingbird: 1,
      name: project.name,
      description: project.description,
      routes: routes.map(publicRoute).map(route => ({
        method: route.method, path: route.path, name: route.name, delay: route.delay,
        authType: route.authType, authValue: route.authValue, headers: route.headers,
        responses: route.responses.map(({ name, statusCode, body }) => ({ name, statusCode, body })),
        activeIndex: Math.max(0, route.responses.findIndex(response => response.id === route.activeResponseId)),
      })),
    };
    const slug = project.name.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    res.attachment(`${slug || 'project'}.mockingbird.json`).type('json').send(JSON.stringify(file, null, 2));
  });

  return router;
}
