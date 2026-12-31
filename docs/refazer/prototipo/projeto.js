// A tela de trabalho.
const projeto = () => S.projetos.find(p => p.id === S.rota.projeto)
const rotasDoProjeto = () => S.rotas.filter(x => x.projectId === S.rota.projeto)
const rotaAberta = () => rotasDoProjeto().find(x => x.id === S.rota.rota)
const ativaDe = x => x.responses.find(y => y.id === x.activeResponseId)
const noEditor = x => x.responses.find(y => y.id === S.respostaNoEditor) || ativaDe(x)
const textoDe = y => S.rascunhos[y.id] ?? y.body
const suja = y => S.rascunhos[y.id] !== undefined && S.rascunhos[y.id] !== y.body
const sujasDe = x => x ? x.responses.filter(suja) : []
const endereco = x => ENDERECO + projeto().token + x.path
// Chamada de rota apagada também vem sem routeId, mas não é 404.
const semRota = c => !c.routeId && c.statusCode === 404
const abertaNaTela = () => rotaAberta() && !(largura() === 'celular' && S.trilho === 'chamadas')
const chama = (id) => S.pulso?.rota === id

TELAS.projeto = () => {
  const p = projeto(), l = largura(), x = rotaAberta(), detalhe = S.chamadas.find(c => c.id === S.chamadaId)
  if (S.estado === 'erro') return `<div class="projeto">${barra(tituloProjeto(p))}<main class="papel">${falha('Não foi possível carregar o projeto')}</main></div>`
  if (S.estado === 'carregando') return `<div class="projeto" aria-busy="true">${barra(tituloProjeto(p))}<p class="so-leitor" role="status">Carregando projeto</p><div class="mesa"><div class="col">${espera(6)}</div><div class="col papel no-cel">${espera(5)}</div>${l === 'mesa' ? `<div class="col">${espera(8)}</div>` : ''}</div></div>`
  const esquerda = l === 'mesa' || S.trilho === 'rotas' ? colunaRotas : colunaChamadas
  let colunas
  if (l === 'mesa') colunas = colunaRotas() + centro(x) + colunaChamadas(detalhe)
  else if (l === 'tablet') colunas = `<section class="col" data-k="esq" aria-label="Rotas e chamadas">${trilho()}${esquerda()}</section>${detalhe && S.trilho === 'chamadas' ? `<main class="col papel" data-k="det">${detalheChamada(detalhe)}</main>` : centro(x)}`
  else colunas = S.trilho === 'chamadas' ? `<main class="col" data-k="cham">${detalhe ? detalheChamada(detalhe) : colunaChamadas()}</main>` : x ? centro(x) : `<main class="col" data-k="lista">${colunaRotas()}</main>`
  return `<div class="projeto">${l === 'celular' && (S.trilho === 'rotas' ? x : detalhe) ? '' : barra(tituloProjeto(p))}
    <div class="mesa ${detalhe && l === 'mesa' ? 'com-detalhe' : ''}" data-k="mesa">${colunas}</div>${l === 'celular' ? `<nav aria-label="Áreas do projeto">${trilho()}</nav>` : ''}</div>`
}
const tituloProjeto = p => `<span class="risco no-cel"></span><${abertaNaTela() ? 'span' : 'h1 tabindex="-1"'} class="nome-projeto">${esc(p.name)}</${abertaNaTela() ? 'span' : 'h1'}>
  <button class="endereco" data-a="copiarBase" title="Copiar endereço do projeto"><span class="so-leitor">Copiar endereço do projeto</span><code>${esc(ENDERECO + p.token)}</code>${icone('copiar')}</button><span class="cresce"></span>
  <a class="b icone" href="#/projeto/${p.id}/configuracoes" aria-label="Configurações do projeto" title="Configurações do projeto">${icone('ajustes')}</a>`
ACOES.copiarBase = () => copiar(ENDERECO + projeto().token, 'Endereço')

const trilho = () => `<div class="abas trilho" role="tablist" aria-label="Rotas ou chamadas" data-k="trilho">${[['rotas', 'Rotas'], ['chamadas', 'Chamadas']].map(([k, t]) =>
  `<button class="aba" role="tab" aria-selected="${S.trilho === k}" tabindex="${S.trilho === k ? 0 : -1}" data-a="trilho" data-v="${k}">${t}${k === 'chamadas' && S.novas ? `<small>${S.novas} ${S.novas === 1 ? 'nova' : 'novas'}</small>` : ''}</button>`).join('')}</div>`
ACOES.trilho = el => { if (el.dataset.v === S.trilho && S.trilho === 'rotas' && largura() === 'celular' && S.rota.rota) return ir(`/projeto/${S.rota.projeto}`); S.trilho = el.dataset.v; if (S.trilho === 'chamadas') S.novas = 0; else S.chamadaId = null; scrollTo(0, 0) }

/* ---------- Rotas ---------- */
const filtradas = () => { const f = S.filtro.trim().toLowerCase(); return rotasDoProjeto().filter(x => !f || `${x.method} ${x.path} ${x.name}`.toLowerCase().includes(f)) }
function colunaRotas() {
  const todas = rotasDoProjeto(), lista = filtradas()
  return `<nav class="col" aria-label="Rotas" data-k="rotas"><div class="col-topo"><h2 class="cresce">Rotas</h2><button class="b borda" data-a="novaRota">${icone('mais')}Nova rota</button></div>
    ${todas.length > 5 ? `<div class="filtro"><input class="c" type="search" id="filtro" placeholder="Filtrar rotas" aria-label="Filtrar rotas" value="${esc(S.filtro)}" autocomplete="off"></div>` : ''}
    <div class="rolagem">${!todas.length ? `<div class="vazio estreito"><p class="suave">Este projeto ainda não tem rotas.</p>${largura() === 'celular' ? convite() : ''}</div>` : !lista.length ? `<div class="vazio estreito"><p>Nenhuma rota com “${esc(S.filtro)}”.</p><button class="b borda" data-a="limparFiltro">Limpar filtro</button></div>` : ''}
    <ul class="rotas">${lista.map(x => { const at = ativaDe(x), atual = x.id === S.rota.rota; return `<li class="rota ${atual ? 'atual' : ''}" data-k="r${x.id}" data-rota="${x.id}" ${S.filtro || largura() === 'celular' ? '' : 'draggable="true"'}>
      <span class="pega">${icone('pega')}</span><a href="#/projeto/${x.projectId}/rota/${x.id}" ${atual ? 'aria-current="page"' : ''} title="${esc(x.name)}" draggable="false">
      <span class="met">${x.method}</span><span class="cam">${caminho(x.path)}${sujasDe(x).length ? '<span class="pendente">corpo não salvo</span>' : ''}</span>
      <span class="agora">${chama(x.id) ? olho(true, 'pequeno canta') : ''}<span class="so-leitor">respondendo</span>${status(at.statusCode)}</span></a></li>` }).join('')}</ul></div></nav>`
}
AO_DIGITAR.filtro = v => { S.filtro = v; desenhar() }
ACOES.limparFiltro = () => { S.filtro = ''; desenhar(); $('#filtro').value = ''; $('#filtro').focus() }

function mover(id, passo) {
  const l = rotasDoProjeto(), i = l.findIndex(x => x.id === id), k = i + passo
  if (k < 0 || k >= l.length) return falar(passo < 0 ? 'Já é a primeira rota' : 'Já é a última rota')
  soltar(id, l[k].id, passo > 0)
  falar(`${l[i].method} ${l[i].path}, posição ${k + 1} de ${l.length}`)
}
function soltar(id, sobre, depois = false) {
  if (id === sobre) return
  const x = S.rotas.find(r => r.id === id); S.rotas = S.rotas.filter(r => r !== x)
  S.rotas.splice(S.rotas.findIndex(r => r.id === sobre) + (depois ? 1 : 0), 0, x); desenhar()
}
let arrastada
document.addEventListener('dragstart', e => { const li = e.target.closest?.('.rota'); if (li) { arrastada = +li.dataset.rota; e.dataTransfer.effectAllowed = 'move' } })
document.addEventListener('dragover', e => { const li = e.target.closest?.('.rota'); if (!arrastada || !li) return; e.preventDefault(); document.querySelectorAll('.alvo-solta').forEach(n => n.classList.remove('alvo-solta')); li.classList.add('alvo-solta') })
document.addEventListener('drop', e => { const li = e.target.closest?.('.rota'); if (arrastada && li) { e.preventDefault(); soltar(arrastada, +li.dataset.rota) } arrastada = null })
document.addEventListener('dragend', () => { arrastada = null; desenhar() })

/* ---------- Rota aberta ---------- */
const convite = () => `<h2>Crie a primeira rota</h2><p class="suave">Escolha um método e um caminho. Ela já nasce respondendo 200, e você troca a resposta quando quiser.</p>
  <div class="fila"><button class="b cheio" data-a="novaRota">Nova rota</button><button class="b borda" data-a="importarAqui">Importar arquivo</button></div>
  <p class="suave">Ou aponte seu aplicativo para o endereço abaixo: cada chamada aparece em Chamadas, e dali você cria a rota.</p>
  <button class="endereco" style="display:flex;background:var(--asa);max-width:100%" data-a="copiarBase"><span class="so-leitor">Copiar endereço do projeto</span><code>${esc(ENDERECO + projeto().token)}</code>${icone('copiar')}</button>`

function centro(x) {
  if (!x) return `<main class="col papel" data-k="centro"><div class="vazio">${rotasDoProjeto().length ? '<h2>Nenhuma rota aberta</h2><p class="suave">Escolha uma rota na lista para trocar a resposta.</p>' : convite()}</div></main>`
  const at = ativaDe(x), ed = noEditor(x)
  const ajustes = [x.delay && `${x.delay} ms`, x.authType !== 'none' && x.authType, Object.keys(x.headers).length && `${Object.keys(x.headers).length} cab.`].filter(Boolean).join(', ')
  return `<main class="col papel" data-k="centro"><div class="cab-rota"><button class="b icone so-cel" data-a="voltarRotas" aria-label="Voltar para rotas">${icone('voltar')}</button>
      <div class="cresce"><h1 tabindex="-1" id="titulo-rota"><span class="met">${x.method}</span> ${caminho(x.path)}</h1><p>${esc(x.name)}</p></div>
      <button class="b borda no-cel" data-a="copiarEndereco">${icone('copiar')}Copiar endereço</button>
      ${botaoMenu('rota', 'Mais ações da rota', [['Copiar endereço', 'copiarEndereco'], ['Copiar como curl', 'copiarCurl'], ['Duplicar rota', 'duplicarRota'], ['Mover para cima<kbd class="no-cel">Alt ↑</kbd>', 'subir'], ['Mover para baixo<kbd class="no-cel">Alt ↓</kbd>', 'descer'], ['Apagar rota', 'apagarRota', 'perigo']])}</div>
    <div class="sub-topo"><h2 id="t-resp">Respostas</h2><button class="b" data-a="novaResposta">${icone('mais')}Nova resposta</button></div>
    <ul class="respostas" aria-labelledby="t-resp">${x.responses.map((y, i) => { const viva = y === at; return `<li class="resposta ${viva ? 'viva' : ''}" data-k="y${y.id}">
      <button class="troca" data-a="trocar" data-id="${y.id}" aria-pressed="${viva}">${olho(viva, viva && chama(x.id) ? 'canta' : '')}${status(y.statusCode)}<span class="nm">${esc(nomeDe(y))}${suja(y) ? '<span class="pendente">corpo não salvo</span>' : ''}</span>
      <span class="diz ${viva ? '' : 'tam'}">${viva ? 'respondendo' : tamanho(y.body)}</span></button>
      <button class="b editar" data-a="editar" data-id="${y.id}" aria-label="${S.aba === 'corpo' && y === ed ? 'Editando' : 'Editar'} ${y.statusCode} ${esc(y.name)}" ${S.aba === 'corpo' && y === ed ? 'aria-current="true"' : ''}>${S.aba === 'corpo' && y === ed ? 'Editando' : 'Editar'}</button></li>` }).join('')}</ul>
    <div class="abas" role="tablist" aria-label="Rota">${[['corpo', 'Corpo'], ['testar', 'Testar'], ['ajustes', 'Ajustes']].map(([k, t]) => `<button class="aba" role="tab" id="aba-${k}" aria-controls="painel" aria-selected="${S.aba === k}" tabindex="${S.aba === k ? 0 : -1}" data-a="aba" data-v="${k}">${t}${k === 'ajustes' && ajustes ? `<small>${esc(ajustes)}</small>` : ''}</button>`).join('')}</div>
    <div class="painel ${S.aba === 'corpo' ? '' : 'rolagem'}" id="painel" role="tabpanel" aria-labelledby="aba-${S.aba}" data-k="p-${S.aba}-${S.aba === 'corpo' ? ed.id : x.id}">${{ corpo: painelCorpo, testar: painelTestar, ajustes: painelAjustes }[S.aba](x, ed)}</div></main>`
}
ACOES.voltarRotas = () => ir(`/projeto/${S.rota.projeto}`)
ACOES.aba = el => { S.aba = el.dataset.v; S.erros = {} }
ACOES.trocar = el => trocar(+el.dataset.id)
function trocar(id) {
  const x = rotaAberta(), y = x?.responses.find(r => r.id === id); if (!y || y.id === x.activeResponseId) return
  const editando = noEditor(x)
  x.activeResponseId = id
  // O editor acompanha a troca, menos se houver texto não salvo nele.
  S.respostaNoEditor = suja(editando) ? editando.id : id
  falar(`Respondendo ${y.statusCode}, ${nomeDe(y)}`); desenhar()
}
ACOES.editar = el => { S.aba = 'corpo'; S.respostaNoEditor = +el.dataset.id; desenhar(); if (largura() === 'celular') $('.abas:not(.trilho)').scrollIntoView(); else $('#corpo')?.focus() }
ACOES.copiarEndereco = () => { S.menu = null; copiar(endereco(rotaAberta()), 'Endereço') }
const curl = x => [`curl -X ${x.method} '${endereco(x)}'`, x.authType === 'bearer' && `-H 'Authorization: Bearer ${x.authValue}'`, x.authType === 'basic' && `-u '${x.authValue}'`].filter(Boolean).join(' \\\n  ')
ACOES.copiarCurl = () => { S.menu = null; copiar(curl(rotaAberta()), 'Comando curl') }
ACOES.subir = () => { S.menu = null; mover(S.rota.rota, -1) }
ACOES.descer = () => { S.menu = null; mover(S.rota.rota, 1) }
ACOES.duplicarRota = () => {
  const x = rotaAberta(); let path = x.path + '-copy', n = 2
  while (S.rotas.some(r => r.path === path && r.method === x.method)) path = `${x.path}-copy-${n++}`
  const responses = x.responses.map(y => ({ ...y, id: novoId() })), nova = { ...x, id: novoId(), path, responses, activeResponseId: responses[x.responses.indexOf(ativaDe(x))].id }
  S.rotas.splice(S.rotas.indexOf(x) + 1, 0, nova); S.menu = null; ir(`/projeto/${x.projectId}/rota/${nova.id}`); avisar('Rota duplicada')
}
ACOES.apagarRota = () => {
  const x = rotaAberta(), i = S.rotas.indexOf(x), l = rotasDoProjeto(), viz = l[l.indexOf(x) + 1] || l[l.indexOf(x) - 1]
  S.menu = null; S.rotas = S.rotas.filter(r => r !== x)
  S.rota.rota = null; ir(viz && largura() !== 'celular' ? `/projeto/${x.projectId}/rota/${viz.id}` : `/projeto/${x.projectId}`)
  avisar(`Rota ${x.path} apagada`, () => { S.rotas.splice(i, 0, x); ir(`/projeto/${x.projectId}/rota/${x.id}`) })
}
ACOES.novaResposta = () => abrir('resposta')
ACOES.apagarResposta = () => {
  const x = rotaAberta(), y = noEditor(x), i = x.responses.indexOf(y), era = x.activeResponseId === y.id
  if (x.responses.length === 1) return
  x.responses.splice(i, 1); if (era) x.activeResponseId = x.responses[0].id
  S.respostaNoEditor = null; S.menu = null
  avisar(era ? `Resposta apagada. Agora responde ${ativaDe(x).statusCode}` : 'Resposta apagada', () => { x.responses.splice(i, 0, y); if (era) x.activeResponseId = y.id; S.respostaNoEditor = y.id })
  $('.resposta.viva .editar')?.focus()
}

/* Corpo */
function painelCorpo(x, y) {
  const texto = textoDe(y), erro = erroJson(texto), pend = suja(y), linhas = texto.split('\n').length, viva = y.id === x.activeResponseId
  return `<div class="sobre-corpo"><div class="campo" style="width:76px"><label for="r-codigo">Código</label><input class="c mono" id="r-codigo" inputmode="numeric" maxlength="3" value="${y.statusCode}" ${S.erros['r-codigo'] ? 'aria-invalid="true" aria-describedby="r-codigo-erro"' : ''}></div>
      <div class="campo cresce"><label for="r-nome">Nome da resposta</label><input class="c" id="r-nome" maxlength="100" value="${esc(y.name)}" placeholder="Sem nome"></div>
      <button class="b icone" data-a="apagarResposta" aria-label="Apagar resposta" title="${x.responses.length === 1 ? 'A rota precisa de ao menos uma resposta' : 'Apagar resposta'}" ${x.responses.length === 1 ? 'disabled' : ''}>${icone('lixo')}</button></div>
    ${S.erros['r-codigo'] ? `<p class="erro-texto" id="r-codigo-erro" style="padding:0 24px 8px">${S.erros['r-codigo']}</p>` : ''}
    <div class="editor"><div class="num" aria-hidden="true">${Array.from({ length: linhas }, (_, i) => erro?.linha === i + 1 ? `<b>${i + 1}</b>` : i + 1).join('\n')}</div>
      <div class="area"><pre aria-hidden="true">${pintar(texto)}\n</pre><textarea id="corpo" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="Corpo da resposta ${y.statusCode} ${esc(y.name)}" aria-describedby="corpo-estado">${esc(texto)}</textarea></div></div>
    <div class="rodape-corpo ${pend ? 'sujo' : ''}"><div class="cresce" id="corpo-estado">${pend ? `<strong>Não salvo.</strong> ${viva ? 'A rota ainda responde com o corpo anterior. ' : ''}` : ''}${erro ? `<span class="erro-texto">JSON inválido ${erro.fim ? 'no fim do texto' : `na linha ${erro.linha}`}.</span> <button class="elo" data-a="irErro">Ir até o erro</button>` : pend ? '' : `<span class="suave">${texto.trim() ? `JSON válido, ${tamanho(texto)}` : 'Resposta sem corpo'}</span>`}</div>
      <div class="acoes-corpo"><button class="b" data-a="formatar" ${erro || !texto.trim() ? 'disabled' : ''}>Formatar</button>
      ${pend ? `<button class="b" data-a="descartar">Descartar</button>` : ''}<button class="b cheio" data-a="salvar" ${pend ? '' : 'disabled'} title="Ctrl S">Salvar corpo</button></div></div>`
}
AO_DIGITAR.corpo = v => { S.rascunhos[noEditor(rotaAberta()).id] = v; $('#corpo').dataset.v = v; desenhar() }
AO_MUDAR['r-nome'] = v => { noEditor(rotaAberta()).name = v.trim(); falar('Nome salvo') }
AO_MUDAR['r-codigo'] = v => { if (!/^[2-5]\d\d$/.test(v)) { S.erros['r-codigo'] = 'Use um código de 200 a 599.'; return } delete S.erros['r-codigo']; noEditor(rotaAberta()).statusCode = +v; falar('Código salvo') }
function salvar() {
  const x = rotaAberta(); if (!x) return; const y = noEditor(x); if (!suja(y)) return
  y.body = S.rascunhos[y.id]; delete S.rascunhos[y.id]; avisar('Corpo salvo')
  if (document.activeElement === document.body) $('#corpo')?.focus()
}
ACOES.salvar = () => { salvar(); $('#corpo')?.focus() }
ACOES.descartar = () => { const y = noEditor(rotaAberta()), t = S.rascunhos[y.id]; delete S.rascunhos[y.id]; avisar('Alterações descartadas', () => { S.rascunhos[y.id] = t }); $('#corpo')?.focus() }
ACOES.formatar = () => { const y = noEditor(rotaAberta()); S.rascunhos[y.id] = j(JSON.parse(textoDe(y))); if (!suja(y)) delete S.rascunhos[y.id]; falar('Formatado') }
ACOES.irErro = () => { const e = erroJson(textoDe(noEditor(rotaAberta()))), c = $('#corpo'); c.focus(); c.setSelectionRange(e.pos, e.pos + 1); $('.editor').scrollTop = (e.linha - 4) * 20 }

/* Testar */
function painelTestar(x) {
  const t = S.teste[x.id] ??= { params: {}, query: '', corpo: ['POST', 'PUT', 'PATCH'].includes(x.method) ? '{\n  \n}' : '' }, ps = [...x.path.matchAll(/:(\w+)/g)].map(m => m[1]), saida = t.saida
  return `<div class="formulario"><form id="f-testar" class="formulario" style="padding:0" novalidate>
      ${ps.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">${ps.map(p => campo(`p-${p}`, `:${p}`, t.params[p] ?? '', { mono: true, extra: 'autocomplete="off"' })).join('')}</div>` : ''}
      ${campo('t-query', 'Parâmetros da URL', t.query, { mono: true, extra: 'placeholder="pagina=1&amp;ordem=preco" autocomplete="off"' })}
      ${['POST', 'PUT', 'PATCH', 'DELETE'].includes(x.method) ? `<div class="campo"><label for="t-corpo">Corpo enviado</label><textarea class="c mono" id="t-corpo" rows="4" spellcheck="false">${esc(t.corpo)}</textarea></div>` : ''}
      ${sujasDe(x).length ? '<p class="suave">O teste usa os corpos salvos, não o que ainda está no editor.</p>' : ''}
      ${x.authType !== 'none' ? `<p class="suave">A autenticação ${x.authType} da rota vai junto.</p>` : ''}
      <div class="fila"><button class="b cheio" ${t.indo ? 'disabled' : ''} title="Ctrl Enter">${t.indo ? 'Chamando…' : 'Fazer chamada'}</button><button class="b" type="button" data-a="copiarCurl">Copiar como curl</button></div></form>
    ${saida ? `<section class="bloco" id="resultado" aria-label="Resultado"><div class="veredito" role="status">${status(saida.statusCode)}<strong>${esc(saida.nome)}</strong><span class="suave">${saida.ms} ms, ${tamanho(saida.body)}</span></div>
      ${saida.body ? `<pre class="saida" tabindex="0" aria-label="Corpo recebido">${pintar(saida.body)}</pre>` : '<p class="suave">Resposta sem corpo.</p>'}</section>` : ''}</div>`
}
AO_ENVIAR['f-testar'] = () => {
  const x = rotaAberta(), t = S.teste[x.id]; S.erros = {}
  const ps = [...x.path.matchAll(/:(\w+)/g)].map(m => m[1]); ps.forEach(p => { t.params[p] = $(`#p-${p}`).value.trim(); if (!t.params[p]) S.erros[`p-${p}`] = 'Preencha para chamar.' })
  t.query = $('#t-query').value.replace(/^\?/, ''); if ($('#t-corpo')) t.corpo = $('#t-corpo').value
  if (Object.keys(S.erros).length) { desenhar(); return $('[aria-invalid=true]').focus() }
  t.indo = true; desenhar()
  setTimeout(() => {
    const at = ativaDe(x), ms = x.delay + 3; t.indo = false; t.saida = { statusCode: at.statusCode, nome: nomeDe(at), ms, body: at.body }
    setTimeout(() => $('#resultado')?.scrollIntoView({ block: 'nearest' }), 0)
    chegou({ routeId: x.id, method: x.method, path: x.path.replace(/:(\w+)/g, (_, p) => encodeURIComponent(t.params[p])), query: t.query, statusCode: at.statusCode, durationMs: ms, requestBody: t.corpo || null, responseBody: at.body, requestHeaders: cab(x.authType !== 'none' ? { authorization: '•••' } : {}) })
  }, x.delay + 60)
}

/* Ajustes: cada campo vale ao sair dele */
function painelAjustes(x) {
  const hs = Object.entries(x.headers), linhas = S.cabNovo ? [...hs, ['', '']] : hs
  return `<div class="formulario"><div class="dupla">${escolheMetodo('a-metodo', x.method)}${campo('a-caminho', 'Caminho', x.path, { mono: true, dica: 'Use :nome para um trecho que varia, como /pedidos/:id', extra: 'autocomplete="off" spellcheck="false"' })}</div>
    ${campo('a-nome', 'Nome da rota', x.name, { extra: 'maxlength="100"' })}
    ${campo('a-atraso', 'Atraso, em ms', x.delay, { extra: 'inputmode="numeric" style="max-width:132px"', dica: 'Espera antes de responder, até 30000.' })}
    <fieldset class="bloco" style="border:0;padding:0;margin:0;justify-items:start"><legend class="rotulo" style="padding:0 0 4px">Autenticação</legend><div class="opcoes">${[['none', 'Nenhuma'], ['bearer', 'Bearer'], ['basic', 'Basic']].map(([v, t]) => `<label><input type="radio" name="a-auth" value="${v}" ${x.authType === v ? 'checked' : ''}>${t}</label>`).join('')}</div>
      ${x.authType === 'none' ? '' : campo('a-valor', x.authType === 'bearer' ? 'Token aceito' : 'Usuário e senha aceitos', x.authValue, { mono: true, dica: x.authType === 'bearer' ? 'Chamadas sem esse token recebem 401.' : 'No formato usuario:senha. Chamadas sem eles recebem 401.' })}</fieldset>
    <section aria-labelledby="t-cab"><div class="bloco-topo"><h3 id="t-cab">Cabeçalhos da resposta</h3><button class="b" data-a="novoCabecalho">${icone('mais')}Cabeçalho</button></div>
      ${linhas.length ? linhas.map(([k, v], i) => `<div class="par" data-k="h${i}"><input class="c mono" data-cab="${i}" data-lado="k" aria-label="Nome do cabeçalho ${i + 1}" placeholder="X-Nome" value="${esc(k)}"><input class="c mono" data-cab="${i}" data-lado="v" aria-label="Valor do cabeçalho ${i + 1}" placeholder="valor" value="${esc(v)}"><button class="b icone" data-a="tirarCabecalho" data-i="${i}" aria-label="Tirar cabeçalho ${esc(k)}">${icone('fechar')}</button></div>`).join('') : '<p class="suave">Só os padrões: Content-Type e CORS aberto.</p>'}</section></div>`
}
const mesmaForma = (a, b) => a.replace(/:\w+/g, ':').replace(/\/$/, '') === b.replace(/:\w+/g, ':').replace(/\/$/, '')
const repetida = (method, path, fora) => rotasDoProjeto().some(r => r.id !== fora && r.method === method && mesmaForma(r.path, path))
AO_MUDAR['a-metodo'] = v => { const x = rotaAberta(); if (repetida(v, x.path, x.id)) { S.erros['a-caminho'] = `Já existe ${v} ${esc(x.path)}.`; return } S.erros = {}; x.method = v; falar('Método salvo') }
AO_MUDAR['a-caminho'] = v => { const x = rotaAberta(), p = '/' + v.trim().replace(/^\/+/, ''); if (repetida(x.method, p, x.id)) { S.erros['a-caminho'] = `Já existe ${x.method} ${esc(p)}. Escolha outro caminho.`; return } S.erros = {}; x.path = p; falar('Caminho salvo') }
AO_MUDAR['a-nome'] = v => { rotaAberta().name = v.trim(); falar('Nome salvo') }
AO_MUDAR['a-atraso'] = v => { if (!/^\d+$/.test(v) || +v > 30000) { S.erros['a-atraso'] = 'Use um número de 0 a 30000.'; return } delete S.erros['a-atraso']; rotaAberta().delay = +v; falar('Atraso salvo') }
AO_MUDAR['a-valor'] = v => { rotaAberta().authValue = v; falar('Autenticação salva') }
AO_MUDAR['a-auth'] = v => { rotaAberta().authType = v; falar('Autenticação salva') }
ACOES.novoCabecalho = () => { S.cabNovo = true; desenhar(); const l = document.querySelectorAll('[data-lado=k]'); l[l.length - 1].focus() }
ACOES.tirarCabecalho = el => { const x = rotaAberta(), hs = Object.entries(x.headers), i = +el.dataset.i; if (i >= hs.length) S.cabNovo = false; else { const antes = x.headers; x.headers = Object.fromEntries(hs.filter((_, k) => k !== i)); avisar('Cabeçalho retirado', () => { x.headers = antes }) } }
function lerCabecalhos() { const x = rotaAberta(), v = {}; document.querySelectorAll('.par').forEach(p => { const [k, w] = p.querySelectorAll('input'); if (k.value.trim()) v[k.value.trim()] = w.value }); if (Object.keys(v).length > Object.keys(x.headers).length) S.cabNovo = false; x.headers = v; falar('Cabeçalhos salvos') }

/* ---------- Chamadas ---------- */
const chamadasVisiveis = () => S.rota.projeto !== 1 ? [] : S.chamadas.filter(c => !S.soDaRota || c.routeId === S.rota.rota)
function colunaChamadas(detalhe) {
  if (detalhe) return `<section class="col" aria-label="Chamada" data-k="chamadas">${detalheChamada(detalhe)}</section>`
  const l = chamadasVisiveis(), x = rotaAberta()
  return `<section class="col" aria-label="Chamadas" data-k="chamadas"><div class="col-topo"><h2 class="t-chamadas">Chamadas</h2><span class="suave cresce" style="font-size:14px;white-space:nowrap">${S.estado === 'reconectando' ? '' : 'ao vivo'}</span>
      ${x ? `<label class="chave" style="font-size:14px"><input type="checkbox" id="so-rota" ${S.soDaRota ? 'checked' : ''}>Só desta rota</label>` : ''}
      <button class="b icone" data-a="limparChamadas" aria-label="Limpar chamadas" title="Limpar chamadas" ${l.length ? '' : 'disabled'}>${icone('lixo')}</button></div>
    ${S.estado === 'reconectando' ? '<p class="suave reconectando" role="status">Reconectando… As chamadas voltam a aparecer quando o servidor responder.</p>' : ''}
    <div class="rolagem" id="rol-chamadas">${S.novas && largura() !== 'celular' && S.rolado ? `<button class="b cheio novas" data-a="verNovas">${S.novas} ${S.novas === 1 ? 'chamada nova' : 'chamadas novas'}</button>` : ''}
    ${l.length ? `<ul class="chamadas">${l.map(c => `<li class="chamada" data-k="c${c.id}"><button ${c.id === S.chamadaId ? 'aria-current="true"' : ''} data-a="verChamada" data-id="${c.id}">${status(c.statusCode)}<span class="met">${c.method}</span><span class="cam">${esc(c.path)}</span><time>${c.hora}</time></button>
      ${semRota(c) ? `<div class="sem-rota">Sem rota.<button class="b elo" data-a="criarDaChamada" data-id="${c.id}" aria-label="Criar rota para ${c.method} ${esc(c.path)}">Criar rota</button></div>` : ''}</li>`).join('')}</ul>`
      : `<div class="vazio estreito"><p>${S.soDaRota && S.rota.projeto === 1 ? 'Nenhuma chamada para esta rota ainda.' : 'Nenhuma chamada ainda.'}</p><p class="suave">Elas aparecem aqui assim que seu aplicativo usar o endereço do projeto.</p></div>`}</div></section>`
}
function detalheChamada(c) {
  const h = largura() === 'mesa' ? 'h3' : 'h2'
  const x = S.rotas.find(r => r.id === c.routeId), l = chamadasVisiveis(), i = l.indexOf(c)
  const corpo = (t, corte) => t ? `<pre class="saida" tabindex="0">${pintar(t)}</pre>${corte ? '<p class="suave">Cortado em 64 KB.</p>' : ''}` : '<p class="suave">Sem corpo.</p>'
  return `<div class="col-topo"><button class="b icone" data-a="fecharChamada" aria-label="Voltar para chamadas">${icone('voltar')}</button><${largura() !== 'mesa' ? 'h1' : 'h2'} class="cresce titulo-chamada"><span class="no-cel">Chamada das </span>${c.hora}</${largura() !== 'mesa' ? 'h1' : 'h2'}>
      <button class="b" data-a="outraChamada" data-p="-1" ${i <= 0 ? 'disabled' : ''}>Mais nova</button><button class="b" data-a="outraChamada" data-p="1" ${i >= l.length - 1 ? 'disabled' : ''}>Mais antiga</button></div>
    <div class="rolagem" data-k="d${c.id}"><div class="detalhe"><div class="bloco"><p class="quebra"><span class="met">${c.method}</span> <code>${esc(c.path)}</code></p><div class="veredito">${status(c.statusCode)}<span class="suave">${c.durationMs} ms</span>
        ${x ? `<a href="#/projeto/${x.projectId}/rota/${x.id}">Abrir rota</a>` : ''}</div>
        ${semRota(c) ? `<div class="fila"><span>Nenhuma rota atende este caminho.</span><button class="b cheio" data-a="criarDaChamada" data-id="${c.id}">Criar rota</button></div>` : ''}</div>
      ${c.query ? `<section class="bloco"><${h}>Parâmetros</${h}><dl class="lista-cab">${[...new URLSearchParams(c.query)].map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>` : ''}
      <section class="bloco"><div class="bloco-topo"><${h}>Corpo recebido</${h}></div>${corpo(c.requestBody, c.requestTruncated)}</section>
      <section class="bloco"><div class="bloco-topo"><${h}>Corpo respondido</${h}></div>${corpo(c.responseBody, c.responseTruncated)}</section>
      <section class="bloco"><${h}>Cabeçalhos recebidos</${h}><dl class="lista-cab">${Object.entries(c.requestHeaders).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === '•••' ? '<span aria-label="valor oculto">•••</span>' : esc(v)}</dd>`).join('')}</dl></section></div></div>`
}
let chamadaDeOrigem
ACOES.verChamada = el => { chamadaDeOrigem = +el.dataset.id; S.chamadaId = chamadaDeOrigem; desenhar(); $('[data-a=fecharChamada]').focus({ preventScroll: true }); if (largura() === 'celular') scrollTo(0, 0) }
ACOES.fecharChamada = () => { const id = S.chamadaId; S.chamadaId = null; desenhar(); $(`[data-a=verChamada][data-id="${id}"]`)?.focus() }
ACOES.outraChamada = el => { const l = chamadasVisiveis(); S.chamadaId = l[l.findIndex(c => c.id === S.chamadaId) + +el.dataset.p]?.id ?? S.chamadaId }
ACOES.limparChamadas = () => abrir('limpar')
ACOES.verNovas = () => { $('#rol-chamadas').scrollTop = 0; S.novas = 0; S.rolado = false }
ACOES.criarDaChamada = el => { const c = S.chamadas.find(x => x.id === +el.dataset.id); abrir('rota', { method: c.method, path: c.path, daChamada: true }) }
AO_MUDAR['so-rota'] = v => { S.soDaRota = v }

function chegou(c) {
  const nova = { id: novoId(), hora: new Date().toLocaleTimeString('pt-BR'), query: '', requestHeaders: cab(), requestBody: null, ...c }
  const rol = $('#rol-chamadas'), topo = rol?.scrollTop || 0, antes = rol?.scrollHeight
  S.rolado = topo > 20; if (S.rolado || (largura() !== 'mesa' && S.trilho === 'rotas')) S.novas++
  S.chamadas = [nova, ...S.chamadas].slice(0, 500)
  if (c.routeId) { S.pulso = { rota: c.routeId }; clearTimeout(chegou.t); chegou.t = setTimeout(() => { S.pulso = null; desenhar() }, 1600) }
  desenhar(); if (S.rolado && rol) rol.scrollTop = topo + rol.scrollHeight - antes
}

/* ---------- Diálogos desta tela ---------- */
const parece = s => /^(\d+|[0-9a-f-]{16,})$/i.test(s)
const comParametro = p => { let n = 0; return p.split('/').map(s => parece(s) ? `:id${n++ ? n : ''}` : s).join('/') }
DIALOGOS.rota = d => `<form class="dlg" id="f-rota" novalidate><h2 id="dlg-t">${d.daChamada ? 'Criar rota a partir da chamada' : 'Nova rota'}</h2>
  <div class="dupla">${escolheMetodo('n-metodo', d.method || 'GET')}${campo('n-caminho', 'Caminho', d.path || '/', { mono: true, dica: 'Use :nome para um trecho que varia, como /pedidos/:id', extra: 'data-foco autocomplete="off" spellcheck="false"' })}</div>
  ${d.daChamada && comParametro(d.path) !== d.path ? `<button type="button" class="b borda" style="justify-self:start" data-a="usarParametro">Usar <code>${esc(comParametro(d.path))}</code></button>` : ''}
  <p class="suave">Ela começa respondendo 200 com <code>{}</code>.</p>
  <div class="acoes"><button type="button" class="b" data-a="fechar">Cancelar</button><button class="b cheio">Criar rota</button></div></form>`
ACOES.usarParametro = () => { S.dialogo.path = comParametro(S.dialogo.path); $('#n-caminho').value = S.dialogo.path; $('#n-caminho').focus() }
ACOES.novaRota = () => abrir('rota')
AO_ENVIAR['f-rota'] = () => {
  const method = $('#n-metodo').value, path = '/' + $('#n-caminho').value.trim().replace(/^\/+/, '')
  Object.assign(S.dialogo, { method, path })
  if (repetida(method, path)) { S.erros['n-caminho'] = `Já existe ${method} ${esc(path)}. Escolha outro caminho.`; desenhar(); return $('#n-caminho').focus() }
  const y = r(200, '', '{}'), x = rota(novoId(), method, path, '', [y], 0, { projectId: S.rota.projeto }); S.rotas.push(x)
  focoAntes = null; S.dialogo = null; S.trilho = 'rotas'; S.chamadaId = null; S.aba = 'corpo'; S.filtro = ''; ir(`/projeto/${x.projectId}/rota/${x.id}`); avisar('Rota criada')
}
DIALOGOS.resposta = () => `<form class="dlg" id="f-resposta" novalidate><h2 id="dlg-t">Nova resposta</h2><div class="dupla">${campo('nr-codigo', 'Código', '200', { mono: true, extra: 'data-foco inputmode="numeric" maxlength="3"' })}${campo('nr-nome', 'Nome', '', { extra: 'maxlength="100" placeholder="Ex.: Cartão recusado"' })}</div>
  <p class="suave">A rota continua respondendo como está. Para trocar, toque na resposta nova.</p><div class="acoes"><button type="button" class="b" data-a="fechar">Cancelar</button><button class="b cheio">Criar resposta</button></div></form>`
AO_ENVIAR['f-resposta'] = () => { const c = $('#nr-codigo').value; if (!/^[2-5]\d\d$/.test(c)) { S.erros['nr-codigo'] = 'De 200 a 599.'; desenhar(); return $('#nr-codigo').focus() } const y = r(+c, $('#nr-nome').value.trim(), '{}'); rotaAberta().responses.push(y); S.aba = 'corpo'; if (!sujasDe(rotaAberta()).length) S.respostaNoEditor = y.id; fechar(); avisar('Resposta criada'); $('#corpo')?.focus() }
DIALOGOS.limpar = () => `<div class="dlg"><h2 id="dlg-t">Limpar as chamadas do projeto?</h2><p>O histórico inteiro some, de todas as rotas. Não dá para desfazer.</p><div class="acoes"><button class="b" data-a="fechar" data-foco>Cancelar</button><button class="b cheio perigo" data-a="limparMesmo">Limpar chamadas</button></div></div>`
ACOES.limparMesmo = () => { S.chamadas = []; S.novas = 0; fechar(); avisar('Chamadas limpas') }
DIALOGOS.pendencia = d => `<div class="dlg"><h2 id="dlg-t">Salvar antes de sair?</h2><p>${d.sujas.length === 1 ? `O corpo de <strong>${d.sujas[0].statusCode} ${esc(d.sujas[0].name)}</strong> tem alterações não salvas.` : `${d.sujas.length} corpos desta rota têm alterações não salvas.`}</p>
  <div class="acoes"><button class="b" data-a="fechar">Continuar editando</button><button class="b" data-a="sairSemSalvar">Descartar</button><button class="b cheio" data-a="salvarESair" data-foco>Salvar e sair</button></div></div>`
const sairCom = salva => { const d = S.dialogo; d.sujas.forEach(y => { if (salva) y.body = S.rascunhos[y.id]; delete S.rascunhos[y.id] }); S.dialogo = null; focoAntes = null; ir(d.destino); if (salva) avisar('Corpo salvo') }
ACOES.sairSemSalvar = () => sairCom(false)
ACOES.salvarESair = () => sairCom(true)
