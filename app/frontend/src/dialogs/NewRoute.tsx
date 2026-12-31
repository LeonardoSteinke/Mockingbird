import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { DialogForm } from '../components/Dialog'
import { Field } from '../components/fields'
import { useTexts } from '../i18n'
import { METHODS, type Method } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { codeOf, fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { asPath, withParams } from '../lib/paths'
import { createRoute, openRoute } from '../lib/routes'
import { notify } from '../lib/toast'
import { filter, openCall, resetRoute, tab } from '../lib/workspace'

/** `from`: método e caminho de uma chamada que ficou sem rota. */
export function NewRoute({ projectId, from }: { projectId: number; from?: { method: Method; path: string } }) {
  const t = useTexts()
  const [method, setMethod] = useState<Method>(from?.method ?? 'GET')
  const [path, setPath] = useState(from?.path ?? '/')
  const { form, errors, fail } = useFormErrors<'path'>()
  const general = withParams(path)
  const create = useMutation({
    mutationFn: () => createRoute(projectId, { method, path: asPath(path) }),
    onSuccess(route) {
      closeDialog({ returnFocus: false })
      resetRoute()
      tab.set('body')
      filter.set('')
      openCall.set(null)
      openRoute(route)
      notify(t.route.created)
    },
    onError: error => fail({ path: codeOf(error) === 'ROUTE_EXISTS' ? t.invalid.routeExists(method, asPath(path)) : fieldText(t, error, { path: 'path' }) }),
  })
  return (
    <DialogForm form={form} title={from ? t.route.createFromCall : t.route.createTitle} submit={t.route.create} busy={create.isPending} onSubmit={() => create.mutate()}>
      <div className="dupla">
        <MethodField id="new-method" value={method} onChange={setMethod} />
        <Field
          id="new-path" label={t.route.path} mono hint={t.route.pathHint} error={errors.path} data-focus autoComplete="off" autoCapitalize="off" spellCheck={false}
          maxLength={2048} value={path} onChange={event => setPath(event.target.value)}
        />
      </div>
      {from && general !== path && (
        <button type="button" className="b borda justify-self-start" onClick={() => { setPath(general); document.getElementById('new-path')?.focus() }}>
          <span className="quebra">{t.route.use} <code>{general}</code></span>
        </button>
      )}
      <p className="suave">{t.route.startsWith[0]} <code>{'{}'}</code>{t.route.startsWith[1]}</p>
    </DialogForm>
  )
}

export function MethodField({ id, value, onChange }: { id: string; value: Method; onChange: (method: Method) => void }) {
  const t = useTexts()
  return (
    <div className="campo">
      <label htmlFor={id}>{t.route.method}</label>
      <select className="c mono" id={id} value={value} onChange={event => onChange(event.target.value as Method)}>
        {METHODS.map(method => <option key={method}>{method}</option>)}
      </select>
    </div>
  )
}
