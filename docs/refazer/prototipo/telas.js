// Entrar, projetos, configurações, conta, busca, ajuda e importação.
const DEMO = [[200, 'Em estoque', produto], [404, 'Não existe', { erro: 'Produto não encontrado' }], [503, 'Fora do ar', { erro: 'Tente de novo em instantes' }]]
const entrada = (titulo, form, troca) => `<div class="entrada"><main><div class="dentro">${marca}<h1 tabindex="-1">${titulo}</h1>${S.erros.geral ? `<p class="erro-texto" role="alert">${S.erros.geral}</p>` : ''}${form}<p class="suave">${troca}</p></div></main>
  <aside aria-label="Demonstração"><div><p style="font-size:18px;max-width:42ch">A mesma rota, com a voz que você escolher. Toque em uma resposta.</p><p class="cam"><span class="met">GET</span> /produtos/42</p>
  <ul>${DEMO.map(([c, n], i) => `<li class="resposta ${S.demo === i ? 'viva' : ''}"><button class="troca" data-a="demo" data-i="${i}" aria-pressed="${S.demo === i}">${olho(S.demo === i)}${status(c)}<span class="nm">${n}</span>${S.demo === i ? '<span class="diz">respondendo</span>' : ''}</button></li>`).join('')}</ul>
  <pre class="saida">${pintar(j(DEMO[S.demo][2]))}</pre></div></aside></div>`
ACOES.demo = el => { S.demo = +el.dataset.i }
const senha = (id, rotulo, ac, dica) => `<div class="campo"><label for="${id}">${rotulo}</label><div class="senha"><input class="c" id="${id}" type="${S.verSenha ? 'text' : 'password'}" autocomplete="${ac}" ${S.erros[id] ? `aria-invalid="true" aria-describedby="${id}-erro"` : dica ? `aria-describedby="${id}-dica"` : ''}><button type="button" class="b" data-a="verSenha" aria-pressed="${!!S.verSenha}">${S.verSenha ? 'Ocultar' : 'Mostrar'}</button></div>${dica ? `<span class="dica" id="${id}-dica">${dica}</span>` : ''}${S.erros[id] ? `<span class="erro-texto" id="${id}-erro">${S.erros[id]}</span>` : ''}</div>`
ACOES.verSenha = () => { S.verSenha = !S.verSenha }
TELAS.entrar = () => entrada('Entrar', `<form id="f-entrar" novalidate>${campo('login', 'Usuário', '', { extra: 'autocomplete="username" autocapitalize="off"' })}${senha('senha', 'Senha', 'current-password')}<button class="b cheio">Entrar</button></form>`, 'Primeira vez aqui? <a href="#/criar-conta">Criar conta</a>')
TELAS.criar = () => entrada('Criar conta', `<form id="f-entrar" novalidate>${campo('nome', 'Nome', '', { extra: 'autocomplete="name"' })}${campo('login', 'Usuário', '', { extra: 'autocomplete="username" autocapitalize="off"' })}${senha('senha', 'Senha', 'new-password', 'Pelo menos 10 caracteres.')}<button class="b cheio">Criar conta</button></form>`, 'Já tem conta? <a href="#/entrar">Entrar</a>')
AO_ENVIAR['f-entrar'] = () => {
  S.erros = {}; if ($('#nome') && !$('#nome').value.trim()) S.erros.nome = 'Escreva seu nome.'; if (!$('#login').value.trim()) S.erros.login = 'Escreva seu usuário.'
  if (!$('#senha').value) S.erros.senha = 'Escreva sua senha.'; else if ($('#senha').value.length < 10) { if (S.rota.tela === 'criar') S.erros.senha = 'Use pelo menos 10 caracteres.'; else S.erros.geral = 'Usuário ou senha incorretos.' }
  if (Object.keys(S.erros).length) { desenhar(); return ($('[aria-invalid=true]') || $('#senha')).focus() } ir('/projetos')
}

TELAS.projetos = () => {
  const l = S.rota.vazio ? [] : S.projetos, conta = p => S.rotas.filter(x => x.projectId === p.id).length || (p.id === 2 ? 12 : 0)
  const corpo = S.estado === 'erro' ? falha('Não foi possível carregar os projetos') : S.estado === 'carregando' ? `<p class="so-leitor" role="status">Carregando projetos</p>${espera(5)}`
    : !l.length ? `<div class="vazio" style="padding-left:0"><h2>Nenhum projeto ainda</h2><p class="suave">Um projeto reúne as rotas de uma API e ganha um endereço só dele. Aponte seu aplicativo para esse endereço e escolha o que cada rota responde.</p><div class="fila"><button class="b cheio" data-a="novoProjeto">Criar projeto</button><button class="b borda" data-a="importar">Importar OpenAPI</button></div></div>`
      : `<div class="linha-projeto cabeca" aria-hidden="true"><span></span><span>Rotas</span><span>Chamadas em 24 h</span><span>Última chamada</span></div><ul>${l.map(p => { const n = conta(p); return `<li><a class="linha-projeto" href="#/projeto/${p.id}"><span><strong>${esc(p.name)}</strong><span class="suave">${esc(p.description || '')}</span></span>
        <span class="n">${n}<span class="so-cel">&nbsp;${n === 1 ? 'rota' : 'rotas'}</span><span class="so-leitor no-cel"> rotas</span></span><span class="n">${p.chamadas24h.toLocaleString('pt-BR')}<span class="so-cel">&nbsp;chamadas em 24 h</span><span class="so-leitor no-cel"> chamadas em 24 horas</span></span><span class="n suave">${p.ultima ? `<span class="so-cel">Última&nbsp;</span>${p.ultima}` : 'Nenhuma chamada'}</span></a></li>` }).join('')}</ul>`
  return `<div class="folha">${barra('<span class="cresce"></span>')}<main><div class="pagina"><div class="topo"><h1 class="cresce" tabindex="-1">Projetos</h1>${l.length && !S.estado ? `<button class="b borda" data-a="importar">Importar</button><button class="b cheio" data-a="novoProjeto">Novo projeto</button>` : ''}</div>${corpo}</div></main></div>`
}
ACOES.novoProjeto = () => abrir('projeto')
ACOES.importar = () => abrir('importar')
ACOES.importarAqui = () => abrir('importar', { aqui: true })
DIALOGOS.projeto = () => `<form class="dlg" id="f-projeto" novalidate><h2 id="dlg-t">Novo projeto</h2>${campo('np-nome', 'Nome', '', { extra: 'data-foco maxlength="100" autocomplete="off"' })}${campo('np-desc', 'Descrição, se quiser', '', { extra: 'maxlength="500" autocomplete="off"' })}
  <p class="suave">Já tem as rotas em um arquivo? <button type="button" class="elo" data-a="importar">Importar em vez disso</button></p><div class="acoes"><button type="button" class="b" data-a="fechar">Cancelar</button><button class="b cheio">Criar projeto</button></div></form>`
AO_ENVIAR['f-projeto'] = () => { const n = $('#np-nome').value.trim(); if (!n) { S.erros['np-nome'] = 'Dê um nome ao projeto.'; desenhar(); return $('#np-nome').focus() } const p = { id: novoId(), name: n, description: $('#np-desc').value.trim() || null, token: '07ab3c9d5e1f4286', chamadas24h: 0, ultima: null }; S.projetos = [p, ...S.projetos]; S.dialogo = null; ir(`/projeto/${p.id}`); avisar('Projeto criado') }

const EXEMPLO = 'openapi: 3.1.0\ninfo:\n  title: Loja virtual\npaths:\n  /produtos/{id}:\n    get:\n      responses:\n        "200":\n          description: Em estoque'
DIALOGOS.importar = d => d.pronto ? `<div class="dlg"><h2 id="dlg-t" tabindex="-1" data-foco>14 rotas criadas</h2>${d.aqui ? '' : '<p>No projeto <strong>Loja virtual (importada)</strong>.</p>'}
    <h3>2 puladas</h3><ul class="puladas" tabindex="0" aria-label="Rotas puladas"><li><span class="met">GET</span><code class="quebra">/produtos/{codigo}</code><span>Já existe uma rota GET com esse formato.</span></li><li><span class="met">TRACE</span><code class="quebra">/diagnostico</code><span>O método TRACE não é aceito.</span></li></ul>
    <div class="acoes"><button class="b cheio" data-a="abrirImportado">${d.aqui ? 'Ver rotas' : 'Abrir projeto'}</button></div></div>`
  : `<form class="dlg" id="f-importar" novalidate><h2 id="dlg-t">${d.aqui ? 'Importar rotas' : 'Importar projeto'}</h2><p class="suave">OpenAPI 3.0 ou 3.1, ou um arquivo exportado do Mockingbird. JSON ou YAML, até 5 MB.${d.aqui ? ' Rotas que já existem são mantidas como estão.' : ''}</p>
    <div class="arquivo"><button type="button" class="b borda" data-a="escolherArquivo" data-foco>Escolher arquivo</button><span class="suave no-cel">ou solte aqui</span>${d.arquivo ? `<span class="quebra">${d.arquivo}</span>` : ''}</div>
    <div class="campo"><label for="i-texto">Ou cole o conteúdo</label><textarea class="c mono" id="i-texto" rows="6" spellcheck="false" ${S.erros['i-texto'] ? 'aria-invalid="true" aria-describedby="i-erro"' : ''}>${esc(d.texto || '')}</textarea>${S.erros['i-texto'] ? `<span class="erro-texto" id="i-erro">${S.erros['i-texto']}</span>` : ''}</div>
    <div class="acoes"><button type="button" class="b" data-a="fechar">Cancelar</button><button class="b cheio">${d.indo ? 'Importando…' : d.aqui ? 'Importar rotas' : 'Importar projeto'}</button></div></form>`
ACOES.escolherArquivo = () => { S.dialogo.arquivo = 'loja-openapi.yaml'; S.dialogo.texto = EXEMPLO; S.erros = {}; desenhar(); $('#i-texto').value = EXEMPLO }
document.addEventListener('dragover', e => { const a = e.target.closest?.('.arquivo'); if (a) { e.preventDefault(); a.classList.add('sobre') } })
document.addEventListener('dragleave', e => e.target.closest?.('.arquivo')?.classList.remove('sobre'))
document.addEventListener('drop', async e => { const f = e.target.closest?.('.arquivo') && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); const t = await f.text(); Object.assign(S.dialogo, { arquivo: esc(f.name), texto: t }); S.erros = {}; desenhar(); $('#i-texto').value = t })
AO_ENVIAR['f-importar'] = () => { const t = $('#i-texto').value; S.dialogo.texto = t; if (!/openapi|mockingbird/.test(t)) { S.erros['i-texto'] = t.trim() ? 'Não reconheci o formato. Use OpenAPI 3 ou um arquivo exportado do Mockingbird.' : 'Escolha um arquivo ou cole o conteúdo.'; desenhar(); return $('#i-texto').focus() } S.dialogo.pronto = true; desenhar(); $('#dlg-t').focus() }
ACOES.abrirImportado = () => { const aqui = S.dialogo.aqui; fechar(); if (!aqui) ir('/projeto/1') }

const linhaSecao = (t, d, c) => `<section class="secao"><div><h2>${t}</h2><p>${d}</p></div><div>${c}</div></section>`
TELAS.config = () => {
  const p = projeto()
  return `<div class="folha">${barra(`<span class="risco no-cel"></span><a class="nome-projeto cresce" href="#/projeto/${p.id}">${esc(p.name)}</a>`)}<main><div class="pagina"><div class="topo"><h1 class="cresce" tabindex="-1">Configurações do projeto</h1><a class="b borda no-cel" href="#/projeto/${p.id}">Voltar às rotas</a></div>
  ${linhaSecao('Nome e descrição', 'Valem assim que você sai do campo.', campo('c-nome', 'Nome', p.name, { extra: 'maxlength="100"' }) + campo('c-desc', 'Descrição', p.description, { extra: 'maxlength="500"' }))}
  ${linhaSecao('Endereço', 'É o que seu aplicativo chama. Quem tem o endereço consegue chamar as rotas.', `<code class="caixa-end">${ENDERECO + p.token}</code><div class="fila"><button class="b borda" data-a="copiarBase">Copiar endereço</button><button class="b perigo" data-a="confirmar" data-v="trocar">Trocar endereço</button></div>`)}
  ${linhaSecao('Exportar', 'Um arquivo JSON com todas as rotas e respostas, inclusive os tokens de autenticação delas.', '<button class="b borda" data-a="exportar">Exportar projeto</button>')}
  ${linhaSecao('Importar rotas', 'De OpenAPI ou de outro projeto. Rotas que já existem não mudam.', '<button class="b borda" data-a="importarAqui">Importar arquivo</button>')}
  ${linhaSecao('Apagar projeto', 'Apaga rotas, respostas e chamadas. O endereço para de responder.', '<button class="b borda perigo" data-a="confirmar" data-v="apagar">Apagar projeto</button>')}</div></main></div>`
}
AO_MUDAR['c-nome'] = v => { if (!v.trim()) { S.erros['c-nome'] = 'Dê um nome ao projeto.'; return } S.erros = {}; projeto().name = v.trim(); avisar('Nome salvo') }
AO_MUDAR['c-desc'] = v => { projeto().description = v.trim() || null; avisar('Descrição salva') }
ACOES.exportar = () => { const p = projeto(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([j({ mockingbird: 1, name: p.name })], { type: 'application/json' })); a.download = 'loja-virtual.mockingbird.json'; a.click(); avisar('Projeto exportado') }
ACOES.confirmar = el => abrir('confirmar', { oque: el.dataset.v })
DIALOGOS.confirmar = d => { const p = projeto(), ap = d.oque === 'apagar', n = rotasDoProjeto().length; return `<form class="dlg" id="f-confirmar" novalidate><h2 id="dlg-t">${ap ? `Apagar ${esc(p.name)}?` : 'Trocar o endereço?'}</h2>
  <p>${ap ? `${n === 1 ? 'A rota, suas' : `As ${n} rotas, suas`} respostas e o histórico de chamadas somem de vez.` : 'O endereço atual para de responder na hora. Você precisa atualizar o aplicativo com o novo.'}</p>
  ${campo('conf', `Digite <strong>${esc(p.name)}</strong> para confirmar`, d.valor || '', { extra: 'data-foco autocomplete="off" autocapitalize="off"' })}
  <div class="acoes"><button type="button" class="b" data-a="fechar">Cancelar</button><button class="b cheio perigo" ${(d.valor || '').trim() === p.name ? '' : 'disabled'}>${ap ? 'Apagar projeto' : 'Trocar endereço'}</button></div></form>` }
AO_DIGITAR.conf = v => { S.dialogo.valor = v; desenhar() }
AO_ENVIAR['f-confirmar'] = () => { const p = projeto(), d = S.dialogo; if ((d.valor || '').trim() !== p.name) return; if (d.oque === 'apagar') { S.dialogo = null; S.projetos = S.projetos.filter(x => x !== p); ir('/projetos'); avisar('Projeto apagado') } else { p.token = '5d3e88a1c0f94b27'; fechar(); avisar('Endereço trocado') } }

const radios = (nome, atual, ops) => `<div class="opcoes">${ops.map(([v, t]) => `<label><input type="radio" name="${nome}" value="${v}" ${atual === v ? 'checked' : ''}>${t}</label>`).join('')}</div>`
TELAS.conta = () => `<div class="folha">${barra('<span class="cresce"></span>')}<main><div class="pagina"><div class="topo"><h1 class="cresce" tabindex="-1">Conta</h1></div>
  ${linhaSecao('Nome', 'Você entra com o usuário <strong>ana</strong>.', campo('u-nome', 'Nome', S.nome || 'Ana Souza', { extra: 'maxlength="100" autocomplete="name"' }))}
  ${linhaSecao('Aparência', 'Sistema acompanha o aparelho.', `<fieldset style="border:0;padding:0;margin:0"><legend class="rotulo" style="padding:0 0 4px">Tema</legend>${radios('u-tema', S.tema, [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Sistema']])}</fieldset><fieldset style="border:0;padding:0;margin:0"><legend class="rotulo" style="padding:0 0 4px">Idioma</legend>${radios('u-idioma', 'pt', [['pt', 'Português'], ['en', 'English']])}</fieldset>`)}
  ${linhaSecao('Teclado', 'Desligue se usa comandos de voz ou se eles atrapalham.', `<label class="chave"><input type="checkbox" id="u-soltas" ${S.soltas ? 'checked' : ''}>Atalhos de uma tecla só</label><button class="b borda" data-a="ajuda">Ver atalhos</button>`)}
  ${linhaSecao('Senha', 'Você continua conectado neste aparelho.', `<form id="f-senha" novalidate style="display:grid;gap:16px;width:100%;justify-items:start">${senha('s-atual', 'Senha atual', 'current-password').replace('class="campo"', 'class="campo" style="width:100%"')}${senha('s-nova', 'Senha nova', 'new-password', 'Pelo menos 10 caracteres.')}<button class="b borda">Trocar senha</button></form>`)}
  ${linhaSecao('Sair', 'Encerra a sessão neste aparelho.', '<button class="b borda" data-a="sair">Sair</button>')}</div></main></div>`
AO_MUDAR['u-nome'] = v => { S.nome = v; avisar('Nome salvo') }
AO_MUDAR['u-soltas'] = v => { S.soltas = v; localStorage.setItem('soltas', v ? 'sim' : 'nao') }
AO_MUDAR['u-tema'] = v => { S.tema = v; localStorage.setItem('tema', v); aplicarTema() }
AO_ENVIAR['f-senha'] = () => { S.erros = {}; if (!$('#s-atual').value) S.erros['s-atual'] = 'Escreva a senha atual.'; if ($('#s-nova').value.length < 10) S.erros['s-nova'] = 'Use pelo menos 10 caracteres.'; desenhar(); if (Object.keys(S.erros).length) return $('[aria-invalid=true]').focus(); avisar('Senha trocada') }

/* Busca rápida */
const semAcento = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function achados(q) {
  const f = semAcento(q.trim()), ok = t => semAcento(t).includes(f), p = projeto(), g = []
  if (p) g.push(['Rotas', rotasDoProjeto().filter(x => ok(`${x.method} ${x.path} ${x.name}`)).map(x => ({ h: `<span class="met">${x.method}</span><code class="cresce quebra">${caminho(x.path)}</code>${status(ativaDe(x).statusCode)}`, faz: () => ir(`/projeto/${x.projectId}/rota/${x.id}`) }))])
  g.push(['Projetos', S.projetos.filter(x => ok(x.name)).map(x => ({ h: `${icone('projeto')}<span class="cresce">${esc(x.name)}</span>`, faz: () => ir(`/projeto/${x.id}`) }))])
  const acoes = [p && ['Nova rota', () => abrir('rota')], rotaAberta() && ['Fazer uma chamada de teste', () => { S.aba = 'testar'; desenhar(); $('#painel input, #painel textarea')?.focus() }], rotaAberta() && ['Copiar como curl', () => ACOES.copiarCurl()], p && ['Configurações do projeto', () => ir(`/projeto/${p.id}/configuracoes`)], ['Novo projeto', () => abrir('projeto')], ['Importar projeto', () => abrir('importar')], ['Conta', () => ir('/conta')], ['Atalhos do teclado', () => abrir('ajuda')]]
  g.push(['Ações', acoes.filter(Boolean).filter(([t]) => ok(t)).map(([t, faz]) => ({ h: `<span class="cresce">${t}</span>`, faz }))])
  return g.filter(([, l]) => l.length)
}
DIALOGOS.busca = d => { const g = achados(d.q || ''); let n = 0; return `<h2 id="dlg-t" class="so-leitor">Busca rápida</h2><div class="busca-campo">${icone('busca')}<input id="q" data-foco role="combobox" aria-expanded="true" aria-controls="achados" aria-activedescendant="ach-${d.i || 0}" aria-label="Buscar rotas, projetos e ações" placeholder="Rota, projeto ou ação" autocomplete="off" value="${esc(d.q || '')}"><button class="b icone" data-a="fechar" aria-label="Fechar busca">${icone('fechar')}</button></div>
  <div class="achados" id="achados" role="listbox" aria-label="Resultados">${g.length ? g.map(([t, l]) => `<div role="group" aria-label="${t}"><h3 aria-hidden="true">${t}</h3>${l.map(a => `<div class="achado" role="option" id="ach-${n}" aria-selected="${n === (d.i || 0)}" data-a="achado" data-n="${n++}">${a.h}</div>`).join('')}</div>`).join('') : `<p style="padding:12px">Nada com “${esc(d.q)}”.</p>`}</div>` }
AO_DIGITAR.q = v => { S.dialogo.q = v; S.dialogo.i = 0; desenhar() }
ACOES.buscar = () => abrir('busca')
const executarAchado = n => { const a = achados(S.dialogo.q || '').flatMap(([, l]) => l)[n]; if (!a) return; fechar(); a.faz() }
ACOES.achado = el => executarAchado(+el.dataset.n)

DIALOGOS.ajuda = () => { const k = (t, ...ks) => `<span>${t}</span><span>${ks.map(x => `<kbd>${x}</kbd>`).join(' ')}</span>`; return `<div class="dlg"><div class="bloco-topo"><h2 id="dlg-t">Atalhos do teclado</h2><button class="b icone" data-a="fechar" aria-label="Fechar" data-foco>${icone('fechar')}</button></div><div class="atalhos">
  <h3>Em qualquer lugar</h3>${k('Buscar', 'Ctrl K')}${k('Desfazer o último apagado', 'Ctrl Z')}${k('Ver esta ajuda', '?')}<h3>No projeto</h3>${k('Trocar para a resposta 1 a 9', '1', '9')}${k('Próxima rota, rota anterior', 'J', 'K')}${k('Nova rota', 'N')}${k('Filtrar rotas', '/')}${k('Mover a rota em foco', 'Alt ↑', 'Alt ↓')}<h3>Na rota</h3>${k('Salvar corpo', 'Ctrl S')}${k('Testar', 'T')}${k('Fazer chamada, na aba Testar', 'Ctrl Enter')}</div>
  ${S.soltas ? '' : '<p>Os atalhos de uma tecla só estão desligados em Conta.</p>'}</div>` }
ACOES.ajuda = () => abrir('ajuda')
