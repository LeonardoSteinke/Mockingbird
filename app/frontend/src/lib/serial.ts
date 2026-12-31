const queues = new Map<unknown, Promise<unknown>>()

/** Uma escrita por vez em cada projeto: a última resposta a chegar é sempre a mais nova. */
export function serially<T>(key: unknown, task: () => Promise<T>): Promise<T> {
  const result = (queues.get(key) ?? Promise.resolve()).then(task)
  const settled = result.catch(() => {})
  queues.set(key, settled)
  void settled.then(() => { if (queues.get(key) === settled) queues.delete(key) })
  return result
}
