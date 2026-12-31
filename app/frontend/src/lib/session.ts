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

  /** Resposta a um pedido feito com `asked`; falso se a pessoa já saiu ou trocou de conta. */
  renew(asked: string | undefined, saved: Session): boolean {
    if (!asked || store.get()?.token !== asked) return false
    session.start(saved)
    return true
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

/** Diz mais tarde se a conta ainda é a de agora: o que demorou não pode valer para a próxima. */
export function holdAccount(): () => boolean {
  const before = store.get()
  return () => {
    const now = store.get()
    return !!before && !!now && (now.token === before.token || (!!now.user && now.user.id === before.user?.id))
  }
}

/** Avisa quando a sessão termina ou muda de conta, por qualquer caminho. */
export function onAccountLeft(listener: () => void) {
  let same = holdAccount()
  store.subscribe(() => {
    if (!same()) listener()
    same = holdAccount()
  })
}

/** Entrar ou sair em outra aba vale para esta. */
export function followOtherTabs() {
  addEventListener('storage', event => {
    if (event.key === 'token' || event.key === null) store.set(read())
  })
}
