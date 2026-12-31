import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const API = 3100
const SITE = 5190
const OUT = 'node_modules/.e2e'
const url = `http://localhost:${SITE}`

/**
 * Sobe o back de verdade, com um banco temporário, e o site já montado.
 * CHROMIUM_PATH usa um Chromium que já esteja na máquina.
 */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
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
    { name: 'computador', testIgnore: /phone|photos/, use: { viewport: { width: 1360, height: 820 } } },
    { name: 'celular', testMatch: /phone|everywhere/, use: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true } },
  ],
  webServer: [
    {
      command: 'npm run dev', cwd: '../backend', url: `http://127.0.0.1:${API}/config`, reuseExistingServer: true, timeout: 120_000,
      env: {
        PORT: String(API), HOST: '127.0.0.1', ALLOW_REGISTRATION: 'true', ALLOWED_ORIGINS: url, JWT_SECRET: 'so-para-testes',
        DATABASE_URL: `file:${join(tmpdir(), `mockingbird-e2e-${process.pid}.db`)}`,
      },
    },
    {
      // Em pasta própria: um build no meio dos testes não troca o site por baixo deles
      command: `npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${SITE} --strictPort --host 127.0.0.1`, url, reuseExistingServer: true, timeout: 180_000,
      env: { VITE_API_URL: '/api', API_PROXY: `http://127.0.0.1:${API}` },
    },
  ],
})
