/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_ADSENSE_CLIENT?: string
  readonly VITE_ADSENSE_LOGIN_SLOT?: string
}

interface Window {
  adsbygoogle?: unknown[]
}
