import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findJsonError, formatJson, tokenize } from '../src/lib/json'

test('formatar muda a forma e nunca o conteúdo', () => {
  const text = '{"id":12345678901234567890,"preco":1.0,"a":1,"a":2,"vazio":{},"lista":[ ],"t":"\\u00e9 {[,:]} \\"x\\"","n":[1,-2.50e+3,true,null]}'
  const formatted = formatJson(text)
  assert.equal(formatted, `{
  "id": 12345678901234567890,
  "preco": 1.0,
  "a": 1,
  "a": 2,
  "vazio": {},
  "lista": [],
  "t": "\\u00e9 {[,:]} \\"x\\"",
  "n": [
    1,
    -2.50e+3,
    true,
    null
  ]
}`)
  const letters = (json: string) => tokenize(json).filter(token => token.type !== 'space').map(token => token.text)
  assert.deepEqual(letters(formatted), letters(text))
  assert.equal(formatJson(formatted), formatted)
})

test('formatar iguala JSON.stringify nos casos comuns', () => {
  const value = { a: [1, 2, { b: 'c' }], d: { e: [] }, f: '', g: [[1], []] }
  assert.equal(formatJson(JSON.stringify(value)), JSON.stringify(value, null, 2))
})

test('aponta a linha do erro', () => {
  const cases: [string, number, boolean][] = [
    ['{\n  "a": 1\n  "b": 2\n}', 3, false],
    ['{\n  "a": 1,\n}', 3, false],
    ['{"a": 1', 1, true],
    ['{\n  "a": [1, 2\n', 3, true],
    ['{\n  "a": tru\n}', 2, false],
    ['[1, 02]', 1, false],
    ['{"a": "sem fim\n}', 1, false],
    ['{} {}', 1, false],
    ["{'a': 1}", 1, false],
    ['[1,,2]', 1, false],
  ]
  for (const [text, line, atEnd] of cases) {
    const error = findJsonError(text)
    assert.ok(error, text)
    assert.deepEqual([error.line, error.atEnd], [line, atEnd], text)
  }
})

test('texto válido ou vazio não tem erro', () => {
  for (const text of ['', '  \n', '{}', '[1.5e3, "a", null]', '"texto"', '0']) assert.equal(findJsonError(text), null, text)
})

test('colorir devolve o texto inteiro, mesmo quebrado', () => {
  for (const text of ['{"a": "<img src=x onerror=alert(1)>", b: 1', 'solto "sem fim', '\\ @ é 1.2.3', '"a\\'])
    assert.equal(tokenize(text).map(token => token.text).join(''), text)
  assert.deepEqual(tokenize('{"a": "b"}').filter(token => token.type !== 'space').map(token => token.type), ['mark', 'key', 'mark', 'string', 'mark'])
})
