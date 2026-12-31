import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Redirect, Route, Router, Switch } from 'wouter'
import { DialogHost } from './components/Dialog'
import { Toasts } from './components/feedback'
import { api } from './lib/api'
import { queryClient } from './lib/queryClient'
import { useAppLocation } from './lib/router'
import { session } from './lib/session'
import { useStore } from './lib/store'
import { NotFound } from './pages/NotFound'
import { Projects } from './pages/Projects'
import { SignIn } from './pages/SignIn'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router hook={useAppLocation}>
        <Screens />
        <DialogHost />
      </Router>
      <Toasts />
    </QueryClientProvider>
  )
}

function Screens() {
  const token = useStore(session)?.token
  // A sessão guardada pode ter vencido, ou o nome ter mudado em outro aparelho
  useEffect(() => {
    if (token) api.me().then(session.refresh, () => {})
  }, [token])

  // Sem sessão, Entrar aparece no próprio endereço pedido: depois de entrar, a pessoa já está lá
  if (!token) {
    return (
      <Switch>
        <Route path="/register"><SignIn create /></Route>
        <Route><SignIn /></Route>
      </Switch>
    )
  }
  return (
    <Switch>
      <Route path="/projects"><Projects /></Route>
      {['/', '/login', '/register', '/auth'].map(path => <Route key={path} path={path}><Redirect to="/projects" replace /></Route>)}
      <Route><NotFound /></Route>
    </Switch>
  )
}
