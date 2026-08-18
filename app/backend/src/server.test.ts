import { validateEndpointPayload } from './validation';

describe('endpoint payload validation', () => {
  const validPayload = {
    path: '/users',
    method: 'GET',
    statusCode: 200,
    delay: 0,
    headers: { 'Content-Type': 'application/json' },
    responses: [{ statusCode: 200, responseBody: '{"ok":true}' }],
    activeResponseStatusCode: 200,
  };

  it('accepts a valid endpoint', () => {
    expect(validateEndpointPayload(validPayload)).toBeNull();
  });

  it('rejects unsupported methods and invalid status codes', () => {
    expect(validateEndpointPayload({ ...validPayload, method: 'TRACE' })).toMatch(/method/i);
    expect(validateEndpointPayload({ ...validPayload, statusCode: 999 })).toMatch(/statusCode/);
  });

  it('rejects duplicate response scenarios', () => {
    expect(validateEndpointPayload({
      ...validPayload,
      responses: [
        { statusCode: 200, responseBody: '{}' },
        { statusCode: 200, responseBody: '{}' },
      ],
    })).toMatch(/unique/i);
  });

  it('requires the active scenario to exist', () => {
    expect(validateEndpointPayload({ ...validPayload, activeResponseStatusCode: 404 })).toMatch(/activeResponseStatusCode/);
  });

  it('enforces delay and body limits', () => {
    expect(validateEndpointPayload({ ...validPayload, delay: 30001 })).toMatch(/delay/i);
    expect(validateEndpointPayload({ ...validPayload, responseBody: 'x'.repeat(100_001) })).toMatch(/100KB/);
  });
});
