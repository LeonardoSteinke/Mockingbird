import { createElement } from 'react'
import { saveOrAsk } from '../../dialogs/saveOrAsk'
import { NewRoute } from '../../dialogs/NewRoute'
import type { Route } from '../../lib/contract'
import { dialog, openDialog } from '../../lib/dialogs'
import { currentLayout } from '../../lib/layout'
import { editedIn, openRoute, switchTo } from '../../lib/routes'
import { inField, isSingleKey, useKeys } from '../../lib/shortcuts'
import { editing, filter, openCall, rail, showRail, showTest, tab } from '../../lib/workspace'
import { matching } from './filter'

export function useProjectKeys(projectId: number, routes: Route[], route: Route | undefined) {
  useKeys(event => {
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 's') {
        if (route && !dialog.get()) void saveOrAsk(route, editedIn(route, editing.get()))
        return true
      }
      if (event.key !== 'Enter' || tab.get() !== 'test' || dialog.get()) return
      document.querySelector<HTMLFormElement>('#test-form')?.requestSubmit()
      return true
    }
    if (event.key === 'Escape' && openCall.get() && !dialog.get() && !inField(event.target) && (rail.get() === 'calls' || currentLayout() === 'mesa')) {
      openCall.set(null)
      return true
    }
    if (!isSingleKey(event)) return
    const key = event.key.toLowerCase()
    if (key === 'n') {
      openDialog(createElement(NewRoute, { projectId }))
      return true
    }
    if (key === '/') {
      showRoutesList()
      return true
    }
    if (key === 'j' || key === 'k') {
      const shown = matching(routes, filter.get())
      const at = shown.findIndex(({ id }) => id === route?.id)
      const next = at === -1 ? shown[0] : shown[at + (key === 'j' ? 1 : -1)]
      if (next) openRoute(next)
      return true
    }
    if (!route) return
    if (key === 't') {
      showTest()
      return true
    }
    const response = /^[1-9]$/.test(key) && route.responses[Number(key) - 1]
    if (!response) return
    switchTo(route, response)
    return true
  })
}

function showRoutesList() {
  if (rail.get() === 'calls') showRail('routes')
  requestAnimationFrame(() => document.getElementById('route-filter')?.focus())
}
