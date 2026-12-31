import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import { Loading, LoadError } from '../components/feedback'
import { Heading } from '../components/Heading'
import { TopBar } from '../components/TopBar'
import { Import } from '../dialogs/Import'
import { NewProject } from '../dialogs/NewProject'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import type { ProjectSummary } from '../lib/contract'
import { openDialog } from '../lib/dialogs'
import { errorText } from '../lib/errors'
import { formatAgo, formatCallCount, formatNumber } from '../lib/format'
import { usePageTitle } from '../lib/page'
import { language } from '../lib/preferences'
import { useStore } from '../lib/store'

export function Projects() {
  const t = useTexts()
  usePageTitle(t.projects.title)
  const { data, error, isFetching, refetch } = useQuery({ queryKey: ['projects'], queryFn: ({ signal }) => api.projects(signal), refetchOnMount: 'always' })
  return (
    <div className="folha">
      <TopBar />
      <main aria-busy={!data && !error}>
        <div className="pagina">
          <div className="topo">
            <div className="cresce"><Heading>{t.projects.title}</Heading></div>
            {!!data?.length && (
              <>
                <button type="button" className="b borda" onClick={() => openDialog(<Import />)}>{t.projects.import}</button>
                <button type="button" className="b cheio" onClick={() => openDialog(<NewProject />)}>{t.projects.new}</button>
              </>
            )}
          </div>
          {data ? data.length ? <List projects={data} /> : <Empty />
            : error ? <LoadError title={t.projects.loadError} detail={errorText(t, error)} onRetry={() => void refetch()} retrying={isFetching} />
              : <Loading label={t.projects.loading} lines={5} />}
        </div>
      </main>
    </div>
  )
}

function Empty() {
  const t = useTexts()
  return (
    <div className="vazio px-0">
      <h2>{t.projects.emptyTitle}</h2>
      <p className="suave">{t.projects.emptyText}</p>
      <div className="fila">
        <button type="button" className="b cheio" onClick={() => openDialog(<NewProject />)}>{t.projects.create}</button>
        <button type="button" className="b borda" onClick={() => openDialog(<Import />)}>{t.projects.importOpenApi}</button>
      </div>
    </div>
  )
}

function List({ projects }: { projects: ProjectSummary[] }) {
  const t = useTexts()
  return (
    <>
      <div className="linha-projeto cabeca" aria-hidden="true">
        <span /><span>{t.projects.routes}</span><span>{t.projects.calls24h}</span><span>{t.projects.lastCall}</span>
      </div>
      <ul>{projects.map(project => <Row key={project.id} project={project} />)}</ul>
    </>
  )
}

function Row({ project }: { project: ProjectSummary }) {
  const t = useTexts()
  const lang = useStore(language)
  const calls = formatCallCount(project.callCount24h, lang)
  return (
    <li>
      <Link className="linha-projeto" href={`/project/${project.id}`}>
        <span><strong>{project.name}</strong><span className="suave quebra">{project.description}</span></span>
        <Count short={formatNumber(project.routeCount, lang)} full={t.projects.routeCount(project.routeCount)} />
        <Count short={calls} full={`${calls} ${t.projects.callUnit(project.callCount24h)}`} />
        <span className="n suave">
          {project.lastCallAt ? <><span className="so-cel">{t.projects.last}&nbsp;</span>{formatAgo(project.lastCallAt, lang)}</> : t.projects.noCalls}
        </span>
      </Link>
    </li>
  )
}

/** Na tabela basta o número, pois a coluna diz o que é; no celular e no leitor de tela, a frase. */
function Count({ short, full }: { short: string; full: string }) {
  return (
    <span className="n">
      <span className="no-cel" aria-hidden="true">{short}</span>
      <span className="so-leitor no-cel">{full}</span>
      <span className="so-cel">{full}</span>
    </span>
  )
}
