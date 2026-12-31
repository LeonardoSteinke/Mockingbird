import type { Call } from './contract'
import { currentLayout } from './layout'
import { createStore } from './store'

/** O que está aberto na tela do projeto. Fica fora dos componentes porque atalhos, busca e Desfazer também mexem. */
export type Tab = 'body' | 'test' | 'settings'

export const tab = createStore<Tab>('body')
/** Resposta escolhida para editar; sem escolha, o editor acompanha a que está respondendo. */
export const editing = createStore<number | null>(null)
export const filter = createStore('')
/** Onde não cabem três colunas: qual das duas listas está à vista. */
export const rail = createStore<'routes' | 'calls'>('routes')
/** Guarda a chamada inteira: ela pode sair da lista enquanto está sendo lida. */
export const openCall = createStore<Call | null>(null)
/** A linha que recebe o foco ao fechar o detalhe: a última chamada lida. */
export const returnTo = createStore<number | null>(null)
export const onlyRoute = createStore(false)
/** A chamada mais nova que a pessoa já teve à vista; `null` antes da primeira carga. */
export const seenCall = createStore<number | null>(null)

export function resetRoute() {
  editing.set(null)
}
export function resetWorkspace() {
  resetRoute()
  tab.set('body')
  filter.set('')
  rail.set('routes')
  openCall.set(null)
  returnTo.set(null)
  onlyRoute.set(false)
  seenCall.set(null)
}

export function showCall(call: Call) {
  returnTo.set(call.id)
  openCall.set(call)
}

export function showRail(name: 'routes' | 'calls') {
  rail.set(name)
  openCall.set(null)
  returnTo.set(null)
}

/** Ao abrir uma rota, ela precisa ficar à vista; com três colunas, a chamada aberta não atrapalha. */
export function showRoutes() {
  if (currentLayout() !== 'mesa') showRail('routes')
}

export function showTest() {
  showRoutes()
  tab.set('test')
  requestAnimationFrame(() => document.querySelector<HTMLElement>('#test-form input, #test-form textarea')?.focus())
}
