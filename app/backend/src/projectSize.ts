import type { Prisma, PrismaClient } from '@prisma/client';
import { ApiError } from './errors.js';
import type { Limits } from './limits.js';

export const MAX_PROJECT_BYTES = 50 * 1024 * 1024;

export const bytesOf = (responses: { body: string }[]) =>
  responses.reduce((sum, { body }) => sum + Buffer.byteLength(body), 0);

const sum = (rows: { size: number | bigint | null }[]) => Number(rows[0]?.size ?? 0);

export const responseBytes = async (prisma: PrismaClient, id: number) =>
  sum(await prisma.$queryRaw`SELECT OCTET_LENGTH("responseBody") AS "size" FROM "Response" WHERE "id" = ${id}`);

export const routeBytes = async (prisma: PrismaClient, id: number) =>
  sum(await prisma.$queryRaw`SELECT SUM(OCTET_LENGTH("responseBody")) AS "size" FROM "Response" WHERE "endpointId" = ${id}`);

/**
 * Teto das respostas de um projeto, conferido com as escritas dele em fila.
 * Projeto antigo acima do teto continua respondendo e pode diminuir; só não cresce.
 */
export async function assertRoom(prisma: PrismaClient | Prisma.TransactionClient, projectId: number, added: number) {
  if (added <= 0) return;
  const used = sum(await prisma.$queryRaw`
    SELECT SUM(OCTET_LENGTH(r."responseBody")) AS "size" FROM "Response" r
    JOIN "Endpoint" e ON e."id" = r."endpointId" WHERE e."projectId" = ${projectId}`);
  if (used + added > MAX_PROJECT_BYTES)
    throw new ApiError('TOO_LARGE', 'The responses of a project can have at most 50 MB in total');
}

type RouteSize = { path?: string; headers?: object; authValue?: string; responses?: { body: string }[] };
/** O que uma rota ocupa além dos corpos conta também: cabeçalhos podem ter centenas de KB. */
export const accountBytesOf = (routes: RouteSize[]) => routes.reduce((total, { path = '', headers, authValue = '', responses = [] }) =>
  total + bytesOf(responses) + Buffer.byteLength(path) + Buffer.byteLength(authValue) + (headers ? Buffer.byteLength(JSON.stringify(headers)) : 0), 0);

/** Teto da conta inteira, só no modo público. */
export async function assertAccountRoom(prisma: PrismaClient, userId: number, added: number, limits: Limits | undefined) {
  if (!limits || added <= 0) return;
  const bodies = sum(await prisma.$queryRaw`
    SELECT SUM(OCTET_LENGTH(r."responseBody")) AS "size" FROM "Response" r
    JOIN "Endpoint" e ON e."id" = r."endpointId" JOIN "Project" p ON p."id" = e."projectId" WHERE p."userId" = ${userId}`);
  const routes = sum(await prisma.$queryRaw`
    SELECT SUM(OCTET_LENGTH(e."path") + OCTET_LENGTH(COALESCE(e."headers", '')) + OCTET_LENGTH(COALESCE(e."authValue", ''))) AS "size"
    FROM "Endpoint" e JOIN "Project" p ON p."id" = e."projectId" WHERE p."userId" = ${userId}`);
  if (bodies + routes + added > limits.accountBytes)
    throw new ApiError('LIMIT_REACHED', 'This account has reached its storage limit');
}

export async function assertRouteCount(prisma: PrismaClient, projectId: number, added: number, limits: Limits | undefined) {
  if (limits && added > 0 && await prisma.endpoint.count({ where: { projectId } }) + added > limits.routes)
    throw new ApiError('LIMIT_REACHED', `A project can have at most ${limits.routes} routes`);
}

export async function assertProjectCount(prisma: PrismaClient, userId: number, limits: Limits | undefined) {
  if (limits && await prisma.project.count({ where: { userId } }) >= limits.projects)
    throw new ApiError('LIMIT_REACHED', `An account can have at most ${limits.projects} projects`);
}
