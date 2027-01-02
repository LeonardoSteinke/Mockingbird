import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'wouter'
import { Field, PasswordField } from '../components/fields'
import { Heading } from '../components/Heading'
import { Brand } from '../components/Icon'
import { Eye, Json, PathText, Status } from '../components/marks'
import { ProviderMark } from '../components/ProviderMark'
import { useTexts } from '../i18n'
import { api, signInAddress } from '../lib/api'
import { PROVIDER_LABEL } from '../lib/contract'
import { codeOf, fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { usePageTitle } from '../lib/page'
import { language } from '../lib/preferences'
import { expired, session } from '../lib/session'
import { useStore } from '../lib/store'

const AdSense = import.meta.env.VITE_ADSENSE_CLIENT ? lazy(() => import('../components/AdSense')) : null

/** `problem`: por que a entrada por um serviço de fora não deu certo. */
export function SignIn({ create = false, problem }: { create?: boolean; problem?: string }) {
  const t = useTexts()
  const title = create ? t.sign.create : t.sign.in
  usePageTitle(title)
  const config = useQuery({ queryKey: ['config'], queryFn: ({ signal }) => api.config(signal), staleTime: 60_000 })
  const closed = config.data?.registrationOpen === false
  const sessionEnded = useStore(expired)
  const providers = config.data?.providers ?? []
  return (
    <div className="entrada">
      <main>
        <LanguageSwitch />
        <div className="dentro">
          <Brand />
          <Heading>{title}</Heading>
          {create && closed
            ? <p role="alert">{t.errors.REGISTRATION_CLOSED}</p>
            : <SignForm key={String(create)} create={create} notice={problem ?? (sessionEnded ? t.errors.UNAUTHORIZED : null)} />}
          {!(create && closed) && providers.map(name => (
            <a key={name} className="b borda" href={signInAddress(name)}><ProviderMark name={name} />{t.sign.with(PROVIDER_LABEL[name])}</a>
          ))}
          {create && !closed && providers.length > 0 && <p className="suave">{t.sign.noRecovery(PROVIDER_LABEL[providers[0]!])}</p>}
          {create
            ? <p className="suave">{t.sign.haveAccount} <Link href="/login">{t.sign.in}</Link></p>
            : config.data?.registrationOpen && <p className="suave">{t.sign.firstTime} <Link href="/register">{t.sign.create}</Link></p>}
          {config.data?.publicMode && <p className="suave">{(create || providers.length > 0) && `${t.privacy.agree} `}<Link href="/privacy">{t.privacy.title}</Link></p>}
        </div>
        {AdSense && <Suspense><AdSense /></Suspense>}
      </main>
      <Demo />
    </div>
  )
}

/** Quem ainda não entrou não chega à tela Conta, onde fica a escolha completa. */
function LanguageSwitch() {
  const t = useTexts()
  const current = useStore(language)
  return (
    <div className="idioma" role="group" aria-label={t.account.language}>
      {([['pt', 'PT', 'Português'], ['en', 'EN', 'English']] as const).map(([value, short, full]) => (
        <button key={value} type="button" className="b" title={full} aria-pressed={current === value} onClick={() => language.set(value)}>{short}</button>
      ))}
    </div>
  )
}

type FormField = 'name' | 'login' | 'password' | 'confirm' | 'general'

function SignForm({ create, notice }: { create: boolean; notice: string | null }) {
  const t = useTexts()
  const { form, errors, fail, clear } = useFormErrors<FormField>()
  const [busy, setBusy] = useState(false)
  // Os erros guardados estão no idioma anterior
  useEffect(() => language.subscribe(clear), [clear])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const [name = '', login = '', password = '', confirm = ''] = ['name', 'login', 'password', 'confirm'].map(key => String(data.get(key) ?? ''))
    const found: typeof errors = {}
    if (create && !name.trim()) found.name = t.invalid.userName
    if (!login.trim()) found.login = t.invalid.login
    if (!password) found.password = t.invalid.password
    else if (create && password.length < 10) found.password = t.invalid.passwordShort
    else if (create && new TextEncoder().encode(password).length > 72) found.password = t.invalid.passwordLong
    else if (create && confirm !== password) found.confirm = t.invalid.passwordMismatch
    if (Object.keys(found).length) return fail(found)
    clear()
    setBusy(true)
    try {
      session.start(await (create ? api.register({ login: login.trim(), name: name.trim(), password }) : api.login({ login: login.trim(), password })))
    } catch (error) {
      setBusy(false)
      if (codeOf(error) === 'LOGIN_TAKEN') return fail({ login: t.errors.LOGIN_TAKEN })
      fail({ general: fieldText(t, error, { name: 'userName', login: 'login', password: 'passwordShort' }) }, codeOf(error) === 'INVALID_CREDENTIALS' ? 'password' : 'login')
    }
  }

  const general = errors.general ?? notice
  return (
    <form ref={form} onSubmit={submit} noValidate>
      {general && <p className="erro-texto" role="alert">{general}</p>}
      {create && <Field id="name" name="name" label={t.sign.name} autoComplete="name" maxLength={100} error={errors.name} />}
      <Field id="login" name="login" label={t.sign.login} autoComplete="username" autoCapitalize="off" spellCheck={false} maxLength={create ? 100 : undefined} error={errors.login} />
      <PasswordField id="password" name="password" label={t.sign.password} autoComplete={create ? 'new-password' : 'current-password'} hint={create ? t.sign.passwordHint : undefined} error={errors.password} />
      {create && <PasswordField id="confirm" name="confirm" label={t.sign.confirmPassword} autoComplete="new-password" error={errors.confirm} />}
      <button className="b cheio" aria-disabled={busy}>{create ? t.sign.create : t.sign.in}</button>
    </form>
  )
}

/** O produto em miniatura: tocar troca a resposta. Some no celular. */
function Demo() {
  const t = useTexts()
  const [live, setLive] = useState(0)
  return (
    <aside aria-label={t.sign.demoLabel}>
      <div>
        <p className="max-w-[42ch] text-18">{t.sign.demoText}</p>
        <p className="cam"><span className="met">GET</span> <PathText path={t.sign.demoPath} /></p>
        <ul>
          {t.sign.demo.map(({ statusCode, name }, i) => (
            <li key={statusCode} className={`resposta ${i === live ? 'viva' : ''}`}>
              <button type="button" className="troca" aria-pressed={i === live} onClick={() => setLive(i)}>
                <Eye open={i === live} /><Status code={statusCode} /><span className="nm">{name}</span>
                {i === live && <span className="diz">{t.responses.live}</span>}
              </button>
            </li>
          ))}
        </ul>
        <pre className="saida"><Json text={JSON.stringify(t.sign.demo[live]!.body, null, 2)} /></pre>
      </div>
    </aside>
  )
}
