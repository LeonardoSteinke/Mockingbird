/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADSENSE_CLIENT: string;
  readonly VITE_ADSENSE_LOGIN_SLOT: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  adsbygoogle?: Array<Record<string, never>>;
}
