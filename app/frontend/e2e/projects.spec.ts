import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { enter, routesOf, shapeOf, toast } from './helpers'

const settings = ({ shop }: { shop: { id: number } }) => `/project/${shop.id}/settings`

test('cada projeto mostra o uso que a API informa, e a linha inteira abre', async ({ page }) => {
  await enter(page)
  const row = page.getByRole('link', { name: /Loja virtual/ })
  await expect(row).toContainText('7 rotas')
  await expect(row).toContainText('11 chamadas em 24 h')
  await expect(page.getByRole('link', { name: /Pagamentos/ })).toContainText('Nenhuma chamada')
  const box = (await row.boundingBox())!
  await page.mouse.click(box.x + box.width - 5, box.y + 5)
  await expect(page.locator('.rota')).toHaveCount(7)
})

test('erro ao carregar oferece tentar de novo', async ({ page }) => {
  await page.route('**/api/projects', route => route.abort())
  await enter(page)
  await expect(page.getByText('Não foi possível carregar os projetos')).toBeVisible()
  await page.unroute('**/api/projects')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
})

test('carregando só aparece depois de um instante', async ({ page }) => {
  await page.route('**/api/projects', async route => { await new Promise(resolve => setTimeout(resolve, 900)); await route.continue() })
  await enter(page)
  await expect(page.locator('.espera')).toBeVisible()
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
})

test('exportar e importar recria o projeto igual', async ({ page }) => {
  const data = await enter(page, settings)
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar projeto' }).click()])
  expect(file.suggestedFilename()).toBe('loja-virtual.mockingbird.json')
  const buffer = await readFile(await file.path())
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Importar' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'loja.json', mimeType: 'application/json', buffer })
  await page.getByRole('button', { name: 'Importar projeto' }).click()
  await expect(page.getByRole('heading', { name: '7 rotas criadas' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir projeto' })).toBeFocused()
  await page.getByRole('button', { name: 'Abrir projeto' }).click()
  await expect(page.locator('.rota')).toHaveCount(7)
  const id = Number(/project\/(\d+)/.exec(page.url())![1])
  expect(shapeOf(await data.call('GET', `/projects/${id}/routes`))).toEqual(shapeOf(await routesOf(data)))
})

test('importar avisa o que pulou, e o que não reconhece continua na caixa', async ({ page }) => {
  await enter(page, settings)
  await page.getByRole('button', { name: 'Importar arquivo' }).click()
  const box = page.getByLabel('Ou cole o conteúdo')
  await box.fill('isto não é nada')
  await page.getByRole('button', { name: 'Importar rotas' }).click()
  await expect(page.getByText('Não reconheci o formato.')).toBeVisible()
  await expect(box).toHaveValue('isto não é nada')
  await box.evaluate((element, text) => {
    const data = new DataTransfer()
    data.items.add(new File([text], 'loja.yaml'))
    element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
  }, 'openapi: 3.1.0\ninfo: {title: L}\npaths:\n  /produtos/{codigo}:\n    get: {responses: {"200": {description: ok}}}\n    trace: {responses: {"200": {description: ok}}}\n  /marcas:\n    get: {responses: {"200": {description: ok}}}\n')
  await expect(page.getByText('loja.yaml')).toBeVisible()
  await page.getByRole('button', { name: 'Importar rotas' }).click()
  await expect(page.getByRole('heading', { name: '1 rota criada' })).toBeVisible()
  await expect(page.locator('.puladas')).toContainText('Já existe uma rota GET com esse formato.')
  await expect(page.locator('.puladas')).toContainText('O método TRACE não é aceito.')
})

test('trocar endereço e apagar pedem o nome exato', async ({ page }) => {
  const data = await enter(page, settings)
  await page.getByRole('button', { name: 'Trocar endereço' }).click()
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Trocar endereço' })
  await page.getByLabel(/para confirmar/).fill('loja virtual')
  await expect(confirm).toBeDisabled()
  await page.getByLabel(/para confirmar/).fill('Loja virtual')
  await confirm.click()
  await expect(toast(page)).toContainText('Endereço trocado')
  await expect(page.locator('.caixa-end')).not.toContainText(data.shop.token)
  await page.getByRole('button', { name: 'Apagar projeto' }).click()
  await expect(page.getByRole('dialog')).toContainText('As 7 rotas')
  await page.getByLabel(/para confirmar/).fill('Loja virtual')
  await page.getByRole('dialog').getByRole('button', { name: 'Apagar projeto' }).click()
  await expect(page.locator('a.linha-projeto')).toHaveCount(2)
})
