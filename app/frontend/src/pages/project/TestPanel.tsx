import { useEffect, useRef } from 'react'
import { Field } from '../../components/fields'
import { Json, Status } from '../../components/marks'
import { useTexts } from '../../i18n'
import { copy } from '../../lib/clipboard'
import type { Route } from '../../lib/contract'
import { dirtyIn, drafts } from '../../lib/drafts'
import { byteLength, formatSize } from '../../lib/format'
import { useFormErrors } from '../../lib/forms'
import { ctrlKey } from '../../lib/layout'
import { buildRequest, hasBody, missingParams, toCurl } from '../../lib/mockRequest'
import { paramsOf } from '../../lib/paths'
import { language } from '../../lib/preferences'
import { useStore } from '../../lib/store'
import { runTest, setInput, testOf, tests, type TestResult } from '../../lib/testCall'

export function TestPanel({ route, address }: { route: Route; address: string }) {
  const t = useTexts()
  const { input, running, result } = testOf(useStore(tests), route)
  const dirty = dirtyIn(useStore(drafts), route).length > 0
  const { form, errors, fail, clear } = useFormErrors<string>()
  const params = paramsOf(route.path)

  function submit() {
    if (running) return
    const missing = missingParams(route, input)
    if (missing.length) return fail(Object.fromEntries(missing.map(name => [name, t.invalid.testParam])))
    clear()
    void runTest(address, route)
  }
  return (
    <div className="teste">
      <form ref={form} id="test-form" className="formulario" noValidate onSubmit={event => { event.preventDefault(); submit() }}>
        {params.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
            {params.map(name => (
              <Field
                key={name} id={`param-${name}`} label={`:${name}`} mono autoComplete="off" autoCapitalize="off" spellCheck={false} error={errors[name]}
                value={input.params[name] ?? ''} onChange={event => setInput(route, { params: { ...input.params, [name]: event.target.value } })}
              />
            ))}
          </div>
        )}
        <Field
          id="test-query" label={t.test.query} mono placeholder={t.test.queryExample} autoComplete="off" autoCapitalize="off" spellCheck={false}
          value={input.query} onChange={event => setInput(route, { query: event.target.value })}
        />
        {hasBody(route.method) && (
          <div className="campo">
            <label htmlFor="test-body">{t.test.body}</label>
            <textarea className="c mono" id="test-body" rows={4} spellCheck={false} autoCapitalize="off" value={input.body} onChange={event => setInput(route, { body: event.target.value })} />
          </div>
        )}
        {dirty && <p className="suave">{t.test.usesSaved}</p>}
        {route.authType !== 'none' && <p className="suave">{t.test.authIncluded(route.authType)}</p>}
        <div className="fila">
          <button className="b cheio" aria-disabled={running} title={`${ctrlKey} Enter`}>{running ? t.test.running : t.test.run}</button>
          <button type="button" className="b" onClick={() => void copy(toCurl(buildRequest(address, route, input)), 'curl')}>{t.route.copyCurl}</button>
        </div>
      </form>
      {result && !running && <Result result={result} />}
    </div>
  )
}

function Result({ result }: { result: TestResult }) {
  const t = useTexts()
  const lang = useStore(language)
  const verdict = useRef<HTMLDivElement>(null)
  // Só o veredito: trazer o corpo inteiro tiraria os campos da tela
  useEffect(() => { verdict.current?.scrollIntoView({ block: 'nearest' }) }, [result])
  return (
    <section className="bloco" aria-label={t.test.result}>
      {result.kind === 'failed' && <p className="erro-texto" role="alert">{t.test.failed}</p>}
      {result.kind === 'redirect' && <p role="status">{t.test.redirect}</p>}
      {result.kind === 'answer' && (
        <>
          <div className="veredito" role="status" ref={verdict}>
            <Status code={result.statusCode} />
            {result.name && <strong className="quebra">{result.name}</strong>}
            <span className="suave">{result.ms} ms, {result.body ? formatSize(byteLength(result.body), lang) : t.common.noBodySize}</span>
          </div>
          {result.body
            ? <pre className="saida" tabIndex={0} aria-label={t.test.resultBody}><Json text={result.body} /></pre>
            : <p className="suave">{t.test.noBody}</p>}
        </>
      )}
    </section>
  )
}
