import { useMutation } from '@tanstack/react-query'
import { DialogForm } from '../components/Dialog'
import { useTexts } from '../i18n'
import type { CallFeed } from '../lib/callFeed'
import { closeDialog } from '../lib/dialogs'
import { errorText } from '../lib/errors'
import { notify } from '../lib/toast'
import { openCall, seenCall } from '../lib/workspace'

export function ClearCalls({ feed }: { feed: CallFeed }) {
  const t = useTexts()
  const clear = useMutation({
    mutationFn: feed.clear,
    onSuccess() {
      openCall.set(null)
      seenCall.set(0)
      closeDialog()
      notify(t.calls.cleared)
    },
  })
  return (
    <DialogForm title={t.calls.clearTitle} submit={t.calls.clear} danger busy={clear.isPending} onSubmit={() => clear.mutate()}>
      <p>{t.calls.clearText}</p>
      {clear.error && <p className="erro-texto" role="alert">{errorText(t, clear.error)}</p>}
    </DialogForm>
  )
}
