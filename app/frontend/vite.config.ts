import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Com VITE_API_URL=/api, o servidor de desenvolvimento faz o papel do proxy:
// tira o /api e encaminha ao back, como o nginx em produção.
const proxy = {
  '/api': {
    target: process.env.API_PROXY ?? 'http://localhost:3000',
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

/**
 * Só o nosso código roda na página, onde fica a sessão. Com AdSense não dá:
 * os anúncios trazem scripts de endereços que mudam.
 */
const contentPolicy = (env: Record<string, string>): Plugin => ({
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      if (env.VITE_ADSENSE_CLIENT) return html
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
        .map(([, code]) => `'sha256-${createHash('sha256').update(code!).digest('base64')}'`)
      const api = URL.canParse(env.VITE_API_URL ?? '') ? ` ${new URL(env.VITE_API_URL!).origin}` : ''
      const policy = [
        "default-src 'self'", `script-src 'self' ${hashes.join(' ')}`, "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:", `connect-src 'self'${api || (env.VITE_API_URL ? '' : ' http://localhost:3000')}`,
        "object-src 'none'", "base-uri 'self'", "form-action 'self'",
      ].join('; ')
      return html.replace('<meta charset="UTF-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
    },
  },
})

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), contentPolicy(loadEnv(mode, process.cwd(), 'VITE_'))],
  // Na raiz do repositório há outro react, trazido pelo prisma: com dois na página, nada desenha
  resolve: { dedupe: ['react', 'react-dom'] },
  // As fontes ficam em arquivo próprio: embutidas no CSS, atrasariam o desenho
  build: { assetsInlineLimit: 0 },
  server: { host: true, proxy },
  preview: { proxy },
}))
