import type { KeyboardEvent } from 'react'
import { useTexts } from '../../i18n'
import type { CallFeed } from '../../lib/callFeed'
import { useStore } from '../../lib/store'
import { rail, seenCall, showRail } from '../../lib/workspace'

const NAMES = ['routes', 'calls'] as const

/** Rotas ou Chamadas, quando não cabem as três colunas. `onAgain`: tocar em Rotas já estando nela. */
export function Rail({ feed, onAgain }: { feed: CallFeed; onAgain?: () => void }) {
  const t = useTexts()
  const current = useStore(rail)
  const seen = useStore(seenCall)
  const { calls } = useStore(feed.state)
  const unseen = seen === null || current === 'calls' ? 0 : calls.filter(({ id }) => id > seen).length

  function choose(name: (typeof NAMES)[number]) {
    if (name === current && name === 'routes') onAgain?.()
    showRail(name)
    scrollTo(0, 0)
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const next = current === 'routes' ? 'calls' : 'routes'
    choose(next)
    document.getElementById(`rail-${next}`)?.focus()
  }
  return (
    <div className="abas trilho" role="tablist" aria-label={t.routes.routesOrCalls} onKeyDown={onKeyDown}>
      {NAMES.map(name => (
        <button key={name} type="button" className="aba" role="tab" id={`rail-${name}`} aria-controls="rail-panel" aria-selected={name === current} tabIndex={name === current ? 0 : -1} onClick={() => choose(name)}>
          {name === 'routes' ? t.routes.title : t.calls.title}
          {name === 'calls' && unseen > 0 && <small>{t.calls.newShort(unseen)}</small>}
        </button>
      ))}
    </div>
  )
}
