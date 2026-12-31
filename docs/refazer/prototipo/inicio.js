// Endereços, eventos e atalhos.
function lerEndereco() {
  const [, a, id, b, c] = location.hash.slice(1).split('/')
  if (a === 'criar-conta') return { tela: 'criar' }
  if (a === 'conta') return { tela: 'conta' }
  if (a === 'projetos') return { tela: 'projetos', vazio: id === 'vazio' }
  if (a === 'projeto' && PROJETOS && S.projetos.some(p => p.id === +id)) {
    if (b === 'configuracoes') return { tela: 'config', projeto: +id }
    return { tela: 'projeto', projeto: +id, rota: b === 'rota' ? +c : null }
  }
  return { tela: 'entrar' }
}
let hashAtual = location.hash
function navegar() {
  if (location.hash === hashAtual && S.rota.pronto) return
  const nova = lerEndereco(), sujas = S.rota.pronto ? sujasDe(rotaAberta()) : []
  if (sujas.length && nova.rota !== S.rota.rota) { const destino = location.hash.slice(1); history.replaceState(null, '', hashAtual); return abrir('pendencia', { sujas, destino }) }
  hashAtual = location.hash
  const mudouTela = nova.tela !== S.rota.tela || nova.projeto !== S.rota.projeto, primeira = !S.rota.pronto
  if (nova.rota !== S.rota.rota) { S.respostaNoEditor = null; S.cabNovo = false }
  if (mudouTela) { S.chamadaId = null; S.trilho = 'rotas'; S.filtro = '' }
  S.menu = null; S.erros = {}; S.rota = { ...nova, pronto: true }
  if (nova.tela === 'projeto' && !nova.rota && largura() !== 'celular') { const x = rotasDoProjeto()[0]; if (x) { S.rota.rota = x.id; history.replaceState(null, '', hashAtual = `#/projeto/${nova.projeto}/rota/${x.id}`) } }
  if (largura() === 'celular' && nova.rota) S.trilho = 'rotas'
  desenhar(); if (largura() === 'celular') scrollTo(0, 0)
  if (!primeira && !document.activeElement?.closest?.('.rota')) ($('h1') || $('h2'))?.focus?.({ preventScroll: true })
  document.title = `${{ entrar: 'Entrar', criar: 'Criar conta', projetos: 'Projetos', conta: 'Conta', config: 'Configurações', projeto: rotaAberta()?.path || projeto()?.name }[S.rota.tela]} | Mockingbird`
}
addEventListener('hashchange', navegar)
addEventListener('beforeunload', e => { if (sujasDe(rotaAberta()).length) e.preventDefault() })

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]')
  if (!el) { if (S.menu && !e.target.closest('.menu')) { S.menu = null; desenhar() } return }
  if (el.disabled) return
  if (S.menu && el.dataset.a !== 'menu' && !el.closest('.menu')) S.menu = null
  ACOES[el.dataset.a](el); if (el.dataset.a !== 'fechar') desenhar()
})
// Sem isto, tocar em Salvar tira o foco do corpo, o rodapé muda de lugar e o toque erra o botão.
document.addEventListener('mousedown', e => { if (e.target.closest('.rodape-corpo .b')) e.preventDefault() })
document.addEventListener('input', e => { AO_DIGITAR[e.target.id]?.(e.target.value) })
document.addEventListener('change', e => {
  const t = e.target, f = AO_MUDAR[t.id] || AO_MUDAR[t.name]
  if (t.dataset.cab) { lerCabecalhos(); return desenhar() }
  if (f) { f(t.type === 'checkbox' ? t.checked : t.value); desenhar() }
})
document.addEventListener('submit', e => { e.preventDefault(); AO_ENVIAR[e.target.id]?.() })

document.addEventListener('keydown', e => {
  const t = e.target, ctrl = e.ctrlKey || e.metaKey, escrevendo = t.matches?.('input:not([type=checkbox], [type=radio]), textarea, select')
  if (ctrl && e.key.toLowerCase() === 'k') { e.preventDefault(); if (S.rota.tela !== 'entrar' && S.rota.tela !== 'criar') S.dialogo?.tipo === 'busca' ? fechar() : abrir('busca'); return }
  if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); if (!S.dialogo) salvar(); return }
  if (S.dialogo?.tipo === 'busca' && t.id === 'q') {
    const n = document.querySelectorAll('.achado').length, i = S.dialogo.i || 0
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); S.dialogo.i = (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; desenhar(); $('.achado[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }
    if (e.key === 'Enter') { e.preventDefault(); executarAchado(i) }
    return
  }
  if (S.dialogo) return
  const menu = t.closest?.('.menu')
  if (menu) {
    const its = [...menu.querySelectorAll('.item')].filter(x => x.offsetParent), i = its.indexOf(t)
    if (e.key === 'Escape' || e.key === 'Tab') { const b = menu.previousElementSibling; S.menu = null; b.focus(); desenhar(); if (e.key === 'Escape') e.preventDefault() }
    const d = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: its.length - 1 }[e.key]
    if (d !== undefined) { e.preventDefault(); its[(d + its.length) % its.length].focus() }
    return
  }
  if (t.matches?.('[role=tab]') && /^Arrow(Left|Right)$/.test(e.key)) {
    const abas = [...t.parentElement.children], n = abas[(abas.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + abas.length) % abas.length], v = n.dataset.v
    n.click(); $(`[role=tab][data-v="${v}"]`)?.focus(); return
  }
  const li = t.closest?.('.rota')
  if (li && e.altKey && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); if (!S.filtro) mover(+li.dataset.rota, e.key === 'ArrowUp' ? -1 : 1); li.querySelector('a').focus(); return }
  if (ctrl && e.key === 'Enter' && S.aba === 'testar' && $('#f-testar')) { e.preventDefault(); return AO_ENVIAR['f-testar']() }
  if (e.key === 'Escape') { if (t.id === 'filtro' && S.filtro) return ACOES.limparFiltro(); if (t.id === 'corpo') return $('[data-a=salvar]:not([disabled])')?.focus() || $('.aba[aria-selected=true]')?.focus(); if (S.chamadaId) ACOES.fecharChamada(); return }
  if (escrevendo) return
  if (ctrl && e.key === 'z' && S.avisos[0]?.desfazer) { e.preventDefault(); return ACOES.desfazer() }
  if (ctrl || e.altKey || !S.soltas) return
  if (e.key === '?') { if (S.rota.tela !== 'entrar' && S.rota.tela !== 'criar') abrir('ajuda'); return }
  if (S.rota.tela !== 'projeto') return
  const x = rotaAberta(), k = e.key.toLowerCase()
  if (/^[1-9]$/.test(k) && x?.responses[k - 1]) return trocar(x.responses[k - 1].id)
  if (k === 'n') { e.preventDefault(); return abrir('rota') }
  if (k === '/') { e.preventDefault(); if (S.trilho !== 'rotas') { S.trilho = 'rotas'; desenhar() } return $('#filtro')?.focus() }
  if (k === 't' && x) { e.preventDefault(); S.aba = 'testar'; desenhar(); return $('#painel input, #painel textarea')?.focus() }
  if ((k === 'j' || k === 'k') && x) { const l = filtradas(), y = l[l.indexOf(x) + (k === 'j' ? 1 : -1)]; if (y) ir(`/projeto/${y.projectId}/rota/${y.id}`) }
})

let larguraAntes = largura()
addEventListener('resize', () => { if (largura() !== larguraAntes) { larguraAntes = largura(); desenhar() } })
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema)
document.addEventListener('scroll', e => { if (e.target.id === 'rol-chamadas' && e.target.scrollTop < 5 && S.novas) { S.novas = 0; S.rolado = false; desenhar() } }, true)

// Chamadas de mentira chegando; ?parado=1 desliga.
const SORTEIO = [[12, '/produtos/42'], [11, '/produtos'], [13, '/pedidos'], [14, '/pedidos/8731'], [null, '/cupons/FRETE'], [12, '/produtos/57'], [17, '/clientes/7']]
let volta = 0
if (!parametros.has('parado')) setInterval(() => {
  if (S.rota.tela !== 'projeto' || S.rota.projeto !== 1 || S.dialogo || S.estado) return
  const [id, path] = SORTEIO[volta++ % SORTEIO.length], x = S.rotas.find(r => r.id === id), at = x && ativaDe(x)
  if (id && !x) return
  chegou({ routeId: id, method: x?.method || 'GET', path, statusCode: at?.statusCode || 404, durationMs: (x?.delay || 0) + 3, responseBody: at?.body ?? j({ error: 'Endpoint not found' }) })
}, 6000)

navegar()
