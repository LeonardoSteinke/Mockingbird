import { expect, test } from '@playwright/test'
import { editor, enter, mock, routesOf, unsaved } from './helpers'

test('da lista à troca são dois toques', async ({ page }) => {
  const data = await enter(page, ({ shop }) => `/project/${shop.id}`)
  await page.locator('.rota').nth(0).getByRole('link').tap()
  await page.locator('.resposta').nth(2).locator('.troca').tap()
  await expect(page.locator('.resposta.viva .nm')).toContainText('Em manutenção')
  await expect.poll(async () => (await mock(data, 'GET', '/produtos')).status).toBe(503)
})

test('com o corpo em foco, Salvar está à vista e salva no primeiro toque', async ({ page }) => {
  const data = await enter(page, ({ shop, routes }) => `/project/${shop.id}/route/${routes[0]!.id}`)
  await editor(page).tap()
  await page.keyboard.type('x')
  // O teclado do aparelho encolhe a tela
  await page.setViewportSize({ width: 390, height: 420 })
  const save = page.getByRole('button', { name: 'Salvar corpo' })
  await expect(save).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.trilho')).toBeHidden()
  await save.tap()
  await expect(unsaved(page)).toHaveCount(0)
  expect((await routesOf(data))[0]!.responses[0]!.body).toContain('x')
})

test('chamadas: ver, ler e voltar', async ({ page }) => {
  const data = await enter(page, ({ shop }) => `/project/${shop.id}`)
  await expect(page.locator('.rota')).toHaveCount(7)
  await page.waitForTimeout(500)
  await mock(data, 'GET', '/produtos')
  const tab = page.getByRole('tab', { name: /Chamadas/ })
  await expect(tab).toContainText('1 nova')
  await tab.tap()
  await page.locator('.chamada > button').first().tap()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'Abrir rota' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /produtos')
  await page.getByRole('link', { name: 'Voltar para rotas' }).tap()
  await expect(page.locator('.rota')).toHaveCount(7)
})
