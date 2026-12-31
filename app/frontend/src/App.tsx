import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Redirect, Route, Router, Switch } from 'wouter'
import { Toasts } from './components/feedback'
import { api } from './lib/api'
import { queryClient } from './lib/queryClient'
import { useAppLocation } from './lib/router'
import { session } from './lib/session'
import { useStore } from './lib/store'
import { SignIn } from './pages/SignIn'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router hook={useAppLocation}>
        <Screens />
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
      <Route path="/projects"><button type="button" onClick={session.end}>{session.get()?.user?.name}</button></Route>
      <Route><Redirect to="/projects" replace /></Route>
    </Switch>
  )
}
