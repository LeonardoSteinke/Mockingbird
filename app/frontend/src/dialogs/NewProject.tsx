import { useMutation } from '@tanstack/react-query'
import { DialogForm } from '../components/Dialog'
import { Field } from '../components/fields'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { closeDialog, openDialog } from '../lib/dialogs'
import { fieldText } from '../lib/errors'
import { useFormErrors } from '../lib/forms'
import { queryClient } from '../lib/queryClient'
import { navigate } from '../lib/router'
import { notify } from '../lib/toast'
import { Import } from './Import'

export function NewProject() {
  const t = useTexts()
  const { form, errors, fail } = useFormErrors<'name'>()
  const create = useMutation({
    mutationFn: api.createProject,
    onSuccess(project) {
      queryClient.setQueryData(['project', project.id], project)
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
      closeDialog({ returnFocus: false })
      navigate(`/project/${project.id}`)
      notify(t.projects.created)
    },
    onError: error => fail({ name: fieldText(t, error, { name: 'projectName' }) }),
  })
  return (
    <DialogForm
      form={form} title={t.projects.new} submit={t.projects.create} busy={create.isPending}
      onSubmit={event => {
        const data = new FormData(event.currentTarget)
        const name = String(data.get('name')).trim()
        if (!name) return fail({ name: t.invalid.projectName })
        create.mutate({ name, description: String(data.get('description')).trim() || null })
      }}
    >
      <Field id="project-name" name="name" label={t.projects.name} maxLength={100} autoComplete="off" error={errors.name} />
      <Field id="project-description" name="description" label={t.projects.description} maxLength={500} autoComplete="off" />
      <p className="suave">{t.projects.haveFile} <button type="button" className="elo" onClick={() => openDialog(<Import />)}>{t.projects.importInstead}</button></p>
    </DialogForm>
  )
}
