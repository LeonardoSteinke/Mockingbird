import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { useTexts } from '../../i18n'
import type { Route } from '../../lib/contract'
import { fieldText } from '../../lib/errors'
import { offerHeaderBack, saveRoute } from '../../lib/routes'
import { holdAccount } from '../../lib/session'
import { announce, notify } from '../../lib/toast'
import { unsavedFields } from '../../lib/unsaved'

type Row = { key: number; name: string; value: string }
let nextKey = 0
const rowsOf = (headers: Route['headers']): Row[] => Object.entries(headers).map(([name, value]) => ({ key: ++nextKey, name, value }))
const isBlank = (row: Row) => !row.name.trim() && !row.value
const toHeaders = (rows: Row[]) => Object.fromEntries(rows.filter(row => !isBlank(row)).map(row => [row.name.trim(), row.value]))
const same = (a: Route['headers'], b: Route['headers']) => JSON.stringify(a) === JSON.stringify(b)

/** A linha é salva inteira, ao sair dela: nome sem valor, no meio do caminho, não vai para o mock. */
export function Headers({ route }: { route: Route }) {
  const t = useTexts()
  const [rows, setRows] = useState(() => rowsOf(route.headers))
  const [saved, setSaved] = useState(route.headers)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLElement>(null)
  if (saved !== route.headers) {
    setSaved(route.headers)
    if (same(toHeaders(rows), saved) && !same(saved, route.headers)) setRows(rowsOf(route.headers))
  }
  const dirty = !same(toHeaders(rows), route.headers)

  function problemIn(list: Row[]): string | null {
    const names = list.filter(row => !isBlank(row)).map(row => row.name.trim().toLowerCase())
    if (names.includes('')) return t.invalid.headers
    return new Set(names).size < names.length ? t.invalid.headerRepeated : null
  }
  const explain = (reason: unknown) => fieldText(t, reason, { headers: 'headers' })

  async function commit(list = rows) {
    const problem = problemIn(list)
    setError(problem)
    if (problem || same(toHeaders(list), route.headers)) return !problem
    try {
      await saveRoute(route, { headers: toHeaders(list) })
      announce(t.route.saved(t.route.headers))
      return true
    } catch (reason) {
      setError(explain(reason))
      return false
    }
  }

  async function remove(row: Row) {
    const known = Object.hasOwn(route.headers, row.name.trim())
    const left = rows.filter(({ key }) => key !== row.key)
    setRows(left)
    box.current?.querySelector<HTMLElement>('[data-add]')?.focus()
    if (!known) return void commit(left)
    if (await commit(left)) {
      offerHeaderBack(route, row.name.trim())
    }
  }

  function add() {
    setRows([...rows.filter(row => !isBlank(row)), { key: ++nextKey, name: '', value: '' }])
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('.par:last-of-type input')?.focus())
  }
  const change = (key: number, part: Partial<Row>) => setRows(rows.map(row => (row.key === key ? { ...row, ...part } : row)))

  useEffect(() => {
    if (!dirty) return
    unsavedFields.add('headers')
    return () => { unsavedFields.delete('headers') }
  }, [dirty])
  const leave = useEffectEvent(() => {
    if (!dirty) return
    const lost = (reason: string) => notify(`${t.route.headers}: ${reason}`, { error: true })
    const still = holdAccount()
    const problem = problemIn(rows)
    if (problem) lost(problem)
    else saveRoute(route, { headers: toHeaders(rows) }).catch(reason => { if (still()) lost(explain(reason)) })
  })
  useEffect(() => () => leave(), [])

  return (
    <section aria-labelledby="headers-title" ref={box}>
      <div className="bloco-topo">
        <h3 id="headers-title">{t.route.headers}</h3>
        <button type="button" className="b" data-add onClick={add}><Icon name="plus" />{t.route.addHeader}</button>
      </div>
      {rows.length === 0 && <p className="suave">{t.route.headersDefault}</p>}
      {rows.map((row, i) => {
        const input = { className: 'c mono', autoComplete: 'off', autoCapitalize: 'off', spellCheck: false, 'aria-describedby': error ? 'headers-error' : undefined }
        return (
          <div
            key={row.key} className="par"
            onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) void commit() }}
            onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement) { event.preventDefault(); void commit() } }}
          >
            <input {...input} aria-label={t.route.headerName(i + 1)} placeholder={t.route.headerNameExample} value={row.name} onChange={event => change(row.key, { name: event.target.value })} />
            <input {...input} aria-label={t.route.headerValue(i + 1)} placeholder={t.route.headerValueExample} value={row.value} onChange={event => change(row.key, { value: event.target.value })} />
            <button type="button" className="b icone" aria-label={t.route.removeHeader(row.name || String(i + 1))} onClick={() => void remove(row)}><Icon name="close" /></button>
          </div>
        )
      })}
      {error && <p className="erro-texto mt-2" id="headers-error" role="alert">{error}</p>}
    </section>
  )
}
