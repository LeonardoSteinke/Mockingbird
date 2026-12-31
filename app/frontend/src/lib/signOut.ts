import { navigate } from './router'
import { session } from './session'

/** Passa pela navegação primeiro: com texto não salvo, ela pergunta antes de encerrar. */
export function signOut() {
  navigate('/login', { then: session.end })
}
