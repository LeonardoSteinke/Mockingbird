// Estado, desenho e componentes usados em mais de uma tela.
const $ = (s, d = document) => d.querySelector(s)
const parametros = new URLSearchParams(location.search)
const ENDERECO = 'http://localhost:8080/api/mock/'

const S = {
  rota: { tela: 'entrar' }, projetos: PROJETOS, rotas: ROTAS, chamadas: CHAMADAS,
  aba: 'corpo', trilho: 'rotas', respostaNoEditor: null, rascunhos: {}, filtro: '', soDaRota: false, chamadaId: null, novas: 0,
  menu: null, dialogo: null, avisos: [], pulso: null, teste: {}, erros: {}, demo: 0,
  soltas: localStorage.getItem('soltas') !== 'nao', tema: parametros.get('tema') || localStorage.getItem('tema') || 'sistema',
  estado: parametros.get('estado')
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const largura = () => innerWidth >= 1180 ? 'mesa' : innerWidth >= 720 ? 'tablet' : 'celular'

const aplicarTema = () => { document.documentElement.dataset.tema = S.tema !== 'sistema' ? S.tema : matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro' }

const TRACOS = {
  busca: '<circle cx="8" cy="8" r="5"/><path d="m12 12 4 4"/>', mais: '<path d="M9 3v12M3 9h12"/>',
  copiar: '<rect x="6.5" y="6.5" width="9" height="9" rx="1.5"/><path d="M11.5 3.5v-1h-9v9h1"/>',
  menu: '<path d="M4 9h.01M9 9h.01M14 9h.01" stroke-width="2.6"/>', voltar: '<path d="M11 4 6 9l5 5"/>', fechar: '<path d="m4.5 4.5 9 9m0-9-9 9"/>',
  lixo: '<path d="M3 5h12M7 5V3h4v2M4.5 5l.7 10h7.6l.7-10"/>', ajustes: '<path d="M3 5.5h7M14 5.5h1M3 12.5h1M8 12.5h7"/><circle cx="12" cy="5.5" r="2"/><circle cx="6" cy="12.5" r="2"/>',
  pessoa: '<circle cx="9" cy="6" r="3"/><path d="M3.5 15.5c.6-3 2.7-4.5 5.5-4.5s4.900 1.500 5.500 4.500"/>', pega: '<path d="M6 4h.01M6 9h.01M6 14h.01M12 4h.01M12 9h.01M12 14h.01" stroke-width="2.6"/>',
  projeto: '<path d="M2.500 14.500v-11h5l1.500 2h6.500v9z"/>', ajuda: '<path d="M6.500 6.500a2.500 2.500 0 1 1 3.700 2.200c-.8.4-1.200.9-1.200 1.800M9 13.500h.01"/>'
}
const icone = n => `<svg class="i" viewBox="0 0 18 18" aria-hidden="true">${TRACOS[n]}</svg>`
const olho = (aberto, extra = '') => `<svg class="olho ${aberto ? 'aberto' : ''} ${extra}" viewBox="0 0 24 24" aria-hidden="true"><circle class="iris" cx="12" cy="12" r="10.5"/><circle class="pupila" cx="12" cy="12" r="5.500"/><circle class="brilho" cx="14" cy="9.800" r="1.500"/></svg>`
const status = n => `<span class="st s${String(n)[0]}">${n}</span>`
// Quebra caminhos longos depois da barra, não no meio da palavra.
const caminho = p => esc(p).replace(/\/(?=.)/g, '/<wbr>').replace(/^\/<wbr>/, '/')
const marca = '<span class="marca" role="img" aria-label="Mockingbird"></span>'
const tamanho = t => { const n = new Blob([t]).size; return n ? n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1).replace('.', ',')} KB` : 'sem corpo' }
const nomeDe = x => x.name || 'Sem nome'

function campo(id, rotulo, valor, { tipo = 'text', dica = '', erro = S.erros[id], extra = '', mono = false, classe = '' } = {}) {
  const desc = [dica && `${id}-dica`, erro && `${id}-erro`].filter(Boolean).join(' ')
  return `<div class="campo ${classe}"><label for="${id}">${rotulo}</label>
    <input class="c ${mono ? 'mono' : ''}" id="${id}" type="${tipo}" value="${esc(valor)}" ${desc ? `aria-describedby="${desc}"` : ''} ${erro ? 'aria-invalid="true"' : ''} ${extra}>
    ${dica ? `<span class="dica" id="${id}-dica">${dica}</span>` : ''}${erro ? `<span class="erro-texto" id="${id}-erro">${erro}</span>` : ''}</div>`
}
const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
const escolheMetodo = (id, atual, extra = '') => `<div class="campo"><label for="${id}">Método</label><select class="c mono" id="${id}" ${extra}>${METODOS.map(m => `<option ${m === atual ? 'selected' : ''}>${m}</option>`).join('')}</select></div>`

function pintar(texto) {
  return esc(texto).replace(/(&quot;(?:\\.|(?!&quot;).)*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)(?![^&]*;)|([{}[\],])/g,
    (t, s, dois, lit, num, p) => s ? dois ? `${s}<span class="jp">${dois}</span>` : `<span class="jt">${s}</span>` : lit || num ? `<span class="jn">${t}</span>` : p ? `<span class="jp">${p}</span>` : t)
}
function erroJson(texto) {
  if (!texto.trim()) return null
  try { JSON.parse(texto); return null } catch (e) {
    const m = e.message, pos = /position (\d+)/.exec(m), at = pos ? +pos[1] : /end of/i.test(m) ? texto.length : 0
    return { linha: texto.slice(0, at).split('\n').length, pos: at, fim: at >= texto.trimEnd().length }
  }
}

// Atualiza só o que mudou: foco, rolagem e texto digitado ficam no lugar.
function encaixar(a, b) {
  const chaves = new Map([...a.children].filter(e => e.dataset?.k).map(e => [e.dataset.k, e]))
  let atual = a.firstChild
  for (const novo of [...b.childNodes]) {
    const k = novo.dataset?.k
    let alvo = k ? chaves.get(k) : atual
    if (alvo && !(alvo.nodeType === novo.nodeType && alvo.nodeName === novo.nodeName && (alvo.dataset?.k) === k)) alvo = null
    if (!alvo) { a.insertBefore(novo.cloneNode(true), atual); continue }
    if (alvo !== atual) a.insertBefore(alvo, atual); else atual = atual.nextSibling
    if (alvo.nodeType === 3) { if (alvo.data !== novo.data) alvo.data = novo.data; continue }
    if (alvo.nodeType !== 1) continue
    for (const at of [...alvo.attributes]) if (!novo.hasAttribute(at.name) && at.name !== 'open') alvo.removeAttribute(at.name)
    for (const at of novo.attributes) if (alvo.getAttribute(at.name) !== at.value) alvo.setAttribute(at.name, at.value)
    if (alvo.nodeName === 'TEXTAREA') { if (alvo.dataset.v !== novo.textContent || document.activeElement !== alvo) { if (alvo.value !== novo.textContent) alvo.value = novo.textContent; alvo.dataset.v = novo.textContent } continue }
    encaixar(alvo, novo)
    if (alvo.nodeName === 'INPUT') { alvo.checked = novo.hasAttribute('checked'); if (document.activeElement !== alvo && !/checkbox|radio/.test(alvo.type)) alvo.value = novo.getAttribute('value') ?? '' }
    if (alvo.nodeName === 'SELECT' && document.activeElement !== alvo) alvo.value = novo.value
  }
  while (atual) { const p = atual.nextSibling; atual.remove(); atual = p }
}
const porHtml = (alvo, html) => { const t = document.createElement(alvo.nodeName); t.innerHTML = html; encaixar(alvo, t) }

const TELAS = {}, DIALOGOS = {}, ACOES = {}, AO_MUDAR = {}, AO_DIGITAR = {}, AO_ENVIAR = {}
function desenhar() {
  porHtml($('#app'), (TELAS[S.rota.tela] || TELAS.projetos)())
  const d = $('#dialogo'), q = S.dialogo
  if (q) { d.className = `d-${q.tipo}`; porHtml(d, DIALOGOS[q.tipo](q)); d.setAttribute('aria-labelledby', 'dlg-t'); if (!d.open) d.showModal() } else if (d.open) d.close()
  porHtml($('#avisos'), S.avisos.map(a => `<div class="aviso" data-k="a${a.id}"><span>${esc(a.texto)}</span>${a.desfazer ? `<button class="b elo" data-a="desfazer" data-id="${a.id}">Desfazer</button>` : ''}<button class="b icone" data-a="fecharAviso" data-id="${a.id}" aria-label="Fechar aviso">${icone('fechar')}</button></div>`).join(''))
}
const falar = t => { $('#fala').textContent = ''; setTimeout(() => $('#fala').textContent = t, 30) }

// Avisos: um por vez; somem em 10 s sem contagem na tela, e esperam se houver foco ou mouse em cima.
function avisar(texto, desfazer) {
  const a = { id: novoId(), texto, desfazer }
  S.avisos = [a]
  const fim = () => { if ($('#avisos').matches(':hover, :focus-within')) return setTimeout(fim, 2000); S.avisos = S.avisos.filter(x => x !== a); desenhar() }
  setTimeout(fim, desfazer ? 10000 : 4000)
  desenhar()
}
ACOES.desfazer = () => { const a = S.avisos[0]; S.avisos = []; a?.desfazer?.(); desenhar() }
ACOES.fecharAviso = () => { S.avisos = [] }

let focoAntes
function abrir(tipo, dados = {}) { if (!S.dialogo) focoAntes = document.activeElement; S.menu = null; S.erros = {}; S.dialogo = { tipo, ...dados }; desenhar(); const d = $('#dialogo'); (d.querySelector('[data-foco]') || d.querySelector('input, button'))?.focus() }
function fechar() { S.dialogo = null; S.erros = {}; desenhar(); if (focoAntes?.isConnected) focoAntes.focus(); focoAntes = null }
ACOES.fechar = fechar
$('#dialogo').addEventListener('cancel', e => { e.preventDefault(); fechar() })
$('#dialogo').addEventListener('mousedown', e => { if (e.target === e.currentTarget) fechar() })

const copiar = (texto, oque) => { navigator.clipboard?.writeText(texto).catch(() => {}); avisar(`${oque} copiado`) }
const ir = destino => { location.hash = destino }

const botaoMenu = (nome, rotulo, itens, i = 'menu') => `<div class="menu-raiz"><button class="b icone" data-a="menu" data-nome="${nome}" aria-haspopup="menu" aria-expanded="${S.menu === nome}" aria-label="${rotulo}">${icone(i)}</button>
  ${S.menu === nome ? `<div class="menu" role="menu" aria-label="${rotulo}">${itens.filter(Boolean).map(([t, a, x = '']) => a.startsWith('#') ? `<a class="item" role="menuitem" tabindex="-1" href="${a}">${t}</a>` : `<button class="item ${x}" role="menuitem" tabindex="-1" data-a="${a}">${t}</button>`).join('')}</div>` : ''}</div>`
ACOES.menu = el => { const n = el.dataset.nome; S.menu = S.menu === n ? null : n; desenhar(); $('.menu .item')?.focus() }

const barra = (meio = '') => `<header class="barra">${S.rota.projeto ? `<a class="b icone so-cel" href="${S.rota.tela === 'config' ? `#/projeto/${S.rota.projeto}` : '#/projetos'}" aria-label="${S.rota.tela === 'config' ? 'Voltar às rotas' : 'Voltar para projetos'}">${icone('voltar')}</a>` : ''}<a class="${S.rota.projeto ? 'no-cel' : ''}" href="#/projetos" aria-label="Mockingbird, ver projetos">${marca}</a>${meio}
  <button class="b busca no-cel" data-a="buscar">${icone('busca')}Buscar<kbd>Ctrl K</kbd></button>
  <button class="b icone so-cel" data-a="buscar" aria-label="Buscar">${icone('busca')}</button>
  ${botaoMenu('conta', 'Conta e ajuda', [['Conta', '#/conta'], ['Atalhos do teclado<kbd>?</kbd>', 'ajuda', 'no-cel'], ['Sair', 'sair']], 'pessoa')}</header>`
ACOES.sair = () => ir('/entrar')

const espera = n => `<div class="espera" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="width:${[82, 64, 73, 51, 88][i % 5]}%"></i>`).join('')}</div>`
const falha = (oque, acao = 'tentar') => `<div class="vazio" role="alert"><h2>${oque}</h2><p class="suave">O servidor não respondeu. Confira se ele está no ar e tente de novo.</p><button class="b borda" data-a="${acao}">Tentar de novo</button></div>`
ACOES.tentar = () => { S.estado = 'carregando'; desenhar(); setTimeout(() => { S.estado = null; desenhar() }, 700) }
