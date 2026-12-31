import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { LoadError, Loading } from '../../components/feedback'
import { Icon } from '../../components/Icon'
import { Status } from '../../components/marks'
import { ClearCalls } from '../../dialogs/ClearCalls'
import { useTexts } from '../../i18n'
import type { CallFeed } from '../../lib/callFeed'
import { hadNoRoute, servedNow, useVisibleCalls } from '../../lib/calls'
import type { Call, Route } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'
import { errorText } from '../../lib/errors'
import { formatTime } from '../../lib/format'
import { useLayout } from '../../lib/layout'
import { language } from '../../lib/preferences'
import { openRoute } from '../../lib/routes'
import { useStore } from '../../lib/store'
import { notify } from '../../lib/toast'
import { onlyRoute, openCall, returnTo, seenCall, showCall } from '../../lib/workspace'
import { canCreateFrom, createFromCall } from './createFromCall'

export function CallList({ feed, projectId, routes, route }: { feed: CallFeed; projectId: number; routes: Route[]; route: Route | undefined }) {
  const calls = useVisibleCalls(feed)
  const open = useStore(openCall)
  const t = useTexts()
  const { phase, error, hasMore, calls: all } = useStore(feed.state)
  const history = useStore(feed.history)
  const only = useStore(onlyRoute)
  const seen = useStore(seenCall)
  const phone = useLayout() === 'celular'
  const [loadingMore, setLoadingMore] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const { top, toTop } = useSteadyScroll(box, calls, phone)
  const newest = calls[0]?.id ?? 0
  const loading = phase === 'loading' || (!calls.length && history?.phase === 'loading')

  // Com a lista no alto, tudo que chega já está à vista
  useEffect(() => { if (top && phase === 'live') seenCall.set(Math.max(newest, seenCall.get() ?? 0)) }, [top, newest, phase])
  // Voltou do detalhe: a linha de onde a pessoa saiu recebe o foco
  useEffect(() => {
    if (open || returnTo.get() === null) return
    box.current?.querySelector<HTMLElement>(`[data-call="${returnTo.get()}"]`)?.focus()
    returnTo.set(null)
  }, [open])

  const unseen = seen === null || top ? 0 : calls.filter(({ id }) => id > seen).length
  async function more() {
    if (loadingMore) return
    setLoadingMore(true)
    try { await (history ? feed.moreOfRoute() : feed.more()) } catch (reason) { notify(errorText(t, reason), { error: true }) }
    setLoadingMore(false)
  }
  return (
    <>
      <div className="col-topo">
        <h2 className="t-chamadas">{t.calls.title}</h2>
        <span className="suave cresce text-[14px] whitespace-nowrap">{phase === 'live' && t.calls.live}</span>
        {route && (
          <label className="chave text-[14px]">
            <input type="checkbox" id="only-route" checked={only} onChange={event => onlyRoute.set(event.target.checked)} />{t.calls.onlyRoute}
          </label>
        )}
        <button
          type="button" className="b icone" disabled={!all.length} aria-label={t.calls.clear} title={t.calls.clear}
          onClick={() => openDialog(<ClearCalls feed={feed} />)}
        >
          <Icon name="trash" />
        </button>
      </div>
      {phase === 'reconnecting' && <p className="suave reconectando" role="status">{t.calls.reconnecting}</p>}
      <div className="rolagem" ref={box}>
        {unseen > 0 && <button type="button" className="b cheio novas" onClick={toTop}>{t.calls.newCount(unseen)}</button>}
        {phase === 'failed' && <LoadError title={t.calls.loadError} detail={error ? errorText(t, error) : t.errors.NO_ANSWER} onRetry={feed.check} />}
        {history?.phase === 'failed' && phase === 'live' && (
          <LoadError title={t.calls.loadError} detail={t.errors.NO_ANSWER} onRetry={() => void feed.follow(history.routeId)} />
        )}
        {loading && <Loading label={t.calls.loading} lines={8} />}
        {!loading && phase !== 'failed' && history?.phase !== 'failed' && !calls.length && (
          <div className="vazio estreito">
            <p>{history ? t.calls.noneForRoute : t.calls.none}</p>
            <p className="suave">{t.calls.noneText}</p>
          </div>
        )}
        <ul className="chamadas">{calls.map(call => <CallItem key={call.id} call={call} projectId={projectId} routeId={servedNow(call, routes)?.id} open={call.id === open?.id} />)}</ul>
        {(history ? history.hasMore : hasMore) && calls.length > 0 && (
          <div className="mais-chamadas"><button type="button" className="b" aria-busy={loadingMore} onClick={() => void more()}>{t.calls.loadMore}</button></div>
        )}
      </div>
    </>
  )
}

const CallItem = memo(function CallItem({ call, projectId, routeId, open }: { call: Call; projectId: number; routeId: number | undefined; open: boolean }) {
  const t = useTexts()
  const lang = useStore(language)
  return (
    <li className="chamada">
      <button type="button" data-call={call.id} aria-current={open || undefined} onClick={() => showCall(call)}>
        <Status code={call.statusCode} />
        <span className="met">{call.method}</span>
        <span className="cam" title={call.path}>{call.path}</span>
        <time dateTime={call.createdAt}>{formatTime(call.createdAt, lang)}</time>
      </button>
      {hadNoRoute(call) && (
        <div className="sem-rota">
          {routeId === undefined ? t.calls.noRoute : (
            <button type="button" className="b elo" aria-label={t.calls.openRouteFor(`${call.method} ${call.path}`)} onClick={() => openRoute({ id: routeId, projectId })}>
              {t.calls.openRoute}
            </button>
          )}
          {routeId === undefined && canCreateFrom(call) && (
            <button type="button" className="b elo" aria-label={t.calls.createRouteFor(`${call.method} ${call.path}`)} onClick={() => createFromCall(projectId, call)}>
              {t.calls.createRoute}
            </button>
          )}
        </div>
      )}
    </li>
  )
})

/**
 * Chamada nova entra por cima sem empurrar o que está sendo lido. Feito à mão
 * porque nem todo navegador ancora a rolagem sozinho.
 */
function useSteadyScroll(box: RefObject<HTMLDivElement | null>, calls: Call[], page: boolean) {
  const [top, setTop] = useState(true)
  const before = useRef<{ first: number | undefined; at: number }>({ first: undefined, at: 0 })

  useEffect(() => {
    const target = page ? document : box.current
    const onScroll = () => setTop((scrollerOf(box.current, page)?.scrollTop ?? 0) <= 20)
    onScroll()
    target?.addEventListener('scroll', onScroll, { passive: true })
    return () => target?.removeEventListener('scroll', onScroll)
  }, [page, box])

  useLayoutEffect(() => {
    const placeOf = (id: number | undefined) => box.current?.querySelector<HTMLElement>(`[data-call="${id}"]`)?.offsetTop
    const scroller = scrollerOf(box.current, page)
    const { first, at } = before.current
    const now = placeOf(first)
    if (scroller && scroller.scrollTop > 20 && now !== undefined) scroller.scrollTop += now - at
    before.current = { first: calls[0]?.id, at: placeOf(calls[0]?.id) ?? 0 }
  }, [calls, page, box])

  const toTop = () => {
    scrollerOf(box.current, page)?.scrollTo({ top: 0 })
    box.current?.querySelector<HTMLElement>('[data-call]')?.focus({ preventScroll: true })
  }
  return { top, toTop }
}
/** No celular quem rola é a página. */
const scrollerOf = (box: HTMLElement | null, page: boolean) => (page ? document.scrollingElement : box)
