import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { json } from '@codemirror/lang-json'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { Compartment, EditorState, RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state'
import { EditorView, GutterMarker, drawSelection, gutterLineClass, highlightSpecialChars, keymap, lineNumbers } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react'
import { visibleBottom } from '../lib/keyboard'
import { currentLayout } from '../lib/layout'

export type EditorHandle = { focus: () => void; goTo: (position: number) => void }
export type EditorProps = {
  value: string
  label: string
  describedBy: string
  /** Linha com erro de sintaxe, a partir de 1. */
  errorLine: number | null
  plain: boolean
  onChange: (text: string) => void
  onEscape: () => void
  ref?: Ref<EditorHandle>
}

const colors = HighlightStyle.define([
  { tag: tags.string, class: 'jt' },
  { tag: [tags.number, tags.bool, tags.null], class: 'jn' },
  { tag: [tags.separator, tags.brace, tags.squareBracket, tags.punctuation], class: 'jp' },
])

const setErrorLine = StateEffect.define<number | null>()
const errorMark = new (class extends GutterMarker { override elementClass = 'linha-erro' })()
const errorLines = StateField.define<{ line: number | null; marks: RangeSet<GutterMarker> }>({
  create: () => ({ line: null, marks: RangeSet.empty }),
  update(current, transaction) {
    let line = current.line
    for (const effect of transaction.effects) if (effect.is(setErrorLine)) line = effect.value
    if (line === current.line && !transaction.docChanged) return current
    const { doc } = transaction.state
    return { line, marks: line && line <= doc.lines ? RangeSet.of([errorMark.range(doc.line(line).from)]) : RangeSet.empty }
  },
  provide: field => gutterLineClass.from(field, ({ marks }) => marks),
})

/** O editor usa \n por dentro; corpo escrito com \r\n tem de sair com \r\n. */
const separatorOf = (text: string) => (text.includes('\r\n') && !/(^|[^\r])\n/.test(text) ? '\r\n' : '\n')

const GAP = 8

/**
 * No celular quem rola é a página, com o rodapé preso por cima do corpo e o
 * teclado por cima dos dois: a linha do cursor para antes deles. O editor só
 * conta com o próprio retângulo, por isso a conta é feita aqui.
 */
function keepAboveFooter(view: EditorView) {
  if (currentLayout() !== 'celular') return
  view.requestMeasure({
    key: 'keepAboveFooter',
    read() {
      const line = view.coordsAtPos(view.state.selection.main.head)
      if (!line) return 0
      const footer = document.querySelector<HTMLElement>('.rodape-corpo')
      const top = (visualViewport?.offsetTop ?? 0) + GAP
      const bottom = visibleBottom() - (footer?.offsetHeight ?? 0) - GAP
      return line.bottom > bottom ? line.bottom - bottom : Math.min(line.top - top, 0)
    },
    write(distance) { if (distance) scrollBy(0, distance) },
  })
}

export default function CodeEditor({ value, label, describedBy, errorLine, plain, onChange, onEscape, ref }: EditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView>(null)
  /** O último texto que saiu daqui ou entrou: evita comparar 1 MB a cada tecla. */
  const known = useRef(value)
  const language = useRef(new Compartment())
  const aria = useRef(new Compartment())
  const changed = useEffectEvent((text: string) => onChange(text))
  const escaped = useEffectEvent(() => onEscape())
  const languageFor = (): Extension => (plain ? [] : json())
  const ariaFor = () => EditorView.contentAttributes.of({ 'aria-label': label, 'aria-describedby': describedBy, autocapitalize: 'off', tabindex: '0', spellcheck: 'false' })

  const start = useEffectEvent((text: string) => EditorState.create({
    doc: text,
    extensions: [
      EditorState.lineSeparator.of(separatorOf(text)),
      EditorState.tabSize.of(2),
      lineNumbers(), errorLines, highlightSpecialChars(), history(), drawSelection(),
      syntaxHighlighting(colors),
      language.current.of(languageFor()),
      aria.current.of(ariaFor()),
      // Tab não entra aqui de propósito: com ele preso, o teclado não sairia do editor
      keymap.of([{ key: 'Escape', run: () => { escaped(); return true } }, ...defaultKeymap, ...historyKeymap]),
      EditorView.scrollHandler.of(view => { keepAboveFooter(view); return false }),
      EditorView.updateListener.of(update => {
        if (!update.docChanged) return
        known.current = update.state.sliceDoc()
        changed(known.current)
      }),
    ],
  }))

  useEffect(() => {
    const editor = new EditorView({ state: start(known.current), parent: host.current! })
    view.current = editor
    // O teclado abriu ou o rodapé cresceu com o texto pendente: o cursor pode ter ficado embaixo
    const reveal = () => { if (editor.hasFocus) keepAboveFooter(editor) }
    const footer = new ResizeObserver(reveal)
    for (const element of document.querySelectorAll('.rodape-corpo')) footer.observe(element)
    addEventListener('resize', reveal)
    visualViewport?.addEventListener('resize', reveal)
    return () => {
      footer.disconnect()
      removeEventListener('resize', reveal)
      visualViewport?.removeEventListener('resize', reveal)
      view.current = null
      editor.destroy()
    }
  }, [])

  // Formatar, descartar, desfazer ou dado novo do servidor
  useEffect(() => {
    const editor = view.current
    if (!editor || value === known.current) return
    known.current = value
    if (separatorOf(value) !== editor.state.lineBreak) return editor.setState(start(value))
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: editor.state.toText(value) } })
  }, [value])

  useEffect(() => { view.current?.dispatch({ effects: setErrorLine.of(errorLine) }) }, [errorLine])
  useEffect(() => {
    view.current?.dispatch({ effects: [language.current.reconfigure(plain ? [] : json()), aria.current.reconfigure(ariaFor())] })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as funções só leem estes valores
  }, [plain, label, describedBy])

  useImperativeHandle(ref, () => ({
    focus: () => view.current?.focus(),
    goTo(position) {
      const editor = view.current
      if (!editor) return
      // A posição vem do texto com as quebras originais
      const line = value.slice(0, position).split(/\r\n|\n/)
      const target = editor.state.doc.line(Math.min(line.length, editor.state.doc.lines))
      const at = Math.min(target.from + line.at(-1)!.length, target.to)
      editor.focus()
      editor.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
    },
  }), [value])

  return <div ref={host} className="contents" />
}
