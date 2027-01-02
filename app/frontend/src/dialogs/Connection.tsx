import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { DialogForm } from '../components/Dialog'
import { PasswordField } from '../components/fields'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { PROVIDER_LABEL, type ProviderName } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { errorText } from '../lib/errors'
import { notify } from '../lib/toast'

/** Conectar ou desconectar uma conta de fora muda quem entra nesta: confirma com a senha, se houver. */
export function Connection({ provider, connect, hasPassword }: { provider: ProviderName; connect: boolean; hasPassword: boolean }) {
  const t = useTexts()
  const client = useQueryClient()
  const label = PROVIDER_LABEL[provider]
  const [password, setPassword] = useState('')
  const run = useMutation({
    mutationFn: async () => {
      if (!connect) return api.disconnect(provider, password || undefined)
      location.assign((await api.connect(provider, password || undefined)).url)
    },
    async onSuccess() {
      if (connect) return
      await client.invalidateQueries({ queryKey: ['access'] })
      closeDialog()
      notify(now => now.account.disconnected(label))
    },
  })
  const error = run.error && errorText(t, run.error)
  return (
    <DialogForm
      title={connect ? t.account.connectTitle(label) : t.account.disconnectTitle(label)} submit={connect ? t.account.connect : t.account.disconnect}
      disabled={hasPassword && !password} busy={run.isPending || (connect && run.isSuccess)} onSubmit={() => run.mutate()}
    >
      <p>{connect ? t.account.connectText(label) : t.account.disconnectText(label)}</p>
      {hasPassword
        ? <PasswordField
            id="connection-password" name="password" label={t.account.currentPassword} autoComplete="current-password"
            value={password} onChange={event => setPassword(event.target.value)} error={error}
          />
        : error && <p className="erro-texto" role="alert">{error}</p>}
    </DialogForm>
  )
}
