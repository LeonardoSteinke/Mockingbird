import { CopyAddress } from '../../components/CopyAddress'
import { Import } from '../../dialogs/Import'
import { NewRoute } from '../../dialogs/NewRoute'
import { useTexts } from '../../i18n'
import type { Project } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'

export function FirstRoute({ project, address }: { project: Project; address: string }) {
  const t = useTexts()
  return (
    <>
      <h2>{t.routes.firstTitle}</h2>
      <p className="suave">{t.routes.firstText}</p>
      <div className="fila">
        <button type="button" className="b cheio" onClick={() => openDialog(<NewRoute projectId={project.id} />)}>{t.routes.new}</button>
        <button type="button" className="b borda" onClick={() => openDialog(<Import project={project} />)}>{t.routes.importFile}</button>
      </div>
      <p className="suave">{t.routes.firstCalls}</p>
      <CopyAddress address={address} boxed />
    </>
  )
}
