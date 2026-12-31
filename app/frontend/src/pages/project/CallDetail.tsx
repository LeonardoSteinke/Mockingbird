import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'wouter'
import { Icon } from '../../components/Icon'
import { Json, PathText, Status } from '../../components/marks'
import { useTexts } from '../../i18n'
import type { CallFeed } from '../../lib/callFeed'
import { hadNoRoute, servedNow, useVisibleCalls } from '../../lib/calls'
import type { Call, Route } from '../../lib/contract'
import { errorText } from '../../lib/errors'
import { formatDateTime, formatTime } from '../../lib/format'
import { useLayout } from '../../lib/layout'
import { language } from '../../lib/preferences'
import { openRoute } from '../../lib/routes'
import { useStore } from '../../lib/store'
import { notify } from '../../lib/toast'
import { onlyRoute, openCall, showCall } from '../../lib/workspace'
import { canCreateFrom, createFromCall } from './createFromCall'

const HIDDEN = '•••'

export function CallDetail({ call, feed, projectId, routes }: { call: Call; feed: CallFeed; projectId: number; routes: Route[] }) {
  const calls = useVisibleCalls(feed)
  const t = useTexts()
  const lang = useStore(language)
  const only = useStore(onlyRoute)
  const { hasMore: moreOfAll } = useStore(feed.state)
  const hasMore = only ? feed.history.get()?.hasMore : moreOfAll
  const desk = useLayout() === 'mesa'
  const back = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const Title = desk ? 'h2' : 'h1'
  const Section = desk ? 'h3' : 'h2'
  // Pela ordem, e não pela posição: a chamada aberta pode ter saído da lista
  const newer = calls.findLast(({ id }) => id > call.id)
  const older = calls.find(({ id }) => id < call.id)
  const route = routes.find(({ id }) => id === call.routeId) ?? servedNow(call, routes)

  useEffect(() => { back.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    box.current?.scrollTo(0, 0)
    if (!desk) scrollTo(0, 0)
  }, [call.id, desk])

  async function goOlder() {
    if (older) return showCall(older)
    try {
      await (only ? feed.moreOfRoute() : feed.more())
      const next = (only ? feed.history : feed.state).get()?.calls.find(({ id }) => id < call.id)
      if (next && openCall.get() === call) showCall(next)
    } catch (error) {
      notify(errorText(t, error), { error: true })
    }
  }
  return (
    <>
      <div className="col-topo flex-wrap">
        <button type="button" className="b icone" ref={back} aria-label={t.calls.back} onClick={() => openCall.set(null)}><Icon name="back" /></button>
        <Title className="titulo-chamada" title={formatDateTime(call.createdAt, lang)}>
          <span className="no-cel">{t.calls.at} </span><time dateTime={call.createdAt}>{formatTime(call.createdAt, lang)}</time>
        </Title>
        <div className="vizinhas">
          <button type="button" className="b" disabled={!newer} onClick={() => newer && showCall(newer)}>{t.calls.newer}</button>
          <button type="button" className="b" disabled={!older && !hasMore} onClick={() => void goOlder()}>{t.calls.older}</button>
        </div>
      </div>
      <div className="rolagem" ref={box}>
        <div className="detalhe">
          <div className="bloco">
            <p className="quebra"><span className="met">{call.method}</span> <code><PathText path={call.path} /></code></p>
            <div className="veredito">
              <Status code={call.statusCode} />
              <span className="suave">{call.durationMs} ms</span>
              {route && <Link className="b elo" href={`/project/${projectId}/route/${route.id}`} onClick={event => { event.preventDefault(); openRoute(route) }}>{t.calls.openRoute}</Link>}
            </div>
            {hadNoRoute(call) && !route && (
              <div className="fila">
                <span>{t.calls.noMatch}</span>
                {canCreateFrom(call) && <button type="button" className="b cheio" onClick={() => createFromCall(projectId, call)}>{t.calls.createRoute}</button>}
              </div>
            )}
          </div>
          {call.query && <Pairs title={<Section>{t.calls.params}</Section>} pairs={[...new URLSearchParams(call.query)]} />}
          <Body title={<Section>{t.calls.requestBody}</Section>} label={t.calls.requestBody} text={call.requestBody} cut={call.requestTruncated} />
          <Body title={<Section>{t.calls.responseBody}</Section>} label={t.calls.responseBody} text={call.responseBody} cut={call.responseTruncated} />
          <Pairs title={<Section>{t.calls.requestHeaders}</Section>} pairs={Object.entries(call.requestHeaders)} />
        </div>
      </div>
    </>
  )
}

/** Tudo aqui veio de fora: entra na página como texto, nunca como HTML. */
function Body({ title, label, text, cut }: { title: ReactNode; label: string; text: string | null; cut: boolean }) {
  const t = useTexts()
  return (
    <section className="bloco">
      {title}
      {text ? <pre className="saida" tabIndex={0} aria-label={label}><Json text={text} /></pre> : <p className="suave">{t.calls.noBody}</p>}
      {cut && <p className="suave">{t.calls.cut}</p>}
    </section>
  )
}

function Pairs({ title, pairs }: { title: ReactNode; pairs: [string, string][] }) {
  const t = useTexts()
  return (
    <section className="bloco">
      {title}
      <dl className="lista-cab">
        {pairs.map(([name, value], i) => (
          <div className="contents" key={i}>
            <dt>{name}</dt>
            <dd>{value === HIDDEN ? <><span aria-hidden="true">{HIDDEN}</span><span className="so-leitor">{t.calls.hidden}</span></> : value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
