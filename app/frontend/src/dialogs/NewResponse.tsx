import { useMutation } from '@tanstack/react-query'
import { DialogForm } from '../components/Dialog'
import { Field } from '../components/fields'
import { useTexts } from '../i18n'
import type { ResponseInput, Route } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { createResponse } from '../lib/routes'
import { isStatusCode } from '../lib/status'
import { notify } from '../lib/toast'
import { editing } from '../lib/workspace'

export function NewResponse({ route }: { route: Route }) {
  const t = useTexts()
  const { form, errors, fail } = useFormErrors<'code'>()
  const create = useMutation({
    mutationFn: (input: ResponseInput) => createResponse(route, input),
    onSuccess({ response }) {
      editing.set(response.id)
      closeDialog()
      notify(t.responses.created)
    },
    onError: error => fail({ code: fieldText(t, error, { statusCode: 'statusCode' }) }),
  })
  return (
    <DialogForm
      form={form} title={t.responses.new} submit={t.responses.create} busy={create.isPending}
      onSubmit={event => {
        const data = new FormData(event.currentTarget)
        const code = String(data.get('code')).trim()
        if (!isStatusCode(code)) return fail({ code: t.invalid.statusCode })
        create.mutate({ statusCode: Number(code), name: String(data.get('name')).trim(), body: '{}' })
      }}
    >
      <div className="dupla">
        <Field id="new-code" name="code" label={t.responses.code} mono defaultValue="200" inputMode="numeric" maxLength={3} autoComplete="off" error={errors.code} />
        <Field id="new-response-name" name="name" label={t.responses.shortName} maxLength={100} placeholder={t.responses.nameExample} autoComplete="off" />
      </div>
      <p className="suave">{t.responses.keepsResponding}</p>
    </DialogForm>
  )
}
