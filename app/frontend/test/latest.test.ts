import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLatest } from '../src/lib/latest'
import { serially } from '../src/lib/serial'

const tick = () => new Promise(resolve => setImmediate(resolve))

/** Um servidor de mentira que só responde quando o teste manda. */
function setup() {
  const sent: string[] = []
  const failures: string[] = []
  let answer: { ok: () => void; no: () => void } = { ok() {}, no() {} }
  const latest = createLatest<number, string>({
    send: (_, value) => new Promise((resolve, reject) => {
      sent.push(value)
      answer = { ok: () => resolve(), no: () => reject(new Error('fora do ar')) }
    }),
    failed: (_, value) => failures.push(value),
  })
  return { latest, sent, failures, ok: async () => { answer.ok(); await tick() }, no: async () => { answer.no(); await tick() } }
}

test('trocas seguidas: só a primeira e a última viajam, e vale a última', async () => {
  const { latest, sent, failures, ok } = setup()
  for (const value of ['a', 'b', 'c', 'd']) latest.push(1, value)
  assert.equal(latest.pending.get().get(1), 'd')
  assert.deepEqual(sent, ['a'])
  await ok()
  assert.deepEqual(sent, ['a', 'd'])
  assert.equal(latest.pending.get().get(1), 'd')
  await ok()
  assert.equal(latest.pending.get().size, 0)
  assert.deepEqual(failures, [])
})

test('falha volta e avisa uma vez', async () => {
  const { latest, failures, no } = setup()
  latest.push(1, 'a')
  await no()
  assert.equal(latest.pending.get().size, 0)
  assert.deepEqual(failures, ['a'])
})

test('falha de uma escolha já superada não avisa: tenta a nova', async () => {
  const { latest, sent, failures, no, ok } = setup()
  latest.push(1, 'a')
  latest.push(1, 'b')
  await no()
  assert.deepEqual(failures, [])
  assert.deepEqual(sent, ['a', 'b'])
  await ok()
  assert.deepEqual(failures, [])
})

test('ir e voltar rápido ainda confirma a escolha final', async () => {
  const { latest, sent, ok } = setup()
  latest.push(1, 'b')
  latest.push(1, 'a')
  await ok()
  await ok()
  assert.deepEqual(sent, ['b', 'a'])
})

test('escritas do mesmo projeto vão uma de cada vez, e uma falha não trava a fila', async () => {
  const log: string[] = []
  const slow = serially('p', async () => { log.push('1 saiu'); await tick(); log.push('1 voltou'); throw new Error('x') })
  const next = serially('p', async () => { log.push('2 saiu') })
  await assert.rejects(slow)
  await next
  assert.deepEqual(log, ['1 saiu', '1 voltou', '2 saiu'])
})
