import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { codeOf } from '../lib/errors'
import { returnedError } from '../lib/signInReturn'
import { session } from '../lib/session'
import { SignIn } from './SignIn'

/** A volta do GitHub: troca o cookie que o servidor deixou pela sessão. */
export function FinishSignIn() {
  const t = useTexts()
  const [refused] = useState(returnedError)
  const entry = useQuery({
    queryKey: ['finish-sign-in'], enabled: !refused, staleTime: Infinity,
    queryFn: async () => {
      session.start(await api.finishSignIn())
      return true
    },
  })
  const code = refused ?? (entry.error && codeOf(entry.error))
  if (code) return <SignIn problem={t.errors[code]} />
  return <main className="folha"><p className="p-6" role="status">{t.sign.finishing}</p></main>
}
