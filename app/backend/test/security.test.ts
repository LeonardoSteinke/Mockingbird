import assert from 'node:assert/strict';
import test from 'node:test';
import { isBlockedMockHeader } from '../src/security.js';

test('cabeçalhos que valem para o domínio inteiro são bloqueados, em qualquer caixa', () => {
  for (const name of ['Set-Cookie', 'CLEAR-SITE-DATA', 'Strict-Transport-Security', 'Service-Worker-Allowed',
    'Content-Security-Policy', 'X-Content-Type-Options', 'NEL', 'Report-To', 'Reporting-Endpoints', 'Alt-Svc'])
    assert.equal(isBlockedMockHeader(name), true, name);
});

test('os cabeçalhos comuns de um mock continuam livres', () => {
  for (const name of ['Content-Type', 'Location', 'Cache-Control', 'X-Request-Id', 'Retry-After', 'WWW-Authenticate'])
    assert.equal(isBlockedMockHeader(name), false, name);
});
