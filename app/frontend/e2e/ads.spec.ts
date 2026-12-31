import { expect, test } from '@playwright/test'
import { API } from './helpers'
import { seed } from './seed'

test('com anúncio configurado, o script dele não continua na página depois de entrar', async ({ page }) => {
  await page.route('**/pagead2.googlesyndication.com/**', route => route.fulfill({ contentType: 'text/javascript', body: 'window.ad = true' }))
  const data = await seed(API)
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => 'ad' in window)).toBe(true)
  await page.locator('#login').fill(data.login)
  await page.locator('#password').fill(data.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
  await expect.poll(() => page.evaluate(() => 'ad' in window || !!document.querySelector('script[src*=googlesyndication]')).catch(() => true)).toBe(false)
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
})

test('com o armazenamento do navegador bloqueado, ainda dá para entrar', async ({ page }) => {
  await page.route('**/pagead2.googlesyndication.com/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.addInitScript(() => {
    for (const kind of ['localStorage', 'sessionStorage']) Object.defineProperty(window, kind, { get() { throw new DOMException('bloqueado', 'SecurityError') } })
  })
  const data = await seed(API)
  await page.goto('/')
  await page.locator('#login').fill(data.login)
  await page.locator('#password').fill(data.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
})
