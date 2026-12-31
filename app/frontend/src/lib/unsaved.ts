/** Campos com texto ainda não gravado: o aviso do navegador ao fechar a aba depende disto. */
export const unsavedFields = new Set<string>()

export function warnBeforeUnload(hasMore: () => boolean = () => false) {
  addEventListener('beforeunload', event => {
    if (unsavedFields.size || hasMore()) event.preventDefault()
  })
}
