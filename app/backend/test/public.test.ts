import assert from 'node:assert/strict';
import test from 'node:test';
import { CallHub } from '../src/callHub.js';
import { CallRecorder } from '../src/callRecorder.js';
import { readConfig } from '../src/config.js';
import { PUBLIC_LIMITS } from '../src/limits.js';
import { ipKey, isProbe, Shield } from '../src/shield.js';
import { newProject, newRoute, PASSWORD, startApi } from './helper.js';

const limits = { ...PUBLIC_LIMITS, projects: 2, routes: 2, accountBytes: 1000 };

test('modo público só liga de propósito, e recusa configuração errada', () => {
  assert.equal(readConfig({ JWT_SECRET: 'x' }).limits, undefined);
  const config = readConfig({ JWT_SECRET: 'x', PUBLIC_MODE: 'true', CONTACT_URL: 'https://a.test' });
  assert.deepEqual([config.limits, config.maxAccounts, config.contactUrl], [PUBLIC_LIMITS, 100, 'https://a.test']);
  assert.throws(() => readConfig({ JWT_SECRET: 'x', PUBLIC_MODE: 'true', MAX_ACCOUNTS: 'muitas' }), /MAX_ACCOUNTS/);
  assert.throws(() => readConfig({ JWT_SECRET: 'x', PUBLIC_MODE: 'true', CONTACT_URL: 'javascript:alert(1)' }), /CONTACT_URL/);
});

test('tetos de projetos valem também para pedidos simultâneos e importação', async t => {
  const { signUp } = await startApi(t, { limits });
  const as = await signUp();
  const made = await Promise.all(Array.from({ length: 6 }, () => as('POST', '/projects', { name: 'P' })));
  assert.deepEqual(made.map(({ status }) => status).sort(), [201, 201, 409, 409, 409, 409]);
  const file = JSON.stringify({ mockingbird: 1, name: 'I', routes: [] });
  assert.equal((await as('POST', '/projects/import', { content: file })).body.code, 'LIMIT_REACHED');
  assert.equal((await (await signUp())('POST', '/projects', { name: 'P' })).status, 201);
});

test('tetos de rotas e de espaço da conta, contando cabeçalhos', async t => {
  const { signUp } = await startApi(t, { limits });
  const as = await signUp();
  const a = await newProject(as);
  const b = await newProject(as);
  const route = await newRoute(as, a.id, { path: '/a', responses: [{ statusCode: 200, body: 'x'.repeat(600) }] });
  const big = { method: 'GET', path: '/b', responses: [{ statusCode: 200, body: 'x'.repeat(600) }] };
  assert.equal((await as('POST', `/projects/${b.id}/routes`, big)).body.code, 'LIMIT_REACHED');
  assert.equal((await as('POST', `/routes/${route.id}/duplicate`)).body.code, 'LIMIT_REACHED');
  assert.equal((await as('POST', `/routes/${route.id}/responses`, { statusCode: 200, body: 'x'.repeat(600) })).body.code, 'LIMIT_REACHED');
  assert.equal((await as('PATCH', `/routes/${route.id}`, { headers: { 'X-A': 'x'.repeat(600) } })).body.code, 'LIMIT_REACHED');
  assert.equal((await as('PATCH', `/responses/${route.responses[0].id}`, { body: 'y' })).status, 200);
  await newRoute(as, a.id, { path: '/c' });
  assert.equal((await as('POST', `/projects/${a.id}/routes`, { method: 'GET', path: '/d' })).body.code, 'LIMIT_REACHED');
});

test('sem o modo público não há teto de projetos', async t => {
  const as = await (await startApi(t)).signUp();
  for (let i = 0; i < 12; i++) assert.equal((await as('POST', '/projects', { name: 'P' })).status, 201);
});

test('ao chegar ao teto de contas, o cadastro fecha', async t => {
  const { call } = await startApi(t, { limits, maxAccounts: 2 });
  const register = (login: string) => call('POST', '/register', { login, name: 'A', password: PASSWORD });
  const made = await Promise.all(['a', 'b', 'c', 'd'].map(register));
  assert.deepEqual(made.map(({ status }) => status).sort(), [201, 201, 403, 403]);
  assert.deepEqual((await call('GET', '/config')).body, { registrationOpen: false, publicMode: true, contactUrl: null });
});

test('excluir a conta exige a senha e leva tudo junto', async t => {
  const { call, prisma, url } = await startApi(t);
  const { token } = (await call('POST', '/register', { login: 'ana', name: 'Ana', password: PASSWORD })).body;
  const project = (await call('POST', '/projects', { name: 'P' }, token)).body;
  await call('POST', `/projects/${project.id}/routes`, { method: 'GET', path: '/a' }, token);
  await (await fetch(`${url}/mock/${project.token}/a`)).text();
  assert.equal((await call('DELETE', '/me', { password: 'errada' }, token)).body.code, 'WRONG_PASSWORD');
  assert.equal((await call('DELETE', '/me', { password: PASSWORD }, token)).status, 204);
  assert.equal((await call('GET', '/me', undefined, token)).status, 401);
  assert.equal((await fetch(`${url}/mock/${project.token}/a`)).status, 401);
  assert.deepEqual([await prisma.project.count(), await prisma.endpoint.count(), await prisma.call.count()], [0, 0, 0]);
});

test('no navegador o mock público vira texto e não redireciona; no aplicativo, tudo igual', async t => {
  const { url, signUp } = await startApi(t, { limits: PUBLIC_LIMITS });
  const as = await signUp();
  const { id, token } = await newProject(as);
  await newRoute(as, id, {
    path: '/go', headers: { Location: 'https://mal.example/', 'Content-Type': 'text/html', 'X-A': '1' },
    responses: [{ statusCode: 302, body: '<b>oi</b>' }],
  });
  const open = (headers: Record<string, string>) => fetch(`${url}/mock/${token}/go`, { redirect: 'manual', headers });
  const app = await open({});
  assert.deepEqual([app.headers.get('location'), app.headers.get('content-type')], ['https://mal.example/', 'text/html; charset=utf-8']);
  const browser = await open({ 'Sec-Fetch-Dest': 'document' });
  assert.deepEqual([browser.headers.get('location'), browser.headers.get('content-type'), browser.headers.get('x-a')],
    [null, 'text/plain; charset=utf-8', '1']);
});

test('chamadas por minuto têm teto por conta', async t => {
  const { url, signUp } = await startApi(t, { limits: { ...PUBLIC_LIMITS, mockPerMinute: 3, apiPerMinute: 4 } });
  const as = await signUp();
  const { id, token } = await newProject(as);
  await newRoute(as, id, { path: '/a' });
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push((await fetch(`${url}/mock/${token}/a`)).status);
  assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
  assert.deepEqual([(await as('GET', '/me')).status, (await as('GET', '/me')).status, (await as('GET', '/me')).status], [200, 200, 429]);
});

test('insistir em senhas ou procurar falhas bloqueia só aquele endereço', async t => {
  const { call } = await startApi(t, { limits: PUBLIC_LIMITS });
  const from = (ip: string) => ({ 'X-Forwarded-For': ip });
  for (let i = 0; i < 20; i++) await call('POST', '/login', { login: 'ana', password: 'errada' }, undefined, from('198.51.100.1'));
  const blocked = await call('GET', '/config', undefined, undefined, from('198.51.100.1'));
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 3500);
  assert.equal((await call('GET', '/config', undefined, undefined, from('198.51.100.2'))).status, 200);
  for (const path of ['/.env', '/wp-login.php']) await call('GET', path, undefined, undefined, from('198.51.100.3'));
  assert.equal((await call('GET', '/config', undefined, undefined, from('198.51.100.3'))).status, 429);
});

test('bloqueio dobra, acaba e perdoa', () => {
  let now = 0;
  const shield = new Shield(() => now);
  shield.strike('a', 99, 'x');
  assert.equal(shield.blockedFor('a'), 0);
  now += 11 * 60_000;
  shield.strike('a', 99, 'x');
  assert.equal(shield.blockedFor('a'), 0);
  shield.strike('a', 1, 'x');
  assert.equal(shield.blockedFor('a'), 3600);
  now += 3600_000;
  assert.equal(shield.blockedFor('a'), 0);
  shield.strike('a', 100, 'x');
  assert.equal(shield.blockedFor('a'), 7200);
  shield.close();
});

test('IPv6 conta pela rede, e caminhos de robô são reconhecidos', () => {
  assert.equal(ipKey('::ffff:192.0.2.1'), '192.0.2.1');
  assert.equal(ipKey('2001:db8:1:2:3:4:5:6'), ipKey('2001:db8:1:2::9'));
  assert.equal(ipKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.notEqual(ipKey('2001:db8:1:2::1'), ipKey('2001:db8:1:3::1'));
  for (const path of ['/.env', '/.git/config', '/wp-login.php', '/x/phpmyadmin/', '/.env.local']) assert.equal(isProbe(path), true, path);
  for (const path of ['/projects/1', '/project/1/route/2', '/config', '/environment', '/.well-known/acme']) assert.equal(isProbe(path), false, path);
});

test('histórico também é podado pelo tamanho', async t => {
  const { prisma, signUp } = await startApi(t);
  const { id: projectId } = await newProject(await signUp());
  const recorder = new CallRecorder(prisma, new CallHub(), { keepBytes: 5000, pruneDelayMs: 10 });
  for (let i = 0; i < 30; i++) {
    recorder.record({ projectId, method: 'GET', path: '/a', query: '', requestHeaders: '{}', requestBody: 'x'.repeat(1000), statusCode: 200, durationMs: 1 });
    await recorder.flush();
  }
  await recorder.close();
  const calls = await prisma.call.findMany({ where: { projectId }, orderBy: { id: 'desc' } });
  assert.equal(calls.length, 4);
});
