import { useState } from 'react'
import { DialogTitle } from '../components/Dialog'
import { useTexts } from '../i18n'
import type { Route } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { clearDraft, dirtyIn, drafts } from '../lib/drafts'
import { labelOfResponse } from '../lib/routes'
import { useStore } from '../lib/store'
import { saveOrAsk } from './saveOrAsk'

/** Só segue adiante quando não houver mais texto pendente nesta rota. */
export function Leave({ route, proceed }: { route: Route; proceed: () => void }) {
  const t = useTexts()
  const dirty = dirtyIn(useStore(drafts), route)
  const [busy, setBusy] = useState(false)
  const leave = () => { closeDialog({ returnFocus: false }); proceed() }

  async function saveAll() {
    if (busy) return
    setBusy(true)
    for (const response of dirty) {
      const result = await saveOrAsk(route, response)
      // A pergunta do conflito toma o lugar desta
      if (result === 'asked') return
      if (result === 'failed') return closeDialog()
    }
    leave()
  }
  function discardAll() {
    for (const response of dirty) clearDraft(response.id)
    leave()
  }
  return (
    <div className="dlg">
      <DialogTitle>{t.leave.title}</DialogTitle>
      <p>
        {dirty.length === 1 ? <>{t.leave.one[0]} <strong className="quebra">{labelOfResponse(dirty[0]!)}</strong> {t.leave.one[1]}</> : t.leave.many(dirty.length)}
      </p>
      <div className="acoes">
        <button type="button" className="b" onClick={() => closeDialog()}>{t.leave.stay}</button>
        <button type="button" className="b" onClick={discardAll}>{t.leave.discard}</button>
        <button type="button" className="b cheio" data-focus aria-disabled={busy} onClick={() => void saveAll()}>{busy ? t.responses.saving : t.leave.save}</button>
      </div>
    </div>
  )
}
