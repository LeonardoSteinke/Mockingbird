// Dados de exemplo: uma loja virtual. Mesmo formato do contrato da API (tipos em ESPECIFICACAO.md).
const j = v => JSON.stringify(v, null, 2)
let proximoId = 900
const novoId = () => ++proximoId

const produto = { id: 42, nome: 'Cafeteira italiana 6 xícaras', preco: 129.9, estoque: 7, categorias: ['cozinha', 'café'] }
const r = (statusCode, name, body = '') => ({ id: novoId(), name, statusCode, body: typeof body === 'string' ? body : j(body) })
const rota = (id, method, path, name, responses, ativa = 0, extra = {}) => ({
  id, projectId: 1, method, path, name, delay: 0, authType: 'none', authValue: '', headers: {},
  responses, activeResponseId: responses[ativa].id, ...extra
})

const PROJETOS = [
  { id: 1, name: 'Loja virtual', description: 'Catálogo, carrinho e pedidos', token: '9f2c71e04bd84a6e', chamadas24h: 1284, ultima: 'há 2 minutos' },
  { id: 2, name: 'App de entregas', description: 'Rastreio e entregadores', token: '4be0a9d3175c4f82', chamadas24h: 37, ultima: 'há 3 horas' },
  { id: 3, name: 'Pagamentos', description: null, token: 'c81d5e7fa2604b19', chamadas24h: 0, ultima: null }
]

const ROTAS = [
  rota(11, 'GET', '/produtos', 'Listar produtos', [
    r(200, 'Catálogo', { total: 3, itens: [
      { id: 42, nome: 'Cafeteira italiana 6 xícaras', preco: 129.9, estoque: 7 },
      { id: 43, nome: 'Moedor manual de café', preco: 189, estoque: 0 },
      { id: 57, nome: 'Xícara de porcelana', preco: 34.5, estoque: 112 }] }),
    r(200, 'Catálogo vazio', { total: 0, itens: [] }),
    r(503, 'Em manutenção', { erro: 'Catálogo em manutenção', volta_em: 120 })]),
  rota(12, 'GET', '/produtos/:id', 'Ver produto', [
    r(200, 'Em estoque', produto),
    r(200, 'Esgotado', { ...produto, estoque: 0 }),
    r(301, 'Mudou de endereço', ''),
    r(404, 'Não existe', { erro: 'Produto não encontrado' })]),
  rota(13, 'POST', '/pedidos', 'Criar pedido', [
    r(201, 'Pedido criado', { id: 8731, situacao: 'aguardando_pagamento', total: 164.4, itens: [{ produto: 42, quantidade: 1 }, { produto: 57, quantidade: 1 }] }),
    r(422, 'Cartão recusado', { erro: 'Pagamento não autorizado', codigo: 'cartao_recusado', tentar_de_novo: true }),
    r(409, 'Estoque acabou', { erro: 'Item sem estoque', produto: 42, disponivel: 0 }),
    r(500, 'Erro do servidor', { erro: 'Falha inesperada' })], 1,
    { delay: 800, authType: 'bearer', authValue: 'chave-de-teste', headers: { 'X-Pedido-Versao': '2', 'Cache-Control': 'no-store' } }),
  rota(14, 'GET', '/pedidos/:id', 'Ver pedido', [
    r(200, 'A caminho', { id: 8731, situacao: 'a_caminho', previsao: '2026-04-18' }),
    r(200, 'Entregue', { id: 8731, situacao: 'entregue' }),
    r(404, '', { erro: 'Pedido não encontrado' })]),
  rota(15, 'PUT', '/clientes/:id/enderecos/:endereco/principal', 'Endereço principal', [r(204, 'Alterado', ''), r(403, 'Sem permissão', { erro: 'Endereço de outro cliente' })]),
  rota(16, 'DELETE', '/carrinho/itens/:item', 'Remover do carrinho', [r(204, 'Removido', '')]),
  rota(17, 'PATCH', '/clientes/:id', 'Atualizar cliente', [r(200, 'Atualizado', { id: 7, nome: 'Ana Souza' }), r(500, 'Banco fora do ar', { erro: 'Banco indisponível' })], 1)
]

const cab = (extra = {}) => ({ accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'LojaApp/3.2 (Android 15)', ...extra })
const pedido = j({ cliente: 7, itens: [{ produto: 42, quantidade: 1 }, { produto: 57, quantidade: 1 }], pagamento: { tipo: 'cartao', parcelas: 3 } })
const ch = (routeId, method, path, statusCode, hora, durationMs, mais = {}) => ({
  id: novoId(), routeId, method, path, query: '', statusCode, hora, durationMs, requestHeaders: cab(), requestBody: null, requestTruncated: false,
  responseBody: statusCode === 404 && !routeId ? j({ error: 'Endpoint not found' }) : j({ ok: true }), responseTruncated: false, ...mais })

const respostaDe = (rid, i) => ROTAS.find(x => x.id === rid).responses[i].body
const CHAMADAS = [
  ch(13, 'POST', '/pedidos', 422, '14:32:07', 812, { requestBody: pedido, requestHeaders: cab({ authorization: '•••' }), responseBody: respostaDe(13, 1) }),
  ch(12, 'GET', '/produtos/42', 200, '14:32:01', 4, { responseBody: respostaDe(12, 0) }),
  ch(null, 'GET', '/cupons/BEMVINDO10', 404, '14:31:58', 1, { query: 'carrinho=5510' }),
  ch(11, 'GET', '/produtos', 200, '14:31:44', 6, { query: 'pagina=1&ordem=preco', responseBody: respostaDe(11, 0) }),
  ch(17, 'PATCH', '/clientes/7', 500, '14:31:20', 5, { requestBody: j({ nome: 'Ana Souza' }), responseBody: respostaDe(17, 1) }),
  ch(16, 'DELETE', '/carrinho/itens/57', 204, '14:30:52', 3, { responseBody: '' }),
  ch(13, 'POST', '/pedidos', 401, '14:30:41', 1, { requestBody: pedido, responseBody: j({ error: 'Unauthorized' }) }),
  ch(14, 'GET', '/pedidos/8731', 200, '14:29:33', 4, { responseBody: respostaDe(14, 0) }),
  ch(null, 'POST', '/avaliacoes', 404, '14:28:10', 1, { requestBody: j({ produto: 42, nota: 5, texto: 'Chegou antes do prazo.' }) }),
  ch(12, 'GET', '/produtos/57', 200, '14:27:49', 3, { responseBody: respostaDe(12, 0) }),
  ch(11, 'GET', '/produtos', 200, '14:27:48', 5, { responseBody: respostaDe(11, 0) })
]
