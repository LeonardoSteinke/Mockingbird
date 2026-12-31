import type { ApiError } from '../errors.js';
import { headerProblem } from '../mockHeaders.js';
import { MAX_BODY_BYTES, MAX_RESPONSES } from '../schemas.js';
import { Budget, copyExample, sampleFromSchema } from './sample.js';
import { isObject, type JsonObject } from './parse.js';

/** Campos de um "path item" que não são operações. */
const NOT_OPERATIONS = new Set(['$ref', 'summary', 'description', 'servers', 'parameters']);
const OPERATIONS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']);

/** Segue `$ref` interno (`#/...`). Externo, inexistente ou em círculo: nada. */
export function resolveRef(root: JsonObject, value: unknown, budget: Budget): unknown {
  const seen = new Set<unknown>();
  let current = value;
  while (isObject(current) && typeof current.$ref === 'string') {
    if (seen.has(current) || !current.$ref.startsWith('#') || current.$ref.length > 2048) return undefined;
    seen.add(current);
    const parts = current.$ref.slice(1).split('/').slice(1);
    budget.step(parts.length + 1);
    let target: unknown = root;
    for (const part of parts) {
      let key: string;
      try {
        key = decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~');
      } catch {
        return undefined;
      }
      if (typeof target !== 'object' || target === null || !Object.hasOwn(target, key)) return undefined;
      target = (target as JsonObject)[key];
    }
    current = target;
  }
  return current;
}

const firstLine = (value: unknown) =>
  (typeof value === 'string' ? value.slice(0, 1000).replaceAll('\0', '').trim().split(/\r?\n/, 1)[0]!.slice(0, 100).trim() : '');

/** `{id}` vira `:id`. Trecho misto, como `{nome}.json`, vira um parâmetro inteiro. */
function toPath(path: string): string {
  // Longo demais para ser rota: segue assim, para aparecer como pulado, sem gastar tempo com ele
  if (path.length > 2048) return path.slice(0, 2049);
  return path.split('/').map(segment => {
    if (!/\{[^{}]*\}/.test(segment)) return segment;
    const name = segment.replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '');
    return `:${/^\p{L}/u.test(name) ? name : `_${name}`}`;
  }).join('/');
}

const isJsonType = (type: string) => type.toLowerCase().includes('json') || type === '*/*';

type Sample = { body: string; mediaType: string | null };
type Reader = { root: JsonObject; budget: Budget; samples: Map<JsonObject, Sample> };

function readBody({ root, budget }: Reader, response: JsonObject): Sample {
  const content = isObject(response.content) ? response.content : {};
  const types = Object.keys(content);
  budget.step(types.length);
  const mediaType = types.find(isJsonType) ?? types[0];
  if (mediaType === undefined) return { body: '{}', mediaType: null };
  const media = resolveRef(root, content[mediaType], budget);
  if (!isObject(media)) return { body: '{}', mediaType: null };

  let value: unknown;
  const examples = isObject(media.examples) ? Object.values(media.examples) : [];
  budget.step(examples.length);
  const example = resolveRef(root, examples[0], budget);
  if (media.example !== undefined) value = copyExample(media.example, budget);
  else if (isObject(example) && example.value !== undefined) value = copyExample(example.value, budget);
  else value = sampleFromSchema(root, media.schema, budget);

  const isJson = isJsonType(mediaType);
  const body = !isJson && typeof value === 'string' ? value : JSON.stringify(value ?? {}, null, 2);
  if (!budget.takeBytes(Buffer.byteLength(body), MAX_BODY_BYTES)) return { body: '{}', mediaType: null };
  return { body: body.replaceAll('\0', ''), mediaType };
}

/** A mesma resposta costuma servir a muitas rotas por `$ref`: lê uma vez só. */
function sampleOf(reader: Reader, response: JsonObject): Sample {
  const sample = reader.samples.get(response) ?? readBody(reader, response);
  reader.samples.set(response, sample);
  return sample;
}

function readOperation(reader: Reader, method: string, path: string, operation: JsonObject) {
  const { root, budget } = reader;
  const responses: { statusCode: number; name: string; sample: Sample }[] = [];
  const declared = isObject(operation.responses) ? operation.responses : {};
  budget.step(Object.keys(declared).length);
  // `2XX` só vale se o 200 não estiver declarado; `default` não tem código
  for (const [key, value] of Object.entries(declared)) {
    const code = /^[2-5]\d\d$/.test(key) ? Number(key) : /^[2-5]XX$/i.test(key) ? Number(key[0]) * 100 : 0;
    if (!code || (!/^\d+$/.test(key) && Object.hasOwn(declared, String(code)))) continue;
    const response = resolveRef(root, value, budget);
    if (!isObject(response) || responses.length >= MAX_RESPONSES) continue;
    responses.push({ statusCode: code, name: firstLine(response.description), sample: sampleOf(reader, response) });
  }
  if (responses.length === 0) responses.push({ statusCode: 200, name: '', sample: { body: '{}', mediaType: null } });

  const activeIndex = Math.max(0, responses.findIndex(({ statusCode }) => statusCode < 300));
  // O Content-Type é da rota: vale o da resposta que fica respondendo
  const mediaType = responses[activeIndex]!.sample.mediaType;
  const headers: Record<string, string> = {};
  if (mediaType && mediaType !== 'application/json' && !mediaType.includes('*')) {
    // Tipo impossível de enviar: segue como JSON
    if (!headerProblem('Content-Type', mediaType)) headers['Content-Type'] = mediaType;
  }
  const routeIsJson = !headers['Content-Type'] || isJsonType(headers['Content-Type']);
  return {
    method,
    path,
    name: firstLine(operation.summary) || firstLine(operation.operationId),
    headers,
    activeIndex,
    responses: responses.map(({ statusCode, name, sample }) => {
      const isJson = sample.mediaType === null || isJsonType(sample.mediaType);
      return { statusCode, name, body: routeIsJson && !isJson ? JSON.stringify(sample.body) : sample.body };
    }),
  };
}

export function readOpenApi(root: JsonObject, maxRoutes: number, tooMany: () => ApiError) {
  const budget = new Budget();
  const found: { method: string; path: string; operation: unknown }[] = [];
  for (const [template, item] of Object.entries(isObject(root.paths) ? root.paths : {})) {
    const pathItem = resolveRef(root, item, budget);
    if (!isObject(pathItem) || !template.startsWith('/')) continue;
    const entries = Object.entries(pathItem);
    budget.step(entries.length);
    for (const [key, operation] of entries) {
      if (NOT_OPERATIONS.has(key) || !OPERATIONS.has(key.toLowerCase())) continue;
      found.push({ method: key.toUpperCase(), path: toPath(template), operation });
      if (found.length > maxRoutes) throw tooMany();
    }
  }
  const reader: Reader = { root, budget, samples: new Map() };
  return found.map(({ method, path, operation }) => ({
    method, path, route: readOperation(reader, method, path, isObject(operation) ? operation : {}),
  }));
}
