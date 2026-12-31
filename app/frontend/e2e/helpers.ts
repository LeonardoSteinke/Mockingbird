import { expect, type Page } from '@playwright/test'
import { seed, type Seed } from './seed'

export const API = 'http://127.0.0.1:3100'

/** Uma conta nova com os dados de exemplo, já dentro do site. */
export async function enter(page: Page, path: (seed: Seed) => string = () => '/projects'): Promise<Seed> {
  const data = await seed(API)
  await page.addInitScript(token => {
    if (!sessionStorage.getItem('e2e')) localStorage.setItem('token', token)
    sessionStorage.setItem('e2e', '1')
  }, data.token)
  await page.goto(path(data))
  return data
}

/** Pelo índice da rota nos dados de exemplo: 0 GET /produtos, 1 GET /produtos/:id, 2 POST /pedidos, 3 GET /pedidos/:id. */
export async function openRoute(page: Page, index: number): Promise<Seed> {
  const data = await enter(page, ({ shop, routes }) => `/project/${shop.id}/route/${routes[index]!.id}`)
  await expect(page.locator('.resposta').first()).toBeVisible()
  await expect(page.locator('.cm-content')).toBeVisible()
  return data
}

export const mock = (data: Seed, method: string, path: string, init: RequestInit = {}) =>
  fetch(`${API}/mock/${data.shop.token}${path}`, { method, redirect: 'manual', ...init })
export const routesOf = (data: Seed) => data.call<Seed['routes']>('GET', `/projects/${data.shop.id}/routes`)
/** O que importa em cada rota, sem os ids: para comparar antes e depois. */
export const shapeOf = (routes: Seed['routes']) => routes.map(({ method, path, name, delay, authType, authValue, headers, responses, activeResponseId }) => ({
  method, path, name, delay, authType, authValue, headers,
  responses: responses.map(({ id, name, statusCode, body }) => ({ name, statusCode, body, active: id === activeResponseId })),
}))

export const toast = (page: Page) => page.locator('.aviso')
export const editor = (page: Page) => page.locator('.cm-content')
export const editorText = (page: Page) => editor(page).evaluate(element => (element as HTMLElement).innerText)
export const unsaved = (page: Page) => page.locator('.resposta .pendente')
export const focused = (page: Page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent)

/** Escreve no fim do corpo. */
export async function type(page: Page, text: string) {
  await editor(page).click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(text)
}
