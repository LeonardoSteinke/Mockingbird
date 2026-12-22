import { isBlockedMockHeader } from './security.js';

const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const AUTH_TYPES = new Set(['none', 'bearer', 'basic']);

export function validateEndpointPayload(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Request body must be an object';
  const payload = body as Record<string, unknown>;
  if (typeof payload.path !== 'string' || !payload.path.startsWith('/') || payload.path.length > 2048)
    return 'path is required, must start with / and have at most 2048 characters';
  const method = String(payload.method || 'GET').toUpperCase();
  if (!HTTP_METHODS.has(method)) return 'Unsupported HTTP method';
  if (payload.delay !== undefined && (!Number.isInteger(payload.delay) || Number(payload.delay) < 0 || Number(payload.delay) > 30000))
    return 'delay must be an integer between 0 and 30000 ms';
  if (payload.statusCode !== undefined && (!Number.isInteger(payload.statusCode) || Number(payload.statusCode) < 100 || Number(payload.statusCode) > 599))
    return 'statusCode must be an integer between 100 and 599';
  if (payload.authType !== undefined && !AUTH_TYPES.has(String(payload.authType))) return 'Unsupported authType';
  if (payload.headers !== undefined && (payload.headers === null || Array.isArray(payload.headers) || typeof payload.headers !== 'object'))
    return 'headers must be an object';
  const blocked = Object.keys((payload.headers ?? {}) as object).find(isBlockedMockHeader);
  if (blocked) return `Header not allowed in mocks: ${blocked}`;
  if (payload.responses !== undefined) {
    if (!Array.isArray(payload.responses) || payload.responses.length === 0) return 'responses must contain at least one response';
    const statuses = new Set<number>();
    for (const item of payload.responses) {
      if (!item || typeof item !== 'object') return 'Each response must be an object';
      const response = item as Record<string, unknown>;
      if (!Number.isInteger(response.statusCode) || Number(response.statusCode) < 100 || Number(response.statusCode) > 599)
        return 'Each response statusCode must be between 100 and 599';
      const statusCode = Number(response.statusCode);
      if (statuses.has(statusCode)) return 'Response status codes must be unique';
      statuses.add(statusCode);
      if (typeof response.responseBody !== 'string' || response.responseBody.length > 100_000)
        return 'Each responseBody must be a string up to 100KB';
    }
    const firstResponse = payload.responses[0] as Record<string, unknown>;
    const active = Number(payload.activeResponseStatusCode ?? payload.statusCode ?? firstResponse.statusCode);
    if (!statuses.has(active)) return 'activeResponseStatusCode must reference an existing response';
  }
  if (payload.responseBody !== undefined && (typeof payload.responseBody !== 'string' || payload.responseBody.length > 100_000))
    return 'responseBody must be a string up to 100KB';
  return null;
}
