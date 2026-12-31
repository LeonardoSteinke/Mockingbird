import { defineConfig } from '@playwright/test'
import base from '../playwright.config'

const SIZES = { mesa: { width: 1360, height: 820 }, tablet: { width: 820, height: 1100 }, celular: { width: 390, height: 800 } }

/** `npm run photos`: todas as telas, com os dados de exemplo, em app/frontend/photos. */
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'photos.ts',
  globalTeardown: './teardown.ts',
  outputDir: '../test-results',
  timeout: 180_000,
  projects: Object.entries(SIZES).flatMap(([size, viewport]) => (['light', 'dark'] as const).map(colorScheme => ({
    name: `${size}-${colorScheme === 'light' ? 'claro' : 'escuro'}`,
    use: { viewport, colorScheme, contextOptions: { reducedMotion: 'reduce' as const }, ...(size === 'celular' && { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }) },
  }))),
  webServer: (base.webServer as { cwd?: string }[]).slice(0, 2).map(server => ({ ...server, cwd: server.cwd ? '../../backend' : '..' })) as typeof base.webServer,
})
