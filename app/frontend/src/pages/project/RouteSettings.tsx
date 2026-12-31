import { useState } from 'react'
import { Choice } from '../../components/fields'
import { ShortField } from '../../components/ShortField'
import { MethodField } from '../../dialogs/NewRoute'
import { useTexts } from '../../i18n'
import type { AuthType, Method, Route, RoutePatch } from '../../lib/contract'
import { codeOf, errorText, fieldText } from '../../lib/errors'
import { asPath } from '../../lib/paths'
import { saveRoute } from '../../lib/routes'
import { announce, notify } from '../../lib/toast'
import { Headers } from './Headers'

/** Cada campo vale ao sair dele. */
export function RouteSettings({ route }: { route: Route }) {
  const t = useTexts()
  const [methodError, setMethodError] = useState<string | null>(null)
  const method = useChoice<Method>(route.method, value => saveRoute(route, { method: value }), t.route.method)
  const auth = useChoice<AuthType>(route.authType, value => saveRoute(route, { authType: value }), t.route.auth)
  const saveText = (field: 'path' | 'name' | 'authValue', clean = (text: string) => text) => async (text: string) =>
    (await saveRoute(route, { [field]: clean(text) } as RoutePatch))[field]
  const explain = (error: unknown) => fieldText(t, error, { delay: 'delay' })
  return (
    <div className="formulario">
      <div className="dupla">
        <MethodField
          id="route-method" value={method.shown}
          onChange={value => method.choose(value).then(
            () => setMethodError(null),
            error => setMethodError(codeOf(error) === 'ROUTE_EXISTS' ? t.invalid.routeExists(value, route.path) : errorText(t, error)),
          )}
        />
        <ShortField
          id="route-path" label={t.route.path} mono hint={t.route.pathHint} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={2048} value={route.path}
          save={text => { setMethodError(null); return saveText('path', asPath)(text) }} error={methodError}
          explain={(error, text) => (codeOf(error) === 'ROUTE_EXISTS' ? t.invalid.routeExists(route.method, asPath(text)) : fieldText(t, error, { path: 'path' }))}
        />
      </div>
      <ShortField id="route-name" label={t.route.name} maxLength={100} autoComplete="off" value={route.name} save={saveText('name', text => text.trim())} explain={explain} />
      <ShortField
        id="route-delay" label={t.route.delay} hint={t.route.delayHint} inputMode="numeric" autoComplete="off" className="[&_input]:max-w-[132px]" value={String(route.delay)}
        check={text => (/^\d+$/.test(text.trim()) && Number(text) <= 30_000 ? null : t.invalid.delay)}
        save={async text => String((await saveRoute(route, { delay: Number(text) })).delay)} explain={explain}
      />
      <Choice
        name="auth" legend={t.route.auth} value={auth.shown} options={[['none', t.route.authNone], ['bearer', 'Bearer'], ['basic', 'Basic']]}
        onChange={value => { auth.choose(value).catch(error => notify(errorText(t, error), { error: true })) }}
      >
        {auth.shown !== 'none' && (
          <ShortField
            id="route-auth" label={auth.shown === 'bearer' ? t.route.token : t.route.basic} hint={auth.shown === 'bearer' ? t.route.tokenHint : t.route.basicHint}
            mono autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={8192} value={route.authValue} save={saveText('authValue')} explain={explain}
          />
        )}
      </Choice>
      <Headers route={route} />
    </div>
  )
}

/** Mostra a escolha na hora; se o servidor recusar, volta. */
function useChoice<T>(value: T, save: (value: T) => Promise<unknown>, label: string) {
  const t = useTexts()
  const [pending, setPending] = useState<{ value: T } | null>(null)
  return {
    shown: pending ? pending.value : value,
    async choose(next: T) {
      const mine = { value: next }
      setPending(mine)
      try {
        await save(next)
        announce(t.route.saved(label))
      } finally {
        setPending(now => (now === mine ? null : now))
      }
    },
  }
}
