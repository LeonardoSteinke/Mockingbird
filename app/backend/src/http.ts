import express from 'express';
import type { z } from 'zod';
import { ApiError } from './errors.js';

/** Corpo comum da API. */
export const smallBody = express.json({ limit: '100kb' });

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const field = issue.path.join('.') || undefined;
  const tooLarge = issue.code === 'custom' && issue.params?.tooLarge;
  throw new ApiError(tooLarge ? 'TOO_LARGE' : 'INVALID_INPUT', `${field ?? 'body'}: ${issue.message}`, field);
}
