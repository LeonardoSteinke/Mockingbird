import { expect, test } from '@playwright/test'
import { editor, editorText, focused, mock, openRoute, routesOf, shapeOf, toast, type, unsaved } from './helpers'

const row = (n: number) => `.resposta:nth-child(${n})`
const slow = (ms: number) => async (route: import('@playwright/test').Route) => {
  await new Promise(resolve => setTimeout(resolve, ms))
  await route.continue()
}

test('um clique troca, e a próxima chamada já recebe a nova', async ({ page }) => {
  const data = await openRoute(page, 0)
  await page.locator(`${row(3)} .troca`).click()
  await expect(page.locator('.rota.atual .st')).toHaveText('503')
  await expect(page.locator('.so-leitor[aria-live]')).toContainText('Respondendo 503, Em manutenção')
  await expect.poll(async () => (await mock(data, 'GET', '/produtos')).status).toBe(503)
})

test('em trocas seguidas vale a última, mesmo com a rede lenta', async ({ page }) => {
  const data = await openRoute(page, 2)
  await page.route('**/active', slow(300))
  for (const n of [1, 3, 4, 1, 3]) await page.locator(`${row(n)} .troca`).click()
  await expect(page.locator('.resposta.viva .nm')).toHaveText('Estoque acabou')
  await page.waitForTimeout(1200)
  await expect(page.locator('.resposta.viva .nm')).toHaveText('Estoque acabou')
  const route = (await routesOf(data))[2]!
  expect(route.responses.find(({ id }) => id === route.activeResponseId)!.statusCode).toBe(409)
})

test('se a troca falha, a tela volta e avisa', async ({ page }) => {
  await openRoute(page, 2)
  await page.route('**/active', route => route.abort())
  await page.locator(`${row(1)} .troca`).click()
  await expect(toast(page)).toContainText('422')
  await expect(page.locator('.resposta.viva .nm')).toHaveText('Cartão recusado')
})

test('editar abre o corpo sem trocar a resposta', async ({ page }) => {
  await openRoute(page, 2)
  await page.locator(`${row(3)} .editar`).click()
  await expect(editor(page)).toContainText('Item sem estoque')
  await expect(page.locator('.resposta.viva .nm')).toHaveText('Cartão recusado')
})

test('salvar pelo botão e por Ctrl S', async ({ page }) => {
  const data = await openRoute(page, 0)
  await type(page, ' ')
  await expect(page.locator('#body-state')).toContainText('Não salvo.')
  await page.getByRole('button', { name: 'Salvar corpo' }).click()
  await expect(unsaved(page)).toHaveCount(0)
  await type(page, '\n')
  await page.keyboard.press('Control+s')
  await expect(unsaved(page)).toHaveCount(0)
  expect((await routesOf(data))[0]!.responses[0]!.body).toMatch(/\} \n$/)
})

test('o texto pendente sobrevive a trocar de resposta, falhar ao salvar e recarregar', async ({ page }) => {
  await openRoute(page, 2)
  await type(page, '// oi')
  await page.locator(`${row(1)} .troca`).click()
  expect(await editorText(page)).toContain('// oi')
  await page.route('**/responses/*', route => route.abort())
  await page.keyboard.press('Control+s')
  await expect(toast(page)).toContainText('Seu texto continua aqui')
  await page.unroute('**/responses/*')
  // Projeto cheio: mesmo cuidado, com a frase certa
  await page.route('**/responses/*', route => route.fulfill({ status: 413, json: { error: 'Project is full', code: 'TOO_LARGE' } }))
  await page.keyboard.press('Control+s')
  await expect(toast(page)).toContainText('50 MB de respostas por projeto')
  await page.unroute('**/responses/*')
  page.once('dialog', dialog => void dialog.accept())
  await page.reload()
  await expect(unsaved(page)).toHaveCount(1)
  await page.locator(`${row(2)} .editar`).click()
  await expect(editor(page)).toContainText('// oi')
})

test('o que se digita enquanto salva não some', async ({ page }) => {
  const data = await openRoute(page, 0)
  await page.route('**/responses/*', slow(500))
  await type(page, ' 1')
  await page.keyboard.press('Control+s')
  await page.keyboard.type('2')
  await expect.poll(async () => (await routesOf(data))[0]!.responses[0]!.body.endsWith(' 1')).toBe(true)
  await page.waitForTimeout(200)
  expect(await editorText(page)).toContain(' 12')
  await expect(unsaved(page)).toHaveCount(1)
})

test('sair com pendência pergunta por qualquer caminho, e as três saídas funcionam', async ({ page }) => {
  const data = await openRoute(page, 0)
  const dialog = page.getByRole('dialog', { name: 'Salvar antes de sair?' })
  const title = page.getByRole('heading', { level: 1 })
  const stay = async () => {
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Continuar editando' }).click()
    await expect(title).toHaveText('GET /produtos/:id')
  }
  await page.locator('.rota').nth(1).getByRole('link').click()
  await expect(title).toHaveText('GET /produtos/:id')
  await type(page, 'x')
  await page.locator('.rota').nth(2).getByRole('link').click()
  await stay()
  await page.getByRole('link', { name: 'Mockingbird, ver projetos' }).click()
  await stay()
  await page.goBack()
  await stay()
  await page.locator('.sub-topo h2').click()
  await page.keyboard.press('j')
  await stay()
  await page.keyboard.press('Control+k')
  await page.keyboard.type('conta')
  await page.keyboard.press('Enter')
  await stay()

  await page.locator('.rota').nth(2).getByRole('link').click()
  await dialog.getByRole('button', { name: 'Salvar e sair' }).click()
  await expect(title).toHaveText('POST /pedidos')
  expect((await routesOf(data))[1]!.responses[0]!.body).toMatch(/x$/)
  await type(page, 'y')
  await page.goBack()
  await dialog.getByRole('button', { name: 'Descartar' }).click()
  await expect(title).toHaveText('GET /produtos/:id')
  expect((await routesOf(data))[2]!.responses[1]!.body).not.toMatch(/y$/)
})

test('JSON inválido mostra a linha, leva até ela e ainda dá para salvar', async ({ page }) => {
  const data = await openRoute(page, 2)
  await type(page, '\n,')
  await expect(page.getByText('JSON inválido na linha 6.')).toBeVisible()
  await expect(page.locator('.linha-erro')).toHaveText('6')
  await page.keyboard.press('Control+Home')
  await page.getByRole('button', { name: 'Ir até o erro' }).click()
  await expect(editor(page)).toBeFocused()
  await page.keyboard.type('!')
  expect(await editorText(page)).toContain('!,')
  await page.keyboard.press('Control+s')
  await expect(unsaved(page)).toHaveCount(0)
  expect(await (await mock(data, 'POST', '/pedidos', { headers: { Authorization: 'Bearer chave-de-teste' } })).text()).toMatch(/!,$/)
})

test('formatar não muda número nem chave repetida', async ({ page }) => {
  const data = await openRoute(page, 0)
  await editor(page).click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('{"a":1.0,"a":12345678901234567890,"b":[]}')
  await page.getByRole('button', { name: 'Formatar' }).click()
  await page.keyboard.press('Control+s')
  await expect(unsaved(page)).toHaveCount(0)
  const { body } = (await routesOf(data))[0]!.responses[0]!
  expect(body.split('\n').length).toBeGreaterThan(3)
  expect(body.replace(/\s/g, '')).toBe('{"a":1.0,"a":12345678901234567890,"b":[]}')
})

test('Tab entra e sai do editor', async ({ page }) => {
  await openRoute(page, 0)
  await page.getByRole('button', { name: 'Apagar resposta' }).focus()
  await page.keyboard.press('Tab')
  await expect(editor(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Formatar' })).toBeFocused()
})

test('conflito de caminho e cabeçalho recusado ficam no campo, com o texto digitado', async ({ page }) => {
  await openRoute(page, 0)
  await page.getByRole('tab', { name: 'Ajustes' }).click()
  const path = page.locator('#route-panel').getByLabel('Caminho')
  await path.fill('/produtos/:outro')
  await path.press('Enter')
  await expect(page.getByText('Já existe GET /produtos/:outro.')).toBeVisible()
  await expect(path).toHaveValue('/produtos/:outro')
  await path.fill('/produtos')
  await path.press('Enter')
  await page.getByRole('button', { name: 'Cabeçalho', exact: true }).click()
  await page.getByLabel('Nome do cabeçalho 1').fill('Transfer-Encoding')
  await page.getByLabel('Valor do cabeçalho 1').fill('chunked')
  await page.getByLabel('Valor do cabeçalho 1').press('Enter')
  await expect(page.getByText('Este cabeçalho não é aceito.')).toBeVisible()
  await expect(page.getByLabel('Nome do cabeçalho 1')).toHaveValue('Transfer-Encoding')
})

test('desfazer devolve a rota inteira, no mesmo lugar', async ({ page }) => {
  const data = await openRoute(page, 2)
  const before = shapeOf(await routesOf(data))
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.getByRole('menuitem', { name: 'Apagar rota' }).click()
  await expect(page.locator('.rota')).toHaveCount(6)
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('.rota')).toHaveCount(7)
  await expect.poll(async () => shapeOf(await routesOf(data))).toEqual(before)
})

test('desfazer devolve a resposta, a posição e o que estava respondendo', async ({ page }) => {
  const data = await openRoute(page, 2)
  const before = shapeOf(await routesOf(data))
  await page.getByRole('button', { name: 'Apagar resposta' }).click()
  await expect(page.locator('.resposta')).toHaveCount(3)
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('.resposta.viva .nm')).toHaveText('Cartão recusado')
  await expect.poll(async () => shapeOf(await routesOf(data))).toEqual(before)
})

test('a última resposta não pode ser apagada, e a tela diz por quê', async ({ page }) => {
  await openRoute(page, 5)
  const button = page.getByRole('button', { name: 'Apagar resposta' })
  await expect(button).toBeDisabled()
  await expect(page.getByText('A rota precisa de ao menos uma resposta.')).toBeVisible()
  await expect(button).toHaveAccessibleDescription('A rota precisa de ao menos uma resposta.')
})

test('reordenar por teclado, menu e mouse continua depois de recarregar', async ({ page }) => {
  await openRoute(page, 0)
  const paths = page.locator('.rota .cam')
  await page.locator('.rota').first().getByRole('link').focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect(paths.first()).toHaveText('/produtos/:id')
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.getByRole('menuitem', { name: /Mover para baixo/ }).click()
  await expect(paths.nth(2)).toHaveText('/produtos')
  await page.locator('.rota').nth(6).dragTo(page.locator('.rota').first())
  await expect(paths.first()).toHaveText('/clientes/:id')
  await page.waitForTimeout(500)
  await page.reload()
  await expect(paths.first()).toHaveText('/clientes/:id')
  await expect(paths.nth(3)).toHaveText('/produtos')
})

test('caminho longo aparece inteiro, quebrado na barra', async ({ page }) => {
  await openRoute(page, 4)
  const path = page.locator('.rota').nth(4).locator('.cam')
  await expect(path).toHaveText('/clientes/:id/enderecos/:endereco/principal')
  expect(await path.evaluate(element => element.scrollWidth <= element.clientWidth && element.clientHeight > 20)).toBe(true)
  await expect(page.getByRole('tab', { name: 'Ajustes' })).toHaveText('Ajustes')
})

test('projeto sem rotas convida e mostra o endereço', async ({ page }) => {
  const data = await openRoute(page, 2)
  await expect(page.getByRole('tab', { name: /Ajustes/ })).toContainText('800 ms, bearer, 2 cab.')
  const { id, token } = await data.call<{ id: number; token: string }>('POST', '/projects', { name: 'Vazio' })
  await page.goto(`/project/${id}`)
  await expect(page.getByText('Crie a primeira rota')).toBeVisible()
  await page.locator('main .endereco').click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://localhost:5190/api/mock/${token}`)
  await page.locator('main').getByRole('button', { name: 'Nova rota' }).click()
  await page.getByRole('dialog').getByLabel('Caminho').fill('oi')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /oi')
})

test('projeto que não carrega oferece tentar de novo', async ({ page }) => {
  const data = await openRoute(page, 0)
  await page.route('**/api/projects/*/routes', route => route.abort())
  await page.goto(`/project/${data.shop.id}`)
  await expect(page.getByText('Não foi possível carregar o projeto')).toBeVisible()
  await page.unroute('**/api/projects/*/routes')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.locator('.rota')).toHaveCount(7)
})

test('fechar diálogo e menu devolve o foco a quem abriu', async ({ page }) => {
  await openRoute(page, 0)
  await page.getByRole('button', { name: 'Nova rota' }).click()
  await expect.poll(() => focused(page)).toBe('new-path')
  await page.keyboard.press('Escape')
  await expect.poll(() => focused(page)).toBe('Nova rota')
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.keyboard.press('Escape')
  await expect.poll(() => focused(page)).toBe('Mais ações da rota')
})

test('apagar com a rede lenta não traz de volta quem já foi para outra tela', async ({ page }) => {
  const data = await openRoute(page, 2)
  await page.route('**/api/routes/*', async route => {
    if (route.request().method() === 'DELETE') await new Promise(done => setTimeout(done, 900))
    await route.continue()
  })
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.getByRole('menuitem', { name: /Apagar/ }).click()
  await page.getByRole('link', { name: 'Configurações do projeto' }).click()
  await expect.poll(async () => (await routesOf(data)).length).toBe(6)
  await expect(toast(page).getByRole('button', { name: 'Desfazer' })).toBeVisible()
  await expect(page).toHaveURL(/\/settings$/)
})

test('desfazer devolve o corpo que outra janela acabou de salvar', async ({ page }) => {
  const data = await openRoute(page, 2)
  const before = (await routesOf(data))[2]!
  await data.call('PATCH', `/responses/${before.responses[0]!.id}`, { body: '{"outra":"janela"}' })
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.getByRole('menuitem', { name: /Apagar/ }).click()
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(async () => (await routesOf(data)).find(({ path }) => path === before.path)?.responses[0]?.body).toBe('{"outra":"janela"}')
})
