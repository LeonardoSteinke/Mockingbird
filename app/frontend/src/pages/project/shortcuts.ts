import { useEffect, useEffectEvent } from 'react'
import type { Route } from '../../lib/contract'
import { dialog } from '../../lib/dialogs'
import { editedIn, saveBody } from '../../lib/routes'
import { editing } from '../../lib/workspace'

export function useShortcuts(route: Route | undefined) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (route && !dialog.get()) void saveBody(route, editedIn(route, editing.get()))
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])
}
