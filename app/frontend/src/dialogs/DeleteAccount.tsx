import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { DialogForm } from '../components/Dialog'
import { PasswordField } from '../components/fields'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { closeDialog } from '../lib/dialogs'
import { errorText } from '../lib/errors'
import { signOut } from '../lib/signOut'
import { notify } from '../lib/toast'

/** Não tem volta: pede a senha, se a conta tiver uma. */
export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const t = useTexts()
  const [password, setPassword] = useState('')
  const run = useMutation({
    mutationFn: () => api.deleteMe(password || undefined),
    onSuccess() {
      closeDialog({ returnFocus: false })
      signOut()
      notify(t.account.deleted)
    },
  })
  const error = run.error && errorText(t, run.error)
  return (
    <DialogForm title={t.account.deleteTitle} submit={t.account.delete} danger disabled={hasPassword && !password} busy={run.isPending} onSubmit={() => run.mutate()}>
      <p>{t.account.deleteConfirm}</p>
      {hasPassword
        ? <PasswordField
            id="delete-password" name="password" label={t.account.currentPassword} autoComplete="current-password"
            value={password} onChange={event => setPassword(event.target.value)} error={error}
          />
        : error && <p className="erro-texto" role="alert">{error}</p>}
    </DialogForm>
  )
}
