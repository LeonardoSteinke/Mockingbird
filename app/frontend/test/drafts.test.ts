import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { MockResponse, Route } from '../src/lib/contract'

const saved = new Map<string, string>()
Object.assign(globalThis, {
  sessionStorage: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { saved.set(key, value) },
    removeItem: (key: string) => { saved.delete(key) },
  },
})
const { clearDraft, dirtyIn, drafts, endSaving, flushDrafts, isDirty, openDrafts, orphans, rebaseDraft, setDraft, startSaving, textOf } = await import('../src/lib/drafts')

const response = (id: number, body: string): MockResponse => ({ id, name: `r${id}`, statusCode: 200, body, order: id })
const route: Route = {
  id: 1, projectId: 9, name: '', method: 'GET', path: '/a', delay: 0, authType: 'none', authValue: '', headers: {}, order: 0,
  activeResponseId: 10, responses: [response(10, '{}'), response(11, '[]')], updatedAt: '',
}
const [first, second] = route.responses as [MockResponse, MockResponse]

let account = 100
beforeEach(() => { saved.clear(); openDrafts(++account) })

test('cada resposta guarda o seu texto; voltar ao original tira a pendência', () => {
  setDraft(route, first, '{"a":1}')
  setDraft(route, second, '[1]')
  assert.deepEqual(dirtyIn(drafts.get(), route).map(r => r.id), [10, 11])
  setDraft(route, first, '{}')
  assert.equal(isDirty(drafts.get(), first), false)
  assert.equal(textOf(drafts.get(), second), '[1]')
})

test('dado novo do servidor não troca o texto digitado', () => {
  setDraft(route, first, 'meu texto')
  const fromServer = { ...first, body: '{"outra":"janela"}' }
  assert.equal(textOf(drafts.get(), fromServer), 'meu texto')
  assert.equal(isDirty(drafts.get(), fromServer), true)
})

test('o que foi digitado enquanto salvava continua pendente', () => {
  setDraft(route, first, 'v1')
  startSaving(first.id)
  setDraft(route, first, 'v2')
  endSaving(first.id, 'v1')
  assert.equal(textOf(drafts.get(), { ...first, body: 'v1' }), 'v2')
  startSaving(first.id)
  endSaving(first.id, 'v2')
  assert.deepEqual(drafts.get(), {})
})

test('voltar ao texto antigo com o novo a caminho também fica pendente', () => {
  setDraft(route, first, 'v1')
  startSaving(first.id)
  setDraft(route, first, first.body)
  endSaving(first.id, 'v1')
  assert.equal(textOf(drafts.get(), { ...first, body: 'v1' }), first.body)
})

test('se o envio falha, o rascunho fica; igual ao servidor, some', () => {
  setDraft(route, first, 'v1')
  startSaving(first.id)
  endSaving(first.id, first.body)
  assert.equal(textOf(drafts.get(), first), 'v1')
  startSaving(first.id)
  setDraft(route, first, first.body)
  endSaving(first.id, first.body)
  assert.deepEqual(drafts.get(), {})
})

test('recarregar recupera o rascunho; outra conta não o vê', () => {
  setDraft(route, first, 'depois de recarregar')
  flushDrafts()
  const mine = account
  openDrafts(++account)
  assert.deepEqual(drafts.get(), {})
  openDrafts(mine)
  assert.equal(textOf(drafts.get(), first), 'depois de recarregar')
  clearDraft(first.id)
  flushDrafts()
  assert.equal(saved.size, 0)
})

test('rascunho de resposta apagada em outra janela aparece como órfão', () => {
  setDraft(route, second, 'não me perca')
  const left = { ...route, responses: [first] }
  assert.deepEqual(orphans(drafts.get(), 9, [left]).map(([id, draft]) => [id, draft.text]), [[11, 'não me perca']])
  assert.deepEqual(orphans(drafts.get(), 9, [route]), [])
  assert.deepEqual(orphans(drafts.get(), 8, [left]), [])
})

test('o rascunho lembra o corpo de origem até a pessoa aceitar o novo', () => {
  setDraft(route, first, 'v1')
  setDraft(route, { ...first, body: 'de outra janela' }, 'v2')
  assert.equal(drafts.get()[first.id]?.base, first.body)
  rebaseDraft({ id: first.id, body: 'de outra janela' })
  assert.equal(drafts.get()[first.id]?.base, 'de outra janela')
})
