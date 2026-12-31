import { expect, test } from '@playwright/test'
import { API, enter, focused } from './helpers'
import { seed } from './seed'

test('criar conta já entra; faltando algo, o foco vai ao campo', async ({ page }) => {
  await page.goto('/register')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect.poll(() => focused(page)).toBe('name')
  await page.getByLabel('Nome', { exact: true }).fill('Ana')
  await page.getByLabel('Usuário').fill(`novo${Date.now()}`)
  await page.getByLabel('Senha', { exact: true }).fill('senha-de-exemplo')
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
