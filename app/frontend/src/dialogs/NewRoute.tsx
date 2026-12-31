import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { DialogForm } from '../components/Dialog'
import { Field } from '../components/fields'
import { useTexts } from '../i18n'
import { METHODS, type Method } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { codeOf, fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { asPath } from '../lib/paths'
import { createRoute, openRoute } from '../lib/routes'
import { notify } from '../lib/toast'
import { filter, resetRoute } from '../lib/workspace'

export function NewRoute({ projectId }: { projectId: number }) {
  const t = useTexts()
  const [method, setMethod] = useState<Method>('GET')
  const [path, setPath] = useState('/')
  const { form, errors, fail } = useFormErrors<'path'>()
  const create = useMutation({
    mutationFn: () => createRoute(projectId, { method, path: asPath(path) }),
    onSuccess(route) {
      closeDialog({ returnFocus: false })
      resetRoute()
      filter.set('')
      openRoute(route)
      notify(t.route.created)
    },
    onError: error => fail({ path: codeOf(error) === 'ROUTE_EXISTS' ? t.invalid.routeExists(method, asPath(path)) : fieldText(t, error, { path: 'path' }) }),
  })
  return (
    <DialogForm form={form} title={t.route.createTitle} submit={t.route.create} busy={create.isPending} onSubmit={() => create.mutate()}>
      <div className="dupla">
        <MethodField id="new-method" value={method} onChange={setMethod} />
        <Field
          id="new-path" label={t.route.path} mono hint={t.route.pathHint} error={errors.path} data-focus autoComplete="off" autoCapitalize="off" spellCheck={false}
          maxLength={2048} value={path} onChange={event => setPath(event.target.value)}
        />
      </div>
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
