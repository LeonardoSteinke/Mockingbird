import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type DragEvent } from 'react'
import { DialogForm, DialogTitle } from '../components/Dialog'
import { FieldNotes } from '../components/fields'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { MAX_IMPORT_BYTES, type ImportResult, type Project } from '../lib/contract'
import { closeDialog } from '../lib/dialogs'
import { errorText } from '../lib/errors'
import { byteLength } from '../lib/format'
import { useFormErrors } from '../lib/forms'
import { queryClient } from '../lib/queryClient'
import { navigate } from '../lib/router'
import { refetch } from '../lib/routes'

/** Um arquivo maior que isso trava a caixa de texto: mostra só o nome. */
const MAX_SHOWN = 200 * 1024

/** Com `project`, soma rotas a ele; sem, cria um projeto novo. */
export function Import({ project }: { project?: Project }) {
  const t = useTexts()
  const [text, setText] = useState('')
  const [file, setFile] = useState<{ name: string; hidden: string | null } | null>(null)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { form, errors, fail, clear } = useFormErrors<'content'>()
  const run = useMutation({
    mutationFn: (content: string) => (project ? api.importRoutes(project.id, content) : api.importProject(content)),
    onSuccess(result) {
      queryClient.setQueryData(['project', result.project.id], result.project)
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
      if (project) void refetch(project.id)
    },
    onError: error => fail({ content: errorText(t, error) }, 'import-text'),
  })

  async function take(chosen: File | undefined) {
    if (!chosen) return
    if (chosen.size > MAX_IMPORT_BYTES) return fail({ content: t.errors.TOO_LARGE }, 'choose-file')
    try {
      const content = await chosen.text()
      const large = content.length > MAX_SHOWN
      setFile({ name: chosen.name, hidden: large ? content : null })
      setText(large ? '' : content)
      clear()
    } catch {
      fail({ content: t.import.unreadable }, 'choose-file')
    }
  }
  function submit() {
    const content = file?.hidden ?? text
    if (!content.trim()) return fail({ content: t.invalid.content }, 'import-text')
    if (byteLength(content) > MAX_IMPORT_BYTES) return fail({ content: t.errors.TOO_LARGE }, 'import-text')
    clear()
    run.mutate(content)
  }
  const drop = {
    onDragOver: (event: DragEvent) => { event.preventDefault(); setOver(true) },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => { event.preventDefault(); setOver(false); void take(event.dataTransfer.files[0]) },
  }

  if (run.data) return <Result result={run.data} into={project} />
  const title = project ? t.import.routesTitle : t.import.projectTitle
  return (
    <DialogForm form={form} title={title} submit={run.isPending ? t.import.running : title} busy={run.isPending} onSubmit={submit}>
      <p className="suave">{t.import.formats}{project && ` ${t.import.keeps}`}</p>
      <div className={`arquivo ${over ? 'sobre' : ''}`} {...drop}>
        <button type="button" className="b borda" id="choose-file" data-focus onClick={() => input.current?.click()}>{t.import.choose}</button>
        <input
          ref={input} type="file" hidden accept=".json,.yaml,.yml,application/json,application/yaml"
          onChange={event => { void take(event.target.files?.[0]); event.target.value = '' }}
        />
        <span className="suave no-cel">{t.import.drop}</span>
        {file && <span className="quebra" role="status">{file.name}</span>}
      </div>
      <div className="campo">
        <label htmlFor="import-text">{t.import.paste}</label>
        <textarea
          className="c mono" id="import-text" rows={6} spellCheck={false} autoCapitalize="off" aria-invalid={errors.content ? true : undefined}
          aria-describedby={errors.content ? 'import-text-erro' : undefined} value={text} {...drop}
          onChange={event => { setText(event.target.value); setFile(null) }}
        />
        <FieldNotes id="import-text" error={errors.content} />
      </div>
    </DialogForm>
  )
}

function Result({ result: { project, created, skipped }, into }: { result: ImportResult; into?: Project }) {
  const t = useTexts()
  function finish() {
    closeDialog({ returnFocus: false })
    navigate(`/project/${project.id}`)
  }
  return (
    <div className="dlg">
      <DialogTitle>{t.import.created(created)}</DialogTitle>
      {!into && <p className="quebra">{t.import.inProject} <strong>{project.name}</strong>.</p>}
      {skipped.length > 0 && (
        <>
          <h3>{t.import.skipped(skipped.length)}</h3>
          <ul className="puladas" tabIndex={0} aria-label={t.import.skippedList}>
            {skipped.map(({ method, path, reason }, i) => (
              <li key={i}><span className="met">{method}</span><code className="quebra">{path}</code><span>{t.skipped[reason](method)}</span></li>
            ))}
          </ul>
        </>
      )}
      <div className="acoes"><button type="button" className="b cheio" autoFocus onClick={finish}>{into ? t.import.seeRoutes : t.import.openProject}</button></div>
    </div>
  )
}
