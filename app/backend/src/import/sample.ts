import { resolveRef } from './openapi.js';
import { isObject, type JsonObject } from './parse.js';

const MAX_SCHEMA_DEPTH = 12;
const MAX_SCHEMA_NODES = 2_000;
const MAX_EXAMPLE_DEPTH = 100;
const MAX_EXAMPLE_NODES = 100_000;

/** O arquivo pede trabalho demais só para ser percorrido. */
export class TooMuchWork extends Error {}

/**
 * Teto de trabalho do arquivo inteiro. Poucas linhas com `$ref` ou âncora YAML
 * descrevem dados que crescem em potência de dois. Exemplo ou esquema além do
 * teto vira `{}`; estrutura além do teto recusa o arquivo.
 */
export class Budget {
  private steps = 1_000_000;
  private nodes = 300_000;
  private bytes = 8 * 1024 * 1024;

  step(count = 1) { if ((this.steps -= count) < 0) throw new TooMuchWork(); }
  takeNode() { return this.nodes-- > 0; }
  takeBytes(size: number, max: number) {
    if (size > max || size > this.bytes) return false;
    this.bytes -= size;
    return true;
  }
}

class TooBig extends Error {}

/** Copia um exemplo do arquivo; `undefined` se for grande, fundo ou circular demais. */
export function copyExample(example: unknown, budget: Budget): unknown {
  let nodes = MAX_EXAMPLE_NODES;
  let chars = 1024 * 1024;
  const text = (value: string) => {
    if ((chars -= value.length) < 0) throw new TooBig();
    return value;
  };
  const copy = (value: unknown, depth: number): unknown => {
    if (depth > MAX_EXAMPLE_DEPTH || nodes-- <= 0 || !budget.takeNode()) throw new TooBig();
    if (typeof value === 'string') return text(value);
    if (Array.isArray(value)) return value.map(item => copy(item, depth + 1));
    if (!isObject(value)) return value;
    // Sem protótipo, `__proto__` é uma chave como outra qualquer
    const result: JsonObject = Object.create(null);
    for (const key of Object.keys(value)) result[text(key)] = copy(value[key], depth + 1);
    return result;
  };
  try {
    return copy(example, 0);
  } catch (error) {
    if (error instanceof TooBig) return undefined;
    throw error;
  }
}

const STRING_FORMATS: Record<string, string> = {
  'date-time': '2025-01-01T00:00:00Z',
  date: '2025-01-01',
  time: '00:00:00Z',
  email: 'user@example.com',
  uuid: '00000000-0000-4000-8000-000000000000',
  uri: 'https://example.com',
  url: 'https://example.com',
  hostname: 'example.com',
  ipv4: '192.0.2.1',
  ipv6: '2001:db8::1',
};

/** Gera um valor plausível para o esquema. Recursão vira lista vazia ou campo ausente. */
export function sampleFromSchema(root: JsonObject, schema: unknown, budget: Budget): unknown {
  let nodes = MAX_SCHEMA_NODES;
  // Por identidade: pega o ciclo de `$ref` e também o de âncora YAML
  const open = new Set<unknown>();

  const visit = (raw: unknown, depth: number): unknown => {
    if (depth > MAX_SCHEMA_DEPTH || nodes-- <= 0 || !budget.takeNode()) return undefined;
    const current = resolveRef(root, raw, budget);
    if (!isObject(current) || open.has(current)) return undefined;
    open.add(current);
    try {
      return generate(current, depth);
    } finally {
      open.delete(current);
    }
  };

  const generate = (current: JsonObject, depth: number): unknown => {
    const given = [
      current.example, Array.isArray(current.examples) ? current.examples[0] : undefined, current.default,
      current.const, Array.isArray(current.enum) ? current.enum[0] : undefined,
    ].find(value => value !== undefined);
    if (given !== undefined) return copyExample(given, budget);

    const parts = Array.isArray(current.allOf) ? current.allOf : [];
    const options = [current.oneOf, current.anyOf].find(value => Array.isArray(value) && value.length > 0) as unknown[] | undefined;
    const type = Array.isArray(current.type) ? current.type.find(item => item !== 'null') : current.type;

    if (parts.length > 0 || isObject(current.properties) || type === 'object') {
      const result: JsonObject = Object.create(null);
      const merge = (value: unknown) => {
        if (isObject(value)) for (const key of Object.keys(value)) result[key] = value[key];
      };
      for (const part of parts) {
        if (nodes <= 0) break;
        const value = visit(part, depth + 1);
        // allOf de um tipo simples: o valor é o próprio
        if (value !== undefined && !isObject(value) && !isObject(current.properties)) return value;
        merge(value);
      }
      if (options) merge(visit(options[0], depth + 1));
      if (isObject(current.properties)) {
        for (const key of Object.keys(current.properties)) {
          if (nodes <= 0) break;
          const property = current.properties[key];
          if (isObject(property) && property.writeOnly === true) continue;
          const value = visit(property, depth + 1);
          if (value !== undefined) result[key] = value;
        }
      }
      return result;
    }
    if (options) {
      const isNull = (option: unknown) => isObject(option) && option.type === 'null';
      return visit(options.find(option => !isNull(option)) ?? options[0], depth + 1);
    }
    if (type === 'array' || current.items !== undefined) {
      const item = visit(current.items, depth + 1);
      return item === undefined ? [] : [item];
    }
    switch (type) {
      case 'integer':
      case 'number': return typeof current.minimum === 'number' ? current.minimum : 0;
      case 'boolean': return true;
      case 'string': {
        const format = String(current.format);
        return Object.hasOwn(STRING_FORMATS, format) ? STRING_FORMATS[format] : 'string';
      }
      default: return Array.isArray(current.type) ? null : {};
    }
  };

  return visit(schema, 0);
}
