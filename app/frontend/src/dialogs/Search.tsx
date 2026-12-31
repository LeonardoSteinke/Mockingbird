import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { PathText, Status } from '../components/marks'
import { useTexts } from '../i18n'
import { api, mockAddress } from '../lib/api'
import { copy } from '../lib/clipboard'
import { closeDialog, openDialog } from '../lib/dialogs'
import { buildRequest, toCurl } from '../lib/mockRequest'
import { navigate, path } from '../lib/router'
import { activeOf, openRoute, useProject, useRoutes } from '../lib/routes'
import { useStore } from '../lib/store'
import { plain } from '../lib/text'
import { showTest } from '../lib/workspace'
import { Import } from './Import'
import { NewProject } from './NewProject'
import { NewRoute } from './NewRoute'
import { Shortcuts } from './Shortcuts'

type Item = { key: string; words: string; content: ReactNode; run: () => void }

export function Search() {
  const t = useTexts()
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const groups = useItems()
    .map(([title, items]) => [title, items.filter(({ words }) => plain(words).includes(plain(text.trim())))] as const)
    .filter(([, items]) => items.length)
  const found = groups.flatMap(([, items]) => items)
  const current = Math.min(at, found.length - 1)

  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [current, text])

  function choose(item: Item | undefined) {
    if (!item) return
    closeDialog({ returnFocus: false })
    item.run()
  }
  function onKeyDown(event: KeyboardEvent) {
    // Enter que confirma um acento ou ideograma não escolhe nada
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') choose(found[current])
    else if (event.key === 'ArrowDown') setAt((current + 1) % Math.max(1, found.length))
    else if (event.key === 'ArrowUp') setAt((current - 1 + found.length) % Math.max(1, found.length))
    else return
    event.preventDefault()
  }
  return (
    <>
      <h2 id="dialog-title" className="so-leitor">{t.search.title}</h2>
      <div className="busca-campo">
        <Icon name="search" />
        <input
          id="search" data-focus role="combobox" aria-expanded={found.length > 0} aria-controls="search-results" aria-autocomplete="list"
          aria-activedescendant={found.length ? `found-${current}` : undefined} aria-label={t.search.label} placeholder={t.search.placeholder}
          autoComplete="off" autoCapitalize="off" spellCheck={false} value={text} onChange={event => { setText(event.target.value); setAt(0) }} onKeyDown={onKeyDown}
        />
        <button type="button" className="b icone" aria-label={t.search.close} onClick={() => closeDialog()}><Icon name="close" /></button>
      </div>
      <div className="achados" id="search-results" role="listbox" aria-label={t.search.results} ref={list}>
        {groups.map(([title, items]) => (
          <div role="group" aria-label={title} key={title}>
            <h3 aria-hidden="true">{title}</h3>
            {items.map(item => {
              const n = found.indexOf(item)
              return <div key={item.key} className="achado" role="option" id={`found-${n}`} aria-selected={n === current} onClick={() => choose(item)}>{item.content}</div>
            })}
          </div>
        ))}
      </div>
      {!found.length && <p className="p-4 quebra" role="status">{t.search.none(text)}</p>}
    </>
  )
}

function useItems(): [string, Item[]][] {
  const t = useTexts()
  const [, projectId = '0', routeId] = /^\/project\/(\d+)(?:\/route\/(\d+))?/.exec(useStore(path)) ?? []
  const project = useProject(Number(projectId)).data
  const routes = useRoutes(Number(projectId)).routes ?? []
  const projects = useQuery({ queryKey: ['projects'], queryFn: ({ signal }) => api.projects(signal) }).data ?? []
  const open = routes.find(({ id }) => id === Number(routeId))

  const action = (label: string, run: () => void): Item => ({ key: label, words: label, content: <span className="cresce">{label}</span>, run })
  return [
    [t.search.routes, routes.map(route => ({
      key: `r${route.id}`, words: `${route.method} ${route.path} ${route.name}`, run: () => openRoute(route),
      content: <><span className="met">{route.method}</span><code className="cresce quebra"><PathText path={route.path} /></code><Status code={activeOf(route).statusCode} /></>,
    }))],
    [t.search.projects, projects.map(({ id, name }) => ({
      key: `p${id}`, words: name, run: () => navigate(`/project/${id}`), content: <><Icon name="project" /><span className="cresce quebra">{name}</span></>,
    }))],
    [t.search.actions, [
      ...(project ? [action(t.routes.new, () => openDialog(<NewRoute projectId={project.id} />))] : []),
      ...(project && open ? [
        action(t.search.runTest, showTest),
        action(t.route.copyCurl, () => void copy(toCurl(buildRequest(mockAddress(project.token), open)), 'curl')),
      ] : []),
      ...(project ? [action(t.common.settings, () => navigate(`/project/${project.id}/settings`))] : []),
      action(t.projects.new, () => openDialog(<NewProject />)),
      action(t.import.projectTitle, () => openDialog(<Import />)),
      action(t.account.title, () => navigate('/account')),
      action(t.shortcuts.title, () => openDialog(<Shortcuts />)),
    ]],
  ]
}
