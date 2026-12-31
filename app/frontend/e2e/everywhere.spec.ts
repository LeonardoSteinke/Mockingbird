import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'
import { enter } from './helpers'
import { SCREENS } from './screens'
import type { Seed } from './seed'

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

async function eachScreen(page: Page, check: (name: string) => Promise<void>, data?: Seed) {
  data ??= await enter(page)
  for (const [name, path, open] of SCREENS) {
    await page.goto(path(data))
    await expect(page.locator('h1').first()).toBeVisible()
    await open?.(page)
    await page.waitForTimeout(150)
    await check(name)
  }
}

async function violations(page: Page) {
  await page.addScriptTag({ path: axe })
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof import('axe-core') }
    const { violations } = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target.join(' ')).join(' | ')}`)
  })
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe sem violação A ou AA, tema ${theme}`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.locator('#login')).toBeVisible()
    expect.soft(await violations(page), 'entrar').toEqual([])
    await eachScreen(page, async name => { expect.soft(await violations(page), name).toEqual([]) })
  })
}

test('nada rola para o lado, nem em 320 px', async ({ page }) => {
  test.setTimeout(180_000)
  const data = await enter(page)
  for (const width of [320, page.viewportSize()!.width, 820]) {
    await page.setViewportSize({ width, height: 800 })
    await eachScreen(page, async name => {
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} em ${width}`).toBeLessThanOrEqual(0)
    }, data)
  }
})

test('no celular, todo controle tem ao menos 44 por 44', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular')
  test.setTimeout(90_000)
  await eachScreen(page, async name => {
    const small = await page.evaluate(() => {
      const dialog = document.querySelector('dialog[open]')
      return [...(dialog ?? document).querySelectorAll<HTMLElement>('a[href], button, select, input, textarea, [role=option], label:has(input)')]
        // Link dentro de frase não conta; caixinha e opção têm o rótulo inteiro como alvo
        .filter(element => !element.closest('p, .veredito, #body-state') && !element.matches('label input') && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map(element => ({ element, box: element.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 1 && (box.width < 43.5 || box.height < 43.5))
        .map(({ element, box }) => `${element.className || element.id}: ${Math.round(box.width)}×${Math.round(box.height)}`)
    })
    expect.soft(small, name).toEqual([])
  })
})

test('nenhum pedido sai do próprio site, e a primeira carga não traz o editor', async ({ page }) => {
  const outside: string[] = []
  const files: string[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.host !== 'localhost:5190' && url.protocol.startsWith('http')) outside.push(url.href)
    files.push(url.pathname)
  })
  await page.goto('/')
  await expect(page.locator('#login')).toBeVisible()
  expect(files.filter(file => /CodeEditor|ProjectPage/.test(file))).toEqual([])
  await enter(page, ({ shop }) => `/project/${shop.id}`)
  await expect(page.locator('.rota').first()).toBeVisible()
  expect(outside).toEqual([])
})

test('em inglês, nada fica em português', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => localStorage.setItem('language', 'en'))
  const portuguese = '[ãõçáéíóúâê]|\\b(rota|rotas|resposta|respostas|chamada|chamadas|projeto|projetos|salvar|corpo|sair|senha|nova|novo|voltar|fechar|apagar|sem)\\b'
  await eachScreen(page, async name => {
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')
    const found = await page.evaluate(source => {
      const pattern = new RegExp(source, 'i')
      // O que a pessoa escreveu (nomes, corpos, caminhos) fica como está
      const data = '.nm, .cam, .editor, .saida, .nome-projeto, .linha-projeto strong, .linha-projeto .suave, .lista-cab, code, h1:has(.met), h1 + p, .achado, strong, script, style, #dialog-title:has(+ p)'
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      const texts: string[] = []
      while (walker.nextNode()) {
        const { textContent, parentElement } = walker.currentNode
        if (textContent && pattern.test(textContent) && !parentElement!.closest(data)) texts.push(textContent)
      }
      for (const element of document.querySelectorAll('[aria-label], [placeholder], [title]')) {
        if (element.closest('.resposta, .rota, .chamada, .sem-rota, .cm-editor')) continue
        for (const name of ['aria-label', 'placeholder', 'title']) if (pattern.test(element.getAttribute(name) ?? '')) texts.push(element.getAttribute(name)!)
      }
      return texts.filter(text => text !== 'Português')
    }, portuguese)
    expect.soft(found, name).toEqual([])
  })
})

test('o amarelo do olho não aparece em mais nada', async ({ page }) => {
  test.setTimeout(90_000)
  await eachScreen(page, async name => {
    const found = await page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.color = 'var(--olho)'
      document.body.append(probe)
      const yellow = getComputedStyle(probe).color
      probe.remove()
      return [...document.querySelectorAll('body *')].filter(element => {
        const style = getComputedStyle(element)
        return !element.classList.contains('iris') && [style.color, style.backgroundColor, style.fill, style.stroke, style.borderTopColor].includes(yellow)
      }).map(element => element.outerHTML.slice(0, 80))
    })
    expect.soft(found, name).toEqual([])
  })
})

test('sem movimento quando a pessoa pede; tema guardado não pisca', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await enter(page, () => '/account')
  await page.getByText('Escuro').click()
  await page.reload({ waitUntil: 'commit' })
  await page.waitForFunction(() => document.body)
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await page.goto('/projects')
  await page.getByRole('link', { name: /Loja virtual/ }).click()
  await page.locator('.rota').first().getByRole('link').click()
  await page.locator('.resposta .troca').nth(1).click()
  expect(await page.evaluate(() => document.getAnimations().filter(animation => Number(animation.effect!.getComputedTiming().duration) > 1).length)).toBe(0)
})
