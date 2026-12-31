import { api } from './api'
import { createCallFeed, visibleCalls, type CallFeed } from './callFeed'
import type { Call, Route } from './contract'
import { codeOf } from './errors'
import { matchRoute } from './paths'
import { createStore, useStore } from './store'

/** Rotas que acabaram de atender: o olho delas pisca. O número muda a cada chamada. */
export const singing = createStore<Readonly<Record<number, number>>>({})
const SING_MS = 1600
/** Aba escondida solta a conexão depois disso: o navegador só abre seis por site. */
const HIDDEN_MS = 60_000
let songs = 0

function sing(calls: Call[]) {
  const mine = ++songs
  const routes = [...new Set(calls.flatMap(({ routeId }) => routeId ?? []))]
  if (!routes.length) return
  singing.set({ ...singing.get(), ...Object.fromEntries(routes.map(id => [id, mine])) })
  setTimeout(() => singing.set(Object.fromEntries(Object.entries(singing.get()).filter(([, song]) => song !== mine))), SING_MS)
}

export function createProjectFeed(projectId: number): CallFeed {
  return createCallFeed({
    open: signal => api.callStream(projectId, signal),
    page: (query, signal) => api.calls(projectId, query, signal),
    clear: () => api.clearCalls(projectId),
    retryable: error => !['UNAUTHORIZED', 'NOT_FOUND'].includes(codeOf(error)),
    arrived: sing,
  })
}

/** Mantém a conexão enquanto a tela do projeto estiver aberta. */
export function keepFeed(feed: CallFeed): () => void {
  let hidden: ReturnType<typeof setTimeout> | undefined
  const onVisibility = () => {
    clearTimeout(hidden)
    if (document.visibilityState === 'hidden') hidden = setTimeout(feed.stop, HIDDEN_MS)
    else feed.check()
  }
  feed.start()
  document.addEventListener('visibilitychange', onVisibility)
  addEventListener('online', feed.check)
  return () => {
    clearTimeout(hidden)
    document.removeEventListener('visibilitychange', onVisibility)
    removeEventListener('online', feed.check)
    feed.stop()
  }
}

/** Rota apagada também deixa a chamada sem `routeId`; só o 404 diz que não havia rota. */
export const hadNoRoute = (call: Call) => call.routeId === null && call.statusCode === 404

/** A rota que hoje atenderia uma chamada que, na hora, não encontrou nenhuma. */
export function servedNow(call: Call, routes: Route[]): Route | undefined {
  if (!hadNoRoute(call)) return
  const match = (method: string) => matchRoute(routes.filter(route => route.method === method), call.path)
  return match(call.method) ?? (call.method === 'HEAD' ? match('GET') : undefined)
}

export const useVisibleCalls = (feed: CallFeed) => visibleCalls(useStore(feed.state), useStore(feed.history))
