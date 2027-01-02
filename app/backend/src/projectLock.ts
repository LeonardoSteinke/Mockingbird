/**
 * Escritas nas rotas de um projeto, uma por vez: conferir conflito, ordem e
 * "última resposta" e só então gravar não pode intercalar com outra aba.
 */
const tails = new Map<number | string, Promise<unknown>>();

export const withProjectLock = <T>(projectId: number, task: () => Promise<T>) => withLock(projectId, task);

/** Para contar e criar sem que outro pedido entre no meio. */
export async function withLock<T>(projectId: number | string, task: () => Promise<T>): Promise<T> {
  const run = (tails.get(projectId) ?? Promise.resolve()).then(task);
  const tail = run.catch(() => {});
  tails.set(projectId, tail);
  try {
    return await run;
  } finally {
    if (tails.get(projectId) === tail) tails.delete(projectId);
  }
}
