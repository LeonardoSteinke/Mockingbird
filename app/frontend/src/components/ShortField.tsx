import { useEffect, useEffectEvent, useState, type ComponentProps } from 'react'
import { useTexts } from '../i18n'
import { announce, notify } from '../lib/toast'
import { unsavedFields } from '../lib/unsaved'
import { Field } from './fields'

type Props = Omit<ComponentProps<typeof Field>, 'value' | 'onChange' | 'onBlur' | 'error' | 'label'> & {
  label: string
  value: string
  /** O que impede de salvar, ou null. */
  check?: (text: string) => string | null
  /** Grava e devolve o texto como ficou no servidor. */
  save: (text: string) => Promise<string>
  explain: (error: unknown, text: string) => string
  error?: string | null
}

/** Salva ao sair do campo ou com Enter. Se falhar, o texto digitado fica, com o erro embaixo. */
export function ShortField({ value, check, save, explain, error: outerError, ...field }: Props) {
  const t = useTexts()
  const [text, setText] = useState(value)
  const [saved, setSaved] = useState(value)
  const [error, setError] = useState<string | null>(null)
  if (saved !== value) {
    // Valor novo do servidor só entra se a pessoa não estiver no meio de uma mudança
    setSaved(value)
    if (text === saved) setText(value)
  }
  const dirty = text !== value

  async function commit() {
    if (!dirty) return setError(null)
    const problem = check?.(text) ?? null
    if (problem) return setError(problem)
    try {
      const result = await save(text)
      setText(now => (now === text ? result : now))
      setError(null)
      announce(t.route.saved(field.label))
    } catch (reason) {
      setError(explain(reason, text))
    }
  }

  useEffect(() => {
    if (!dirty) return
    unsavedFields.add(field.id)
    return () => { unsavedFields.delete(field.id) }
  }, [dirty, field.id])

  // O Voltar do navegador tira o campo da tela sem passar pelo blur
  const leave = useEffectEvent(() => {
    if (!dirty) return
    const lost = (reason: string) => notify(`${field.label}: ${reason}`, { error: true })
    const problem = check?.(text)
    if (problem) lost(problem)
    else save(text).catch(reason => lost(explain(reason, text)))
  })
  useEffect(() => () => leave(), [])

  return (
    <Field
      {...field} value={text} error={error ?? outerError}
      onChange={event => setText(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void commit() } }}
    />
  )
}
