import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchRoute } from '../src/lib/paths'

const routes = ['/pedidos/:id', '/pedidos/novo', '/:a/novo', '/caf%C3%A9', '/x/', '/'].map(path => ({ path }))
const find = (path: string) => matchRoute(routes, path)?.path

test('acha a rota que o servidor escolheria', () => {
  assert.equal(find('/pedidos/8'), '/pedidos/:id')
  assert.equal(find('/pedidos/novo'), '/pedidos/novo')
  assert.equal(find('/outros/novo'), '/:a/novo')
  assert.equal(find('/café'), '/caf%C3%A9')
  assert.equal(find('/x'), '/x/')
  assert.equal(find('/'), '/')
})
test('não acha quando falta ou sobra trecho', () => {
  assert.equal(find('/pedidos'), undefined)
  assert.equal(find('/pedidos//'), undefined)
  assert.equal(find('/pedidos/8/itens'), undefined)
})
