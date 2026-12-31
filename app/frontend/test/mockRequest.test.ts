import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import type { Route } from '../src/lib/contract'
import { buildRequest, emptyInput, missingParams, toCurl } from '../src/lib/mockRequest'
import { paramsOf, readablePath, withParams } from '../src/lib/paths'

const route = (part: Partial<Route>): Route => ({
  id: 1, projectId: 1, name: '', method: 'GET', path: '/a', delay: 0, authType: 'none', authValue: '', headers: {}, order: 0, activeResponseId: 1, responses: [], updatedAt: '', ...part,
})
const base = 'http://localhost/api/mock/abc'
/** Passa o comando por um terminal de verdade, com um `curl` que só mostra o que recebeu. */
const argumentsOf = (command: string): string[] =>
  execFileSync('sh', ['-c', `curl() { for a in "$@"; do printf '%s\\0' "$a"; done; }\n${command}`]).toString().split('\0').slice(0, -1)

test('parâmetros seguem a regra do servidor', () => {
  assert.deepEqual(paramsOf('/a/:id/b/:Ação_2/:9x/pre:nome/:id'), ['id', 'Ação_2'])
})

test('valor de parâmetro não escapa do seu trecho', () => {
  const { url } = buildRequest(base, route({ path: '/p/:id/x' }), { params: { id: ' a/b?c#d é ' }, query: '?q=um dois&r=%20#x', body: '' })
  assert.equal(url, `${base}/p/a%2Fb%3Fc%23d%20%C3%A9/x?q=um%20dois&r=%20%23x`)
})

test('caminho com acento, espaço e % solto vira endereço válido', () => {
  assert.equal(buildRequest(base, route({ path: '/preço 10%/%20/{x}' })).url, `${base}/pre%C3%A7o%2010%25/%20/%7Bx%7D`)
})

test('parâmetro vazio, ponto ou ponto-ponto impede a chamada', () => {
  const input = { ...emptyInput('GET'), params: { a: '..', b: ' ', c: '1' } }
  assert.deepEqual(missingParams(route({ path: '/:a/:b/:c' }), input), ['a', 'b'])
})

test('GET não leva corpo; POST leva, com o tipo', () => {
  const input = { params: {}, query: '', body: '{}' }
  assert.equal(buildRequest(base, route({}), input).body, undefined)
  assert.deepEqual(buildRequest(base, route({ method: 'POST' }), input).headers, { 'Content-Type': 'application/json' })
})

test('o curl chega inteiro ao terminal, seja qual for o texto', () => {
  const nasty = `it's "$HOME" \`id\` \\ $(id)\n!fim`
  const command = toCurl(buildRequest(base, route({ method: 'POST', path: "/o'brien", authType: 'bearer', authValue: nasty.replace('\n', '') }), { params: {}, query: "a='b'", body: nasty }))
  assert.deepEqual(argumentsOf(command), [
    '-X', 'POST', `${base}/o'brien?a='b'`, '-H', `Authorization: Bearer ${nasty.replace('\n', '')}`, '-H', 'Content-Type: application/json', '--data-raw', nasty,
  ])
})

test('curl com usuário e senha, e com HEAD', () => {
  assert.deepEqual(argumentsOf(toCurl(buildRequest(base, route({ authType: 'basic', authValue: "ana:s'enha" })))), ['-X', 'GET', `${base}/a`, '-u', "ana:s'enha"])
  // Sem dois-pontos o -u pediria a senha no teclado
  assert.deepEqual(argumentsOf(toCurl(buildRequest(base, route({ authType: 'basic', authValue: 'ana' })))).slice(-2), ['-H', 'Authorization: Basic YW5h'])
  assert.deepEqual(argumentsOf(toCurl(buildRequest(base, route({ method: 'HEAD' })))), ['--head', `${base}/a`])
})

test('trechos que parecem identificador viram parâmetro', () => {
  assert.equal(withParams('/a/42/b/7/c'), '/a/:id/b/:id2/c')
  assert.equal(withParams('/:id/3f2504e0-4f89-41d3-9a0c-0305e82c3301/v2'), '/:id/:id2/v2')
  assert.equal(withParams('/cupons/BEMVINDO10'), '/cupons/BEMVINDO10')
})

test('caminho recebido fica legível sem mudar de sentido', () => {
  assert.equal(readablePath('/pre%C3%A7o/a%2Fb/x%20y/%zz'), '/preço/a%2Fb/x%20y/%zz')
})
