import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createNavigation } from '../src/lib/navigation'

/** Histórico de navegador de mentira, com o popstate na hora. */
function browser(start = '/projects') {
  const entries: { state: unknown; path: string }[] = [{ state: null, path: start }]
  let at = 0
  let listener: (event: PopStateEvent) => void = () => {}
  const location = { get pathname() { return entries[at]!.path } } as Location
  const history = {
    get state() { return entries[at]!.state },
    replaceState(state: unknown, _: string, path?: string) { entries[at] = { state, path: path ?? entries[at]!.path } },
    pushState(state: unknown, _: string, path: string) { entries.splice(++at, Infinity, { state, path }) },
    go(steps: number) {
      if (!entries[at + steps]) return
      at += steps
      listener({ state: entries[at]!.state } as PopStateEvent)
    },
  } as unknown as History
  const nav = createNavigation({ location, history, addEventListener: (_, next) => { listener = next } })
  return { nav, history, location, paths: () => entries.map(entry => entry.path) }
}

test('ir e voltar', () => {
  const { nav, history } = browser()
  nav.navigate('/project/1')
  nav.navigate('/project/1/route/2')
  history.go(-1)
  assert.equal(nav.path.get(), '/project/1')
  history.go(1)
  assert.equal(nav.path.get(), '/project/1/route/2')
})

test('link com texto pendente espera a resposta', () => {
  const { nav, location } = browser()
  let dirty = true
  let proceed = () => {}
  nav.setGuard({ blocks: () => dirty, ask: next => { proceed = next } })
  nav.navigate('/account')
  assert.equal(nav.path.get(), '/projects')
  assert.equal(location.pathname, '/projects')
  dirty = false
  proceed()
  assert.equal(nav.path.get(), '/account')
})

test('Voltar do navegador com texto pendente fica onde está e depois volta de verdade', () => {
  const { nav, history, location, paths } = browser()
  nav.navigate('/project/1')
  nav.navigate('/project/1/route/2')
  let dirty = true
  let asked = 0
  let proceed = () => {}
  nav.setGuard({ blocks: () => dirty, ask: next => { asked++; proceed = next } })
  history.go(-2)
  assert.equal(asked, 1)
  assert.equal(nav.path.get(), '/project/1/route/2')
  assert.equal(location.pathname, '/project/1/route/2')
  history.go(-1)
  assert.equal(asked, 2)
  dirty = false
  proceed()
  assert.equal(nav.path.get(), '/project/1')
  assert.deepEqual(paths(), ['/projects', '/project/1', '/project/1/route/2'])
})
