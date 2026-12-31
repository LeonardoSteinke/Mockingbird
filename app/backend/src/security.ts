/**
 * Os mocks são servidos no mesmo domínio do app. Estes cabeçalhos valem para o
 * domínio inteiro, desfazem o isolamento da resposta ou mexem na conexão, então
 * um mock não pode defini-los.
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
  // Transporte e proxy: quem cuida deles é o servidor
  'trailer',
  'transfer-encoding',
  'content-length',
  'connection',
  'keep-alive',
  'upgrade',
]);

export function isBlockedMockHeader(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return BLOCKED_MOCK_HEADERS.has(lower) || lower.startsWith('x-accel-');
}

/** O cadastro fica fechado, salvo quando aberto de propósito no ambiente. */
export function isRegistrationOpen(env: Record<string, string | undefined>): boolean {
  return env.ALLOW_REGISTRATION === 'true';
}
