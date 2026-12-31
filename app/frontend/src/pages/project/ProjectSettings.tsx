import { useState } from 'react'
import { Link } from 'wouter'
import { LoadError, Loading } from '../../components/feedback'
import { Heading } from '../../components/Heading'
import { Section } from '../../components/Section'
import { ShortField } from '../../components/ShortField'
import { TopBar } from '../../components/TopBar'
import { ConfirmProject } from '../../dialogs/ConfirmProject'
import { Import } from '../../dialogs/Import'
import { useTexts } from '../../i18n'
import { api, mockAddress } from '../../lib/api'
import { copy } from '../../lib/clipboard'
import type { Project } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'
import { download } from '../../lib/download'
import { codeOf, errorText, fieldText } from '../../lib/errors'
import { usePageTitle } from '../../lib/page'
import { queryClient } from '../../lib/queryClient'
import { useProject, useRoutes } from '../../lib/routes'
import { notify } from '../../lib/toast'
import { NotFound } from '../NotFound'

export default function ProjectSettings({ projectId }: { projectId: number }) {
  const t = useTexts()
  const { data: project, error, refetch, isFetching } = useProject(projectId)
  usePageTitle(t.settings.title)
  if (error && codeOf(error) === 'NOT_FOUND') return <NotFound text={t.errors.NOT_FOUND} />
  const routesHref = `/project/${projectId}`
  return (
    <div className="folha">
      <TopBar back={{ href: routesHref, label: t.common.backToRoutes }}>
        <span className="risco no-cel" />
        <Link className="nome-projeto cresce no-underline hover:underline" href={routesHref}>{project?.name}</Link>
      </TopBar>
      <main aria-busy={!project && !error}>
        <div className="pagina">
          <div className="topo">
            <div className="cresce"><Heading>{t.settings.title}</Heading></div>
            <Link className="b borda no-cel" href={routesHref}>{t.common.backToRoutes}</Link>
          </div>
          {project ? <Sections key={project.id} project={project} />
            : error ? <LoadError title={t.routes.loadError} detail={errorText(t, error)} retrying={isFetching} onRetry={() => void refetch()} />
              : <Loading label={t.routes.loading} lines={5} />}
        </div>
      </main>
    </div>
  )
}

function Sections({ project }: { project: Project }) {
  const t = useTexts()
  const routeCount = useRoutes(project.id).data?.length ?? 0
  const [exporting, setExporting] = useState(false)
  const address = mockAddress(project.token)

  async function save(patch: { name?: string; description?: string | null }) {
    const saved = await api.updateProject(project.id, patch)
    queryClient.setQueryData(['project', project.id], saved)
    return saved
  }
  async function exportFile() {
    if (exporting) return
    setExporting(true)
    try {
      await download(await api.exportProject(project.id), 'mockingbird.json')
      notify(t.settings.exported)
    } catch (error) {
      notify(errorText(t, error), { error: true })
    }
    setExporting(false)
  }
  const confirm = (action: 'delete' | 'address') => openDialog(<ConfirmProject project={project} action={action} routeCount={routeCount} />)
  return (
    <>
      <Section title={t.settings.about} text={t.settings.aboutText}>
        <ShortField
          id="settings-name" label={t.settings.name} maxLength={100} autoComplete="off" value={project.name} check={text => (text.trim() ? null : t.invalid.projectName)}
          save={async text => (await save({ name: text.trim() })).name} explain={error => fieldText(t, error, { name: 'projectName' })}
        />
        <ShortField
          id="settings-description" label={t.settings.description} maxLength={500} autoComplete="off" value={project.description ?? ''}
          save={async text => (await save({ description: text.trim() || null })).description ?? ''} explain={error => errorText(t, error)}
        />
      </Section>
      <Section title={t.settings.address} text={t.settings.addressText}>
        <code className="caixa-end">{address}</code>
        <div className="fila">
          <button type="button" className="b borda" onClick={() => void copy(address, 'address')}>{t.common.copyAddress}</button>
          <button type="button" className="b perigo" onClick={() => confirm('address')}>{t.settings.changeAddress}</button>
        </div>
      </Section>
      <Section title={t.settings.export} text={t.settings.exportText}>
        <button type="button" className="b borda" aria-busy={exporting} onClick={() => void exportFile()}>{t.settings.exportButton}</button>
      </Section>
      <Section title={t.settings.import} text={t.settings.importText}>
        <button type="button" className="b borda" onClick={() => openDialog(<Import project={project} />)}>{t.settings.importButton}</button>
      </Section>
      <Section title={t.settings.delete} text={t.settings.deleteText}>
        <button type="button" className="b borda perigo" onClick={() => confirm('delete')}>{t.settings.delete}</button>
      </Section>
    </>
  )
}
