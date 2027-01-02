import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useEffect } from 'react'
import { Redirect, Route, Router, Switch } from 'wouter'
import { CrashGuard } from './components/CrashGuard'
import { DialogHost } from './components/Dialog'
import { Toasts } from './components/feedback'
import { Search } from './dialogs/Search'
import { Shortcuts } from './dialogs/Shortcuts'
import { api } from './lib/api'
import { dialog, openDialog } from './lib/dialogs'
import { openDrafts } from './lib/drafts'
import { queryClient } from './lib/queryClient'
import { useAppLocation } from './lib/router'
import { session } from './lib/session'
import { inField, isSingleKey, useKeys } from './lib/shortcuts'
import { useStore } from './lib/store'
import { undoLast } from './lib/toast'
import { FinishSignIn } from './pages/FinishSignIn'
import { NotFound } from './pages/NotFound'
import { Projects } from './pages/Projects'
import { SignIn } from './pages/SignIn'

const Privacy = lazy(() => import('./pages/Privacy'))
const Account = lazy(() => import('./pages/Account'))
const ProjectPage = lazy(() => import('./pages/project/ProjectPage'))
const ProjectSettings = lazy(() => import('./pages/project/ProjectSettings'))

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router hook={useAppLocation}>
        <CrashGuard>
          <Screens />
          <DialogHost />
        </CrashGuard>
      </Router>
      <Toasts />
    </QueryClientProvider>
  )
}

function Screens() {
  const current = useStore(session)
  const [path] = useAppLocation()
  const token = current?.token
  const userId = current?.user?.id
  useEffect(() => { if (userId) openDrafts(userId) }, [userId])
  // A sessão guardada pode ter vencido, ou o nome ter mudado em outro aparelho
  useEffect(() => {
    if (token) api.me().then(user => session.renew(token, { token, user }), () => {})
  }, [token])

  useKeys(event => {
    if (!token) return
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
      const key = event.key.toLowerCase()
      if (key === 'k') {
        openDialog(<Search />, 'd-busca')
        return true
      }
      return key === 'z' && !dialog.get() && !inField(event.target) && undoLast()
    }
    if (event.key !== '?' || !isSingleKey(event)) return
    openDialog(<Shortcuts />)
    return true
  })

  if (path === '/privacy') return <Suspense><Privacy /></Suspense>

  // Sem sessão, Entrar aparece no próprio endereço pedido: depois de entrar, a pessoa já está lá
  if (!token) {
    return (
      <Switch>
        <Route path="/register"><SignIn create /></Route>
        <Route path="/auth"><FinishSignIn /></Route>
        <Route><SignIn /></Route>
      </Switch>
    )
  }
  return (
    <Switch>
      <Route path="/account"><Suspense><Account /></Suspense></Route>
      <Route path="/projects"><Projects /></Route>
      <Route path="/project/:id/route/:routeId">{params => <Project id={params.id} routeId={params.routeId} />}</Route>
      <Route path="/project/:id/settings">
        {({ id }) => (isId(id) ? <Suspense><ProjectSettings key={id} projectId={Number(id)} /></Suspense> : <NotFound />)}
      </Route>
      <Route path="/project/:id">{params => <Project id={params.id} />}</Route>
      {['/', '/login', '/register', '/auth'].map(path => <Route key={path} path={path}><Redirect to="/projects" replace /></Route>)}
      <Route><NotFound /></Route>
    </Switch>
  )
}

const isId = (text: string) => /^[1-9]\d{0,9}$/.test(text)

function Project({ id, routeId }: { id: string; routeId?: string }) {
  if (!isId(id) || (routeId !== undefined && !isId(routeId))) return <NotFound />
  return <Suspense><ProjectPage key={id} projectId={Number(id)} routeId={routeId ? Number(routeId) : null} /></Suspense>
}
