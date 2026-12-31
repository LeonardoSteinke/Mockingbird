import { expect, test } from '@playwright/test'
import { enter } from './helpers'
import { SCREENS } from './screens'

test('fotos', async ({ page }, { project }) => {
  const photo = async (name: string) => {
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(250)
    await page.screenshot({ path: `photos/${name}-${project.name}.png` })
  }
  await page.goto('/')
  await expect(page.locator('#login')).toBeVisible()
  await photo('entrar')
  await page.goto('/register')
  await expect(page.locator('#name')).toBeVisible()
  await photo('criar-conta')

  const data = await enter(page)
  for (const [name, path, open] of SCREENS) {
    await page.goto(path(data))
    await expect(page.locator('h1').first()).toBeVisible()
    await open?.(page)
    if (name === 'testar') {
      await page.locator('#param-id').fill('42')
      await page.keyboard.press('Enter')
      await expect(page.locator('.veredito')).toBeVisible()
    }
    await photo(name)
  }
  await page.route('**/api/projects', route => route.abort())
  await page.goto('/projects')
  await expect(page.locator('main [role=alert]')).toBeVisible()
  await photo('erro')
  await page.unroute('**/api/projects')
  await page.route('**/api/projects', () => {})
  await page.goto('/projects')
  await expect(page.locator('.espera')).toBeVisible()
  await photo('carregando')
})
