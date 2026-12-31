import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { texts, type Texts } from '../i18n'
import { api } from './api'
import type { MockResponse, Project, ResponseInput, Route, RouteInput, RoutePatch } from './contract'
import { clearDraft, drafts, isDirty, endSaving, rebaseDraft, saving, setDraft, startSaving, textOf } from './drafts'
import { codeOf, errorText } from './errors'
import { createLatest } from './latest'
import { currentLayout } from './layout'
import { createPlaces } from './order'
import { queryClient } from './queryClient'
import { navigate, path } from './router'
import { serially } from './serial'
import { holdAccount } from './session'
import { useStore } from './store'
import { announce, notify } from './toast'
import { editing, showRoutes } from './workspace'

const key = (projectId: number) => ['routes', projectId]
const cached = (projectId: number) => queryClient.getQueryData<Route[]>(key(projectId)) ?? []

/** Uma busca que saiu antes da escrita não pode chegar depois e desfazê-la na tela. */
async function write(projectId: number, change: (routes: Route[]) => Route[]) {
  await queryClient.cancelQueries({ queryKey: key(projectId) })
  queryClient.setQueryData<Route[]>(key(projectId), routes => routes && change(routes))
}
const writeRoute = (route: Route) => write(route.projectId, routes =>
  routes.some(({ id }) => id === route.id) ? routes.map(old => (old.id === route.id ? route : old)) : [...routes, route])
export const refetch = (projectId: number) => queryClient.invalidateQueries({ queryKey: key(projectId) })

export const activeOf = (route: Route): MockResponse =>
  route.responses.find(({ id }) => id === route.activeResponseId) ?? route.responses[0]!
export const nameOf = (response: Pick<MockResponse, 'name'>) => response.name || texts().responses.untitled
export const labelOfResponse = (response: Pick<MockResponse, 'name' | 'statusCode'>) => `${response.statusCode} ${response.name}`.trim()
export const labelOf = (route: Pick<Route, 'method' | 'path'>) => `${route.method} ${route.path}`

/* ---------- Troca da resposta ---------- */

const switches = createLatest<number, { projectId: number; responseId: number }>({
  send: (routeId, { projectId, responseId }) => serially(projectId, async () => writeRoute(await api.activate(routeId, responseId))),
  failed(routeId, { projectId, responseId }) {
    if (editing.get() === responseId) editing.set(null)
    const route = cached(projectId).find(({ id }) => id === routeId)
    if (route) notify(texts().responses.switchFailed(activeOf(route).statusCode), { error: true })
    void refetch(projectId)
  },
})

/** A resposta no editor: a escolhida ou, sem escolha, a que está respondendo. */
export const editedIn = (route: Route, chosen: number | null): MockResponse => route.responses.find(({ id }) => id === chosen) ?? activeOf(route)

/** Muda na tela na hora; se o servidor recusar, volta e avisa. */
export function switchTo(route: Route, response: MockResponse) {
  if (response.id === route.activeResponseId) return
  switches.push(route.id, { projectId: route.projectId, responseId: response.id })
  // O editor acompanha a troca, menos se houver texto não salvo nele
  const current = editedIn(route, editing.get())
  editing.set(isDirty(drafts.get(), current) ? current.id : response.id)
  announce(texts().responses.nowLive(response.statusCode, nameOf(response)))
}

/* ---------- Ordem das rotas ---------- */

const orders = createLatest<number, number[]>({
  send: (projectId, ids) => serially(projectId, async () => {
    await api.orderRoutes(projectId, ids)
    await write(projectId, routes => inOrder(routes, ids))
  }),
  failed(projectId) {
    notify(texts().routes.orderFailed, { error: true })
    void refetch(projectId)
  },
})

function inOrder(routes: Route[], ids: number[]): Route[] {
  const place = new Map(ids.map((id, i) => [id, i]))
  return [...routes].sort((a, b) => (place.get(a.id) ?? ids.length) - (place.get(b.id) ?? ids.length))
}

export function moveRoute(routes: Route[], id: number, to: number) {
  const from = routes.findIndex(route => route.id === id)
  const route = routes[from]
  const t = texts().routes
  if (!route || from === to) return
  if (to < 0 || to >= routes.length) return announce(to < 0 ? t.alreadyFirst : t.alreadyLast)
  const ids = routes.map(item => item.id)
  ids.splice(to, 0, ...ids.splice(from, 1))
  orders.push(route.projectId, ids)
  announce(t.position(labelOf(route), to + 1, routes.length))
}

/* ---------- Leitura; id 0 quer dizer nenhum projeto ---------- */

export function useProject(id: number) {
  return useQuery<Project>({
    enabled: id > 0,
    queryKey: ['project', id],
    queryFn: ({ signal }) => api.project(id, signal),
    // A lista de projetos já tem tudo que o título precisa
    placeholderData: () => queryClient.getQueryData<Project[]>(['projects'])?.find(project => project.id === id),
  })
}

/** As rotas do servidor com as escolhas ainda não confirmadas por cima. */
export function useRoutes(projectId: number) {
  const query = useQuery({ enabled: projectId > 0, queryKey: key(projectId), queryFn: ({ signal }) => api.routes(projectId, signal) })
  const active = useStore(switches.pending)
  const order = useStore(orders.pending).get(projectId)
  const routes = useMemo(() => {
    if (!query.data) return undefined
    const shown = query.data.map(route => {
      const wanted = active.get(route.id)?.responseId
      return wanted !== undefined && route.responses.some(({ id }) => id === wanted) ? { ...route, activeResponseId: wanted } : route
    })
    return order ? inOrder(shown, order) : shown
  }, [query.data, active, order])
  return { ...query, routes }
}

/* ---------- Escritas ---------- */

export const createRoute = (projectId: number, input: RouteInput) => serially(projectId, async () => {
  const route = await api.createRoute(projectId, input)
  await writeRoute(route)
  return route
})

export const saveRoute = (route: Route, patch: RoutePatch) => serially(route.projectId, async () => {
  const saved = await api.updateRoute(route.id, patch)
  await writeRoute(saved)
  return saved
})

export const saveResponse = (route: Route, id: number, patch: Partial<ResponseInput>) => serially(route.projectId, async () => {
  const saved = await api.updateResponse(id, patch)
  await writeRoute(saved)
  return saved
})

/** O corpo no servidor já não é aquele sobre o qual a pessoa escreveu. */
type Conflict = { route: Route; theirs: MockResponse }

/** Se falhar ou houver conflito, o rascunho continua onde estava. */
export async function saveBody(route: Route, response: MockResponse): Promise<'saved' | 'failed' | Conflict> {
  const { id } = response
  const text = textOf(drafts.get(), response)
  if (saving.get().has(id)) return 'failed'
  if (text === response.body) return 'saved'
  const base = drafts.get()[id]?.base
  const still = holdAccount()
  startSaving(id)
  try {
    // Mudança vazia: só traz a rota como está no servidor
    const now = await saveResponse(route, id, {})
    const theirs = now.responses.find(other => other.id === id)
    if (theirs && base !== undefined && theirs.body !== base && theirs.body !== text) {
      endSaving(id, theirs.body)
      return { route: now, theirs }
    }
    await saveResponse(route, id, { body: text })
    rebaseDraft({ id, body: text })
    endSaving(id, text)
    if (still()) notify(texts().responses.saved)
    return 'saved'
  } catch (error) {
    endSaving(id, response.body)
    if (still()) notify(`${texts().responses.saveFailed}. ${errorText(texts(), error)}`, { error: true })
    if (codeOf(error) === 'NOT_FOUND') void refetch(route.projectId)
    return 'failed'
  }
}

/** Devolve a rota e a resposta que acabou de nascer nela. */
export const createResponse = (route: Pick<Route, 'id' | 'projectId'>, input: ResponseInput & { order?: number }) => serially(route.projectId, async () => {
  const known = new Set(cached(route.projectId).find(({ id }) => id === route.id)?.responses.map(({ id }) => id))
  const saved = await api.createResponse(route.id, input)
  await writeRoute(saved)
  const created = input.order === undefined ? saved.responses.at(-1)! : saved.responses.find(({ id }) => !known.has(id)) ?? saved.responses[input.order]!
  return { route: saved, response: created }
})

export const openRoute = (route: Pick<Route, 'id' | 'projectId'>) => navigate(`/project/${route.projectId}/route/${route.id}`, { then: showRoutes })

export async function duplicateRoute(route: Route) {
  try {
    const { copy, ids } = await serially(route.projectId, async () => {
      const copy = await api.duplicateRoute(route.id)
      await writeRoute(copy)
      return { copy, ids: cached(route.projectId).map(({ id }) => id) }
    })
    // A cópia fica logo abaixo da original
    ids.splice(ids.indexOf(route.id) + 1, 0, ...ids.splice(ids.indexOf(copy.id), 1))
    orders.push(route.projectId, ids)
    openRoute(copy)
    notify(texts().route.duplicated)
  } catch (error) {
    notify(errorText(texts(), error), { error: true })
  }
}

/** Um desfazer por vez, na ordem pedida: o seguinte pode depender do que o anterior recriou. */
let undoing = Promise.resolve()

/** Oferece Desfazer; se o desfazer falhar, volta à pilha, para nada se perder. */
function offerUndo(projectId: number, text: (t: Texts) => string, undo: () => Promise<void> | void) {
  const still = holdAccount()
  const run = () => {
    undoing = undoing.then(undo).catch(error => { if (still()) notify(t => errorText(t, error), { undo: run, ms: 30_000, id, projectId }) })
  }
  const id = notify(text, { undo: run, projectId })
}

const routePlaces = createPlaces()
const responsePlaces = createPlaces()

/** A ordem que está na tela, com a mudança que ainda vai para o servidor. */
function shownIds(projectId: number): number[] {
  const order = orders.pending.get().get(projectId)
  return (order ? inOrder(cached(projectId), order) : cached(projectId)).map(({ id }) => id)
}

const inputOf = (route: Route): RouteInput => ({
  method: route.method, path: route.path, name: route.name, delay: route.delay, authType: route.authType, authValue: route.authValue, headers: route.headers,
  responses: route.responses.map(({ name, statusCode, body }) => ({ name, statusCode, body })),
  activeIndex: Math.max(0, route.responses.findIndex(({ id }) => id === route.activeResponseId)),
})

/** Some no servidor na hora; Desfazer recria com tudo que ela tinha, na mesma posição. */
export async function deleteRoute(routes: Route[], route: Route) {
  const { projectId } = route
  // O que Desfazer recria: a rota como está no servidor, e não a cópia desta janela
  let latest = route
  const at = routes.findIndex(({ id }) => id === route.id)
  const still = holdAccount()
  const unsaved = new Map(route.responses.filter(response => isDirty(drafts.get(), response)).map(response => [response.id, textOf(drafts.get(), response)]))
  try {
    await serially(projectId, async () => {
      latest = await api.updateRoute(route.id, {})
      await api.deleteRoute(route.id)
      routePlaces.remember(projectId, routes.map(({ id }) => id))
      for (const response of route.responses) clearDraft(response.id)
      const next = routes[at + 1] ?? routes[at - 1]
      // Quem já foi para outra tela, ou saiu da conta, não é trazido de volta
      const here = still() && [`/project/${projectId}`, `/project/${projectId}/route/${route.id}`].includes(path.get())
      if (here && next && currentLayout() !== 'celular') openRoute(next)
      else if (here) navigate(`/project/${projectId}`)
      await write(projectId, all => all.filter(({ id }) => id !== route.id))
    })
  } catch (error) {
    if (still()) notify(errorText(texts(), error), { error: true })
    return
  }
  if (still()) offerUndo(projectId, t => t.route.deleted(route.path), async () => {
    const again = await createRoute(projectId, inputOf(latest))
    const ids = shownIds(projectId).filter(id => id !== again.id)
    ids.splice(routePlaces.placeOf(projectId, route.id, ids), 0, again.id)
    orders.push(projectId, ids)
    routePlaces.replace(route.id, again.id)
    again.responses.forEach((response, i) => {
      const old = latest.responses[i]!
      responsePlaces.replace(old.id, response.id)
      const text = unsaved.get(old.id)
      if (text !== undefined) setDraft(again, response, text)
    })
    openRoute(again)
  })
}

export async function deleteResponse(route: Route, response: MockResponse) {
  const { projectId } = route
  const wasActive = route.activeResponseId === response.id
  const unsaved = isDirty(drafts.get(), response) ? textOf(drafts.get(), response) : null
  const still = holdAccount()
  let latest = response
  let left: Route
  try {
    left = await serially(projectId, async () => {
      const now = await api.updateRoute(route.id, {})
      latest = now.responses.find(({ id }) => id === response.id) ?? response
      const saved = await api.deleteResponse(response.id)
      responsePlaces.remember(route.id, route.responses.map(({ id }) => id))
      editing.set(null)
      clearDraft(response.id)
      await writeRoute(saved)
      return saved
    })
  } catch (error) {
    if (still()) notify(errorText(texts(), error), { error: true })
    return
  }
  if (still()) offerUndo(projectId, t => (wasActive ? t.responses.deletedNow(activeOf(left).statusCode) : t.responses.deleted), async () => {
    const { name, statusCode, body } = latest
    // A rota pode ter sido apagada e recriada nesse meio-tempo
    const target = { id: routePlaces.latest(route.id), projectId }
    const now = cached(projectId).find(({ id }) => id === target.id)?.responses.map(({ id }) => id) ?? []
    const again = await createResponse(target, { name, statusCode, body, order: responsePlaces.placeOf(route.id, response.id, now) })
    responsePlaces.replace(response.id, again.response.id)
    if (unsaved !== null) setDraft(again.route, again.response, unsaved)
    openRoute(target)
    editing.set(again.response.id)
    if (wasActive) switches.push(target.id, { projectId, responseId: again.response.id })
  })
}

/** O texto digitado some do editor; Desfazer o devolve à resposta, onde ela estiver. */
export function discardDraft(route: Route, response: MockResponse, said = (t: Texts) => t.responses.discarded) {
  const text = textOf(drafts.get(), response)
  clearDraft(response.id)
  offerUndo(route.projectId, said, () => {
    const id = responsePlaces.latest(response.id)
    const home = cached(route.projectId).find(({ responses }) => responses.some(other => other.id === id))
    setDraft(home ?? route, home?.responses.find(other => other.id === id) ?? response, text)
  })
}

/** Põe no editor o corpo da outra janela; o texto daqui volta com Desfazer. */
export const loadTheirs = (route: Route, theirs: MockResponse) => discardDraft(route, theirs, t => t.conflict.loaded)

/** Devolve só o cabeçalho removido, no lugar dele; o que mudou depois nos outros fica. */
export function offerHeaderBack(route: Route, name: string) {
  const { projectId, headers: before } = route
  offerUndo(projectId, t => t.route.headerRemoved, async () => {
    const current = cached(projectId).find(({ id }) => id === routePlaces.latest(route.id)) ?? route
    const back = Object.keys(before).filter(key => key === name || key in current.headers).map(key => [key, current.headers[key] ?? before[key]!])
    await saveRoute(current, { headers: { ...Object.fromEntries(back), ...current.headers } })
  })
}
