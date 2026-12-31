import { useEffect, useEffectEvent } from 'react'
import type { Route } from '../../lib/contract'
import { dialog } from '../../lib/dialogs'
import { editedIn, saveBody } from '../../lib/routes'
import { editing, tab } from '../../lib/workspace'

export function useShortcuts(route: Route | undefined) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey)) return
    if (event.key.toLowerCase() === 's') {
      event.preventDefault()
      if (route && !dialog.get()) void saveBody(route, editedIn(route, editing.get()))
    } else if (event.key === 'Enter' && tab.get() === 'test' && !dialog.get()) {
      event.preventDefault()
      document.querySelector<HTMLFormElement>('#test-form')?.requestSubmit()
    }
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])
}
