import type { Project, Route } from '../src/lib/contract'

// Dados de exemplo: uma loja virtual, os mesmos do guia do desenho. Servem aos testes e às fotos.
const json = (value: unknown) => JSON.stringify(value, null, 2)

const product = { id: 42, nome: 'Cafeteira italiana 6 xícaras', preco: 129.9, estoque: 7, categorias: ['cozinha', 'café'] }
const response = (statusCode: number, name: string, body: unknown = '') => ({ statusCode, name, body: typeof body === 'string' ? body : json(body) })
const route = (method: string, path: string, name: string, responses: ReturnType<typeof response>[], extra: object = {}) => ({ method, path, name, responses, ...extra })

const SHOP = [
  route('GET', '/produtos', 'Listar produtos', [
    response(200, 'Catálogo', { total: 3, itens: [
      { id: 42, nome: 'Cafeteira italiana 6 xícaras', preco: 129.9, estoque: 7 },
      { id: 43, nome: 'Moedor manual de café', preco: 189, estoque: 0 },
      { id: 57, nome: 'Xícara de porcelana', preco: 34.5, estoque: 112 },
    ] }),
    response(200, 'Catálogo vazio', { total: 0, itens: [] }),
    response(503, 'Em manutenção', { erro: 'Catálogo em manutenção', volta_em: 120 }),
  ]),
  route('GET', '/produtos/:id', 'Ver produto', [
    response(200, 'Em estoque', product),
    response(200, 'Esgotado', { ...product, estoque: 0 }),
    response(301, 'Mudou de endereço'),
    response(404, 'Não existe', { erro: 'Produto não encontrado' }),
  ]),
  route('POST', '/pedidos', 'Criar pedido', [
    response(201, 'Pedido criado', { id: 8731, situacao: 'aguardando_pagamento', total: 164.4, itens: [{ produto: 42, quantidade: 1 }, { produto: 57, quantidade: 1 }] }),
    response(422, 'Cartão recusado', { erro: 'Pagamento não autorizado', codigo: 'cartao_recusado', tentar_de_novo: true }),
    response(409, 'Estoque acabou', { erro: 'Item sem estoque', produto: 42, disponivel: 0 }),
    response(500, 'Erro do servidor', { erro: 'Falha inesperada' }),
  ], { activeIndex: 1, delay: 800, authType: 'bearer', authValue: 'chave-de-teste', headers: { 'X-Pedido-Versao': '2', 'Cache-Control': 'no-store' } }),
  route('GET', '/pedidos/:id', 'Ver pedido', [
    response(200, 'A caminho', { id: 8731, situacao: 'a_caminho', previsao: '2026-04-18' }),
    response(200, 'Entregue', { id: 8731, situacao: 'entregue' }),
    response(404, '', { erro: 'Pedido não encontrado' }),
  ]),
  route('PUT', '/clientes/:id/enderecos/:endereco/principal', 'Endereço principal', [response(204, 'Alterado'), response(403, 'Sem permissão', { erro: 'Endereço de outro cliente' })]),
  route('DELETE', '/carrinho/itens/:item', 'Remover do carrinho', [response(204, 'Removido')]),
  route('PATCH', '/clientes/:id', 'Atualizar cliente', [response(200, 'Atualizado', { id: 7, nome: 'Ana Souza' }), response(500, 'Banco fora do ar', { erro: 'Banco indisponível' })], { activeIndex: 1 }),
]

const ORDER = json({ cliente: 7, itens: [{ produto: 42, quantidade: 1 }, { produto: 57, quantidade: 1 }], pagamento: { tipo: 'cartao', parcelas: 3 } })
const CALLS: [string, string, { body?: string; auth?: string }?][] = [
  ['GET', '/produtos'], ['GET', '/produtos/57'], ['POST', '/avaliacoes', { body: json({ produto: 42, nota: 5, texto: 'Chegou antes do prazo.' }) }],
  ['GET', '/pedidos/8731'], ['POST', '/pedidos', { body: ORDER }], ['DELETE', '/carrinho/itens/57'], ['PATCH', '/clientes/7', { body: json({ nome: 'Ana Souza' }) }],
  ['GET', '/produtos?pagina=1&ordem=preco'], ['GET', '/cupons/BEMVINDO10?carrinho=5510'], ['GET', '/produtos/42'],
  ['POST', '/pedidos', { body: ORDER, auth: 'Bearer chave-de-teste' }],
]

/** Cria uma conta nova com três projetos e algumas chamadas. `api` é o endereço do back. */
export async function seed(api: string, login = `ana${Date.now().toString(36)}`) {
  const password = 'senha-de-exemplo'
  let token = ''
  // O back limita cadastros por endereço; em teste, cada conta vem de um endereço inventado
  const visitor = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
  const call = async <T,>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = await fetch(api + path, { method, headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': visitor, ...(token && { Authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) })
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
    return (res.status === 204 ? undefined : await res.json()) as T
  }
  ;({ token } = await call<{ token: string }>('POST', '/register', { login, name: 'Ana Souza', password }))
  await call('POST', '/projects', { name: 'Pagamentos' })
  const deliveries = await call<Project>('POST', '/projects', { name: 'App de entregas', description: 'Rastreio e entregadores' })
  await call('POST', `/projects/${deliveries.id}/routes`, { method: 'GET', path: '/entregas/:codigo', name: 'Rastrear entrega' })
  await fetch(`${api}/mock/${deliveries.token}/entregas/BR123`)
  const shop = await call<Project>('POST', '/projects', { name: 'Loja virtual', description: 'Catálogo, carrinho e pedidos' })
  const routes: Route[] = []
  for (const input of SHOP) routes.push(await call<Route>('POST', `/projects/${shop.id}/routes`, input))
  for (const [method, path, { body, auth } = {}] of CALLS) {
    await fetch(`${api}/mock/${shop.token}${path}`, { method, body, redirect: 'manual', headers: { 'User-Agent': 'LojaApp/3.2 (Android 15)', ...(body && { 'Content-Type': 'application/json' }), ...(auth && { Authorization: auth }) } })
  }
  return { login, password, token, shop, deliveries, routes, call }
}
export type Seed = Awaited<ReturnType<typeof seed>>
