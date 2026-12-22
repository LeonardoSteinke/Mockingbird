import { isBlockedMockHeader, isRegistrationOpen } from './security';
import { validateEndpointPayload } from './validation';

describe('mock response headers', () => {
  it('blocks headers that change the whole domain, in any case', () => {
    for (const name of ['Set-Cookie', 'CLEAR-SITE-DATA', 'Strict-Transport-Security', 'Service-Worker-Allowed',
      'Content-Security-Policy', 'X-Content-Type-Options', 'NEL', 'Report-To', 'Reporting-Endpoints', 'Alt-Svc']) {
      expect([name, isBlockedMockHeader(name)]).toEqual([name, true]);
    }
  });

  it('keeps the headers a mock normally needs', () => {
    for (const name of ['Content-Type', 'Location', 'Cache-Control', 'X-Request-Id', 'Retry-After', 'WWW-Authenticate']) {
      expect([name, isBlockedMockHeader(name)]).toEqual([name, false]);
    }
  });

  it('is refused when saving the endpoint, with the header named', () => {
    const payload = { path: '/a', headers: { 'set-cookie': 'a=1' } };
    expect(validateEndpointPayload(payload)).toMatch(/set-cookie/);
  });
});

describe('registration', () => {
  it('is closed unless explicitly opened', () => {
    expect(isRegistrationOpen({})).toBe(false);
    expect(isRegistrationOpen({ ALLOW_REGISTRATION: '' })).toBe(false);
    expect(isRegistrationOpen({ ALLOW_REGISTRATION: 'false' })).toBe(false);
    expect(isRegistrationOpen({ ALLOW_REGISTRATION: 'true' })).toBe(true);
  });
});
