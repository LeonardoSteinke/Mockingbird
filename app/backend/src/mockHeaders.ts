import { validateHeaderName, validateHeaderValue } from 'node:http';
import { isBlockedMockHeader } from './security.js';

const TOKEN = "[\\w!#$%&'*+.^`|~-]+";
const PARAMETER = `;[ \\t]*(${TOKEN})=(${TOKEN}|"(?:[^"\\\\]|\\\\.)*")[ \\t]*`;
const CONTENT_TYPE = new RegExp(`^(${TOKEN}/${TOKEN})[ \\t]*((?:${PARAMETER})*)$`);

/** O tipo com UTF-8, que é como o corpo sai; nulo se não for um tipo válido. */
export function utf8ContentType(value: string): string | null {
  const [, type, parameters = ''] = CONTENT_TYPE.exec(value.trim()) ?? [];
  if (!type) return null;
  const kept = [...parameters.matchAll(new RegExp(PARAMETER, 'g'))]
    .filter(([, name]) => name!.toLowerCase() !== 'charset').map(([, name, content]) => `${name}=${content}`);
  return [type, ...kept, 'charset=utf-8'].join('; ');
}

/** Por que um mock não pode usar este cabeçalho, ou nulo se pode. */
export function headerProblem(name: string, value: string): string | null {
  if (isBlockedMockHeader(name)) return `Header not allowed in mocks: ${name}`;
  try {
    validateHeaderName(name);
    validateHeaderValue(name, value);
  } catch {
    return `Invalid header: ${name}`;
  }
  return name.toLowerCase() === 'content-type' && !utf8ContentType(value) ? 'Invalid Content-Type' : null;
}

/** Abreviações que o servidor antigo completava sozinho. */
const SHORT_TYPES: Record<string, string> = {
  json: 'application/json', html: 'text/html', text: 'text/plain', txt: 'text/plain',
  xml: 'application/xml', css: 'text/css', js: 'text/javascript', csv: 'text/csv',
};

/** Cabeçalhos guardados, sem os que o mock não envia: rotas antigas podem ter de tudo. */
export function readMockHeaders(json: string | null): Record<string, string> {
  try {
    const entries = Object.entries(JSON.parse(json || '{}') ?? {}).map(([name, value]): [string, string] => {
      const text = String(value);
      return [name, name.toLowerCase() === 'content-type' ? SHORT_TYPES[text.trim().toLowerCase()] ?? text : text];
    });
    return Object.fromEntries(entries.filter(([name, value]) => !headerProblem(name, value)));
  } catch {
    return {};
  }
}
