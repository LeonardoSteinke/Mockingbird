import { MAX_CALLS, type Call, type CallPage } from './contract'
import { readEvents } from './sse'
import { createStore } from './store'

export type FeedState = {
  /** `failed`: nunca carregou. `reconnecting`: já tem lista, mas está sem conexão. */
  phase: 'loading' | 'live' | 'reconnecting' | 'failed'
  error: unknown
  /** Da mais nova para a mais antiga. */
  calls: Call[]
  hasMore: boolean
}
export type RouteHistory = { routeId: number; calls: Call[]; hasMore: boolean; phase: 'loading' | 'ready' | 'failed' }

type Deps = {
  open: (signal: AbortSignal) => Promise<Response>
  page: (query: { before?: number; routeId?: number; limit: number }, signal: AbortSignal) => Promise<CallPage>
  clear: () => Promise<void>
  /** Falso para erro que não passa sozinho: sessão vencida, projeto apagado. */
  retryable: (error: unknown) => boolean
  /** Só chamadas ao vivo; o que veio do histórico não passa por aqui. */
  arrived: (calls: Call[]) => void
}
const TIMING = { retryMs: 1000, maxRetryMs: 30_000, stableMs: 10_000, silenceMs: 60_000, batchMs: 80, page: 50 }

export function mergeCalls(a: Call[], b: Call[]): Call[] {
  if (!a.length || !b.length) return a.length ? a : b
  return [...new Map([...b, ...a].map(call => [call.id, call])).values()].sort((x, y) => y.id - x.id)
}

export type CallFeed = ReturnType<typeof createCallFeed>

/**
 * As chamadas de um projeto, ao vivo. A conexão abre antes de o histórico ser
 * lido, e o que chega pelos dois caminhos se junta pelo id: assim nada falta
 * nem repete, mesmo depois de uma queda.
 */
export function createCallFeed(deps: Deps, timing: Partial<typeof TIMING> = {}) {
  const { retryMs, maxRetryMs, stableMs, silenceMs, batchMs, page: PAGE } = { ...TIMING, ...timing }
  const state = createStore<FeedState>({ phase: 'loading', error: null, calls: [], hasMore: false })
  const history = createStore<RouteHistory | null>(null)
  const set = (part: Partial<FeedState>) => state.set({ ...state.get(), ...part })

  /** Daqui para baixo a lista não tem buraco. */
  let syncedTo = 0
  let synced = false
  let loaded = false
  /** Muda ao limpar: resposta pedida antes disso não vale mais. */
  let epoch = 0
  let running: AbortController | null = null
  let connection: AbortController | null = null
  let lastSign = 0
  let wake = () => {}
  let waiting: Call[] = []
  let batch: ReturnType<typeof setTimeout> | undefined

  function add(calls: Call[]) {
    const merged = mergeCalls(state.get().calls, calls)
    set(merged.length > MAX_CALLS ? { calls: merged.slice(0, MAX_CALLS), hasMore: false } : { calls: merged })
    if (synced) syncedTo = merged[0]?.id ?? 0
  }
  function flush() {
    clearTimeout(batch)
    batch = undefined
    const calls = waiting
    waiting = []
    if (!calls.length) return
    add(calls)
    deps.arrived(calls)
  }

  async function read(response: Response) {
    for await (const events of readEvents(response.body!)) {
      lastSign = Date.now()
      for (const event of events) {
        try { waiting.push(JSON.parse(event) as Call) } catch { /* evento estragado não derruba a conexão */ }
      }
      // Junta rajadas: a tela redesenha uma vez, não a cada chamada
      if (waiting.length) batch ??= setTimeout(flush, batchMs)
    }
  }

  /** Lê o histórico até encostar no que já se tinha. */
  async function sync(signal: AbortSignal): Promise<void> {
    const mine = epoch
    const from = syncedTo
    const top = state.get().calls[0]?.id ?? 0
    const got: Call[] = []
    let more: boolean
    for (;;) {
      const page = await deps.page({ limit: PAGE, before: got.at(-1)?.id }, signal)
      if (mine !== epoch) return sync(signal)
      got.push(...page.calls)
      more = page.hasMore && page.calls.length > 0
      if (!more || from === 0 || got.at(-1)!.id <= from || got.length >= MAX_CALLS) break
    }
    const { calls, hasMore } = state.get()
    const oldest = got.at(-1)?.id ?? 0
    const joined = more && from > 0 && oldest <= from
    if (!joined) {
      // Ou é o histórico inteiro, ou há um buraco abaixo: o que ficou de fora já não existe ou será relido
      const known = new Set(got.map(({ id }) => id))
      set({ calls: calls.filter(({ id }) => id > top || known.has(id)) })
    }
    synced = true
    loaded = true
    set({ hasMore: joined ? hasMore : more })
    add(got)
    set({ phase: 'live', error: null })
    const route = history.get()
    if (route?.phase === 'failed') void follow(route.routeId)
  }

  async function connect(signal: AbortSignal) {
    const response = await deps.open(signal)
    lastSign = Date.now()
    await Promise.all([read(response), sync(signal)])
  }

  async function run(signal: AbortSignal) {
    let attempt = 0
    while (!signal.aborted) {
      const mine = connection = new AbortController()
      const started = lastSign = Date.now()
      const watch = setInterval(() => { if (Date.now() - lastSign > silenceMs) mine.abort() }, Math.min(5000, silenceMs / 2))
      let error: unknown = null
      try {
        await connect(AbortSignal.any([signal, mine.signal]))
      } catch (reason) {
        if (!mine.signal.aborted) error = reason
      } finally {
        clearInterval(watch)
        mine.abort()
        synced = false
      }
      if (signal.aborted) return
      flush()
      set({ phase: loaded ? 'reconnecting' : 'failed', error })
      if (error && !deps.retryable(error)) return
      if (Date.now() - started > stableMs) attempt = 0
      // Espera crescente, com sorteio para as abas não voltarem todas juntas
      const delay = Math.min(maxRetryMs, retryMs * 2 ** attempt++) * (0.75 + Math.random() / 2)
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, delay)
        wake = () => { clearTimeout(timer); resolve() }
        signal.addEventListener('abort', wake, { once: true })
      })
      wake = () => {}
    }
  }

  function start() {
    if (running) return
    running = new AbortController()
    const { signal } = running
    void run(signal).finally(() => { if (running?.signal === signal) running = null })
  }
  function stop() {
    running?.abort()
    running = null
    clearTimeout(batch)
    batch = undefined
    waiting = []
    synced = false
  }

  /** Voltou a rede ou a aba: não espera o próximo prazo, e troca uma conexão que parece morta. */
  function check() {
    start()
    wake()
    if (Date.now() - lastSign > silenceMs / 2) connection?.abort()
  }

  async function more(): Promise<void> {
    const mine = epoch
    const before = state.get().calls.at(-1)?.id
    if (!before || !state.get().hasMore) return
    const page = await deps.page({ limit: PAGE, before }, new AbortController().signal)
    // Se a lista foi refeita enquanto isso, esta página pode não encostar mais nela
    if (mine !== epoch || state.get().calls.at(-1)?.id !== before) return
    set({ hasMore: page.hasMore })
    add(page.calls)
  }

  /** O histórico de uma rota só: pode ir mais longe do que a lista geral já carregou. */
  async function follow(routeId: number | null): Promise<void> {
    if (routeId === null) return history.set(null)
    history.set({ routeId, calls: [], hasMore: false, phase: 'loading' })
    await moreOfRoute()
  }
  async function moreOfRoute(): Promise<void> {
    const current = history.get()
    if (!current) return
    const mine = epoch
    try {
      const page = await deps.page({ limit: PAGE, routeId: current.routeId, before: current.calls.at(-1)?.id }, new AbortController().signal)
      if (mine !== epoch || history.get() !== current) return
      history.set({ ...current, calls: mergeCalls(current.calls, page.calls), hasMore: page.hasMore, phase: 'ready' })
    } catch {
      if (history.get() === current) history.set({ ...current, phase: current.calls.length ? 'ready' : 'failed' })
    }
  }

  async function clear(): Promise<void> {
    await deps.clear()
    epoch++
    clearTimeout(batch)
    batch = undefined
    waiting = []
    syncedTo = 0
    set({ calls: [], hasMore: false })
    const route = history.get()
    if (route) history.set({ ...route, calls: [], hasMore: false, phase: 'ready' })
    // Uma chamada pode ter chegado entre o apagar e a resposta: relê para não perdê-la
    if (synced && connection) {
      const { signal } = connection
      await sync(signal).catch(() => connection?.abort())
    }
  }

  return { state, history, start, stop, check, more, follow, moreOfRoute, clear }
}

/** O que a coluna mostra: tudo, ou só o da rota aberta. */
export function visibleCalls(state: FeedState, history: RouteHistory | null): Call[] {
  if (!history) return state.calls
  return mergeCalls(state.calls.filter(({ routeId }) => routeId === history.routeId), history.calls)
}
