import type { Method, MockResponse, Route } from './contract'
import { parseJson, tab } from './storage'
import { createStore } from './store'

/** Corpo digitado e ainda não salvo, por resposta. */
export type Draft = { routeId: number; projectId: number; method: Method; path: string; label: string; statusCode: number; name: string; text: string; /** O corpo do servidor sobre o qual a pessoa começou a escrever. */ base: string }
export type Drafts = Readonly<Record<number, Draft>>

const KEY = 'drafts'
export const drafts = createStore<Drafts>({})
let owner: number | null = null
let timer: ReturnType<typeof setTimeout> | undefined

/** Recarregar a página ou perder a sessão não apaga o rascunho; outra conta, sim. */
export function openDrafts(userId: number) {
  if (owner === userId) return
  owner = userId
  const saved = parseJson(tab.get(KEY)) as { owner?: number; drafts?: Drafts } | null | undefined
  drafts.set(saved?.owner === userId && saved.drafts ? saved.drafts : {})
}

export function flushDrafts() {
  clearTimeout(timer)
  timer = undefined
  const current = drafts.get()
  tab.set(KEY, owner !== null && Object.keys(current).length ? JSON.stringify({ owner, drafts: current }) : null)
}

function put(next: Drafts) {
  drafts.set(next)
  // Um corpo de 1 MB não pode ser gravado a cada tecla
  timer ??= setTimeout(flushDrafts, 400)
}

export function setDraft(route: Route, response: MockResponse, text: string) {
  // Com o corpo a caminho do servidor, o texto antigo também é uma mudança
  if (text === response.body && !saving.get().has(response.id)) return clearDraft(response.id)
  const { statusCode, name } = response
  const base = drafts.get()[response.id]?.base ?? response.body
  put({
    ...drafts.get(),
    [response.id]: {
      routeId: route.id, projectId: route.projectId, method: route.method, path: route.path, label: `${statusCode} ${name}`.trim(), statusCode, name, text, base,
    },
  })
}

export function clearDraft(responseId: number) {
  if (!(responseId in drafts.get())) return
  const rest = { ...drafts.get() }
  delete rest[responseId]
  put(rest)
}

export const dropProjectDrafts = (projectId: number) =>
  put(Object.fromEntries(Object.entries(drafts.get()).filter(([, draft]) => draft.projectId !== projectId)))

/** Respostas com o corpo a caminho do servidor. */
export const saving = createStore<ReadonlySet<number>>(new Set())

export const startSaving = (responseId: number) => saving.set(new Set(saving.get()).add(responseId))

/** A pessoa já sabe que o servidor tem este corpo: o texto dela passa a ser uma mudança sobre ele. */
export function rebaseDraft({ id, body }: Pick<MockResponse, 'id' | 'body'>) {
  const draft = drafts.get()[id]
  if (draft) put({ ...drafts.get(), [id]: { ...draft, base: body } })
}

/** `body` é o que ficou no servidor. Quem continuou digitando durante o envio não perde nada. */
export function endSaving(responseId: number, body: string) {
  const rest = new Set(saving.get())
  rest.delete(responseId)
  saving.set(rest)
  if (drafts.get()[responseId]?.text === body) clearDraft(responseId)
}

export const textOf = (all: Drafts, response: MockResponse) => all[response.id]?.text ?? response.body
export const isDirty = (all: Drafts, response: MockResponse) => textOf(all, response) !== response.body
export const dirtyIn = (all: Drafts, route: Route) => route.responses.filter(response => isDirty(all, response))

/** Rascunhos cuja resposta sumiu do servidor sem ter sido apagada aqui. */
export function orphans(all: Drafts, projectId: number, routes: Route[]): [number, Draft][] {
  const alive = new Set(routes.flatMap(route => route.responses.map(response => response.id)))
  return Object.entries(all).filter(([id, draft]) => draft.projectId === projectId && !alive.has(Number(id))).map(([id, draft]) => [Number(id), draft])
}
