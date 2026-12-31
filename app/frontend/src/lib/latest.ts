import { createStore } from './store'

/**
 * Vale a última escolha: enquanto um envio está no ar, as escolhas seguintes só
 * substituem a pendente, e ao fim vai a mais nova. Assim respostas fora de ordem
 * não desfazem o clique mais recente.
 */
export function createLatest<K, V>({ send, failed }: { send: (key: K, value: V) => Promise<void>; failed: (key: K, value: V, error: unknown) => void }) {
  const pending = createStore<ReadonlyMap<K, V>>(new Map())
  const running = new Set<K>()

  async function run(key: K) {
    running.add(key)
    for (;;) {
      const value = pending.get().get(key) as V
      let problem: { error: unknown } | null = null
      try { await send(key, value) } catch (error) { problem = { error } }
      if (pending.get().get(key) !== value) continue
      const rest = new Map(pending.get())
      rest.delete(key)
      running.delete(key)
      pending.set(rest)
      if (problem) failed(key, value, problem.error)
      return
    }
  }

  return {
    /** O que a tela já mostra e o servidor ainda não confirmou. */
    pending,
    push(key: K, value: V) {
      pending.set(new Map(pending.get()).set(key, value))
      if (!running.has(key)) void run(key)
    },
  }
}
