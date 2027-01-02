import { expect, type Page } from '@playwright/test'
import type { Seed } from './seed'

const showCalls = async (page: Page) => {
  await expect(page.locator('.rota').first()).toBeVisible()
  if (await page.locator('#rail-calls').isVisible()) await page.locator('#rail-calls').click()
  await expect(page.locator('.chamada').first()).toBeVisible()
}
const inRoute = (n: number) => ({ shop, routes }: Seed) => `/project/${shop.id}/route/${routes[n]!.id}`

/** Todas as telas e os diálogos, cada um com o jeito de chegar lá. */
export const SCREENS: [name: string, path: (seed: Seed) => string, open?: (page: Page) => Promise<unknown>][] = [
  ['projetos', () => '/projects', page => expect(page.locator('a.linha-projeto').first()).toBeVisible()],
  ['novo-projeto', () => '/projects', page => page.locator('.topo .b.cheio').click()],
  ['importar', () => '/projects', page => page.locator('.topo .b.borda').click()],
  ['busca', inRoute(0), async page => { await expect(page.locator('.cm-content')).toBeVisible(); await page.keyboard.press('Control+k') }],
  ['ajuda', () => '/projects', async page => { await page.keyboard.press('?'); await expect(page.locator('dialog .atalhos')).toBeVisible() }],
  ['menu', () => '/projects', page => page.locator('.barra [aria-haspopup=menu]').click()],
  ['projeto', ({ shop }) => `/project/${shop.id}`, page => expect(page.locator('.rota').first()).toBeVisible()],
  ['corpo', inRoute(2), page => expect(page.locator('.cm-content')).toBeVisible()],
  ['testar', inRoute(1), page => page.locator('#tab-test').click()],
  ['ajustes', inRoute(2), page => page.locator('#tab-settings').click()],
  ['chamadas', ({ shop }) => `/project/${shop.id}`, showCalls],
  ['detalhe', ({ shop }) => `/project/${shop.id}`, async page => { await showCalls(page); await page.locator('.chamada > button').first().click() }],
  ['criar-da-chamada', ({ shop }) => `/project/${shop.id}`, async page => { await showCalls(page); await page.locator('.sem-rota .b').first().click() }],
  ['sem-rotas', () => '/projects', async page => { await page.getByRole('link', { name: /Pagamentos/ }).click(); await expect(page.locator('.vazio .endereco')).toBeVisible() }],
  ['configuracoes', ({ shop }) => `/project/${shop.id}/settings`, page => expect(page.locator('#settings-name')).toBeVisible()],
  ['apagar-projeto', ({ shop }) => `/project/${shop.id}/settings`, page => page.locator('.secao').last().getByRole('button').click()],
  ['conta', () => '/account', page => expect(page.locator('#account-name')).toBeVisible()],
  ['excluir-conta', () => '/account', page => page.locator('.secao').last().getByRole('button').click()],
  ['privacidade', () => '/privacy'],
  ['nao-existe', () => '/nada'],
]
