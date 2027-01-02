import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectLanguage } from '../src/lib/preferences'

test('português em qualquer posição da lista abre em português', () => {
  assert.equal(detectLanguage(['pt-BR', 'en-US']), 'pt')
  assert.equal(detectLanguage(['en-US', 'en', 'pt-BR']), 'pt')
  assert.equal(detectLanguage(['PT']), 'pt')
})

test('sem português na lista, abre em inglês', () => {
  assert.equal(detectLanguage(['en-US', 'es']), 'en')
  assert.equal(detectLanguage([]), 'en')
})
