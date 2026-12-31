import { createStore } from './store'

/** O que está aberto na tela do projeto. Fica fora dos componentes porque atalhos, busca e Desfazer também mexem. */
export type Tab = 'body' | 'test' | 'settings'

export const tab = createStore<Tab>('settings')
/** Resposta escolhida para editar; sem escolha, o editor acompanha a que está respondendo. */
export const editing = createStore<number | null>(null)
export const filter = createStore('')

export function resetRoute() {
  editing.set(null)
}
export function resetWorkspace() {
  resetRoute()
  tab.set('settings')
  filter.set('')
}
