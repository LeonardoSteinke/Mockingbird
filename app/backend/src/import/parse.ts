import { CORE_SCHEMA, load, mergeTag } from 'js-yaml';
import { z } from 'zod';
import { ApiError } from '../errors.js';
import { parse as validate } from '../http.js';
import { MAX_BODY_BYTES, METHODS, routeInput, type RouteInput } from '../schemas.js';
import { readOpenApi } from './openapi.js';
import { TooMuchWork } from './sample.js';

export type SkipReason = 'ROUTE_EXISTS' | 'UNSUPPORTED_METHOD' | 'INVALID_ROUTE';
export type Skipped = { method: string; path: string; reason: SkipReason };
export type ParsedImport = { name: string; description: string | null; routes: RouteInput[]; skipped: Skipped[] };

const MAX_CONTENT_BYTES = 5 * 1024 * 1024;
const MAX_ROUTES = 500;
/** Uma âncora YAML repete o mesmo corpo de graça no arquivo, mas não no banco. */
const MAX_TOTAL_BYTES = 10 * MAX_BODY_BYTES;

const invalid = (message: string) => new ApiError('INVALID_IMPORT', message, 'content');
const tooLarge = (message: string) => new ApiError('TOO_LARGE', message, 'content');

export type JsonObject = Record<string, unknown>;
export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readContent(content: string): unknown {
  const text = content.replace(/^\ufeff/, '');
  if (/^\s*[{[]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      // YAML também pode começar com chave: tenta como YAML
    }
  }
  try {
    return load(text, {
      schema: CORE_SCHEMA.withTags(mergeTag), maxDepth: 200, maxAliases: 10_000, maxTotalMergeKeys: 10_000,
    });
  } catch {
    throw invalid('The file is not valid JSON or YAML');
  }
}

const limitText = (value: unknown, max: number) =>
  (typeof value === 'string' ? value.replaceAll('\0', '').trim().slice(0, max).trim() : '');

const nativeFile = z.object({ routes: z.array(z.unknown()) });

/** Lê um arquivo nosso ou OpenAPI. Não grava nada e nunca busca endereço externo. */
export function parseImport(content: string): ParsedImport {
  if (Buffer.byteLength(content) > MAX_CONTENT_BYTES) throw tooLarge('The file must have at most 5 MB');
  const file = readContent(content);
  if (!isObject(file)) throw invalid('The file is not a Mockingbird export or an OpenAPI document');

  let candidates: { method: string; path: string; route: unknown }[];
  let about: JsonObject = file;
  if (file.mockingbird !== undefined) {
    const native = nativeFile.safeParse(file);
    if (file.mockingbird !== 1) throw invalid('This Mockingbird file version is not supported');
    if (!native.success) throw invalid('The file has no list of routes');
    if (native.data.routes.length > MAX_ROUTES) throw tooLarge(`The file must have at most ${MAX_ROUTES} routes`);
    candidates = native.data.routes.map(route => ({
      method: isObject(route) ? limitText(route.method, 20) : '',
      path: isObject(route) ? limitText(route.path, 2048) : '',
      // Rotas antigas podem ter nome maior que o limite de hoje
      route: isObject(route) && typeof route.name === 'string' ? { ...route, name: limitText(route.name, 100) } : route,
    }));
  } else if (/^3\.[01](\.|$)/.test(String(file.openapi))) {
    try {
      candidates = readOpenApi(file, MAX_ROUTES, () => tooLarge(`The file must have at most ${MAX_ROUTES} routes`));
    } catch (error) {
      if (error instanceof TooMuchWork) throw tooLarge('The file is too complex');
      throw error;
    }
    about = isObject(file.info) ? { name: file.info.title, description: file.info.description } : {};
  } else {
    throw invalid('Only Mockingbird exports and OpenAPI 3.0 or 3.1 documents are supported');
  }

  const routes: RouteInput[] = [];
  const skipped: Skipped[] = [];
  let bytes = 0;
  for (const { method, path, route } of candidates) {
    if (!(METHODS as readonly string[]).includes(method.toUpperCase())) {
      skipped.push({ method, path, reason: 'UNSUPPORTED_METHOD' });
      continue;
    }
    try {
      const parsed = validate(routeInput, route);
      bytes += Buffer.byteLength(JSON.stringify(parsed.headers)) + parsed.path.length
        + parsed.responses.reduce((sum, response) => sum + Buffer.byteLength(response.body), 0);
      routes.push(parsed);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      skipped.push({ method, path, reason: 'INVALID_ROUTE' });
    }
    if (bytes > MAX_TOTAL_BYTES) throw tooLarge('The routes in this file are too large');
  }
  return {
    name: limitText(about.name, 100),
    description: limitText(about.description, 500) || null,
    routes,
    skipped,
  };
}
