import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { Choice, PasswordField } from '../components/fields'
import { Heading } from '../components/Heading'
import { Section } from '../components/Section'
import { ShortField } from '../components/ShortField'
import { TopBar } from '../components/TopBar'
import { DeleteAccount } from '../dialogs/DeleteAccount'
import { Shortcuts } from '../dialogs/Shortcuts'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import type { User } from '../lib/contract'
import { openDialog } from '../lib/dialogs'
import { codeOf, errorText, fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { usePageTitle } from '../lib/page'
import { language, singleKeys, theme } from '../lib/preferences'
import { session } from '../lib/session'
import { signOut } from '../lib/signOut'
import { useStore } from '../lib/store'
import { notify } from '../lib/toast'

export default function Account() {
  const t = useTexts()
  const user = useStore(session)?.user
  usePageTitle(t.account.title)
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
          <Password />
          <Section title={t.account.signOut} text={t.account.signOutText}>
            <button type="button" className="b borda" onClick={signOut}>{t.account.signOut}</button>
          </Section>
          <Section title={t.account.delete} text={t.account.deleteText}>
            <button type="button" className="b borda" onClick={() => openDialog(<DeleteAccount />)}>{t.account.delete}</button>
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

function Password() {
  const t = useTexts()
  const { form, errors, fail, clear } = useFormErrors<'current' | 'next'>()
  const change = useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) => {
      const asked = session.get()?.token
      // Trocar a senha encerra as outras sessões; esta segue com o token novo
      return session.renew(asked, await api.updateMe(input))
    },
    onSuccess(stayed) {
      if (!stayed) return
      form.current?.reset()
      notify(t.account.passwordChanged)
    },
    onError: error => fail(codeOf(error) === 'WRONG_PASSWORD' ? { current: t.errors.WRONG_PASSWORD } : { next: errorText(t, error) }),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (change.isPending) return
    const data = new FormData(event.currentTarget)
    const currentPassword = String(data.get('current'))
    const newPassword = String(data.get('next'))
    const problems = {
      ...(!currentPassword && { current: t.invalid.currentPassword }),
      ...(newPassword.length < 10 && { next: t.invalid.passwordShort }),
      ...(new TextEncoder().encode(newPassword).length > 72 && { next: t.invalid.passwordLong }),
    }
    if (Object.keys(problems).length) return fail(problems)
    clear()
    change.mutate({ currentPassword, newPassword })
  }
  return (
    <Section title={t.account.password} text={t.account.passwordText}>
      <form ref={form} className="grid w-full gap-4 justify-items-start" noValidate onSubmit={submit}>
        <input type="text" name="username" autoComplete="username" value={session.get()?.user?.login ?? ''} readOnly hidden />
        <PasswordField id="current-password" name="current" label={t.account.currentPassword} autoComplete="current-password" error={errors.current} />
        <PasswordField id="new-password" name="next" label={t.account.newPassword} hint={t.sign.passwordHint} autoComplete="new-password" error={errors.next} />
        <button className="b borda" aria-disabled={change.isPending}>{t.account.changePassword}</button>
      </form>
    </Section>
  )
}
