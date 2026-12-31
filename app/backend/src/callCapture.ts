import type { IncomingHttpHeaders } from 'node:http';
import { promisify } from 'node:util';
import { brotliDecompress, gunzip, inflate } from 'node:zlib';

/** O que da chamada pode ser guardado: sem segredos, sem IP e com tamanho limitado. */
export const MAX_LOGGED_BYTES = 64 * 1024;

const SECRET = new Set(['authorization', 'cookie', 'proxy-authorization', 'x-api-key']);
/** Postos pelo proxy ou pela CDN com o endereço de quem chamou. */
const CARRIES_IP = new Set([
  'forwarded', 'x-forwarded-for', 'x-original-forwarded-for', 'x-real-ip', 'x-client-ip', 'x-cluster-client-ip',
  'client-ip', 'true-client-ip', 'cf-connecting-ip', 'cf-connecting-ipv6', 'cf-pseudo-ipv4', 'fastly-client-ip',
  'fly-client-ip', 'x-envoy-external-address', 'x-appengine-user-ip', 'x-azure-clientip', 'x-azure-socketip',
]);

export function loggedHeaders(headers: IncomingHttpHeaders): string {
  return JSON.stringify(Object.fromEntries(Object.entries(headers)
    .filter(([name]) => !CARRIES_IP.has(name))
    .map(([name, value]) => [name, SECRET.has(name) ? '•••' : Array.isArray(value) ? value.join(', ') : value ?? ''])));
}

/** Corta em 64 KB sem partir um caractere; o banco não aceita o caractere nulo. */
export function loggedText(content: Buffer | string): { text: string | null; truncated: boolean } {
  // Cada unidade do texto ocupa ao menos um byte: basta converter o começo
  const bytes = typeof content === 'string' ? Buffer.from(content.slice(0, MAX_LOGGED_BYTES + 1)) : content;
  if (bytes.length === 0) return { text: null, truncated: false };
  const truncated = bytes.length > MAX_LOGGED_BYTES;
  const text = new TextDecoder().decode(bytes.subarray(0, MAX_LOGGED_BYTES), { stream: truncated });
  return { text: text.replaceAll('\0', '\ufffd'), truncated };
}

const DECODERS: Record<string, (data: Buffer, options: { maxOutputLength: number }) => Promise<Buffer>> = {
  gzip: promisify(gunzip),
  deflate: promisify(inflate),
  br: promisify(brotliDecompress),
};

/** Corpo comprimido é aberto só para leitura no histórico, com teto contra bomba. */
export async function readableBody(body: Buffer, encoding: string | undefined): Promise<Buffer> {
  const decoder = Object.hasOwn(DECODERS, encoding ?? '') ? DECODERS[encoding!] : undefined;
  if (!decoder || body.length === 0) return body;
  return decoder(body, { maxOutputLength: 1024 * 1024 }).catch(() => body);
}
