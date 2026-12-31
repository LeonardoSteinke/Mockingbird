import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../src/config.js';
import { ORIGIN, startApi } from './helper.js';

test('a API sobe, responde à saúde e devolve erros com código', async t => {
  const { call } = await startApi(t);
  assert.equal((await call('GET', '/')).status, 200);
  assert.deepEqual((await call('GET', '/health')).body, { status: 'ok' });
  assert.equal((await call('GET', '/health')).headers.get('x-content-type-options'), 'nosniff');
});

test('só as origens permitidas usam a API', async t => {
  const { call } = await startApi(t);
  const denied = await call('GET', '/config', undefined, undefined, { Origin: 'http://outro.test' });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, 'FORBIDDEN_ORIGIN');
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  const allowed = await call('GET', '/health', undefined, undefined, { Origin: ORIGIN });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), ORIGIN);
});

test('segredo de sessão é obrigatório em produção e o cadastro nasce fechado', () => {
  assert.throws(() => readConfig({ NODE_ENV: 'production' }), /JWT_SECRET/);
  assert.throws(() => readConfig({ NODE_ENV: 'production', JWT_SECRET: 'change-me' }), /example value/);
  const config = readConfig({ NODE_ENV: 'production', JWT_SECRET: 'x', ALLOWED_ORIGINS: 'http://a, http://b' });
  assert.deepEqual(config, { jwtSecret: 'x', allowedOrigins: ['http://a', 'http://b'], registrationOpen: false });
  assert.equal(readConfig({ JWT_SECRET: 'x', ALLOW_REGISTRATION: 'true' }).registrationOpen, true);
  assert.equal(readConfig({ JWT_SECRET: 'x', ALLOW_REGISTRATION: '1' }).registrationOpen, false);
});
