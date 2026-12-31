import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { DialogForm } from '../components/Dialog'
import { Field } from '../components/fields'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import type { Project } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { dropProjectDrafts } from '../lib/drafts'
import { codeOf, errorText } from '../lib/errors'
import { queryClient } from '../lib/queryClient'
import { navigate } from '../lib/router'
import { dismissProject, notify } from '../lib/toast'

/** Apagar o projeto e trocar o endereço não têm volta: só liberam com o nome escrito. */
export function ConfirmProject({ project, action, routeCount }: { project: Project; action: 'delete' | 'address'; routeCount: number }) {
  const t = useTexts()
  const [typed, setTyped] = useState('')
  const deleting = action === 'delete'
  const matches = typed.trim() === project.name.trim()
  const run = useMutation({
    async mutationFn() {
      if (!deleting) return api.rotateToken(project.id)
      // Já apagado em outra janela é o que se queria
      await api.deleteProject(project.id).catch(error => { if (codeOf(error) !== 'NOT_FOUND') throw error })
      return null
    },
    onSuccess(changed) {
      if (changed) {
        queryClient.setQueryData(['project', project.id], changed)
        closeDialog()
        return notify(t.settings.addressChanged)
      }
      dropProjectDrafts(project.id)
      dismissProject(project.id)
      closeDialog({ returnFocus: false })
      navigate('/projects', { replace: true })
      queryClient.removeQueries({ queryKey: ['project', project.id] })
      queryClient.setQueryData<Project[]>(['projects'], all => all?.filter(({ id }) => id !== project.id))
      notify(t.settings.deleted)
    },
  })
  return (
    <DialogForm
      title={deleting ? t.settings.deleteTitle(project.name) : t.settings.changeTitle} submit={deleting ? t.settings.delete : t.settings.changeAddress}
      danger disabled={!matches} busy={run.isPending} onSubmit={() => run.mutate()}
    >
      <p>{deleting ? t.settings.deleteConfirm(routeCount) : t.settings.changeText}</p>
      <Field
        id="confirm-name" label={<>{t.settings.typeToConfirm[0]} <strong className="quebra">{project.name}</strong> {t.settings.typeToConfirm[1]}</>}
        autoComplete="off" autoCapitalize="off" spellCheck={false} value={typed} error={run.error && errorText(t, run.error)} onChange={event => setTyped(event.target.value)}
      />
    </DialogForm>
  )
}
