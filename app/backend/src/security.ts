/**
 * Os mocks são servidos no mesmo domínio do app. Estes cabeçalhos valem para o
 * domínio inteiro (ou desfazem o isolamento da resposta), então um mock não
 * pode defini-los.
 */
const BLOCKED_MOCK_HEADERS = new Set([
  'set-cookie',
  'set-cookie2',
  'clear-site-data',
  'strict-transport-security',
  'public-key-pins',
  'service-worker-allowed',
  'content-security-policy',
  'content-security-policy-report-only',
  'x-content-type-options',
  'alt-svc',
  'nel',
  'report-to',
  'reporting-endpoints',
]);

export function isBlockedMockHeader(name: string): boolean {
  return BLOCKED_MOCK_HEADERS.has(name.trim().toLowerCase());
}

/** O cadastro fica fechado, salvo quando aberto de propósito no ambiente. */
export function isRegistrationOpen(env: Record<string, string | undefined>): boolean {
  return env.ALLOW_REGISTRATION === 'true';
}
