import type { PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { currentUser } from './auth.js';
import { ApiError, notFound } from './errors.js';
import { idParam, parse, routeBody, smallBody } from './http.js';
import { copyPath } from './paths.js';
import { withProjectLock } from './projectLock.js';
import { ownedProject } from './projects.js';
import {
  insertRoutes, ownedRoute, publicRoute, routeData, routeExists, takenRoutes, withResponses, type StoredRoute,
} from './routeStore.js';
import {
  activeInput, MAX_RESPONSES, newResponseInput, orderInput, responsePatch, routeInput, routePatch, type RouteInput,
} from './schemas.js';

/** Mantém `order` igual à posição na lista: só grava as respostas que mudam de lugar. */
const renumber = (responses: StoredRoute['responses'], position: (index: number) => number) =>
  responses.map(({ id, order }, i) => ({ id, order, next: position(i) }))
    .filter(({ order, next }) => order !== next)
    .map(({ id, next }) => ({ where: { id }, data: { order: next } }));

export function routeRoutes(prisma: PrismaClient) {
  const router = Router();

  const load = async (id: number) =>
    publicRoute(await prisma.endpoint.findUniqueOrThrow({ where: { id }, include: withResponses }));

  const create = async (projectId: number, input: RouteInput) => {
    const [id] = await prisma.$transaction(tx => insertRoutes(tx, projectId, [input]));
    return load(id!);
  };

  /** Confere o dono e relê a rota já com as escritas do projeto em fila. */
  const change = async (res: Response, id: number, task: (route: StoredRoute) => Promise<unknown>) => {
    const userId = currentUser(res).id;
    const { projectId } = await ownedRoute(prisma, userId, id);
    return withProjectLock(projectId, async () => {
      await task(await ownedRoute(prisma, userId, id));
      return load(id);
    });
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
    const routes = await prisma.endpoint.findMany({
      where: { projectId }, include: withResponses, orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
    res.json(routes.map(publicRoute));
  });

  router.post('/projects/:id/routes', routeBody, async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const input = parse(routeInput, req.body);
    res.status(201).json(await withProjectLock(projectId, async () => {
      if ((await takenRoutes(prisma, projectId)).has(input)) throw routeExists();
      return create(projectId, input);
    }));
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
    res.json(await change(res, idParam(req), async route => {
      const next = { method: input.method ?? route.method, path: input.path ?? route.path };
      // Rotas antigas em conflito entre si continuam editáveis, desde que o endereço não mude
      const moved = next.method !== route.method || next.path !== route.path;
      if (moved && (await takenRoutes(prisma, route.projectId, route.id)).has(next)) throw routeExists();
      await prisma.endpoint.update({ where: { id: route.id }, data: routeData(input) });
    }));
  });

  router.delete('/routes/:id', async (req, res) => {
    const { id, projectId } = await ownedRoute(prisma, currentUser(res).id, idParam(req));
    await withProjectLock(projectId, () => prisma.endpoint.delete({ where: { id } }));
    res.status(204).end();
  });

  router.post('/routes/:id/duplicate', async (req, res) => {
    const userId = currentUser(res).id;
    const { projectId } = await ownedRoute(prisma, userId, idParam(req));
    res.status(201).json(await withProjectLock(projectId, async () => {
      const route = await ownedRoute(prisma, userId, idParam(req));
      const { method, name, delay, authType, authValue, headers, responses, activeResponseId } = publicRoute(route);
      const taken = await takenRoutes(prisma, projectId);
      let n = 1;
      while (taken.has({ method, path: copyPath(route.path, n) })) n++;
      const path = copyPath(route.path, n);
      if (path.length > 2048) throw new ApiError('INVALID_INPUT', 'path: too long to duplicate', 'path');
      return create(projectId, {
        method: method as RouteInput['method'],
        path, name, delay, authType: authType as RouteInput['authType'], authValue, headers,
        responses: responses.map(({ name, statusCode, body }) => ({ name, statusCode, body })),
        activeIndex: Math.max(0, responses.findIndex(response => response.id === activeResponseId)),
      });
    }));
  });

  router.put('/routes/:id/active', smallBody, async (req, res) => {
    const { responseId } = parse(activeInput, req.body);
    res.json(await change(res, idParam(req), async route => {
      if (!route.responses.some(response => response.id === responseId)) throw notFound();
      await prisma.endpoint.update({ where: { id: route.id }, data: { activeResponseId: responseId } });
    }));
  });

  router.post('/routes/:id/responses', routeBody, async (req, res) => {
    const { body, order = MAX_RESPONSES, ...input } = parse(newResponseInput, req.body);
    res.status(201).json(await change(res, idParam(req), async route => {
      if (route.responses.length >= MAX_RESPONSES)
        throw new ApiError('INVALID_INPUT', `A route can have at most ${MAX_RESPONSES} responses`);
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
    }));
  });

  router.patch('/responses/:id', routeBody, async (req, res) => {
    const { id, endpointId } = await ownedResponse(req, res);
    const { body, ...input } = parse(responsePatch, req.body);
    res.json(await change(res, endpointId, () => prisma.endpoint.update({
      where: { id: endpointId },
      // O Prisma não atualiza a data da rota quando só a resposta muda
      data: { updatedAt: new Date(), responses: { update: { where: { id }, data: { ...input, responseBody: body } } } },
    })));
  });

  router.delete('/responses/:id', async (req, res) => {
    const { id, endpointId } = await ownedResponse(req, res);
    res.json(await change(res, endpointId, async route => {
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
    }));
  });

  return router;
}
