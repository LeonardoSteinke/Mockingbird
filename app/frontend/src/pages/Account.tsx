import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Choice, PasswordField } from '../components/fields'
import { Heading } from '../components/Heading'
import { ProviderMark } from '../components/ProviderMark'
import { Section } from '../components/Section'
import { ShortField } from '../components/ShortField'
import { TopBar } from '../components/TopBar'
import { Connection } from '../dialogs/Connection'
import { DeleteAccount } from '../dialogs/DeleteAccount'
import { Shortcuts } from '../dialogs/Shortcuts'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { PROVIDER_LABEL, type Access, type User } from '../lib/contract'
import { openDialog } from '../lib/dialogs'
import { codeOf, errorText, fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { usePageTitle } from '../lib/page'
import { language, singleKeys, theme } from '../lib/preferences'
import { session } from '../lib/session'
import { returnedError, returnedLink } from '../lib/signInReturn'
import { signOut } from '../lib/signOut'
import { useStore } from '../lib/store'
import { notify } from '../lib/toast'

export default function Account() {
  const t = useTexts()
  const user = useStore(session)?.user
  usePageTitle(t.account.title)
  const access = useQuery({ queryKey: ['access', user?.id], queryFn: ({ signal }) => api.access(signal), enabled: !!user })
  // Sem resposta, o de sempre: conta com senha
  const hasPassword = access.data?.password ?? true
  return (
    <div className="folha">
      <TopBar />
      <main>
        <div className="pagina">
          <div className="topo"><div className="cresce"><Heading>{t.account.title}</Heading></div></div>
          {user && <Name user={user} />}
          <Look />
          <Section title={t.account.keyboard} text={t.account.keyboardText}>
            <label className="chave">
              <input type="checkbox" checked={useStore(singleKeys)} onChange={event => singleKeys.set(event.target.checked)} />{t.account.singleKeys}
            </label>
            <button type="button" className="b borda" onClick={() => openDialog(<Shortcuts />)}>{t.account.seeShortcuts}</button>
          </Section>
          {access.data && <Connections access={access.data} />}
          <Password key={String(hasPassword)} exists={hasPassword} />
          <Section title={t.account.signOut} text={t.account.signOutText}>
            <button type="button" className="b borda" onClick={signOut}>{t.account.signOut}</button>
          </Section>
          <Section title={t.account.delete} text={t.account.deleteText}>
            <button type="button" className="b borda" onClick={() => openDialog(<DeleteAccount hasPassword={hasPassword} />)}>{t.account.delete}</button>
          </Section>
        </div>
      </main>
    </div>
  )
}

function Name({ user }: { user: User }) {
  const t = useTexts()
  return (
    <Section title={t.account.name} text={<>{t.account.signedAs} <strong className="quebra">{user.login}</strong>.</>}>
      <ShortField
        id="account-name" label={t.account.name} maxLength={100} autoComplete="name" value={user.name} check={text => (text.trim() ? null : t.invalid.userName)}
        save={async text => {
          const asked = session.get()?.token
          const saved = await api.updateMe({ name: text.trim() })
          session.renew(asked, saved)
          return saved.user.name
        }}
        explain={error => fieldText(t, error, { name: 'userName' })}
      />
    </Section>
  )
}

function Look() {
  const t = useTexts()
  return (
    <Section title={t.account.look} text={t.account.lookText}>
      <Choice
        name="theme" legend={t.account.theme} value={useStore(theme)} onChange={theme.set}
        options={[['light', t.account.light], ['dark', t.account.dark], ['system', t.account.system]]}
      />
      <Choice name="language" legend={t.account.language} value={useStore(language)} onChange={language.set} options={[['pt', 'Português'], ['en', 'English']]} />
    </Section>
  )
}

/** As contas de fora que entram nesta. Sem nenhuma configurada no servidor, nem aparece. */
function Connections({ access }: { access: Access }) {
  const t = useTexts()
  const config = useQuery({ queryKey: ['config'], queryFn: ({ signal }) => api.config(signal), staleTime: 60_000 })
  const [returned] = useState(() => ({ error: returnedError(), linked: returnedLink() }))
  useEffect(() => {
    const { linked } = returned
    if (linked) notify(now => now.account.connected(PROVIDER_LABEL[linked]), { key: 'connected' })
  }, [returned])
  const names = [...new Set([...(config.data?.providers ?? []), ...access.identities.map(({ provider }) => provider)])]
  return names.map(provider => {
    const label = PROVIDER_LABEL[provider]
    const identity = access.identities.find(one => one.provider === provider)
    const only = !!identity && !access.password && access.identities.length === 1
    return (
      <Section
        key={provider} title={label}
        text={identity ? <>{t.account.connectedAs} <strong className="quebra">{identity.label}</strong>.{only && ` ${t.errors.LAST_ACCESS}`}</> : t.account.connectText(label)}
      >
        {returned.error && <p className="erro-texto" role="alert">{t.errors[returned.error]}</p>}
        {!only && (
          <button type="button" className="b borda" onClick={() => openDialog(<Connection provider={provider} connect={!identity} hasPassword={access.password} />)}>
            <ProviderMark name={provider} />{identity ? t.account.disconnectTitle(label) : t.account.connectTitle(label)}
          </button>
        )}
      </Section>
    )
  })
}

/** Sem senha ainda, só cria: não há uma atual para conferir. */
function Password({ exists }: { exists: boolean }) {
  const t = useTexts()
  const client = useQueryClient()
  const { form, errors, fail, clear } = useFormErrors<'current' | 'next'>()
  const change = useMutation({
    mutationFn: async (input: { currentPassword?: string; newPassword: string }) => {
      const asked = session.get()?.token
      // Trocar a senha encerra as outras sessões; esta segue com o token novo
      return session.renew(asked, await api.updateMe(input))
    },
    onSuccess(stayed) {
      if (!stayed) return
      form.current?.reset()
      notify(exists ? t.account.passwordChanged : t.account.passwordCreated)
      if (!exists) void client.invalidateQueries({ queryKey: ['access'] })
    },
    onError: error => fail(codeOf(error) === 'WRONG_PASSWORD' ? { current: t.errors.WRONG_PASSWORD } : { next: errorText(t, error) }),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (change.isPending) return
    const data = new FormData(event.currentTarget)
    const currentPassword = exists ? String(data.get('current')) : undefined
    const newPassword = String(data.get('next'))
    const problems = {
      ...(exists && !currentPassword && { current: t.invalid.currentPassword }),
      ...(newPassword.length < 10 && { next: t.invalid.passwordShort }),
      ...(new TextEncoder().encode(newPassword).length > 72 && { next: t.invalid.passwordLong }),
    }
    if (Object.keys(problems).length) return fail(problems)
    clear()
    change.mutate({ currentPassword, newPassword })
  }
  return (
    <Section title={t.account.password} text={exists ? t.account.passwordText : t.account.noPasswordText}>
      <form ref={form} className="grid w-full gap-4 justify-items-start" noValidate onSubmit={submit}>
        <input type="text" name="username" autoComplete="username" value={session.get()?.user?.login ?? ''} readOnly hidden />
        {exists && <PasswordField id="current-password" name="current" label={t.account.currentPassword} autoComplete="current-password" error={errors.current} />}
        <PasswordField id="new-password" name="next" label={t.account.newPassword} hint={t.sign.passwordHint} autoComplete="new-password" error={errors.next} />
        <button className="b borda" aria-disabled={change.isPending}>{exists ? t.account.changePassword : t.account.createPassword}</button>
      </form>
    </Section>
  )
}
