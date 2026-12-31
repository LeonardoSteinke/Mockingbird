import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const API = 3100
const SITE = 5190
const ADS = 5191
const url = `http://localhost:${SITE}`
const adsUrl = `http://localhost:${ADS}`
// O teste apaga este arquivo ao terminar; os outros processos do Playwright leem o mesmo nome
const db = process.env.E2E_DB ??= join(tmpdir(), `mockingbird-e2e-${process.pid}.db`)

/** O site montado, em pasta própria: um build no meio dos testes não troca o site por baixo deles. */
const site = (port: number, out: string, env: Record<string, string> = {}) => ({
  command: `npx vite build --outDir ${out} --emptyOutDir && npx vite preview --outDir ${out} --port ${port} --strictPort --bypass-lock --host 127.0.0.1`,
  url: `http://localhost:${port}`, reuseExistingServer: true, timeout: 180_000,
  env: { VITE_API_URL: '/api', API_PROXY: `http://127.0.0.1:${API}`, ...env },
})

/**
 * Sobe o back de verdade, com um banco temporário, e o site já montado.
 * CHROMIUM_PATH usa um Chromium que já esteja na máquina.
 */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  globalTeardown: './e2e/teardown.ts',
  // Um banco e uma máquina só: um teste por vez
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5000 },
  reporter: 'list',
  use: {
    baseURL: url,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    permissions: ['clipboard-read', 'clipboard-write'],
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] },
  },
  projects: [
    { name: 'computador', testIgnore: /phone|photos|ads/, use: { viewport: { width: 1360, height: 820 } } },
    { name: 'celular', testMatch: /phone|everywhere/, use: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true } },
    { name: 'anuncio', testMatch: /ads/, use: { baseURL: adsUrl } },
  ],
  webServer: [
    {
      command: 'npm run dev', cwd: '../backend', url: `http://127.0.0.1:${API}/config`, reuseExistingServer: true, timeout: 120_000,
      env: {
        PORT: String(API), HOST: '127.0.0.1', ALLOW_REGISTRATION: 'true', ALLOWED_ORIGINS: `${url},${adsUrl}`, JWT_SECRET: 'so-para-testes',
        DATABASE_URL: `file:${db}`,
      },
    },
    site(SITE, 'node_modules/.e2e'),
    site(ADS, 'node_modules/.e2e-ads', { VITE_ADSENSE_CLIENT: 'ca-pub-0' }),
  ],
})
