import { expect, test, type Page } from '@playwright/test'
import { editor, enter, mock, openRoute, routesOf, toast, unsaved } from './helpers'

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

test('ao apagar rota de caminho longo, Desfazer continua na tela', async ({ page }) => {
  const long = '/organizacoes/:organizacao/departamentos/:departamento/funcionarios/:funcionario'
  await page.setViewportSize({ width: 320, height: 700 })
  const data = await enter(page, ({ shop }) => `/project/${shop.id}`)
  const { id } = await data.call<{ id: number }>('POST', `/projects/${data.shop.id}/routes`, { method: 'GET', path: long })
  await page.goto(`/project/${data.shop.id}/route/${id}`)
  await page.getByRole('button', { name: 'Mais ações' }).tap()
  await page.getByRole('menuitem', { name: /Apagar/ }).tap()
  const undo = toast(page).getByRole('button', { name: 'Desfazer' })
  await expect(undo).toBeInViewport({ ratio: 1 })
  await expect(toast(page).getByRole('button', { name: 'Fechar aviso' })).toBeInViewport({ ratio: 1 })
  await undo.tap()
  await expect.poll(async () => (await routesOf(data)).some(({ path }) => path === long)).toBe(true)
})

const LINES = Array.from({ length: 30 }, (_, i) => `linha ${i}`).join('\n')

/** Onde está o cursor e o que há de livre: do alto da tela ao rodapé do corpo. */
const caret = (page: Page) => page.evaluate(() => {
  const cursor = document.querySelector('.cm-cursor-primary')!.getBoundingClientRect()
  const footer = document.querySelector('.rodape-corpo')!.getBoundingClientRect()
  return { top: cursor.top, bottom: cursor.bottom, footer: footer.top, footerEnd: footer.bottom, height: footer.height }
})

for (const height of [400, 430, 460]) {
  test(`com o teclado aberto em ${height} px, o cursor fica acima do rodapé`, async ({ page }) => {
    await openRoute(page, 2)
    await editor(page).tap()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(LINES)
    await page.setViewportSize({ width: 390, height })
    const free = async () => { const { top, bottom, footer } = await caret(page); return top >= 0 && bottom <= footer }
    await expect.poll(free).toBe(true)
    await page.keyboard.type('\nmais uma\ne outra')
    await expect.poll(free).toBe(true)
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp')
    for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown')
    await expect.poll(free).toBe(true)
    expect((await caret(page)).height).toBeLessThanOrEqual(64)
  })
}

test('no iPhone, onde o teclado só cobre a página, cursor e rodapé ficam acima dele', async ({ page }) => {
  await page.addInitScript(() => {
    const view = Object.assign(new EventTarget(), { width: 390, height: 800, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: view })
  })
  await openRoute(page, 2)
  await editor(page).tap()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(LINES)
  await page.evaluate(() => { Object.assign(visualViewport!, { height: 430 }); visualViewport!.dispatchEvent(new Event('resize')) })
  await page.keyboard.type('\nmais uma')
  await expect.poll(async () => { const { top, bottom, footer, footerEnd } = await caret(page); return top >= 0 && bottom <= footer && footerEnd <= 430 }).toBe(true)
})

test('dois avisos cabem sem cobrir o rodapé do corpo nem as abas', async ({ page }) => {
  await openRoute(page, 2)
  await page.getByRole('button', { name: 'Apagar resposta' }).tap()
  await expect(page.locator('.resposta')).toHaveCount(3)
  await page.getByRole('button', { name: 'Apagar resposta' }).tap()
  await expect(page.locator('.resposta')).toHaveCount(2)
  await expect(toast(page)).toHaveCount(2)
  const clear = () => page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.aviso')].map(element => element.getBoundingClientRect())
    const others = [...document.querySelectorAll('.rodape-corpo, .trilho')].filter(element => element.checkVisibility()).map(element => element.getBoundingClientRect())
    return boxes.length === 2 && boxes.every(a => a.top >= 0 && others.every(b => a.bottom <= b.top || a.top >= b.bottom))
  })
  await expect.poll(clear).toBe(true)
  await editor(page).focus()
  await page.keyboard.type('x')
  await expect(unsaved(page)).toHaveCount(1)
  await expect.poll(clear).toBe(true)
})
