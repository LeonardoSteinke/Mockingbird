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
let account = session.get()?.user?.id
session.subscribe(() => {
  const next = session.get()
  if (next?.user?.id === account) return
  if (next || !account) queryClient.clear()
  account = next?.user?.id
})
