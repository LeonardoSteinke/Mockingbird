import express, { type Request } from 'express';
import type { z } from 'zod';
import { ApiError, notFound } from './errors.js';

/** Corpo comum da API. */
export const smallBody = express.json({ limit: '100kb' });
/** Rotas e respostas: um corpo de 1 MB cresce quando vira texto dentro de JSON. */
export const routeBody = express.json({ limit: '2500kb' });
/** Só a importação: arquivo de até 5 MB (conferido depois), também escapado. */
export const importBody = express.json({ limit: '11mb' });

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const field = issue.path.join('.') || undefined;
  const tooLarge = issue.code === 'custom' && issue.params?.tooLarge;
  throw new ApiError(tooLarge ? 'TOO_LARGE' : 'INVALID_INPUT', `${field ?? 'body'}: ${issue.message}`, field);
}

/** Id da URL; o que não couber num inteiro do banco simplesmente não existe. */
export function idParam(req: Request, name = 'id'): number {
  const value = String(req.params[name]);
  const id = /^\d{1,10}$/.test(value) ? Number(value) : 0;
  if (id < 1 || id > 2_147_483_647) throw notFound();
  return id;
}
