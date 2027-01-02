import { isErrorCode } from './api'
import type { ErrorCode, ProviderName } from './contract'

/** O que o servidor contou no endereço ao voltar do serviço de login. Some dele depois de lido. */
function take(name: string): string | null {
  const url = new URL(location.href)
  const value = url.searchParams.get(name)
  if (value === null) return null
  url.searchParams.delete(name)
  history.replaceState(history.state, '', url)
  return value
}

export function returnedError(): ErrorCode | null {
  const code = take('error')
  return code === null ? null : isErrorCode(code) ? code : 'INTERNAL'
}

export const returnedLink = (): ProviderName | null => (take('linked') === 'github' ? 'github' : null)
