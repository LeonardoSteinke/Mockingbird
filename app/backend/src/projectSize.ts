import type { Prisma, PrismaClient } from '@prisma/client';
import { ApiError } from './errors.js';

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
