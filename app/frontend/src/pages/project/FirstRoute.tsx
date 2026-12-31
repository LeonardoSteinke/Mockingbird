import { CopyAddress } from '../../components/CopyAddress'
import { NewRoute } from '../../dialogs/NewRoute'
import { useTexts } from '../../i18n'
import { openDialog } from '../../lib/dialogs'

export function FirstRoute({ projectId, address }: { projectId: number; address: string }) {
  const t = useTexts()
  return (
    <>
      <h2>{t.routes.firstTitle}</h2>
      <p className="suave">{t.routes.firstText}</p>
      <div className="fila">
        <button type="button" className="b cheio" onClick={() => openDialog(<NewRoute projectId={projectId} />)}>{t.routes.new}</button>
      </div>
      <p className="suave">{t.routes.firstCalls}</p>
      <CopyAddress address={address} boxed />
    </>
  )
}
