import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { Response } from 'express';
import { notFound } from './errors.js';
import { publicRoute, withResponses, type PublicRoute, type PublicResponse } from './routeStore.js';

/** Quanto texto de respostas fica na memória por vez: um projeto antigo pode ter centenas de MB. */
const BATCH_BYTES = 2 * 1024 * 1024;
const BATCH_ROUTES = 50;

/** Que campos saem: a lista da API e o arquivo exportado são diferentes. */
export type Shape = { route: (route: PublicRoute) => object; response: (response: PublicResponse) => object };
const API: Shape = {
  route: ({ responses: _responses, ...route }) => route,
  response: ({ id, name, statusCode, body, order }) => ({ id, name, statusCode, body, order }),
};

/** Lê os corpos em lotes, na ordem em que serão pedidos. */
async function bodyReader(prisma: PrismaClient, ids: number[]) {
  const sizes = new Map<number, number>();
  if (ids.length > 0) {
    const rows = await prisma.$queryRaw<{ id: number; size: number | bigint }[]>`
      SELECT "id", OCTET_LENGTH("responseBody") AS "size" FROM "Response" WHERE "id" IN (${Prisma.join(ids)})`;
    for (const { id, size } of rows) sizes.set(Number(id), Number(size));
  }
  let next = 0;
  let bodies = new Map<number, string>();
  return async (id: number) => {
    if (next <= ids.indexOf(id)) {
      const batch: number[] = [];
      for (let bytes = 0; next < ids.length; next++) {
        bytes += sizes.get(ids[next]!) ?? 0;
        if (batch.length > 0 && bytes > BATCH_BYTES) break;
        batch.push(ids[next]!);
      }
      bodies = new Map();
      const found = await prisma.response.findMany({ where: { id: { in: batch } }, select: { id: true, responseBody: true } });
      for (const response of found) bodies.set(response.id, response.responseBody);
    }
    return bodies.get(id);
  };
}

/** As rotas em JSON, separadas por vírgula, sem nunca ter todas na memória. */
async function* routesJson(prisma: PrismaClient, ids: number[], shape: Shape = API) {
  let separator = '';
  for (let i = 0; i < ids.length; i += BATCH_ROUTES) {
    const chunk = ids.slice(i, i + BATCH_ROUTES);
    const stored = await prisma.endpoint.findMany({ where: { id: { in: chunk } }, include: withResponses });
    const routes = chunk.flatMap(id => stored.find(route => route.id === id) ?? []).map(publicRoute);
    const readBody = await bodyReader(prisma, routes.flatMap(route => route.responses.map(({ id }) => id)));
    for (const route of routes) {
      // Toda rota tem resposta: sem nenhuma, pode ter sido apagada depois de lida
      const first = route.responses[0];
      if ((!first || await readBody(first.id) === undefined)
        && !(await prisma.endpoint.findUnique({ where: { id: route.id }, select: { id: true } }))) continue;
      yield `${separator}${JSON.stringify(shape.route(route)).slice(0, -1)},"responses":[`;
      separator = '';
      for (const response of route.responses) {
        const body = await readBody(response.id);
        if (body === undefined) continue; // apagada durante a leitura
        yield separator + JSON.stringify(shape.response({ ...response, body }));
        separator = ',';
      }
      yield ']}';
      separator = ',\n';
    }
  }
}

/** Todas as rotas do projeto, na ordem da lista. Projeto apagado durante a leitura não passa por projeto vazio. */
export async function* projectRoutesJson(prisma: PrismaClient, projectId: number, shape?: Shape) {
  const routes = await prisma.endpoint.findMany({
    where: { projectId }, select: { id: true }, orderBy: [{ order: 'asc' }, { id: 'asc' }],
  });
  yield* routesJson(prisma, routes.map(({ id }) => id), shape);
  if (!(await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } }))) throw notFound();
}

async function* routeJson(prisma: PrismaClient, id: number) {
  let found = false;
  for await (const piece of routesJson(prisma, [id])) {
    found = true;
    yield piece;
  }
  if (!found) throw notFound();
}

/**
 * Envia no ritmo de quem recebe. Erro antes do primeiro byte vira uma resposta de
 * erro comum; no meio, corta a conexão: metade não passa por resposta inteira.
 */
export async function sendPieces(
  res: Response, before: string, pieces: AsyncIterable<string>, after: string, filename?: string,
) {
  async function* all() {
    // Junta os pedaços pequenos, para não haver uma escrita por resposta
    let buffer = before;
    for await (const piece of pieces) {
      buffer += piece;
      if (buffer.length < 64 * 1024) continue;
      yield buffer;
      buffer = '';
    }
    yield buffer + after;
  }
  const chunks = all();
  const first = await chunks.next();
  async function* started() {
    yield first.value!;
    yield* chunks;
  }
  res.type('json');
  if (filename) res.attachment(filename);
  try {
    await pipeline(Readable.from(started(), { highWaterMark: 1 }), res);
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : '';
    if (code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(error);
  }
}

export const sendRoute = (prisma: PrismaClient, res: Response, id: number) =>
  sendPieces(res, '', routeJson(prisma, id), '');
