import type { Session, User } from './contract'
import { local, parseJson } from './storage'
import { createStore, type Store } from './store'

export type SavedSession = { token: string; user: User | null }

/**
 * Mesmas chaves da versão anterior do site (`token` e `user`): quem já estava
 * dentro continua dentro. Se o token não valer mais, o primeiro 401 leva a Entrar.
 */
function read(): SavedSession | null {
  const token = local.get('token')
  // Um token com caractere fora do comum quebraria o cabeçalho de toda chamada
  if (!token || !/^[\x21-\x7e]+$/.test(token)) return null
  const user = parseJson(local.get('user')) as Partial<User> | null | undefined
  const known = user && typeof user.id === 'number' && typeof user.login === 'string' && typeof user.name === 'string'
  return { token, user: known ? { id: user.id!, login: user.login!, name: user.name! } : null }
}

const store: Store<SavedSession | null> = createStore(read())

/** Verdadeiro quando a sessão caiu sozinha, para a tela Entrar explicar. */
export const expired = createStore(false)

export const session = {
  get: store.get,
  subscribe: store.subscribe,

  start({ token, user }: Session) {
    local.set('token', token)
    local.set('user', JSON.stringify(user))
    expired.set(false)
    store.set({ token, user })
  },

  /** Os dados da conta foram relidos do servidor. */
  refresh(user: User) {
    const current = store.get()
    if (current) session.start({ token: current.token, user })
  },

  end() {
    local.set('token', null)
    local.set('user', null)
    store.set(null)
  },

  /** Só vale para o token recusado: a pessoa pode já ter entrado de novo. */
  expire(token: string | undefined) {
    if (!token || store.get()?.token !== token) return
    expired.set(true)
    session.end()
  },
}

/** Entrar ou sair em outra aba vale para esta. */
export function followOtherTabs() {
  addEventListener('storage', event => {
    if (event.key === 'token' || event.key === null) store.set(read())
  })
}
