import type { Endpoint, Prisma, PrismaClient, Response } from '@prisma/client';
import { ApiError, notFound } from './errors.js';
import { readMockHeaders } from './mockHeaders.js';
import { pathShape } from './paths.js';
import type { RouteInput } from './schemas.js';

/** Sem os corpos: uma rota pode ter 50 MB deles, e quase nada aqui precisa lê-los. */
export type StoredRoute = Endpoint & { responses: Omit<Response, 'responseBody'>[] };

export const withResponses = {
  responses: { omit: { responseBody: true }, orderBy: [{ order: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.EndpointInclude;

const AUTH_TYPES = ['bearer', 'basic'];

export function publicRoute(route: StoredRoute) {
  const active = route.responses.find(response => response.id === route.activeResponseId) ?? route.responses[0];
  return {
    id: route.id,
    projectId: route.projectId,
    name: route.name ?? '',
    method: route.method,
    path: route.path,
    delay: route.delay,
    authType: AUTH_TYPES.includes(route.authType ?? '') ? route.authType! : 'none',
    authValue: route.authValue ?? '',
    headers: readMockHeaders(route.headers),
    order: route.order,
    activeResponseId: active?.id ?? 0,
    responses: route.responses.map(({ id, name, statusCode, order }) => ({ id, name, statusCode, order })),
    updatedAt: route.updatedAt,
  };
}
export type PublicRoute = ReturnType<typeof publicRoute>;
export type PublicResponse = PublicRoute['responses'][number] & { body: string };

/** Posição da resposta que está respondendo. */
export const activeIndex = ({ responses, activeResponseId }: PublicRoute) =>
  Math.max(0, responses.findIndex(({ id }) => id === activeResponseId));

/** Campos da rota no formato do banco; sem valor de autenticação guarda nulo, que nunca confere. */
export function routeData<T extends Partial<Pick<RouteInput, 'authValue' | 'headers'>>>(input: T) {
  const { authValue, headers, ...rest } = input;
  return {
    ...rest,
    ...(authValue !== undefined && { authValue: authValue || null }),
    ...(headers !== undefined && { headers: JSON.stringify(headers) }),
  };
}

export async function ownedRoute(prisma: PrismaClient, userId: number, id: number): Promise<StoredRoute> {
  const route = await prisma.endpoint.findFirst({ where: { id, project: { userId } }, include: withResponses });
  if (!route) throw notFound();
  return route;
}

const routeKey = (route: { method: string; path: string }) => `${route.method} ${pathShape(route.path)}`;

/** Formas já ocupadas no projeto. */
export async function takenRoutes(prisma: PrismaClient, projectId: number, exceptId?: number) {
  const routes = await prisma.endpoint.findMany({
    where: { projectId, id: { not: exceptId } }, select: { method: true, path: true },
  });
  const keys = new Set(routes.map(routeKey));
  return {
    has: (route: { method: string; path: string }) => keys.has(routeKey(route)),
    add: (route: { method: string; path: string }) => { keys.add(routeKey(route)); },
  };
}

export const routeExists = () =>
  new ApiError('ROUTE_EXISTS', 'A route with this method and path already exists', 'path');

/** Cria as rotas ao final da lista e devolve os ids, na mesma ordem. Conflitos já foram conferidos. */
export async function insertRoutes(tx: Prisma.TransactionClient, projectId: number, routes: RouteInput[]) {
  if (routes.length === 0) return [];
  const { _max } = await tx.endpoint.aggregate({ where: { projectId }, _max: { order: true } });
  const firstOrder = (_max.order ?? -1) + 1;
  const created = await tx.endpoint.createManyAndReturn({
    data: routes.map(({ responses: _responses, activeIndex: _activeIndex, ...route }, i) =>
      ({ ...routeData(route), projectId, order: firstOrder + i })),
    select: { id: true, order: true },
  });
  const ids: number[] = [];
  for (const { id, order } of created) ids[order - firstOrder] = id;

  const responses = routes.flatMap((route, i) => route.responses.map(({ body, ...response }, order) =>
    ({ ...response, order, responseBody: body, endpointId: ids[i]! })));
  const active = new Map(routes.map((route, i) => [ids[i]!, route.activeIndex]));
  for (let i = 0; i < responses.length; i += 200) {
    const saved = await tx.response.createManyAndReturn({
      data: responses.slice(i, i + 200), select: { id: true, endpointId: true, order: true },
    });
    for (const { id, endpointId, order } of saved) {
      if (active.get(endpointId) === order)
        await tx.endpoint.update({ where: { id: endpointId }, data: { activeResponseId: id }, select: { id: true } });
    }
  }
  return ids;
}
