import { DialogTitle } from '../components/Dialog'
import { useTexts } from '../i18n'
import type { MockResponse, Route } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { loadTheirs } from '../lib/routes'

export function Conflict({ route, theirs, onSaveMine }: { route: Route; theirs: MockResponse; onSaveMine: () => void }) {
  const t = useTexts()
  const close = (then: () => void) => { closeDialog(); then() }
  return (
    <div className="dlg">
      <DialogTitle>{t.conflict.title}</DialogTitle>
      <p>{t.conflict.text}</p>
      <div className="acoes">
        <button type="button" className="b" onClick={() => closeDialog()}>{t.leave.stay}</button>
        <button type="button" className="b borda" data-focus onClick={() => close(() => loadTheirs(route, theirs))}>{t.conflict.seeTheirs}</button>
        <button type="button" className="b cheio" onClick={() => close(onSaveMine)}>{t.conflict.saveMine}</button>
      </div>
    </div>
  )
}
