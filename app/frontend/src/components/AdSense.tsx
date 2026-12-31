import { useEffect } from 'react'
import { useTexts } from '../i18n'
import { session } from '../lib/session'
import { local } from '../lib/storage'

const client = import.meta.env.VITE_ADSENSE_CLIENT
const slot = import.meta.env.VITE_ADSENSE_LOGIN_SLOT

/** Só na tela de entrada e só se configurado. Sem o bloco, carrega apenas o script de verificação. */
export default function AdSense() {
  const t = useTexts()
  useEffect(() => {
    if (!client) return
    if (!document.querySelector('script[data-mockingbird-adsense]')) {
      const script = document.createElement('script')
      script.async = true
      script.crossOrigin = 'anonymous'
      script.dataset.mockingbirdAdsense = 'true'
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`
      document.head.appendChild(script)
    }
    if (slot) (window.adsbygoogle ??= []).push({})
    // O script de fora não pode seguir na página de quem entrou: só recarregar o tira de lá.
    // Com o armazenamento bloqueado, recarregar perderia a sessão, e ninguém conseguiria entrar.
    return () => { if (session.get() && local.get('token')) location.reload() }
  }, [])
  if (!client || !slot) return null
  return (
    <aside aria-label={t.sign.ad} className="mt-6 w-full max-w-[360px] self-center">
      <p className="suave text-13">{t.sign.ad}</p>
      <ins className="adsbygoogle block min-h-[90px] w-full overflow-hidden" data-ad-client={client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  )
}
