import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Com VITE_API_URL=/api, o servidor de desenvolvimento faz o papel do proxy:
// tira o /api e encaminha ao back, como o nginx em produção.
const proxy = {
  '/api': {
    target: process.env.API_PROXY ?? 'http://localhost:3000',
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // As fontes ficam em arquivo próprio: embutidas no CSS, atrasariam o desenho
  build: { assetsInlineLimit: 0 },
  server: { host: true, proxy },
  preview: { proxy },
})
