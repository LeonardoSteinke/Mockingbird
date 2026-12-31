/** Põe de volta na ordem os que saíram, cada um logo depois do vizinho de cima que tinha em `before`. */
export function withDeleted(ids: readonly number[], before: readonly number[]): number[] {
  const all = [...ids]
  before.forEach((id, i) => {
    if (!all.includes(id)) all.splice(i ? all.indexOf(before[i - 1]!) + 1 : 0, 0, id)
  })
  return all
}

/**
 * Lembra onde estavam os apagados e com que id renasceram: assim cada desfazer
 * acha o lugar certo em qualquer ordem, mesmo que o dono também tenha sido
 * apagado e recriado.
 */
export function createPlaces() {
  const layouts = new Map<number, number[]>()
  const reborn = new Map<number, number>()
  const latest = (id: number) => {
    for (let next = reborn.get(id); next !== undefined; next = reborn.get(id)) id = next
    return id
  }
  const layoutOf = (group: number) => (layouts.get(group) ?? []).map(latest)
  return {
    latest,
    /** Chamar antes de apagar, com a ordem que está na tela. */
    remember: (group: number, ids: readonly number[]) => { layouts.set(group, withDeleted(ids, layoutOf(group))) },
    /** Em que posição de `ids` o apagado deve entrar. */
    placeOf(group: number, deleted: number, ids: readonly number[]) {
      const all = withDeleted(ids, layoutOf(group))
      return all.slice(0, all.indexOf(latest(deleted))).filter(id => ids.includes(id)).length
    },
    replace: (old: number, id: number) => { reborn.set(latest(old), id) },
  }
}
