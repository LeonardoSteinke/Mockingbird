/** Abaixo desta altura não sobra espaço para rodapé alto. */
const LOW = 500

/** Onde termina a parte visível da página. No iPhone, o teclado a cobre sem mudar `innerHeight`. */
export function visibleBottom(): number {
  const view = globalThis.visualViewport
  // Com zoom de pinça, a parte visível não diz nada sobre o teclado
  return view && view.scale < 1.05 ? Math.min(innerHeight, view.offsetTop + view.height) : innerHeight
}

/** Deixa no estilo quanto o teclado cobre e se sobrou pouca altura. */
export function followKeyboard() {
  const root = document.documentElement
  const update = () => {
    const bottom = visibleBottom()
    root.style.setProperty('--teclado', `${Math.round(innerHeight - bottom)}px`)
    root.toggleAttribute('data-baixa', bottom - (visualViewport?.offsetTop ?? 0) <= LOW)
  }
  update()
  addEventListener('resize', update)
  visualViewport?.addEventListener('resize', update)
  visualViewport?.addEventListener('scroll', update)
}
