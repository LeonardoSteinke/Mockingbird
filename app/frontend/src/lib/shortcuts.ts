import { useEffect, useEffectEvent } from 'react'
import { dialog } from './dialogs'
import { singleKeys } from './preferences'

export const inField = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest('input:not([type=checkbox], [type=radio]), textarea, select, [contenteditable=true]')

/** Tecla solta só vale fora de campo, menu e diálogo, e se a pessoa não desligou. */
export const isSingleKey = (event: KeyboardEvent) =>
  singleKeys.get() && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && !dialog.get()
  && !inField(event.target) && !(event.target instanceof Element && event.target.closest('[role=menu]'))

/** `handler` devolve verdadeiro se usou a tecla. */
export function useKeys(handler: (event: KeyboardEvent) => boolean | undefined) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => { if (!event.defaultPrevented && handler(event)) event.preventDefault() })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])
}
