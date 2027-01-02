import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { enter } from './helpers'
import { SCREENS } from './screens'
import type { Seed } from './seed'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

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
  // Pelo navegador, e não por uma tag: a política de conteúdo do site recusa script de fora
  await page.evaluate(axe)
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

/** Títulos e controles que se cruzam na tela, já descontado o que a rolagem esconde. */
const overlaps = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('dialog[open]') ?? document
  const boxes = [...root.querySelectorAll<HTMLElement>('h1, h2, h3, button, a[href], input, select, textarea, small')].flatMap(element => {
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || element.closest('.so-leitor, .senha .b, .avisos, .menu')) return []
    const range = document.createRange()
    range.selectNodeContents(element)
    const own = /^(H\d|SMALL)$/.test(element.tagName) ? range.getBoundingClientRect() : element.getBoundingClientRect()
    let { left, right, top, bottom } = own
    for (let up: HTMLElement | null = element; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up)
      if (['fixed', 'sticky'].includes(style.position)) return []
      if (up === element || style.overflow === 'visible') continue
      const clip = up.getBoundingClientRect()
      left = Math.max(left, clip.left); right = Math.min(right, clip.right); top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom)
    }
    return [{ element, left, right, top, bottom }]
  })
  return boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b =>
    !a.element.contains(b.element) && !b.element.contains(a.element)
    && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2,
  ).map(b => `${a.element.textContent || a.element.id} × ${b.element.textContent || b.element.id}`))
})

test('nada rola para o lado nem fica por cima de outra coisa, desde 320 px', async ({ page }) => {
  test.setTimeout(240_000)
  const data = await enter(page)
  for (const width of [320, 340, page.viewportSize()!.width, 820]) {
    await page.setViewportSize({ width, height: 800 })
    await eachScreen(page, async name => {
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} em ${width}`).toBeLessThanOrEqual(0)
      expect.soft(await overlaps(page), `${name} em ${width}`).toEqual([])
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
        .filter(element => !element.closest('p, #body-state') && !element.matches('label input') && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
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

test('abrir direto um projeto baixa até 200 KB, sem contar o editor', async ({ page }) => {
  const sizes: Promise<number>[] = []
  page.on('response', response => {
    const { host, pathname } = new URL(response.url())
    if (host !== 'localhost:5190' || pathname.startsWith('/api') || pathname.includes('CodeEditor')) return
    sizes.push(response.body().then(body => (/\.(woff2|webp|png)$/.test(pathname) ? body.length : gzipSync(body, { level: 6 }).length)))
  })
  await enter(page, ({ shop }) => `/project/${shop.id}`)
  await expect(page.locator('.rota').first()).toBeVisible()
  await page.waitForLoadState('load')
  await page.waitForTimeout(500)
  const total = (await Promise.all(sizes)).reduce((sum, size) => sum + size, 0) / 1024
  console.log(`projeto aberto direto: ${total.toFixed(1)} KB`)
  expect(total).toBeLessThan(200)
})

test('em inglês, a lista diz a frase inteira e a resposta ativa não se confunde com a lista ao vivo', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('language', 'en'))
  const data = await enter(page)
  if (info.project.name === 'celular') await expect(page.locator('a.linha-projeto').first()).toContainText(/Last call\s\d+ \w+ ago/)
  await page.goto(`/project/${data.shop.id}/route/${data.routes[0]!.id}`)
  await expect(page.locator('.resposta.viva .diz')).toHaveText('responding')
})

test('sem escolha salva, o idioma vem da lista do navegador', async ({ page, browser }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  for (const [languages, button] of [[['en-US', 'en', 'pt-BR'], 'Entrar'], [['en-US', 'en'], 'Sign in']] as const) {
    const context = await browser.newContext({ baseURL: new URL(page.url()).origin })
    await context.addInitScript(list => Object.defineProperty(navigator, 'languages', { get: () => list }), languages)
    const other = await context.newPage()
    await other.goto('/')
    await expect(other.getByRole('button', { name: button, exact: true })).toBeVisible()
    await context.close()
  }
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
