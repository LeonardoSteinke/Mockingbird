import { expect, test, type Page } from '@playwright/test'
import { openRoute, routesOf, shapeOf, toast, type } from './helpers'

async function deleteRoute(page: Page) {
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.getByRole('menuitem', { name: 'Apagar rota' }).click()
}
/** Um aviso comum, sem ação. */
const copyAddress = (page: Page) => page.getByRole('button', { name: 'Copiar endereço', exact: true }).first().click()
const undo = async (page: Page) => {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Control+z')
}

test('aviso comum não descarta o Desfazer, e Ctrl Z volta um a um', async ({ page }) => {
  const data = await openRoute(page, 2)
  const before = shapeOf(await routesOf(data))
  await deleteRoute(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /pedidos/:id')
  await page.getByRole('button', { name: 'Apagar resposta' }).click()
  await expect(page.locator('.resposta')).toHaveCount(2)
  const between = shapeOf(await routesOf(data))
  await copyAddress(page)
  await expect(toast(page).filter({ hasText: 'Endereço copiado' })).toBeVisible()
  await expect(toast(page)).toHaveCount(2)
  await undo(page)
  await expect(page.locator('.resposta')).toHaveCount(3)
  expect(shapeOf(await routesOf(data))).not.toEqual(between)
  await undo(page)
  await expect(page.locator('.rota')).toHaveCount(7)
  await expect.poll(async () => shapeOf(await routesOf(data))).toEqual(before)
})

test('resposta e depois a própria rota: dois Ctrl Z seguidos devolvem tudo', async ({ page }) => {
  const data = await openRoute(page, 2)
  const before = shapeOf(await routesOf(data))
  await page.getByRole('button', { name: 'Apagar resposta' }).click()
  await expect(page.locator('.resposta')).toHaveCount(3)
  await deleteRoute(page)
  await expect(page.locator('.rota')).toHaveCount(6)
  await undo(page)
  await undo(page)
  await expect.poll(async () => shapeOf(await routesOf(data)), { timeout: 10_000 }).toEqual(before)
})

test('desfazer primeiro o mais antigo também devolve cada rota ao seu lugar', async ({ page }) => {
  const data = await openRoute(page, 1)
  const before = shapeOf(await routesOf(data))
  await deleteRoute(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('POST /pedidos')
  await deleteRoute(page)
  await expect(page.locator('.rota')).toHaveCount(5)
  await toast(page).filter({ hasText: '/produtos/:id' }).getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('.rota')).toHaveCount(6)
  await toast(page).filter({ hasText: '/pedidos' }).getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('.rota')).toHaveCount(7)
  await expect.poll(async () => shapeOf(await routesOf(data))).toEqual(before)
})

test('o texto apagado em outra janela espera até a pessoa decidir', async ({ page }) => {
  const data = await openRoute(page, 0)
  await type(page, ' perdido')
  await page.waitForTimeout(600)
  const [first] = (await routesOf(data))[0]!.responses
  await data.call('DELETE', `/responses/${first!.id}`)
  page.on('dialog', dialog => void dialog.accept())
  await page.reload()
  const gone = toast(page).filter({ hasText: 'apagada em outra janela' })
  await expect(gone).toBeVisible()
  await copyAddress(page)
  await page.getByRole('button', { name: 'Apagar resposta' }).click()
  await expect(toast(page).filter({ hasText: 'Resposta apagada' })).toBeVisible()
  await page.waitForTimeout(11_000)
  await expect(toast(page)).toHaveCount(1)
  await gone.getByRole('button', { name: 'Criar de novo' }).click()
  await expect.poll(async () => JSON.stringify(await routesOf(data))).toContain('perdido')
})
