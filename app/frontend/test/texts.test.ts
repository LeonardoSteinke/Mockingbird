import assert from 'node:assert/strict'
import { test } from 'node:test'
import { en } from '../src/i18n/en'
import { pt } from '../src/i18n/pt'
import { formatAgo, formatCallCount, formatSize, formatTime } from '../src/lib/format'

function leaves(value: unknown, path = ''): [string, unknown][] {
  if (typeof value !== 'object' || value === null) return [[path, value]]
  return Object.entries(value).flatMap(([key, child]) => leaves(child, `${path}.${key}`))
}

test('os dois idiomas têm as mesmas chaves, nenhuma vazia', () => {
  const ignored = /^\.sign\.demo\./
  const keys = (texts: object) => leaves(texts).map(([key]) => key).filter(key => !ignored.test(key)).sort()
  assert.deepEqual(keys(en), keys(pt))
  for (const [key, text] of [...leaves(pt), ...leaves(en)]) assert.ok(text !== '', key)
})

test('nenhum texto em inglês ficou em português', () => {
  for (const [key, text] of leaves(en)) {
    if (typeof text === 'string') assert.doesNotMatch(text, /[ãõçáéíóúâêô]|\b(rota|chamada|resposta|não)\b/i, key)
  }
})

test('singular e plural', () => {
  assert.equal(pt.calls.newCount(1), '1 chamada nova')
  assert.equal(pt.calls.newCount(3), '3 chamadas novas')
  assert.equal(en.calls.newCount(1), '1 new call')
})

test('números, tamanhos e datas no idioma', () => {
  assert.equal(formatCallCount(499, 'pt'), '499')
  assert.equal(formatCallCount(500, 'pt'), '500+')
  assert.equal(formatCallCount(900, 'en'), '500+')
  assert.equal(formatSize(98, 'pt'), '98 B')
  assert.equal(formatSize(1536, 'pt'), '1,5 KB')
  assert.equal(formatSize(1536, 'en'), '1.5 KB')
  const now = Date.parse('2026-01-02T12:00:00Z')
  assert.equal(formatAgo('2026-01-02T11:58:00Z', 'pt', now), 'há 2 minutos')
  assert.equal(formatAgo('2026-01-02T09:00:00Z', 'en', now), '3 hours ago')
  assert.equal(formatAgo('2026-01-02T12:00:09Z', 'pt', now), 'agora')
  assert.match(formatTime('2026-01-02T12:00:00', 'pt', new Date('2026-01-02T18:00:00')), /^12:00:00$/)
  assert.match(formatTime('2026-01-01T12:00:00', 'pt', new Date('2026-01-02T18:00:00')), /^01\/01 12:00:00$/)
})
