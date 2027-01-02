import { expect, test, type Page } from '@playwright/test'
import { API, enter, focused, holdAnswer, openRoute } from './helpers'
import { seed } from './seed'

test('criar conta já entra; faltando algo, o foco vai ao campo', async ({ page }) => {
  await page.goto('/register')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect.poll(() => focused(page)).toBe('name')
  await page.getByLabel('Nome', { exact: true }).fill('Ana')
  await page.getByLabel('Usuário').fill(`novo${Date.now()}`)
  await page.getByLabel('Senha', { exact: true }).fill('senha-de-exemplo')
  await page.getByLabel('Confirmar senha').fill('senha-de-exemplO')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText('As senhas não são iguais.')).toBeVisible()
  await expect.poll(() => focused(page)).toBe('confirm')
  await page.getByLabel('Confirmar senha').fill('senha-de-exemplo')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText('Nenhum projeto ainda')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importar OpenAPI' })).toBeVisible()
})

test('criar conta some com o cadastro fechado', async ({ page }) => {
  await page.route('**/api/config', route => route.fulfill({ json: { registrationOpen: false } }))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  await expect(page.getByText('Criar conta')).toHaveCount(0)
})

test('senha errada mantém o usuário e foca a senha', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Usuário').fill('ninguem')
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-1')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('Usuário ou senha incorretos.')
  await expect(page.getByLabel('Usuário')).toHaveValue('ninguem')
  expect(await focused(page)).toBe('password')
})

test('sessão vencida explica e volta ao mesmo endereço', async ({ page }) => {
  const data = await seed(API)
  const path = `/project/${data.shop.id}/route/${data.routes[2]!.id}`
  await page.addInitScript(() => { if (!sessionStorage.getItem('e2e')) { localStorage.setItem('token', 'vencido'); sessionStorage.setItem('e2e', '1') } })
  await page.goto(path)
  await expect(page.getByText('Sua sessão terminou. Entre de novo.')).toBeVisible()
  await page.getByLabel('Usuário').fill(data.login)
  await page.getByLabel('Senha', { exact: true }).fill(data.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('POST /pedidos')
  expect(new URL(page.url()).pathname).toBe(path)
})

test('a demonstração troca a resposta', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /503/ }).click()
  await expect(page.locator('aside .saida')).toContainText('Tente de novo em instantes')
})

test('sair em uma aba vale para a outra', async ({ page, context }) => {
  await enter(page)
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
  const other = await context.newPage()
  await other.goto('/account')
  await other.getByRole('button', { name: 'Sair' }).click()
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
})

test('trocar a senha mantém esta sessão e encerra as outras', async ({ page, browser }) => {
  const data = await enter(page, () => '/account')
  const other = await browser.newPage()
  await other.goto('/')
  await other.evaluate(token => localStorage.setItem('token', token), data.token)
  await other.goto('/projects')
  await expect(other.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
  await page.getByLabel('Senha atual').fill('nao-e-esta-senha')
  await page.getByLabel('Senha nova').fill('outra-senha-boa')
  await page.keyboard.press('Enter')
  await expect(page.getByText('A senha atual não confere.')).toBeVisible()
  await expect(page.getByLabel('Senha atual')).toBeFocused()
  await page.getByLabel('Senha atual').fill(data.password)
  await page.keyboard.press('Enter')
  await expect(page.locator('.aviso')).toContainText('Senha trocada')
  await page.goto('/projects')
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
  await other.reload()
  await expect(other.getByText('Sua sessão terminou. Entre de novo.')).toBeVisible()
  await other.close()
})

for (const [name, act] of [
  ['o nome', async (page: Page) => { await page.locator('#account-name').fill('Outro nome'); await page.locator('#account-name').press('Enter') }],
  ['a senha', async (page: Page, password: string) => { await page.getByLabel('Senha atual').fill(password); await page.getByLabel('Senha nova').fill('outra-senha-boa'); await page.keyboard.press('Enter') }],
] as const) {
  test(`sair com ${name} ainda indo para o servidor não desfaz a saída`, async ({ page }) => {
    const data = await enter(page, () => '/account')
    await expect(page.locator('#account-name')).toHaveValue('Ana Souza')
    const { asked, answer } = await holdAnswer(page, '**/api/me', 'PUT')
    await act(page, data.password)
    await asked
    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
    answer()
    await page.waitForTimeout(500)
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
    await expect(page.locator('.aviso')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull()
  })
}

test('avisos e desfazeres não passam para a próxima conta', async ({ page }) => {
  const next = await seed(API, `bia${Date.now().toString(36)}`)
  await openRoute(page, 0)
  await page.getByRole('button', { name: 'Apagar resposta' }).click()
  await expect(page.locator('.aviso')).toContainText('Resposta apagada')
  const { asked, answer } = await holdAnswer(page, '**/api/responses/*', 'DELETE')
  await page.getByRole('button', { name: 'Apagar resposta' }).click()
  await asked
  await page.getByRole('button', { name: 'Conta e ajuda' }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await page.locator('#login').fill(next.login)
  await page.locator('#password').fill(next.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: /Loja virtual/ })).toBeVisible()
  answer()
  await page.waitForTimeout(500)
  await expect(page.locator('.aviso')).toHaveCount(0)
})

test('excluir a conta pede a senha, apaga e sai', async ({ page }) => {
  const data = await seed(API)
  await page.goto('/')
  await page.getByLabel('Usuário').fill(data.login)
  await page.getByLabel('Senha', { exact: true }).fill(data.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Projetos' })).toBeVisible()
  await page.goto('/account')
  await page.getByRole('button', { name: 'Excluir conta' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Senha atual').fill('senha-errada-1')
  await dialog.getByRole('button', { name: 'Excluir conta' }).click()
  await expect(dialog.getByText('A senha atual não confere.')).toBeVisible()
  await dialog.getByLabel('Senha atual').fill(data.password)
  await dialog.getByRole('button', { name: 'Excluir conta' }).click()
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  await page.getByLabel('Usuário').fill(data.login)
  await page.getByLabel('Senha', { exact: true }).fill(data.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('Usuário ou senha incorretos.')
})

test('servidor aberto mostra privacidade e contato ao criar conta', async ({ page }) => {
  await page.route('**/api/config', route => route.fulfill({ json: { registrationOpen: true, publicMode: true, contactUrl: 'https://contato.example/' } }))
  await page.goto('/register')
  await page.getByRole('link', { name: 'Privacidade e uso' }).click()
  await expect(page.getByRole('heading', { name: 'O que fica guardado' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'fale com quem mantém' })).toHaveAttribute('href', 'https://contato.example/')
  await page.getByRole('link', { name: 'Voltar' }).click()
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
})
