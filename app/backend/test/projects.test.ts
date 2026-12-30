import assert from 'node:assert/strict';
import test from 'node:test';
import { startApi } from './helper.js';

test('projeto: criar, listar, editar, trocar o endereço e apagar', async t => {
  const { signUp } = await startApi(t);
  const as = await signUp();
  const { status, body: project } = await as('POST', '/projects', { name: ' Loja ', description: 'Vendas' });
  assert.equal(status, 201);
  assert.deepEqual(Object.keys(project), ['id', 'name', 'description', 'token', 'createdAt', 'updatedAt']);
  assert.equal(project.name, 'Loja');
  const second = (await as('POST', '/projects', { name: 'B' })).body;
  assert.equal(second.description, null);

  const list = (await as('GET', '/projects')).body;
  assert.deepEqual(list.map((item: any) => item.id), [second.id, project.id]);
  assert.deepEqual([list[0].routeCount, list[0].callCount24h, list[0].lastCallAt], [0, 0, null]);

  const path = `/projects/${project.id}`;
  assert.equal((await as('PUT', path, { name: 'Nova' })).body.description, 'Vendas');
  assert.equal((await as('PUT', path, { description: null })).body.description, null);
  assert.equal((await as('GET', path)).body.name, 'Nova');
  const rotated = (await as('POST', `${path}/rotate-token`)).body;
  assert.notEqual(rotated.token, project.token);
  assert.equal((await as('DELETE', path)).status, 204);
  assert.equal((await as('GET', path)).body.code, 'NOT_FOUND');
});

test('limites do projeto', async t => {
  const as = await (await startApi(t)).signUp();
  for (const [input, field] of [[{ name: ' ' }, 'name'], [{ name: 'x'.repeat(101) }, 'name'],
    [{ name: 'x', description: 'x'.repeat(501) }, 'description'], [{ name: 'a\0' }, 'name']] as const) {
    const { status, body } = await as('POST', '/projects', input);
    assert.deepEqual([status, body.code, body.field], [400, 'INVALID_INPUT', field]);
  }
  for (const id of ['0', 'x', '99999999999', '-1', '1.5']) assert.equal((await as('GET', `/projects/${id}`)).status, 404);
});

test('projeto de outra conta não existe', async t => {
  const { signUp } = await startApi(t);
  const [owner, other] = [await signUp(), await signUp()];
  const { id } = (await owner('POST', '/projects', { name: 'Loja' })).body;
  for (const [method, path] of [['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/rotate-token']] as const)
    assert.equal((await other(method, `/projects/${id}${path}`, method === 'PUT' ? { name: 'x' } : undefined)).status, 404);
  assert.deepEqual((await other('GET', '/projects')).body, []);
  assert.equal((await owner('GET', `/projects/${id}`)).body.name, 'Loja');
});
