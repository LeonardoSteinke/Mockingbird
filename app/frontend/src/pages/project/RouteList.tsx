import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'wouter'
import { Icon } from '../../components/Icon'
import { Eye, PathText, Status } from '../../components/marks'
import { NewRoute } from '../../dialogs/NewRoute'
import { useTexts } from '../../i18n'
import { singing } from '../../lib/calls'
import type { Project, Route } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'
import { dirtyIn, drafts } from '../../lib/drafts'
import { useLayout } from '../../lib/layout'
import { activeOf, moveRoute } from '../../lib/routes'
import { useStore } from '../../lib/store'
import { filter } from '../../lib/workspace'
import { matching } from './filter'
import { FirstRoute } from './FirstRoute'

export function RouteList({ project, address, routes, openId }: { project: Project; address: string; routes: Route[]; openId: number | null }) {
  const t = useTexts()
  const layout = useLayout()
  const text = useStore(filter)
  const shown = matching(routes, text)
  const input = useRef<HTMLInputElement>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const [target, setTarget] = useState<number | null>(null)
  const list = useRef<HTMLUListElement>(null)

  // A rota aberta por atalho ou busca pode estar fora da parte visível
  useEffect(() => { list.current?.querySelector('.rota.atual')?.scrollIntoView({ block: 'nearest' }) }, [openId])

  const clear = () => { filter.set(''); input.current?.focus() }
  const drop = (id: number) => {
    if (dragged !== null) moveRoute(routes, dragged, routes.findIndex(route => route.id === id))
    setDragged(null)
    setTarget(null)
  }
  return (
    <>
      <div className="col-topo">
        <h2 className="cresce">{t.routes.title}</h2>
        <button type="button" className="b borda" onClick={() => openDialog(<NewRoute projectId={project.id} />)}><Icon name="plus" />{t.routes.new}</button>
      </div>
      {(routes.length > 5 || text) && (
        <div className="filtro">
          <input
            ref={input} className="c" type="search" id="route-filter" placeholder={t.routes.filter} aria-label={t.routes.filter} autoComplete="off"
            value={text} onChange={event => filter.set(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape' && text) { event.preventDefault(); event.stopPropagation(); clear() } }}
          />
        </div>
      )}
      <div className="rolagem">
        {routes.length === 0 && (
          <div className="vazio estreito">
            <p className="suave">{t.routes.none}</p>
            {layout === 'celular' && <FirstRoute project={project} address={address} />}
          </div>
        )}
        {routes.length > 0 && shown.length === 0 && (
          <div className="vazio estreito">
            <p className="quebra">{t.routes.noMatch(text)}</p>
            <button type="button" className="b borda" onClick={clear}>{t.routes.clearFilter}</button>
          </div>
        )}
        <ul className="rotas" ref={list} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null) }}>
          {shown.map(route => (
            <RouteItem
              key={route.id} route={route} open={route.id === openId} movable={!text && layout !== 'celular'} target={target === route.id && dragged !== route.id}
              onMove={step => moveRoute(routes, route.id, routes.findIndex(({ id }) => id === route.id) + step)}
              onDrag={() => setDragged(route.id)}
              onOver={() => { if (dragged !== null) setTarget(route.id) }}
              onDrop={() => drop(route.id)}
              onEnd={() => { setDragged(null); setTarget(null) }}
            />
          ))}
        </ul>
      </div>
    </>
  )
}

type ItemProps = {
  route: Route; open: boolean; movable: boolean; target: boolean
  onMove: (step: number) => void; onDrag: () => void; onOver: () => void; onDrop: () => void; onEnd: () => void
}

const RouteItem = memo(function RouteItem({ route, open, movable, target, onMove, onDrag, onOver, onDrop, onEnd }: ItemProps) {
  const t = useTexts()
  const all = useStore(drafts)
  const dirty = dirtyIn(all, route).length > 0
  const song = useStore(singing)[route.id]
  function onKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
    event.preventDefault()
    if (!movable) return
    const link = event.currentTarget
    onMove(event.key === 'ArrowUp' ? -1 : 1)
    // Mudar de lugar na lista tira o foco do elemento
    requestAnimationFrame(() => link.focus())
  }
  return (
    <li
      className={`rota ${open ? 'atual' : ''} ${target ? 'alvo-solta' : ''}`} draggable={movable}
      onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', route.path); onDrag() }}
      onDragOver={event => { event.preventDefault(); onOver() }}
      onDrop={event => { event.preventDefault(); onDrop() }}
      onDragEnd={onEnd}
    >
      {movable && <span className="pega"><Icon name="grip" /></span>}
      <Link href={`/project/${route.projectId}/route/${route.id}`} aria-current={open ? 'page' : undefined} title={route.name || undefined} draggable={false} onKeyDown={onKeyDown}>
        <span className="met">{route.method}</span>
        <span className="cam"><PathText path={route.path} />{dirty && <span className="pendente">{t.responses.unsaved}</span>}</span>
        <span className="agora">{song && <Eye open small singing={song} />}<span className="so-leitor">{t.responses.live}</span><Status code={activeOf(route).statusCode} /></span>
      </Link>
    </li>
  )
})
