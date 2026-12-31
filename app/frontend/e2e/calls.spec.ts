import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { focused, mock, openRoute, toast } from './helpers'

const lines = '.chamada > button'

test('o teste chama o mock de verdade, e a chamada entra na lista', async ({ page }) => {
  await openRoute(page, 2)
  await expect(page.locator(lines)).toHaveCount(11)
  await page.getByRole('tab', { name: 'Testar' }).click()
  await page.getByRole('button', { name: 'Fazer chamada' }).click()
  await expect(page.locator('.veredito')).toContainText(/422Cartão recusado8\d\d ms, 98 B/)
  await expect(page.locator('.painel .saida')).toContainText('Pagamento não autorizado')
  await expect(page.locator('.painel .saida')).toBeInViewport()
  await expect(page.locator(lines)).toHaveCount(12)
})

test('parâmetro vazio impede a chamada; redirecionamento mostra o código', async ({ page }) => {
  await openRoute(page, 1)
  await page.getByRole('tab', { name: 'Testar' }).click()
  await page.getByRole('button', { name: 'Fazer chamada' }).click()
  await expect(page.getByLabel(':id')).toBeFocused()
  await expect(page.locator('.veredito')).toHaveCount(0)
  await page.locator('.resposta:nth-child(3) .troca').click()
  await page.waitForTimeout(300)
  await page.getByLabel(':id').fill('42')
  await page.keyboard.press('Enter')
  await expect(page.locator('.veredito')).toContainText('301Mudou de endereço')
})

test('um 401 do mock é resultado do teste, não fim de sessão', async ({ page }) => {
  const data = await openRoute(page, 0)
  await page.getByRole('tab', { name: 'Testar' }).click()
  await data.call('PATCH', `/routes/${data.routes[0]!.id}`, { authType: 'bearer', authValue: 'x' })
  await page.getByRole('button', { name: 'Fazer chamada' }).click()
  await expect(page.locator('.veredito')).toContainText('401')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /produtos')
})

test('o curl copiado funciona no terminal, com autenticação', async ({ page }) => {
  const data = await openRoute(page, 2)
  await data.call('PATCH', `/routes/${data.routes[2]!.id}`, { authType: 'basic', authValue: "ana:s'e$nha" })
  await page.reload()
  await page.getByRole('button', { name: 'Mais ações da rota' }).click()
  await page.getByRole('menuitem', { name: 'Copiar como curl' }).click()
  await expect(toast(page)).toContainText('curl copiado')
  const command = await page.evaluate(() => navigator.clipboard.readText())
  expect(execFileSync('sh', ['-c', `${command} -s -o /dev/null -w '%{http_code}'`]).toString()).toBe('422')
})

test('chamada nova aparece em até 1 s, e o olho da rota responde', async ({ page }) => {
  const data = await openRoute(page, 0)
  await expect(page.locator(lines)).toHaveCount(11)
  await mock(data, 'GET', '/produtos')
  await expect(page.locator(lines)).toHaveCount(12, { timeout: 1000 })
  await expect(page.locator('.rota.atual .olho.canta')).toBeVisible()
  await expect(page.locator('.resposta.viva .olho.canta')).toBeVisible()
  await expect(page.locator('.rota .olho')).toHaveCount(0)
})

test('com a lista rolada, a chegada não desloca o que se lê', async ({ page }) => {
  const data = await openRoute(page, 0)
  for (let i = 0; i < 30; i++) await mock(data, 'GET', `/produtos?i=${i}`)
  await expect(page.locator(lines)).toHaveCount(41)
  const id = await page.locator(lines).nth(20).getAttribute('data-call')
  const line = page.locator(`[data-call="${id}"]`)
  await line.evaluate(element => element.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(100)
  const before = (await line.boundingBox())!.y
  for (let i = 0; i < 3; i++) await mock(data, 'GET', '/nada')
  await expect(page.getByRole('button', { name: '3 chamadas novas' })).toBeVisible()
  expect(Math.abs((await line.boundingBox())!.y - before)).toBeLessThan(1)
  await page.getByRole('button', { name: '3 chamadas novas' }).click()
  await expect(page.locator(lines).first()).toBeInViewport()
})

test('sem conexão avisa; ao voltar, não falta nem repete chamada', async ({ page }) => {
  // Corta a conexão ao vivo e recusa as seguintes, como faria uma queda do servidor
  await page.addInitScript(() => {
    const real = window.fetch
    const w = window as unknown as { cut: () => void; down: boolean }
    w.down = false
    window.fetch = async (input, init) => {
      if (w.down) throw new TypeError('fora do ar')
      if (!String(input).endsWith('/stream')) return real(input, init)
      const control = new AbortController()
      w.cut = () => control.abort()
      return real(input, { ...init, signal: AbortSignal.any([control.signal, init!.signal!]) })
    }
  })
  const data = await openRoute(page, 0)
  await expect(page.getByText('ao vivo')).toBeVisible()
  await page.evaluate(() => { const w = window as unknown as { cut: () => void; down: boolean }; w.down = true; w.cut() })
  await expect(page.getByText('Reconectando…')).toBeVisible()
  for (let i = 0; i < 60; i++) await mock(data, 'GET', `/produtos?n=${i}`)
  await page.evaluate(() => { (window as unknown as { down: boolean }).down = false })
  await expect(page.locator(lines)).toHaveCount(71, { timeout: 15_000 })
  await expect(page.getByText('Reconectando…')).toHaveCount(0)
  const ids = await page.locator(lines).evaluateAll(all => all.map(element => Number(element.getAttribute('data-call'))))
  expect(new Set(ids).size).toBe(71)
  expect(ids).toEqual([...ids].sort((a, b) => b - a))
})

test('só desta rota acompanha a rota aberta', async ({ page }) => {
  await openRoute(page, 2)
  await page.getByLabel('Só desta rota').check()
  await expect(page.locator('.chamada .cam')).toHaveText(['/pedidos', '/pedidos'])
  await page.locator('.rota').nth(3).getByRole('link').click()
  await expect(page.locator('.chamada .cam')).toHaveText(['/pedidos/8731'])
})

test('o detalhe mostra tudo, com segredo oculto e texto de fora sem virar HTML', async ({ page }) => {
  const data = await openRoute(page, 0)
  await expect(page.locator(lines)).toHaveCount(11)
  const nasty = '<img src=x onerror="document.title=1">'
  await mock(data, 'POST', `/pedidos?b=${encodeURIComponent(nasty)}`, { headers: { Authorization: 'Bearer chave-de-teste', 'X-Ruim': '<b>oi</b>' }, body: nasty + 'x'.repeat(70_000) })
  await expect(page.locator(lines)).toHaveCount(12)
  await page.locator(lines).first().click()
  const detail = page.locator('.detalhe')
  await expect(detail).toContainText(nasty)
  await expect(detail.locator('img, b')).toHaveCount(0)
  await expect(detail).toContainText('<b>oi</b>')
  await expect(detail).toContainText('Cortado em 64 KB.')
  await expect(detail).toContainText('valor oculto')
  await expect(detail).not.toContainText('chave-de-teste')
  expect(await focused(page)).toBe('Voltar para chamadas')
  await page.getByRole('button', { name: 'Mais antiga' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator(lines).nth(1)).toBeFocused()
})

test('de um 404, dois cliques criam a rota; com número, oferece :id', async ({ page }) => {
  const data = await openRoute(page, 0)
  await page.getByRole('button', { name: 'Criar rota para POST /avaliacoes' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Criar rota' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('POST /avaliacoes')
  await mock(data, 'GET', '/lojas/12')
  await page.getByRole('button', { name: 'Criar rota para GET /lojas/12' }).click()
  await page.getByRole('button', { name: 'Usar /lojas/:id' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Criar rota' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /lojas/:id')
  expect((await mock(data, 'GET', '/lojas/99')).status).toBe(200)
})

test('limpar pede confirmação; o que chega depois aparece', async ({ page }) => {
  const data = await openRoute(page, 0)
  await expect(page.locator(lines)).toHaveCount(11)
  await page.getByRole('button', { name: 'Limpar chamadas' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Limpar chamadas' }).click()
  await expect(page.getByText('Nenhuma chamada ainda.')).toBeVisible()
  await mock(data, 'GET', '/produtos')
  await expect(page.locator(lines)).toHaveCount(1)
})

test('chamadas que não carregam oferecem tentar de novo', async ({ page }) => {
  await page.route(/\/calls/, route => route.abort())
  await openRoute(page, 0)
  await expect(page.getByText('Não foi possível carregar as chamadas')).toBeVisible()
  await page.unroute(/\/calls/)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.locator(lines)).toHaveCount(11)
})

test('depois de criada a rota, a chamada antiga leva até ela', async ({ page }) => {
  await openRoute(page, 0)
  const call = page.locator('.chamada').filter({ hasText: '/cupons/BEMVINDO10' })
  await call.getByRole('button', { name: /Criar rota/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Criar rota' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /cupons/BEMVINDO10')
  await expect(call.getByRole('button', { name: /Criar rota/ })).toHaveCount(0)
  await page.locator('.rota').first().getByRole('link').click()
  await call.getByRole('button', { name: /Abrir rota/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GET /cupons/BEMVINDO10')
  await call.locator('[data-call]').click()
  await expect(page.getByText('Nenhuma rota atende este caminho.')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Abrir rota' })).toBeVisible()
})

test('o caminho cortado na lista aparece inteiro ao parar o ponteiro', async ({ page }) => {
  const data = await openRoute(page, 0)
  const long = '/relatorios/vendas/por-regiao/sudeste/2026/dezembro/detalhado'
  await mock(data, 'GET', long)
  await expect(page.locator('.chamada .cam').first()).toHaveAttribute('title', long)
})

test('o resultado do teste não esconde os campos', async ({ page }) => {
  await openRoute(page, 1)
  await page.getByRole('tab', { name: 'Testar' }).click()
  for (const id of ['42', '43']) {
    await page.locator('#param-id').fill(id)
    await page.keyboard.press('Enter')
    await expect(page.locator('.veredito')).toBeVisible()
    await page.waitForTimeout(200)
    await expect(page.locator('.veredito')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#param-id')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#test-query')).toBeInViewport({ ratio: 1 })
  }
  await expect(page.getByLabel('Corpo da resposta')).toContainText('"id": 42')
})
