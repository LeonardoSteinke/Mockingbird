import { expect, test } from '@playwright/test'
import { editorText, openRoute, routesOf, toast, type, unsaved } from './helpers'

const THEIRS = '{"de":"outra janela"}'

/** Texto pendente aqui e, sem esta janela saber, outro corpo salvo no servidor. */
async function both(page: Parameters<typeof openRoute>[0]) {
  const data = await openRoute(page, 0)
  await type(page, ' meu texto')
  const { id } = (await routesOf(data))[0]!.responses[0]!
  await data.call('PATCH', `/responses/${id}`, { body: THEIRS })
  await page.keyboard.press('Control+s')
  const ask = page.getByRole('dialog')
  await expect(ask).toContainText('Este corpo mudou em outra janela.')
  const onServer = async () => (await routesOf(data))[0]!.responses[0]!.body
  expect(await onServer()).toBe(THEIRS)
  return { ask, onServer }
}

test('corpo mudado em outra janela: salvar o meu', async ({ page }) => {
  const { ask, onServer } = await both(page)
  await ask.getByRole('button', { name: 'Salvar o meu' }).click()
  await expect(unsaved(page)).toHaveCount(0)
  await expect.poll(onServer).toContain('meu texto')
  // Resolvido, o próximo salvar não pergunta de novo
  await type(page, '!')
  await page.keyboard.press('Control+s')
  await expect(unsaved(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(onServer).toContain('meu texto!')
})

test('corpo mudado em outra janela: ver o de lá, e o meu volta com Desfazer', async ({ page }) => {
  const { ask, onServer } = await both(page)
  await ask.getByRole('button', { name: 'Ver o de lá' }).click()
  await expect.poll(() => editorText(page)).toContain('outra janela')
  await expect(unsaved(page)).toHaveCount(0)
  await toast(page).getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(() => editorText(page)).toContain('meu texto')
  await expect(unsaved(page)).toHaveCount(1)
  expect(await onServer()).toBe(THEIRS)
})

test('corpo mudado em outra janela: fechar a pergunta não perde nada', async ({ page }) => {
  const { onServer } = await both(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await editorText(page)).toContain('meu texto')
  expect(await onServer()).toBe(THEIRS)
})
