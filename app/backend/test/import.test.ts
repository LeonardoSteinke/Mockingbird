import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/errors.js';
import { parseImport } from '../src/import/parse.js';
import { newProject, newRoute, startApi } from './helper.js';

const api = (paths: unknown, extra: object = {}) =>
  JSON.stringify({ openapi: '3.0.3', info: { title: 'Loja', description: 'Vendas' }, paths, ...extra });
const json = (schema: unknown, extra: object = {}) =>
  ({ description: 'ok', content: { 'application/json': { schema, ...extra } } });
const bodyOf = (schema: unknown, extra: object = {}) =>
  JSON.parse(parseImport(api({ '/a': { get: { responses: { 200: json(schema) } } } }, extra)).routes[0]!.responses[0]!.body);
const codeOf = (content: string) => {
  try {
    parseImport(content);
    return 'ok';
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
};

test('OpenAPI em YAML vira rotas com uma resposta por código', () => {
  const file = parseImport(`
openapi: 3.1.0
info: { title: Loja }
paths:
  /pets/{petId}/fotos/{nome}.png:
    parameters: []
    get:
      summary: Ver foto
      responses:
        404: { $ref: '#/components/responses/Falta' }
        default: { description: Erro }
        200:
          description: |
            Achou
            mais texto
          content:
            application/json:
              examples:
                um: { value: { id: 7, criado: 2024-01-01 } }
                dois: { value: 2 }
    trace: {}
components:
  responses:
    Falta: { description: Não existe, content: { application/json: { example: { erro: x } } } }
`);
  assert.equal(file.name, 'Loja');
  assert.deepEqual(file.skipped, [{ method: 'TRACE', path: '/pets/:petId/fotos/:nome_png', reason: 'UNSUPPORTED_METHOD' }]);
  const [route] = file.routes;
  assert.deepEqual([route!.method, route!.path, route!.name, route!.activeIndex], ['GET', '/pets/:petId/fotos/:nome_png', 'Ver foto', 0]);
  assert.deepEqual(route!.responses.map(r => [r.statusCode, r.name, JSON.parse(r.body)]), [
    [200, 'Achou', { id: 7, criado: '2024-01-01' }], [404, 'Não existe', { erro: 'x' }],
  ]);
});

test('a primeira 2xx responde; faixa e tipo do conteúdo são respeitados', () => {
  const [a, b] = parseImport(api({
    '/a': { get: { responses: { 302: { description: 'Vai' }, '4XX': { description: 'Erro' }, 201: json({ type: 'integer' }) } } },
    '/b': { get: { responses: {
      200: { description: '', content: { 'text/plain': { example: 'oi' } } }, 500: json({ type: 'boolean' }),
    } } },
  })).routes;
  assert.deepEqual([a!.responses.map(r => r.statusCode), a!.responses[a!.activeIndex]!.statusCode], [[201, 302, 400], 201]);
  assert.deepEqual([b!.headers, b!.responses[0]!.body], [{ 'Content-Type': 'text/plain' }, 'oi']);
});

test('gera corpo pelo esquema', () => {
  const components = { schemas: {
    Base: { type: 'object', properties: { id: { type: 'integer' }, senha: { type: 'string', writeOnly: true } } },
    Pet: { allOf: [{ $ref: '#/components/schemas/Base' }, { properties: {
      nome: { type: ['null', 'string'] }, email: { type: 'string', format: 'email' }, tipo: { enum: ['cão', 'gato'] },
      tags: { type: 'array', items: { type: 'string' } }, um: { oneOf: [{ type: 'null' }, { type: 'boolean' }] }, preco: { type: 'number', minimum: 5 },
    } }] },
  } };
  assert.deepEqual(bodyOf({ $ref: '#/components/schemas/Pet' }, { components }), {
    id: 0, nome: 'string', email: 'user@example.com', tipo: 'cão', tags: ['string'], um: true, preco: 5,
  });
});

test('ciclos terminam, por $ref ou por âncora YAML', () => {
  const components = { schemas: {
    No: { type: 'object', properties: { valor: { type: 'integer' }, filhos: { type: 'array', items: { $ref: '#/components/schemas/No' } }, pai: { $ref: '#/components/schemas/No' } } },
    A: { $ref: '#/components/schemas/B' }, B: { $ref: '#/components/schemas/A' },
  } };
  assert.deepEqual(bodyOf({ $ref: '#/components/schemas/No' }, { components }), { valor: 0, filhos: [] });
  assert.deepEqual(bodyOf({ $ref: '#/components/schemas/A' }, { components }), {});
  const yaml = (rest: string) => `openapi: 3.0.0\npaths:\n  /a:\n    get:\n      responses:\n        200:\n          content:\n            application/json:\n${rest}`;
  assert.deepEqual(parseImport(yaml('              schema: &s { type: object, properties: { a: *s, b: { type: integer } } }')).routes[0]!.responses[0]!.body, '{\n  "b": 0\n}');
  assert.equal(parseImport(yaml('              example: &e [1, *e]')).routes[0]!.responses[0]!.body, '{}');
});

test('nada fora do arquivo é buscado', t => {
  const fetched = t.mock.method(globalThis, 'fetch', () => { throw new Error('rede'); });
  for (const $ref of ['http://127.0.0.1:1/x.json', 'file:///etc/passwd', 'outro.yaml#/a', '#/nao/existe', '#/__proto__/x', '#/constructor', '#/%zz'])
    assert.deepEqual(bodyOf({ type: 'object', properties: { a: { $ref }, b: { type: 'integer' } } }), { b: 0 });
  assert.equal(fetched.mock.callCount(), 0);
});

test('chaves __proto__ são dados, não protótipo', () => {
  const file = `{"openapi":"3.0.0","__proto__":{"x":1},"paths":{"/a":{"get":{"responses":{"200":{"content":{"application/json":{"example":{"__proto__":{"admin":true},"constructor":1}}}}}}}}}`;
  assert.deepEqual(parseImport(file).routes[0]!.responses[0]!.body, '{\n  "__proto__": {\n    "admin": true\n  },\n  "constructor": 1\n}');
  parseImport('mockingbird: 1\nname: x\n__proto__: { admin: true }\nroutes: [{ method: GET, path: /a, headers: { __proto__: x } }]');
  assert.equal(({} as any).admin, undefined);
});

test('arquivos hostis terminam rápido', () => {
  const start = Date.now();
  const bomb = Array.from({ length: 30 }, (_, i) => `a${i}: &a${i} [${i ? Array(9).fill(`*a${i - 1}`).join(',') : 'x'}]`).join('\n');
  const inYaml = `openapi: 3.0.0\n${bomb}\npaths: { /a: { get: { responses: { 200: { content: { application/json: { example: *a29 } } } } } } }`;
  assert.equal(parseImport(inYaml).routes[0]!.responses[0]!.body, '{}');

  const schemas = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`S${i}`, {
    type: 'object', properties: { a: { $ref: `#/components/schemas/S${i + 1}` }, b: { $ref: `#/components/schemas/S${i + 1}` } },
  }]));
  const paths = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`/${i}`, { get: { responses:
    Object.fromEntries(Array.from({ length: 50 }, (_, c) => [200 + c, json({ $ref: '#/components/schemas/S0' })])) } }]));
  assert.match(codeOf(api(paths, { components: { schemas } })), /ok|TOO_LARGE/);

  assert.equal(codeOf(`mockingbird: 1\nroutes: ${'['.repeat(100_000)}`), 'INVALID_IMPORT');
  assert.equal(codeOf(`{"mockingbird":1,"routes":${'['.repeat(1_000_000)}${']'.repeat(1_000_000)}}`), 'ok');
  const deep = `{"a":`.repeat(100_000) + '1' + '}'.repeat(100_000);
  assert.equal(codeOf(`{"openapi":"3.0.0","paths":{"/a":{"get":{"responses":{"200":{"content":{"application/json":{"example":${deep}}}}}}}}}`), 'ok');
  const merges = `x: &m {${Array.from({ length: 2000 }, (_, i) => `k${i}: 1`).join(',')}}\n${Array.from({ length: 20_000 }, (_, i) => `m${i}: {<<: *m}`).join('\n')}`;
  assert.equal(codeOf(merges), 'INVALID_IMPORT');
  const headers = Object.fromEntries(Array.from({ length: 200_000 }, (_, i) => [`a b${i}`, '1']));
  assert.equal(parseImport(JSON.stringify({ mockingbird: 1, routes: [{ method: 'GET', path: '/a', headers }] })).skipped.length, 1);
  const chain = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`r${i}`, { $ref: `#/c/r${i + 1}` }]));
  assert.equal(codeOf(api(Object.fromEntries(Object.keys(paths).map(path => [path, { get: { responses: { 200: { $ref: '#/c/r0' } } } }])), { c: chain })), 'TOO_LARGE');
  const body = 'b'.repeat(1_000_000);
  assert.equal(codeOf(`mockingbird: 1\nroutes:\n  - { method: GET, path: /a, responses: [&r { statusCode: 200, body: ${body} }${', *r'.repeat(49)}] }`), 'TOO_LARGE');
  const elapsed = Date.now() - start;
  assert.equal(elapsed < 15_000, true, `${elapsed} ms`);
});

test('limites e formatos recusados', () => {
  assert.equal(codeOf('x'.repeat(5 * 1024 * 1024 + 1)), 'TOO_LARGE');
  const many = (n: number) => JSON.stringify({ mockingbird: 1, routes: Array.from({ length: n }, (_, i) => ({ method: 'GET', path: `/${i}` })) });
  assert.equal(parseImport(many(500)).routes.length, 500);
  assert.equal(codeOf(many(501)), 'TOO_LARGE');
  for (const content of ['{', '[]', 'texto', '{"swagger":"2.0"}', '{"openapi":"4.0.0"}', '{"mockingbird":2,"routes":[]}', '{"mockingbird":1}', 'a: b: c'])
    assert.equal(codeOf(content), 'INVALID_IMPORT', content);
});

test('exportar e importar devolve o mesmo projeto', async t => {
  const { signUp } = await startApi(t);
  const as = await signUp();
  const { id } = await newProject(as);
  await as('PUT', `/projects/${id}`, { description: 'Uma\nduas' });
  await newRoute(as, id, { path: '/b/:id', method: 'POST', name: 'B', delay: 3, authType: 'basic', authValue: 'a:b', headers: { 'X-A': 'é' },
    responses: [{ name: 'um', statusCode: 200, body: '{"a": 1}' }, { statusCode: 200, body: '' }], activeIndex: 1 });
  await newRoute(as, id, { path: '/a' });
  const file = await as('GET', `/projects/${id}/export`);
  assert.match(file.headers.get('content-disposition')!, /attachment; filename="loja\.mockingbird\.json"/);

  const imported = await as('POST', '/projects/import', { content: file.text });
  assert.equal(imported.status, 201);
  assert.deepEqual([imported.body.project.name, imported.body.created, imported.body.skipped], ['Loja', 2, []]);
  assert.equal((await as('GET', `/projects/${imported.body.project.id}/export`)).text, file.text);
  assert.equal((await as('POST', '/projects/import', { content: file.text, name: 'Outro' })).body.project.name, 'Outro');

  const [first] = (await as('GET', `/projects/${id}/routes`)).body;
  await as('PATCH', `/routes/${first.id}`, { name: 'Mudou' });
  const again = await as('POST', `/projects/${id}/import`, { content: file.text });
  assert.deepEqual([again.status, again.body.created, again.body.skipped], [200, 0, [
    { method: 'POST', path: '/b/:id', reason: 'ROUTE_EXISTS' }, { method: 'GET', path: '/a', reason: 'ROUTE_EXISTS' }]]);
  assert.equal((await as('GET', `/projects/${id}/routes`)).body[0].name, 'Mudou');

  const other = await signUp();
  assert.equal((await other('GET', `/projects/${id}/export`)).status, 404);
  assert.equal((await other('POST', `/projects/${id}/import`, { content: file.text })).status, 404);
});

test('rota inválida no arquivo é pulada, e repetidas entram uma vez', async t => {
  const as = await (await startApi(t)).signUp();
  const content = JSON.stringify({ mockingbird: 1, name: '', routes: [
    { method: 'GET', path: '/a/:id' }, { method: 'GET', path: '/a/:x' }, { method: 'GET', path: 'sem-barra' }, { method: 'TRACE', path: '/t' }, null,
    { method: 'GET', path: '/c', headers: { 'Set-Cookie': 'a' } },
  ] });
  const { body } = await as('POST', '/projects/import', { content });
  assert.deepEqual([body.project.name, body.created], ['Imported project', 1]);
  assert.deepEqual(body.skipped.map((s: any) => s.reason).sort(), ['INVALID_ROUTE', 'INVALID_ROUTE', 'ROUTE_EXISTS', 'UNSUPPORTED_METHOD', 'UNSUPPORTED_METHOD']);
});

test('o corpo grande vale só na importação', async t => {
  const as = await (await startApi(t)).signUp();
  const { id } = await newProject(as);
  const content = JSON.stringify({ mockingbird: 1, routes: Array.from({ length: 4 }, (_, i) =>
    ({ method: 'GET', path: `/${i}`, responses: [{ statusCode: 200, body: 'x'.repeat(1_000_000) }] })) });
  assert.equal((await as('POST', `/projects/${id}/import`, { content })).body.created, 4);
  assert.equal((await as('POST', '/projects/import', { content: 'x'.repeat(5 * 1024 * 1024 + 1) })).status, 413);
  for (const [method, path] of [['POST', '/projects'], ['PUT', `/projects/${id}`], ['PUT', '/me'], ['POST', `/projects/${id}/routes`], ['POST', '/login']] as const) {
    const { status, body } = await as(method, path, { name: 'x', content });
    assert.deepEqual([status, body.code], [413, 'TOO_LARGE'], path);
  }
});

test('arquivo que esgota a memória só perde a própria importação', async t => {
  const { signUp, call } = await startApi(t);
  const as = await signUp();
  const heavy = `x: [${'{a: 1},'.repeat(700_000)}]`;
  const pending = as('POST', '/projects/import', { content: heavy });
  const waits: number[] = [];
  for (let i = 0; i < 20; i++) {
    const start = Date.now();
    await call('GET', '/health');
    waits.push(Date.now() - start);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  const { status, body } = await pending;
  assert.equal(status === 413 || status === 400, true, body.code);
  assert.equal(Math.max(...waits) < 1_000, true, `${Math.max(...waits)} ms`);
  assert.equal((await as('POST', '/projects/import', { content: '{"mockingbird":1,"routes":[]}' })).status, 201);
});

test('importa 500 rotas de uma vez', async t => {
  const as = await (await startApi(t)).signUp();
  const paths = Object.fromEntries(Array.from({ length: 500 }, (_, i) =>
    [`/r${i}/{id}`, { get: { responses: { 200: json({ type: 'string' }), 404: { description: 'Falta' } } } }]));
  const { body } = await as('POST', '/projects/import', { content: api(paths) });
  assert.equal(body.created, 500);
  const routes = (await as('GET', `/projects/${body.project.id}/routes`)).body;
  assert.equal(routes[499].path, '/r499/:id');
  assert.equal(routes[499].responses[0].id, routes[499].activeResponseId);
});

test('nome antigo longo demais é cortado; o que não cabe nas regras aparece como pulado', () => {
  const route = (extra: object) => ({ method: 'GET', path: '/a', responses: [{ statusCode: 200, body: '1' }], ...extra });
  const { routes, skipped } = parseImport(JSON.stringify({ mockingbird: 1, routes: [
    route({ name: ` ${'n'.repeat(150)}` }),
    route({ path: '/b', responses: [{ statusCode: 100, body: '' }] }),
    route({ path: '/c?d=1' }),
  ] }));
  assert.deepEqual(routes.map(({ path, name }) => [path, name]), [['/a', 'n'.repeat(100)]]);
  assert.deepEqual(skipped.map(({ path, reason }) => [path, reason]), [['/b', 'INVALID_ROUTE'], ['/c?d=1', 'INVALID_ROUTE']]);
});

test('caminho enorme no OpenAPI não prende o servidor, e tipo inválido vira JSON', () => {
  const started = performance.now();
  const huge = `/{a}${'_'.repeat(300_000)}x`;
  const { routes, skipped } = parseImport(api({
    [huge]: { get: {} },
    '/tipo': { get: { responses: { 200: { description: '', content: { 'text/html, x': { example: 'oi' } } } } } },
  }));
  assert.equal(performance.now() - started < 1000, true);
  assert.deepEqual(skipped.map(({ path, reason }) => [path.length <= 2049, reason]), [[true, 'INVALID_ROUTE']]);
  assert.deepEqual(routes.map(({ path, headers }) => [path, headers]), [['/tipo', {}]]);
});
