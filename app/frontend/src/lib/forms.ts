import { useCallback, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

export const describedBy = (id: string, hint: unknown, error: unknown) =>
  [hint && `${id}-dica`, error && `${id}-erro`].filter(Boolean).join(' ') || undefined

/** Erros por campo; ao marcar, o foco vai ao primeiro campo recusado. */
export function useFormErrors<K extends string>() {
  const form = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({})
  const fail = useCallback((next: Partial<Record<K, string>>, focusId?: string) => {
    flushSync(() => setErrors(next))
    const target = focusId ? `#${focusId}` : '[aria-invalid=true]'
    form.current?.querySelector<HTMLElement>(target)?.focus()
  }, [])
  const clear = useCallback(() => setErrors({}), [])
  return { form, errors, fail, clear }
}
