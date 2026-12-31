import assert from 'node:assert/strict';
import { connect } from 'node:net';
import test from 'node:test';
import { newProject, newRoute, startApi } from './helper.js';

async function setup(t: test.TestContext) {
  const api = await startApi(t);
  const as = await api.signUp();
  const project = await newProject(as);
  const mock = (path: string, init?: RequestInit) => fetch(`${api.url}/mock/${project.token}${path}`, init);
  const route = (input: Record<string, unknown>) => newRoute(as, project.id, input);
  return { ...api, as, project, mock, route };
}

test('responde a resposta ativa e troca na hora', async t => {
  const { mock, route, as } = await setup(t);
  const { id, responses } = await route({
    path: '/users/:id', responses: [{ statusCode: 200, body: '{ "a": 1 }' }, { statusCode: 200, body: '{"a":2}' }],
  });
  const first = await mock('/users/7?x=1');
  assert.deepEqual([first.status, await first.text()], [200, '{ "a": 1 }']);
  assert.equal(first.headers.get('content-type'), 'application/json; charset=utf-8');
  await as('PUT', `/routes/${id}/active`, { responseId: responses[1].id });
  assert.equal(await (await mock('/users/7/')).text(), '{"a":2}');
});

test('endereço inválido é 401, sem rota é 404, e o endereço trocado para na hora', async t => {
  const { mock, call, as, project, route } = await setup(t);
  await route({ path: '/' });
  assert.equal((await mock('')).status, 200);
  for (const token of ['nada', '%00', 'x%00y']) {
    const { status, body } = await call('GET', `/mock/${token}/a`);
    assert.deepEqual([status, body], [401, { error: 'Invalid project token' }]);
  }
  const missing = await mock('/nada');
  assert.deepEqual([missing.status, await missing.json()], [404, { error: 'Endpoint not found' }]);
  await as('POST', `/projects/${project.id}/rotate-token`);
  assert.equal((await mock('/')).status, 401);
});

test('isolamento: sandbox e nosniff em toda resposta, sem cabeçalho proibido', async t => {
  const { mock, route, prisma } = await setup(t);
  const { id } = await route({
    path: '/html', headers: { 'Content-Type': 'text/html', 'X-Ok': '1' }, responses: [{ statusCode: 200, body: '<script>' }],
  });
  // Formato que versões antigas chegaram a gravar
  await prisma.endpoint.update({ where: { id }, data: {
    headers: '{"Content-Type":"text/html","Set-Cookie":"a=1","content-security-policy":"x","X-Ok":1}',
  } });
  for (const path of ['/html', '/nada']) {
    const res = await mock(path);
    assert.equal(res.headers.get('content-security-policy'), "sandbox; default-src 'none'");
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('set-cookie'), null);
  }
  const res = await mock('/html');
  assert.deepEqual([res.headers.get('x-ok'), res.headers.get('content-type'), await res.text()], ['1', 'text/html; charset=utf-8', '<script>']);
});

test('HEAD usa a rota de GET sem corpo; a própria vence', async t => {
  const { mock, route } = await setup(t);
  await route({ path: '/a', headers: { 'X-De': 'get' }, responses: [{ statusCode: 201, body: '{"a":1}' }] });
  const head = await mock('/a', { method: 'HEAD' });
  assert.deepEqual([head.status, head.headers.get('x-de'), head.headers.get('content-length'), await head.text()], [201, 'get', '7', '']);
  await route({ path: '/a', method: 'HEAD', headers: { 'X-De': 'head' } });
  assert.equal((await mock('/a', { method: 'HEAD' })).headers.get('x-de'), 'head');
});

test('OPTIONS: preflight é 204; sem pedido de método pode ter rota', async t => {
  const { mock, route } = await setup(t);
  const preflight = await mock('/a', {
    method: 'OPTIONS', headers: { Origin: 'http://qualquer.test', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'x-a' },
  });
  assert.deepEqual([preflight.status, preflight.headers.get('access-control-allow-headers')], [204, 'x-a']);
  assert.match(preflight.headers.get('access-control-allow-methods')!, /PATCH/);
  assert.equal((await mock('/a', { method: 'OPTIONS' })).status, 404);
  await route({ path: '/a', method: 'OPTIONS', responses: [{ statusCode: 200, body: '[]' }] });
  assert.equal(await (await mock('/a', { method: 'OPTIONS' })).text(), '[]');
});

test('autenticação da rota', async t => {
  const { mock, route } = await setup(t);
  await route({ path: '/b', authType: 'bearer', authValue: 'abc' });
  await route({ path: '/c', authType: 'basic', authValue: 'ana:123' });
  await route({ path: '/vazia', authType: 'basic' });
  const status = async (path: string, Authorization?: string) =>
    (await mock(path, { headers: Authorization ? { Authorization } : {} })).status;
  assert.deepEqual(await Promise.all([status('/b'), status('/b', 'Bearer x'), status('/b', 'Bearer abc')]), [401, 401, 200]);
  const basic = `Basic ${Buffer.from('ana:123').toString('base64')}`;
  assert.deepEqual(await Promise.all([status('/c'), status('/c', 'Bearer abc'), status('/c', basic)]), [401, 401, 200]);

  await route({ path: '/acento', authType: 'basic', authValue: 'joão:sé' });
  assert.equal(await status('/acento', `Basic ${Buffer.from('joão:sé').toString('base64')}`), 200);
  assert.equal(await status('/vazia', 'Basic ='), 401);
});

test('aceita corpo de qualquer tipo até 1 MB', async t => {
  const { mock, route } = await setup(t);
  await route({ path: '/a', method: 'POST' });
  const post = (body: string | Uint8Array<ArrayBuffer>, type: string, headers = {}) =>
    mock('/a', { method: 'POST', body, headers: { 'Content-Type': type, ...headers } });
  assert.equal((await post('{quebrado', 'application/json')).status, 200);
  assert.equal((await post(new Uint8Array([0, 255, 254]), 'application/octet-stream')).status, 200);
  assert.equal((await post('x', 'text/plain', { 'Content-Encoding': 'inventado' })).status, 200);
  assert.equal((await post('x'.repeat(1024 * 1024), 'text/plain')).status, 200);
  const big = await post('x'.repeat(1024 * 1024 + 1), 'text/plain');
  assert.deepEqual([big.status, (await big.json() as any).code], [413, 'TOO_LARGE']);
});

test('o corpo sai como foi escrito, mesmo vazio ou inválido, sempre isolado', async t => {
  const { mock, route } = await setup(t);
  const bodies = ['', '{', '{ "b": 1.0,\n "a": 12345678901234567890, "a": "\\u00e9" }', ' "é" '];
  for (const [i, body] of bodies.entries()) {
    await route({ path: `/${i}`, responses: [{ statusCode: 200, body }] });
    const res = await mock(`/${i}`);
    assert.deepEqual([res.status, await res.text()], [200, body]);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('content-security-policy'), "sandbox; default-src 'none'");
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  }
  for (const [statusCode, body] of [[204, ''], [204, '{'], [304, '{}']] as const) {
    const path = `/${statusCode}-${body.length}`;
    await route({ path, responses: [{ statusCode, body }] });
    const res = await mock(path);
    assert.deepEqual([res.status, await res.text()], [statusCode, '']);
    assert.equal(res.headers.get('content-security-policy'), "sandbox; default-src 'none'");
  }
});

test('cabeçalhos antigos ilegíveis não viram erro', async t => {
  const { mock, route, prisma } = await setup(t);
  const { id } = await route({ path: '/a' });
  for (const headers of ['nao-json', 'null', '']) {
    await prisma.endpoint.update({ where: { id }, data: { headers } });
    const res = await mock('/a');
    assert.deepEqual([res.status, await res.text()], [200, '{}'], headers);
    assert.equal(res.headers.get('content-security-policy'), "sandbox; default-src 'none'");
  }
});

test('chamadas demais em atraso são recusadas, e a vaga volta', async t => {
  const { mock, route } = await setup(t);
  await route({ path: '/lenta', delay: 1500 });
  await route({ path: '/rapida' });
  const statuses = await Promise.all(Array.from({ length: 105 }, async () => (await mock('/lenta')).status));
  assert.deepEqual([statuses.filter(s => s === 200).length, statuses.filter(s => s === 429).length], [100, 5]);
  assert.equal((await mock('/rapida')).status, 200);
  assert.equal((await mock('/lenta')).status, 200);
});

test('atraso da rota', async t => {
  const { mock, route } = await setup(t);
  await route({ path: '/lenta', delay: 200 });
  const start = Date.now();
  await mock('/lenta');
  assert.equal(Date.now() - start >= 195, true);
});

test('quem desiste no meio não derruba o servidor', async t => {
  const { url, project, mock, route } = await setup(t);
  await route({ path: '/a', method: 'POST', delay: 300 });
  for (const partial of ['Content-Length: 100\r\n\r\nabc', 'Content-Length: 3\r\n\r\nabc']) {
    const socket = connect(Number(new URL(url).port), '127.0.0.1');
    socket.write(`POST /mock/${project.token}/a HTTP/1.1\r\nHost: x\r\n${partial}`);
    await new Promise(resolve => setTimeout(resolve, 60));
    socket.destroy();
  }
  assert.equal((await mock('/a', { method: 'POST' })).status, 200);
});
