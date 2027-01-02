import type { PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { currentUser } from './auth.js';
import { ApiError, notFound } from './errors.js';
import { idParam, parse, routeBody, smallBody } from './http.js';
import type { Limits } from './limits.js';
import { copyPath } from './paths.js';
import { withProjectLock } from './projectLock.js';
import { accountBytesOf, assertAccountRoom, assertRoom, assertRouteCount, bytesOf, responseBytes, routeBytes } from './projectSize.js';
import { ownedProject } from './projects.js';
import {
  insertRoutes, ownedRoute, publicRoute, routeData, routeExists, takenRoutes, type StoredRoute,
} from './routeStore.js';
import { projectRoutesJson, sendPieces, sendRoute } from './routeStream.js';
import {
  activeInput, MAX_RESPONSES, newResponseInput, orderInput, responsePatch, routeInput, routePatch, type RouteInput,
} from './schemas.js';

/** Mantém `order` igual à posição na lista: só grava as respostas que mudam de lugar. */
const renumber = (responses: StoredRoute['responses'], position: (index: number) => number) =>
  responses.map(({ id, order }, i) => ({ id, order, next: position(i) }))
    .filter(({ order, next }) => order !== next)
    .map(({ id, next }) => ({ where: { id }, data: { order: next } }));

export function routeRoutes(prisma: PrismaClient, limits?: Limits) {
  const router = Router();
  const accountRoom = (res: Response, added: number) => assertAccountRoom(prisma, currentUser(res).id, added, limits);

  /** Confere o dono, relê a rota já com as escritas do projeto em fila, muda e devolve a rota. */
  const change = async (res: Response, id: number, task: (route: StoredRoute) => Promise<unknown>) => {
    const userId = currentUser(res).id;
    const { projectId } = await ownedRoute(prisma, userId, id);
    await withProjectLock(projectId, async () => task(await ownedRoute(prisma, userId, id)));
    await sendRoute(prisma, res, id);
  };

  const ownedResponse = async (req: Request, res: Response) => {
    const response = await prisma.response.findFirst({
      where: { id: idParam(req), endpoint: { project: { userId: currentUser(res).id } } },
      select: { id: true, endpointId: true },
    });
    if (!response) throw notFound();
    return response;
  };

  router.get('/projects/:id/routes', async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    await sendPieces(res, '[', projectRoutesJson(prisma, projectId), ']');
  });

  router.post('/projects/:id/routes', routeBody, async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const input = parse(routeInput, req.body);
    const [id] = await withProjectLock(projectId, async () => {
      if ((await takenRoutes(prisma, projectId)).has(input)) throw routeExists();
      await assertRouteCount(prisma, projectId, 1, limits);
      await assertRoom(prisma, projectId, bytesOf(input.responses));
      await accountRoom(res, accountBytesOf([input]));
      return prisma.$transaction(tx => insertRoutes(tx, projectId, [input]));
    });
    await sendRoute(prisma, res.status(201), id!);
  });

  router.put('/projects/:id/routes/order', smallBody, async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const { ids } = parse(orderInput, req.body);
    await withProjectLock(projectId, async () => {
      const routes = await prisma.endpoint.findMany({ where: { projectId }, select: { id: true } });
      const wanted = new Set(ids);
      if (wanted.size !== ids.length || ids.length !== routes.length || !routes.every(route => wanted.has(route.id)))
        throw new ApiError('INVALID_INPUT', 'ids: must list every route of the project once', 'ids');
      await prisma.$transaction(ids.map((id, order) =>
        prisma.endpoint.update({ where: { id }, data: { order }, select: { id: true } })));
    });
    res.status(204).end();
  });

  router.patch('/routes/:id', routeBody, async (req, res) => {
    const input = parse(routePatch, req.body);
    await change(res, idParam(req), async route => {
      const next = { method: input.method ?? route.method, path: input.path ?? route.path };
      // Rotas antigas em conflito entre si continuam editáveis, desde que o endereço não mude
      const moved = next.method !== route.method || next.path !== route.path;
      if (moved && (await takenRoutes(prisma, route.projectId, route.id)).has(next)) throw routeExists();
      await accountRoom(res, accountBytesOf([input]));
      await prisma.endpoint.update({ where: { id: route.id }, data: routeData(input) });
    });
  });

  router.delete('/routes/:id', async (req, res) => {
    const { id, projectId } = await ownedRoute(prisma, currentUser(res).id, idParam(req));
    await withProjectLock(projectId, () => prisma.endpoint.delete({ where: { id } }));
    res.status(204).end();
  });

  router.post('/routes/:id/duplicate', async (req, res) => {
    const userId = currentUser(res).id;
    const { projectId } = await ownedRoute(prisma, userId, idParam(req));
    const copyId = await withProjectLock(projectId, async () => {
      const route = await ownedRoute(prisma, userId, idParam(req));
      const { method, name, delay, authType, authValue, headers, responses, activeResponseId } = publicRoute(route);
      const taken = await takenRoutes(prisma, projectId);
      let n = 1;
      while (taken.has({ method, path: copyPath(route.path, n) })) n++;
      const path = copyPath(route.path, n);
      if (path.length > 2048) throw new ApiError('INVALID_INPUT', 'path: too long to duplicate', 'path');
      await assertRouteCount(prisma, projectId, 1, limits);
      const bodies = await routeBytes(prisma, route.id);
      await assertRoom(prisma, projectId, bodies);
      await accountRoom(res, bodies + accountBytesOf([{ path, headers, authValue }]));
      return prisma.$transaction(async tx => {
        const [id] = await insertRoutes(tx, projectId, [{
          method: method as RouteInput['method'],
          path, name, delay, authType: authType as RouteInput['authType'], authValue, headers, responses: [], activeIndex: 0,
        }]);
        // Uma por vez e dentro do banco: os corpos não passam pela memória do servidor
        for (const [order, response] of responses.entries()) {
          const copy = await tx.response.create({
            data: { name: response.name, statusCode: response.statusCode, order, responseBody: '', endpointId: id! }, select: { id: true },
          });
          await tx.$executeRaw`UPDATE "Response" SET "responseBody" = (SELECT "responseBody" FROM "Response" WHERE "id" = ${response.id}) WHERE "id" = ${copy.id}`;
          if (response.id === activeResponseId)
            await tx.endpoint.update({ where: { id: id! }, data: { activeResponseId: copy.id }, select: { id: true } });
        }
        return id!;
      }, { timeout: 60_000 });
    });
    await sendRoute(prisma, res.status(201), copyId);
  });

  router.put('/routes/:id/active', smallBody, async (req, res) => {
    const { responseId } = parse(activeInput, req.body);
    await change(res, idParam(req), async route => {
      if (!route.responses.some(response => response.id === responseId)) throw notFound();
      await prisma.endpoint.update({ where: { id: route.id }, data: { activeResponseId: responseId } });
    });
  });

  router.post('/routes/:id/responses', routeBody, async (req, res) => {
    const { body, order = MAX_RESPONSES, ...input } = parse(newResponseInput, req.body);
    await change(res.status(201), idParam(req), async route => {
      if (route.responses.length >= MAX_RESPONSES)
        throw new ApiError('INVALID_INPUT', `A route can have at most ${MAX_RESPONSES} responses`);
      await assertRoom(prisma, route.projectId, Buffer.byteLength(body));
      await accountRoom(res, Buffer.byteLength(body));
      const position = Math.min(order, route.responses.length);
      await prisma.endpoint.update({
        where: { id: route.id },
        data: {
          updatedAt: new Date(),
          responses: {
            update: renumber(route.responses, i => (i < position ? i : i + 1)),
            create: { ...input, responseBody: body, order: position },
          },
        },
      });
    });
  });

  router.patch('/responses/:id', routeBody, async (req, res) => {
    const { id, endpointId } = await ownedResponse(req, res);
    const { body, ...input } = parse(responsePatch, req.body);
    await change(res, endpointId, async ({ projectId }) => {
      if (body !== undefined) {
        const added = Buffer.byteLength(body) - await responseBytes(prisma, id);
        await assertRoom(prisma, projectId, added);
        await accountRoom(res, added);
      }
      await prisma.endpoint.update({
        where: { id: endpointId },
        // O Prisma não atualiza a data da rota quando só a resposta muda
        data: { updatedAt: new Date(), responses: { update: { where: { id }, data: { ...input, responseBody: body } } } },
      });
    });
  });

  router.delete('/responses/:id', async (req, res) => {
    const { id, endpointId } = await ownedResponse(req, res);
    await change(res, endpointId, async route => {
      const rest = route.responses.filter(response => response.id !== id);
      if (rest.length === route.responses.length) throw notFound();
      if (rest.length === 0) throw new ApiError('LAST_RESPONSE', 'A route needs at least one response');
      const activeId = publicRoute(route).activeResponseId;
      await prisma.endpoint.update({
        where: { id: endpointId },
        data: {
          activeResponseId: activeId === id ? rest[0]!.id : activeId,
          responses: { delete: { id }, update: renumber(rest, i => i) },
        },
      });
    });
  });

  return router;
}
