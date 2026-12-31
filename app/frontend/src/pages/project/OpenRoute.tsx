import type { KeyboardEvent, ReactNode } from 'react'
import { Link } from 'wouter'
import { Heading } from '../../components/Heading'
import { Icon } from '../../components/Icon'
import { Eye, PathText, Status } from '../../components/marks'
import { Menu } from '../../components/Menu'
import { NewResponse } from '../../dialogs/NewResponse'
import { useTexts } from '../../i18n'
import { singing } from '../../lib/calls'
import { copy } from '../../lib/clipboard'
import type { MockResponse, Route } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'
import { drafts, isDirty } from '../../lib/drafts'
import { byteLength, formatSize } from '../../lib/format'
import { currentLayout } from '../../lib/layout'
import { buildRequest, toCurl } from '../../lib/mockRequest'
import { usePageTitle } from '../../lib/page'
import { language } from '../../lib/preferences'
import { activeOf, deleteRoute, duplicateRoute, editedIn, labelOfResponse, moveRoute, nameOf, switchTo } from '../../lib/routes'
import { useStore } from '../../lib/store'
import { editing, tab, type Tab } from '../../lib/workspace'
import { BodyPanel } from './BodyPanel'
import { RouteSettings } from './RouteSettings'
import { TestPanel } from './TestPanel'

export function OpenRoute({ route, routes, address }: { route: Route; routes: Route[]; address: string }) {
  const t = useTexts()
  usePageTitle(route.path)
  const at = routes.findIndex(({ id }) => id === route.id)
  const copyAddress = () => void copy(address + route.path, 'address')
  return (
    <>
      <div className="cab-rota">
        <Link className="b icone so-cel" href={`/project/${route.projectId}`} aria-label={t.route.back}><Icon name="back" /></Link>
        <div className="cresce">
          <Heading><span className="met">{route.method}</span> <PathText path={route.path} /></Heading>
          <p className="quebra">{route.name}</p>
        </div>
        <button type="button" className="b borda no-cel" onClick={copyAddress}><Icon name="copy" />{t.common.copyAddress}</button>
        <Menu
          label={t.route.more} icon="more"
          items={[
            { label: t.common.copyAddress, onSelect: copyAddress },
            { label: t.route.copyCurl, onSelect: () => void copy(toCurl(buildRequest(address, route)), 'curl') },
            { label: t.route.duplicate, onSelect: () => void duplicateRoute(route) },
            { label: t.route.moveUp, keys: 'Alt ↑', onSelect: () => moveRoute(routes, route.id, at - 1) },
            { label: t.route.moveDown, keys: 'Alt ↓', onSelect: () => moveRoute(routes, route.id, at + 1) },
            { label: t.route.delete, danger: true, onSelect: () => void deleteRoute(routes, route) },
          ]}
        />
      </div>
      <Responses route={route} />
      <Tabs route={route} address={address} />
    </>
  )
}

function Responses({ route }: { route: Route }) {
  const t = useTexts()
  const active = activeOf(route)
  const edited = editedIn(route, useStore(editing))
  const editorOpen = useStore(tab) === 'body'
  return (
    <>
      <div className="sub-topo">
        <h2 id="responses-title">{t.responses.title}</h2>
        <button type="button" className="b" onClick={() => openDialog(<NewResponse route={route} />)}><Icon name="plus" />{t.responses.new}</button>
      </div>
      <ul className="respostas" aria-labelledby="responses-title">
        {route.responses.map(response => <ResponseRow key={response.id} route={route} response={response} live={response === active} open={editorOpen && response === edited} />)}
      </ul>
    </>
  )
}

/** Abre no editor, sem mexer no que a rota responde. */
function editResponse(response: MockResponse) {
  editing.set(response.id)
  tab.set('body')
  requestAnimationFrame(() => {
    if (currentLayout() === 'celular') document.querySelector('.projeto .abas:not(.trilho)')?.scrollIntoView()
    else document.querySelector<HTMLElement>('.editor .cm-content')?.focus()
  })
}

/** A linha inteira é o botão que troca. */
function ResponseRow({ route, response, live, open }: { route: Route; response: MockResponse; live: boolean; open: boolean }) {
  const t = useTexts()
  const dirty = isDirty(useStore(drafts), response)
  const song = useStore(singing)[route.id]
  const lang = useStore(language)
  const bytes = byteLength(response.body)
  return (
    <li className={`resposta ${live ? 'viva' : ''}`}>
      <button type="button" className="troca" aria-pressed={live} onClick={() => switchTo(route, response)}>
        <Eye open={live} singing={live ? song : 0} />
        <Status code={response.statusCode} />
        <span className="nm">{nameOf(response)}{dirty && <span className="pendente">{t.responses.unsaved}</span>}</span>
        <span className={`diz ${live ? '' : 'tam'}`}>{live ? t.responses.live : bytes ? formatSize(bytes, lang) : t.common.noBodySize}</span>
      </button>
      <button
        type="button" className="b editar" aria-current={open || undefined} aria-label={`${open ? t.responses.editing : t.responses.edit} ${labelOfResponse(response)}`}
        onClick={() => editResponse(response)}
      >
        {open ? t.responses.editing : t.responses.edit}
      </button>
    </li>
  )
}

function Tabs({ route, address }: { route: Route; address: string }) {
  const t = useTexts()
  const current = useStore(tab)
  const edited = editedIn(route, useStore(editing))
  const headers = Object.keys(route.headers).length
  const summary = [route.delay > 0 && `${route.delay} ms`, route.authType !== 'none' && route.authType, headers > 0 && t.route.headerCount(headers)].filter(Boolean).join(', ')
  const panels: Record<Tab, [string, () => ReactNode]> = {
    body: [t.route.body, () => <BodyPanel route={route} response={edited} />],
    test: [t.route.test, () => <TestPanel key={route.id} route={route} address={address} />],
    settings: [t.route.settings, () => <RouteSettings key={route.id} route={route} />],
  }
  const shown = Object.keys(panels) as Tab[]

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    const next = shown.at((shown.indexOf(current) + step) % shown.length)!
    tab.set(next)
    document.getElementById(`tab-${next}`)?.focus()
  }
  return (
    <>
      <div className="abas" role="tablist" aria-label={t.route.tabs} onKeyDown={onKeyDown}>
        {shown.map(name => (
          <button key={name} type="button" className="aba" role="tab" id={`tab-${name}`} aria-controls="route-panel" aria-selected={name === current} tabIndex={name === current ? 0 : -1} onClick={() => tab.set(name)}>
            {panels[name][0]}{name === 'settings' && summary && <small>{summary}</small>}
          </button>
        ))}
      </div>
      <div className={`painel ${current === 'body' ? '' : 'rolagem'}`} id="route-panel" role="tabpanel" aria-labelledby={`tab-${current}`}>{panels[current][1]()}</div>
    </>
  )
}
