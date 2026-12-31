import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { closeToast, dismissAll, dismissPlain, dismissProject, notify, onScreen, toasts, undoLast } from '../src/lib/toast'

const shown = () => toasts.get().map(({ text }) => text)
const visible = () => onScreen(toasts.get()).map(({ text }) => text)
beforeEach(dismissAll)

test('aviso comum troca de lugar só com outro comum', () => {
  notify('apagada', { undo() {} })
  notify('copiado')
  notify('salvo')
  assert.deepEqual(shown(), ['apagada', 'salvo'])
})

test('os desfazeres voltam um a um, do mais novo ao mais antigo', () => {
  const done: string[] = []
  for (const name of ['a', 'b', 'c']) notify(name, { undo: () => { done.push(name) } })
  notify('copiado')
  while (undoLast());
  assert.deepEqual(done, ['c', 'b', 'a'])
  assert.deepEqual(shown(), ['copiado'])
})

test('na tela cabem dois, e o Desfazer mais novo é sempre um deles', () => {
  for (const name of ['a', 'b', 'c']) notify(name, { undo() {} })
  assert.deepEqual(visible(), ['b', 'c'])
  notify('copiado')
  assert.deepEqual(visible(), ['c', 'copiado'])
})

test('com ação e sem prazo, só sai quando a pessoa fecha', () => {
  let closed = 0
  const options = { key: 'x', ms: Infinity, action: { label: 'Criar de novo', run() {} }, onClose: () => { closed++ } }
  notify('sumiu', options)
  notify('apagada', { undo() {} })
  notify('sumiu', options)
  assert.deepEqual(shown(), ['sumiu', 'apagada'])
  undoLast()
  dismissPlain()
  assert.deepEqual(shown(), ['sumiu'])
  closeToast(toasts.get()[0]!)
  assert.deepEqual([shown().length, closed], [0, 1])
})

test('o desfazer que falha volta ao lugar dele na pilha', () => {
  const id = notify('a', { undo() {} })
  notify('b', { undo() {} })
  notify('falhou', { undo() {}, id })
  assert.deepEqual(shown(), ['falhou', 'b'])
})

test('apagar o projeto leva junto os desfazeres dele', () => {
  notify('a', { undo() {}, projectId: 1 })
  notify('b', { undo() {}, projectId: 2 })
  dismissProject(1)
  assert.deepEqual(shown(), ['b'])
})
