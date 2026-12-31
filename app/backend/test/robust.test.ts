import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { newProject, newRoute, startApi } from './helper.js';

const SANDBOX = "sandbox; default-src 'none'";

async function setup(t: test.TestContext) {
  const api = await startApi(t);
  const as = await api.signUp();
  const project = await newProject(as);
  const mock = (path: string, init?: RequestInit) => fetch(`${api.url}/mock/${project.token}${path}`, init);
  const saved = async (path: string, headers: object, response: object = { statusCode: 200, body: 'ok' }) => {
    const route = await newRoute(as, project.id, { path, responses: [response] });
    await api.prisma.endpoint.update({ where: { id: route.id }, data: { headers: JSON.stringify(headers) } });
  };
  return { ...api, as, project, mock, saved };
}

const assertProtected = (res: Response) => {
  assert.equal(res.headers.get('content-security-policy'), SANDBOX);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
};

const TRANSPORT = {
  Trailer: 'X', 'Transfer-Encoding': 'chunked', 'Content-Length': '1', Connection: 'close', 'Keep-Alive': 'timeout=99',
  Upgrade: 'h2c', 'X-Accel-Redirect': '/etc/passwd', 'x-accel-buffering': 'no',
};

test('cabeçalhos de transporte são recusados ao salvar e importar, e ignorados em rota antiga', async t => {
  const { as, project, mock, saved } = await setup(t);
  for (const [name, value] of Object.entries(TRANSPORT)) {
    const { status, body } = await as('POST', `/projects/${project.id}/routes`, { method: 'GET', path: '/x', headers: { [name]: value } });
    assert.deepEqual([status, body.field], [400, 'headers'], name);
    const content = JSON.stringify({ mockingbird: 1, routes: [{ method: 'GET', path: '/x', headers: { [name]: value } }] });
    const imported = (await as('POST', `/projects/${project.id}/import`, { content })).body;
    assert.deepEqual([imported.created, imported.skipped[0].reason], [0, 'INVALID_ROUTE'], name);
  }
  await saved('/antiga', { ...TRANSPORT, 'X-Ok': '1' });
  for (let i = 0; i < 3; i++) {
    const res = await mock('/antiga');
    assert.deepEqual([res.status, res.headers.get('x-ok'), await res.text()], [200, '1', 'ok']);
    assert.equal(res.headers.get('trailer') ?? res.headers.get('x-accel-redirect'), null);
    assertProtected(res);
  }
});

test('Content-Type inválido é recusado ao salvar e não vira erro em rota antiga', async t => {
  const { as, project, mock, saved } = await setup(t);
  const save = (type: string) =>
    as('POST', `/projects/${project.id}/routes`, { method: 'GET', path: `/${Math.random()}`, headers: { 'content-type': type } });
  for (const type of ['text/html, x', 'html', '', 'text/', 'text/html; charset']) assert.equal((await save(type)).status, 400, type);
  for (const type of ['text/html', 'text/csv; header=present;charset="latin1"', 'application/problem+json', 'multipart/x; boundary="a b"'])
    assert.equal((await save(type)).status, 201, type);
  await saved('/antiga', { 'Content-Type': 'text/html, x' });
  const res = await mock('/antiga');
  assert.deepEqual([res.status, res.headers.get('content-type'), await res.text()], [200, 'application/json; charset=utf-8', 'ok']);
  assertProtected(res);
  await saved('/csv', { 'Content-Type': 'text/csv; header=present; charset=latin1' });
  assert.equal((await mock('/csv')).headers.get('content-type'), 'text/csv; header=present; charset=utf-8');
});

test('a resposta sai como configurada, sem ETag nem 304 por conta própria', async t => {
  const { mock, saved } = await setup(t);
  await saved('/a', {});
  const first = await mock('/a');
  assert.equal(first.headers.get('etag'), null);
  const again = await mock('/a', { headers: { 'If-None-Match': '*' } });
  assert.deepEqual([again.status, await again.text()], [200, 'ok']);
  await saved('/etag', { ETag: '"meu"' });
  const own = await mock('/etag', { headers: { 'If-None-Match': '"meu"' } });
  assert.deepEqual([own.status, own.headers.get('etag'), await own.text()], [200, '"meu"', 'ok']);
  await saved('/205', {}, { statusCode: 205, body: 'corpo' });
  const reset = await mock('/205');
  assert.deepEqual([reset.status, reset.headers.get('content-length')], [205, '5']);
});

test('endereço ilegível é token inválido, com as proteções', async t => {
  const { url } = await setup(t);
  for (const path of ['/mock/%ff/a', '/mock/%', '/mock/', '/mock']) {
    const res = await fetch(url + path);
    assert.deepEqual([res.status, await res.json()], [401, { error: 'Invalid project token' }], path);
    assertProtected(res);
  }
});

test('erro solto num pedido não encerra o processo', async () => {
  const code = `
    import { keepAlive } from './src/keepAlive.ts';
    keepAlive();
    setTimeout(() => { throw new Error('solto'); }, 1);
    Promise.reject(new Error('promessa'));
    setTimeout(() => { console.log('vivo'); process.exit(0); }, 100);`;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code]);
  let out = '';
  child.stdout.on('data', chunk => { out += chunk; });
  const exit = await new Promise(resolve => child.on('exit', resolve));
  assert.deepEqual([exit, out.trim()], [0, 'vivo']);
});
