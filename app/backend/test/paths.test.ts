import assert from 'node:assert/strict';
import test from 'node:test';
import { copyPath, matchRoute, pathShape } from '../src/paths.js';

const match = (paths: string[], path: string) => matchRoute(paths.map(p => ({ path: p })), path)?.path;

test('parâmetro casa com exatamente um segmento', () => {
  assert.equal(match(['/users/:id'], '/users/7'), '/users/:id');
  assert.equal(match(['/users/:id'], '/users/a%2Fb'), '/users/:id');
  for (const path of ['/users', '/users/', '/users//', '/users/7/x', '/Users/7'])
    assert.equal(match(['/users/:id'], path), undefined, path);
  assert.equal(match(['/v1/items:batch'], '/v1/itemsX'), undefined);
});

test('ganha a mais específica, seja qual for a ordem', () => {
  const routes = ['/:a/:b', '/users/:id', '/:a/me', '/users/me'];
  for (const order of [routes, [...routes].reverse()]) {
    assert.equal(match(order, '/users/me'), '/users/me');
    assert.equal(match(order, '/users/7'), '/users/:id');
    assert.equal(match(order, '/x/me'), '/:a/me');
    assert.equal(match(order, '/x/y'), '/:a/:b');
  }
  assert.equal(match(['/:a/me', '/users/:id'].reverse(), '/users/me'), '/users/:id');
  assert.equal(match(['/a/:x/:y', '/:x/b/c'], '/a/b/c'), '/:x/b/c');
});

test('barra final não conta, mas o texto idêntico vence', () => {
  assert.equal(match(['/a/'], '/a'), '/a/');
  assert.equal(match(['/a'], '/a/'), '/a');
  assert.equal(match(['/a/', '/a'], '/a'), '/a');
  assert.equal(match(['/a', '/a/'], '/a/'), '/a/');
  assert.equal(match(['/users/:id', '/users/:x'], '/users/:x'), '/users/:x');
  assert.equal(match(['/'], '/'), '/');
});

test('segmentos fixos são comparados decodificados', () => {
  assert.equal(match(['/café'], '/caf%C3%A9'), '/café');
  assert.equal(match(['/caf%C3%A9'], '/caf%C3%A9'), '/caf%C3%A9');
  assert.equal(match(['/100%'], '/100%'), '/100%');
});

test('mesma forma é o mesmo endereço', () => {
  assert.equal(pathShape('/a/:id'), pathShape('/a/:x/'));
  assert.equal(pathShape('/café'), pathShape('/caf%C3%A9'));
  assert.notEqual(pathShape('/a/:id'), pathShape('/a/id'));
  assert.notEqual(pathShape('/a%2Fb'), pathShape('/a/b'));
});

test('cópia sempre muda a forma', () => {
  assert.equal(copyPath('/users', 1), '/users-copy');
  assert.equal(copyPath('/users/', 2), '/users-copy-2/');
  assert.equal(copyPath('/users/:id', 1), '/users-copy/:id');
  assert.equal(copyPath('/', 1), '/copy');
  assert.equal(copyPath('/:id', 2), '/copy-2/:id');
});
