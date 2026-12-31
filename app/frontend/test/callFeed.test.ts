import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { createCallFeed, visibleCalls, type CallFeed } from '../src/lib/callFeed'
import type { Call } from '../src/lib/contract'
import { readEvents } from '../src/lib/sse'

const call = (id: number, routeId: number | null = 1): Call => ({
  id, routeId, method: 'GET', path: '/a', query: '', requestHeaders: {}, requestBody: null, requestTruncated: false,
  statusCode: 200, responseBody: null, responseTruncated: false, durationMs: 1, createdAt: '',
})
const pause = (ms = 15) => new Promise(resolve => setTimeout(resolve, ms))
const encoder = new TextEncoder()

/** Um servidor de mentira: banco, conexões e quedas. */
function server() {
  const saved: Call[] = []
  const streams = new Set<ReadableStreamDefaultController<Uint8Array>>()
  const arrived: number[] = []
  const it = {
    saved, arrived, down: false, opened: 0, pages: 0, beforePage: async () => {},
    call(id: number, routeId: number | null = 1, live = true) {
      saved.unshift(call(id, routeId))
      if (live) for (const stream of streams) stream.enqueue(encoder.encode(`data: ${JSON.stringify(call(id, routeId))}\n\n`))
    },
    drop() { for (const stream of [...streams]) { streams.delete(stream); stream.error(new Error('caiu')) } },
    feed: null as unknown as CallFeed,
  }
  it.feed = createCallFeed({
    async open(signal) {
      it.opened++
      if (it.down) throw new Error('fora do ar')
      let mine: ReadableStreamDefaultController<Uint8Array>
      const body = new ReadableStream<Uint8Array>({ start(controller) { mine = controller; streams.add(controller) }, cancel() { streams.delete(mine) } })
      signal.addEventListener('abort', () => { if (streams.delete(mine)) mine.error(new Error('abortado')) })
      return new Response(body)
    },
    async page({ before = Infinity, routeId, limit }) {
      it.pages++
      const found = saved.filter(item => item.id < before && (routeId === undefined || item.routeId === routeId))
      const page = { calls: found.slice(0, limit), hasMore: found.length > limit }
      await it.beforePage()
      if (it.down) throw new Error('fora do ar')
      return page
    },
    async clear() { saved.length = 0 },
    retryable: error => (error as Error).message !== 'fim',
    arrived: calls => arrived.push(...calls.map(({ id }) => id)),
  }, { retryMs: 5, maxRetryMs: 10, batchMs: 1, page: 3, silenceMs: 200 })
  feeds.push(it.feed)
  return it
}
const feeds: CallFeed[] = []
afterEach(() => { for (const feed of feeds.splice(0)) feed.stop() })
const ids = (feed: CallFeed) => feed.state.get().calls.map(({ id }) => id)

test('evento partido em qualquer ponto chega inteiro', async () => {
  const text = ': connected\r\n\r\ndata: {"a":"é"}\r\n\r\n: heartbeat\n\ndata: um\ndata: dois\n\n'
  for (const size of [1, 2, 3, 7, 1000]) {
    const bytes = encoder.encode(text)
    const body = new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size)); c.close() } })
    const events: string[] = []
    for await (const part of readEvents(body)) events.push(...part)
    assert.deepEqual(events, ['{"a":"é"}', 'um\ndois'], `pedaços de ${size}`)
  }
})

test('chamada que chega durante a leitura do histórico não falta nem repete', async () => {
  const s = server()
  s.call(1)
  s.call(2)
  s.beforePage = async () => { s.beforePage = async () => {}; s.call(3); await pause(5) }
  s.feed.start()
  await pause()
  assert.deepEqual(ids(s.feed), [3, 2, 1])
  s.call(4)
  await pause()
  assert.deepEqual(ids(s.feed), [4, 3, 2, 1])
  assert.deepEqual(s.arrived, [3, 4])
})

test('depois de uma queda, busca tudo o que perdeu, mesmo em várias páginas', async () => {
  const s = server()
  for (let i = 1; i <= 5; i++) s.call(i)
  s.feed.start()
  await pause()
  assert.deepEqual(ids(s.feed), [5, 4, 3])
  s.down = true
  s.drop()
  await pause()
  assert.equal(s.feed.state.get().phase, 'reconnecting')
  for (let i = 6; i <= 14; i++) s.call(i, 1, false)
  s.down = false
  await pause(40)
  assert.equal(s.feed.state.get().phase, 'live')
  assert.deepEqual(ids(s.feed).slice(0, 12), [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3])
  assert.equal(s.feed.state.get().hasMore, true)
  await s.feed.more()
  assert.deepEqual(ids(s.feed).slice(-2), [2, 1])
  assert.equal(s.feed.state.get().hasMore, false)
})

test('queda no meio da recuperação não esconde o buraco', async () => {
  const s = server()
  s.call(1)
  s.feed.start()
  await pause()
  s.down = true
  s.drop()
  for (let i = 2; i <= 9; i++) s.call(i, 1, false)
  s.down = false
  let pages = 0
  s.beforePage = async () => { if (++pages === 2) { s.call(10); await pause(5); s.drop(); throw new Error('caiu') } }
  await pause(60)
  assert.deepEqual(ids(s.feed), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
})

test('sem nunca ter carregado, avisa que falhou e continua tentando', async () => {
  const s = server()
  s.down = true
  s.feed.start()
  await pause()
  assert.equal(s.feed.state.get().phase, 'failed')
  s.down = false
  s.call(1)
  await pause(30)
  assert.deepEqual([s.feed.state.get().phase, ids(s.feed)], ['live', [1]])
})

test('conexão muda é trocada', async () => {
  const s = server()
  s.feed.start()
  await pause(450)
  assert.ok(s.opened >= 2)
})

test('limpar não traz de volta o que uma leitura antiga ainda carregava', async () => {
  const s = server()
  for (let i = 1; i <= 6; i++) s.call(i)
  s.feed.start()
  await pause()
  s.beforePage = async () => { s.beforePage = async () => {}; await pause(20) }
  const old = s.feed.more()
  await s.feed.clear()
  await old
  assert.deepEqual(ids(s.feed), [])
  s.call(7)
  await pause()
  assert.deepEqual(ids(s.feed), [7])
})

test('histórico limpo em outra janela some ao reconectar', async () => {
  const s = server()
  s.call(1)
  s.call(2)
  s.feed.start()
  await pause()
  s.saved.length = 0
  s.saved.push(call(9))
  s.drop()
  await pause(40)
  assert.deepEqual(ids(s.feed), [9])
})

test('só desta rota junta o ao vivo com o histórico dela', async () => {
  const s = server()
  for (let i = 1; i <= 8; i++) s.call(i, i <= 4 ? 2 : 1)
  s.feed.start()
  await pause()
  await s.feed.follow(2)
  s.call(9, 2)
  s.call(10, 1)
  await pause()
  const shown = () => visibleCalls(s.feed.state.get(), s.feed.history.get()).map(({ id }) => id)
  assert.deepEqual(shown(), [9, 4, 3, 2])
  await s.feed.moreOfRoute()
  assert.deepEqual(shown(), [9, 4, 3, 2, 1])
})
