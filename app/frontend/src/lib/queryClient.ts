import { QueryClient } from '@tanstack/react-query'
import { session } from './session'

export const queryClient = new QueryClient({
  defaultOptions: {
    // Voltar para a janela confere o que mudou em outra. Repetir sozinho só atrasaria o aviso de erro.
    queries: { retry: false, staleTime: 5000, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
})

/** Os dados de uma conta não podem aparecer para a próxima. */
let known = session.get()
session.subscribe(() => {
  const before = known
  known = session.get()
  // Reler a conta com o mesmo token não é trocar de conta
  if (!known || known.token === before?.token || (known.user && known.user.id === before?.user?.id)) return
  queryClient.clear()
})
