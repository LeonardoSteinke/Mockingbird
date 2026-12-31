import { useEffect } from 'react'
import { Bars, LoadError, Loading } from '../../components/feedback'
import { CopyAddress } from '../../components/CopyAddress'
import { Heading } from '../../components/Heading'
import { TopBar } from '../../components/TopBar'
import { Leave } from '../../dialogs/Leave'
import { useTexts } from '../../i18n'
import { mockAddress } from '../../lib/api'
import type { Project, Route } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'
import { clearDraft, dirtyIn, drafts, orphans } from '../../lib/drafts'
import { codeOf, errorText } from '../../lib/errors'
import { useLayout } from '../../lib/layout'
import { usePageTitle } from '../../lib/page'
import { navigate, setGuard } from '../../lib/router'
import { createResponse, createRoute, openRoute, useProject, useRoutes } from '../../lib/routes'
import { notify } from '../../lib/toast'
import { resetRoute, resetWorkspace } from '../../lib/workspace'
import { useShortcuts } from './shortcuts'
import { NotFound } from '../NotFound'
import { FirstRoute } from './FirstRoute'
import { OpenRoute } from './OpenRoute'
import { RouteList } from './RouteList'
import '../../styles/project.css'

/** A tela de trabalho: rotas, rota aberta e chamadas, conforme couber. */
export default function ProjectPage({ projectId, routeId }: { projectId: number; routeId: number | null }) {
  const t = useTexts()
  const project = useProject(projectId)
  const { routes, error: routesError, refetch, isFetching } = useRoutes(projectId)
  useEffect(() => resetWorkspace, [projectId])
  useEffect(() => resetRoute, [routeId])

  const error = project.error ?? routesError
  if (error && codeOf(error) === 'NOT_FOUND') return <NotFound text={t.errors.NOT_FOUND} />
  if (project.data && routes) return <Workspace project={project.data} routes={routes} routeId={routeId} />
  return (
    <div className="projeto" aria-busy={!error}>
      <ProjectBar project={project.data} heading />
      {error
        ? (
          <main className="papel">
            <LoadError title={t.routes.loadError} detail={errorText(t, error)} retrying={isFetching} onRetry={() => { void project.refetch(); void refetch() }} />
          </main>
        )
        : (
          <main className="mesa">
            <div className="col"><Loading label={t.routes.loading} lines={6} /></div>
            <div className="col papel no-cel"><Bars lines={0} /></div>
          </main>
        )}
    </div>
  )
}

function ProjectBar({ project, heading }: { project: Project | undefined; heading: boolean }) {
  const t = useTexts()
  return (
    <TopBar back={{ href: '/projects', label: t.common.backToProjects }}>
      <span className="risco no-cel" />
      {heading ? <Heading className="nome-projeto">{project?.name ?? t.routes.loading}</Heading> : <span className="nome-projeto">{project?.name}</span>}
      {project && <CopyAddress address={mockAddress(project.token)} />}
      <span className="cresce" />
    </TopBar>
  )
}

function Workspace({ project, routes, routeId }: { project: Project; routes: Route[]; routeId: number | null }) {
  const t = useTexts()
  const layout = useLayout()
  const open = routes.find(route => route.id === routeId)
  const address = mockAddress(project.token)
  const phone = layout === 'celular'
  usePageTitle(open?.path ?? project.name)

  const first = routes[0]?.id
  useEffect(() => {
    if (!phone && routeId === null && first !== undefined) navigate(`/project/${project.id}/route/${first}`, { replace: true })
  }, [phone, routeId, first, project.id])

  useUnsavedGuard(project.id, routes, open)
  usePreloadedEditor()
  useShortcuts(open)

  const list = <RouteList projectId={project.id} address={address} routes={routes} openId={open?.id ?? null} />
  const center = open
    ? <OpenRoute key={open.id} route={open} routes={routes} address={address} />
    : (
      <div className="vazio">
        {routes.length ? <><h2>{t.routes.noneOpen}</h2><p className="suave">{t.routes.noneOpenText}</p></> : <FirstRoute projectId={project.id} address={address} />}
      </div>
    )
  return (
    <div className="projeto">
      {!(phone && open) && <ProjectBar project={project} heading={!open} />}
      <div className="mesa">
        {phone && !open
          ? <main className="col">{list}</main>
          : (
            <>
              {!phone && <nav className="col" aria-label={t.routes.title}>{list}</nav>}
              <main className="col papel">{center}</main>
            </>
          )}
      </div>
    </div>
  )
}

/** Sair da rota com corpo pendente pergunta antes; o que sumiu em outra janela é oferecido de volta. */
function useUnsavedGuard(projectId: number, routes: Route[], open: Route | undefined) {
  const t = useTexts()
  useEffect(() => {
    setGuard(open ? {
      blocks: to => to !== `/project/${projectId}/route/${open.id}` && dirtyIn(drafts.get(), open).length > 0,
      ask: proceed => openDialog(<Leave route={open} proceed={proceed} />),
    } : null)
    return () => setGuard(null)
  }, [projectId, open])

  useEffect(() => {
    for (const [id, draft] of orphans(drafts.get(), projectId, routes)) {
      const route = routes.find(({ id }) => id === draft.routeId)
      const recreate = async () => {
        const { name, statusCode, text: body } = draft
        const again = route
          ? (await createResponse(route, { name, statusCode, body })).route
          : await createRoute(projectId, { method: draft.method, path: draft.path, responses: [{ name, statusCode, body }] })
        clearDraft(id)
        openRoute(again)
      }
      notify(t.responses.goneElsewhere(draft.label), {
        ms: Infinity,
        onClose: () => clearDraft(id),
        action: { label: t.responses.recreate, run: () => void recreate().catch(error => notify(errorText(t, error), { error: true })) },
      })
    }
  }, [projectId, routes, t])
}

/** O editor vem depois da tela, sem esperar o primeiro clique. */
function usePreloadedEditor() {
  useEffect(() => { void import('../../components/CodeEditor').catch(() => {}) }, [])
}
