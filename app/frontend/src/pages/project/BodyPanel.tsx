import { Component, lazy, Suspense, useDeferredValue, useMemo, useRef, type ReactNode, type TextareaHTMLAttributes } from 'react'
import type { EditorHandle, EditorProps } from '../../components/CodeEditor'
import { Icon } from '../../components/Icon'
import { Json } from '../../components/marks'
import { ShortField } from '../../components/ShortField'
import { saveOrAsk } from '../../dialogs/saveOrAsk'
import { useTexts } from '../../i18n'
import type { MockResponse, Route } from '../../lib/contract'
import { drafts, isDirty, saving, setDraft, textOf } from '../../lib/drafts'
import { fieldText } from '../../lib/errors'
import { byteLength, formatSize } from '../../lib/format'
import { findJsonError, formatJson } from '../../lib/json'
import { ctrlKey } from '../../lib/layout'
import { language } from '../../lib/preferences'
import { deleteResponse, discardDraft, labelOfResponse, saveResponse } from '../../lib/routes'
import { isStatusCode } from '../../lib/status'
import { useStore } from '../../lib/store'
import { announce } from '../../lib/toast'

const CodeEditor = lazy(() => import('../../components/CodeEditor'))
/** Acima disso o destaque atrasa a digitação. */
const MAX_COLORED = 200 * 1024

export function BodyPanel({ route, response }: { route: Route; response: MockResponse }) {
  const t = useTexts()
  const lang = useStore(language)
  const all = useStore(drafts)
  const busy = useStore(saving).has(response.id)
  const editor = useRef<EditorHandle>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const text = textOf(all, response)
  const dirty = isDirty(all, response)
  // Conferir 1 MB leva tempo: a digitação passa na frente
  const settled = useDeferredValue(text)
  const error = useMemo(() => findJsonError(settled), [settled])
  const bytes = useMemo(() => byteLength(settled), [settled])
  const only = route.responses.length === 1
  const label = labelOfResponse(response)

  function discard() {
    discardDraft(route, response)
    editor.current?.focus()
  }
  function format() {
    if (findJsonError(text)) return
    setDraft(route, response, formatJson(text))
    announce(t.responses.formatted)
  }
  const props: EditorProps = {
    value: text, label: t.responses.bodyOf(label), describedBy: 'body-state', errorLine: error?.line ?? null, plain: bytes > MAX_COLORED,
    onChange: next => setDraft(route, response, next),
    onEscape: () => (dirty ? saveButton.current : document.getElementById('tab-body'))?.focus(),
  }
  return (
    <>
      <div className="sobre-corpo">
        <CodeAndName key={response.id} route={route} response={response} />
        <button
          type="button" className="b icone" disabled={only} aria-label={t.responses.delete} aria-describedby={only ? 'last-response' : undefined} title={only ? undefined : t.responses.delete}
          onClick={() => void deleteResponse(route, response)}
        >
          <Icon name="trash" />
        </button>
        {only && <p className="suave" id="last-response">{t.errors.LAST_RESPONSE}</p>}
      </div>
      <div className="editor">
        <EditorFallback fallback={<PlainEditor {...props} />}>
          <Suspense fallback={<pre className="espera-editor" aria-busy="true" tabIndex={0}><Json text={text} /></pre>}>
            <CodeEditor key={response.id} ref={editor} {...props} />
          </Suspense>
        </EditorFallback>
      </div>
      {/* O toque aqui não pode tirar o foco do corpo: o rodapé mudaria de lugar e o clique erraria o botão */}
      <div className={`rodape-corpo ${dirty ? 'sujo' : ''}`} onMouseDown={event => { if ((event.target as Element).closest('button')) event.preventDefault() }}>
        <div className="cresce" id="body-state">
          {dirty && <><strong>{t.responses.notSaved}</strong> {response.id === route.activeResponseId && <span className="ainda">{t.responses.stillPrevious} </span>}</>}
          {error
            ? (
              <>
                <span className="erro-texto">{error.atEnd ? t.responses.invalidEnd : t.responses.invalidLine(error.line)}</span>{' '}
                <button type="button" className="elo" onClick={() => editor.current?.goTo(error.position)}>{t.responses.goToError}</button>
              </>
            )
            : !dirty && <span className="suave">{text.trim() ? t.responses.validJson(formatSize(bytes, lang)) : t.responses.noBody}</span>}
        </div>
        <div className="acoes-corpo">
          <button type="button" className="b" disabled={!!error || !text.trim()} onClick={format}>{t.responses.format}</button>
          {dirty && <button type="button" className="b" onClick={discard}>{t.responses.discard}</button>}
          <button
            type="button" ref={saveButton} className="b cheio" disabled={!dirty} aria-disabled={busy} title={`${ctrlKey} S`}
            onClick={() => { void saveOrAsk(route, response); editor.current?.focus() }}
          >
            {busy ? t.responses.saving : t.responses.save}
          </button>
        </div>
      </div>
    </>
  )
}

function CodeAndName({ route, response }: { route: Route; response: MockResponse }) {
  const t = useTexts()
  const saved = async (patch: { name?: string; statusCode?: number }) =>
    (await saveResponse(route, response.id, patch)).responses.find(({ id }) => id === response.id) ?? response
  const explain = (error: unknown) => fieldText(t, error, { statusCode: 'statusCode' })
  return (
    <>
      <ShortField
        id="response-code" className="w-[76px] shrink-0 [&_.erro-texto]:w-max" label={t.responses.code} mono inputMode="numeric" maxLength={3} autoComplete="off" value={String(response.statusCode)}
        check={text => (isStatusCode(text.trim()) ? null : t.invalid.statusCode)} save={async text => String((await saved({ statusCode: Number(text) })).statusCode)} explain={explain}
      />
      <ShortField
        id="response-name" className="cresce" label={t.responses.name} maxLength={100} placeholder={t.responses.untitled} autoComplete="off" value={response.name}
        save={async text => (await saved({ name: text.trim() })).name} explain={explain}
      />
    </>
  )
}

/** Se o editor não puder ser baixado (site atualizado com a aba aberta, por exemplo), dá para editar mesmo assim. */
class EditorFallback extends Component<{ fallback: ReactNode; children: ReactNode }> {
  override state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  override render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function PlainEditor({ value, label, describedBy, onChange, onEscape }: EditorProps) {
  const attributes: TextareaHTMLAttributes<HTMLTextAreaElement> = { spellCheck: false, autoCapitalize: 'off', wrap: 'off' }
  return (
    <textarea
      {...attributes} className="simples" aria-label={label} aria-describedby={describedBy} value={value} onChange={event => onChange(event.target.value)}
      onKeyDown={event => { if (event.key === 'Escape') onEscape() }}
    />
  )
}
