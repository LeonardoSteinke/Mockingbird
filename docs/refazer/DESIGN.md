# Desenho do novo Mockingbird

Guia de quem implementa e lista de conferência de quem revisa. O contrato e o escopo estão em [ESPECIFICACAO.md](ESPECIFICACAO.md). O comportamento de referência é o protótipo; em conflito entre os dois, vale este arquivo.

**Ver o protótipo:** `python3 -m http.server 5180 --bind 127.0.0.1` dentro de `prototipo/`, e abrir `http://127.0.0.1:5180/`.
Endereços: `#/entrar`, `#/criar-conta`, `#/projetos`, `#/projetos/vazio`, `#/projeto/1`, `#/projeto/1/rota/13`, `#/projeto/3` (sem rotas), `#/projeto/1/configuracoes`, `#/conta`. Antes do `#`: `?tema=claro|escuro`, `?estado=carregando|erro|reconectando`, `?parado=1` (sem chamadas automáticas).

## Conceito

O mockingbird imita vozes; uma rota tem várias respostas e canta uma por vez. **O olho é o controle**: a resposta que está respondendo tem o olho aberto, amarelo, e as outras têm só o contorno. Quando chega uma chamada, a pupila contrai, como a do pássaro. É o único lugar com cor viva e quase o único com movimento.

Em volta, três cinzas de plumagem: **dorso** (moldura, lista de rotas, chamadas), **peito** (área de trabalho) e **asa** (código). Sem cartões: a rota aberta, na lista, é feita do mesmo papel da área de trabalho e se liga a ela.

Decisões que não podem se perder:

1. **Tocar na resposta troca.** A linha inteira é o botão. Editar é outro botão, à direita, e não troca nada.
2. **As respostas ficam sempre à vista**, acima das abas Corpo, Testar e Ajustes. Dá para testar, trocar e testar de novo sem sair do lugar.
3. **Texto não salvo nunca impede a troca.** A resposta troca na hora e o editor continua no texto pendente. Só sair da rota pergunta.
4. **A tela não mente sobre o mock.** Com alteração pendente, diz que a rota ainda responde com o corpo anterior. Apagar vale no servidor na hora, e Desfazer recria.

## Tokens

Fonte: [`prototipo/tokens.css`](prototipo/tokens.css). No Tailwind 4, declarar em `@theme` apontando para estas variáveis.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `dorso` | `#dbe0e4` | `#1d2328` | moldura, listas laterais |
| `dorso-2` | `#ccd3d8` | `#303941` | item sob o mouse no dorso, achado selecionado |
| `peito` | `#fafbfc` | `#283037` | área de trabalho, diálogos, menus |
| `asa` | `#eff2f4` | `#20272c` | editor, saídas, resposta sob o mouse |
| `tinta` | `#1b2228` | `#e9edf0` | texto, foco, aba ativa |
| `tinta-2` | `#46515b` | `#b0bac3` | texto de apoio |
| `linha` | `#c5ccd2` | `#414c55` | divisória (decorativa) |
| `borda` | `#6e7a84` | `#84909a` | contorno de controle |
| `olho` | `#f4c21f` | `#ffd13b` | **só** a íris do olho aberto |
| `pupila` | `#1b2228` | `#14191d` | pupila e contorno do olho aberto |
| `cheio` / `cheio-2` / `sobre-cheio` | `#27313a` / `#3a4752` / `#fafbfc` | `#dfe5e9` / `#ffffff` / `#1d2328` | botão principal, sob o mouse, texto; também o aviso |
| `c2` | `#14624a` | `#82d0b3` | 2xx |
| `c3` | `#255a99` | `#98c1f2` | 3xx; texto no JSON |
| `c4` | `#862a66` | `#eaa6d4` | 4xx; número e literal no JSON |
| `c5` / `c5-fundo` | `#a61d24` / `#f5d3d3` | `#fbb0ab` / `#5b2c2f` | 5xx |
| `perigo` | `#a61d24` | `#f8a7a2` | erro de campo e ação destrutiva |
| `sobre-c5` | `#ffffff` | `#1d2328` | texto sobre `c5` cheio (botão destrutivo, linha com erro) |
| `veu` | `rgb(27 34 40 / .45)` | `rgb(10 13 16 / .6)` | fundo de diálogo |

**Tipos.** Familjen Grotesk variável (400 a 700) para a interface; Commit Mono 400 e 700 para o que é código: método, caminho, código de status, corpo, cabeçalho e tecla. Licença OFL, 36 KB no total, arquivos em `prototipo/fontes/` (`@fontsource-variable/familjen-grotesk` e `@fontsource/commit-mono`, só `latin`). Ligaduras desligadas no código. Números de tabela com `tabular-nums`.

| Tamanho | Uso |
|---|---|
| 12 px | tecla, método, “corpo não salvo” |
| 13 px | código, caminho em lista, dica |
| 14 px | hora, estado do corpo, apoio |
| **15 px / 1.45** | texto padrão |
| 18 px / 600 | título de seção, nome do projeto, código da resposta |
| 22 px | caminho da rota aberta (mono 700), nome na lista de projetos (600) |
| 32 px / 600 (28 no celular) | título de página |

No celular, todo campo e o editor têm 16 px, para o iPhone não ampliar a tela.

**Espaço** 4, 8, 12, 16, 20, 24, 32, 48, 64. **Raios** 4 (código, tecla), 6 (controle), 10 (camada); painéis sem raio. **Bordas** 1 px. **Sombra** só em camada flutuante: claro `0 1px 2px rgb(27 34 40/.12), 0 12px 32px rgb(27 34 40/.2)`; escuro `0 0 0 1px #414c55, 0 16px 40px rgb(0 0 0/.45)`.
**Altura de controle** 36 px; 44 px abaixo de 720 px ou com `pointer: coarse`.
**Movimento** 120 ms (fundo de botão), 200 ms (pupila abrindo), 520 ms (pupila contraindo), curva `cubic-bezier(.2,.8,.2,1)`. Nada mais se move. Com `prefers-reduced-motion`, tudo em 0.
**Ícones** traço de 1,6 em caixa de 18, desenhados em `prototipo/base.js`. Sem biblioteca, ou só os usados.

**Marca.** O SVG atual tem 2,6 MB (é um PNG embutido) e só existe em preto. A tela usa `prototipo/img/marca.webp` (29 KB, recorte do mesmo desenho) como `mask`, na cor do texto. Não carregar o SVG original na aplicação.

## Componentes

**Olho.** Círculo de 24 px. Fechado: contorno `borda`. Sob o mouse ou em foco: pupila cinza a 60%. Aberto: íris `olho`, contorno e pupila `pupila`, brilho branco. Chamada atendida: a pupila contrai uma vez. Na lista de rotas, um olho de 14 px aparece ao lado do código por 1,6 s e some; fora disso, a lista não tem amarelo. O texto “respondendo” acompanha sempre o olho da rota aberta.

**Código de status.** Número sempre visível, e uma forma por classe: 2xx texto simples; 3xx contorno tracejado; 4xx contorno contínuo; 5xx contorno e fundo. Método é a palavra, sem cor.

**Linha de resposta.** Botão com `aria-pressed`, altura 48 (56 no celular): olho, código, nome, “respondendo” ou tamanho do corpo. Sem nome, mostra “Sem nome”. À direita, Editar, que vira “Editando” na resposta aberta no editor. No celular, “respondendo” desce para baixo do nome e o tamanho some. No computador, a lista rola sozinha acima de 40% da altura.
A troca é otimista: muda na tela, chama `PUT /routes/:id/active` e, se falhar, volta e avisa. Trocas seguidas: vale a última.

**Editor.** Numeração, destaque de JSON, erro com a linha marcada e “Ir até o erro”. JSON inválido **pode ser salvo**. Formatar fica desligado com JSON inválido ou corpo vazio, e o resultado é alteração pendente. No CodeMirror, `Tab` sai do editor (não usar `indentWithTab`); `Esc` leva o foco a Salvar corpo. Enquanto o CodeMirror carrega, mostrar o corpo em `pre` no mesmo lugar e tamanho. Corpo acima de 200 KB: sem destaque.

**Pendência.** Cada resposta guarda o seu rascunho enquanto a rota está aberta. Marcas: “corpo não salvo” na resposta e na rota, e o rodapé do editor. Descartar oferece Desfazer. Sair da rota, do projeto ou da conta com pendência abre “Salvar antes de sair?”; fechar a aba usa o aviso do navegador. Se o salvar falhar, o rascunho fica.

**Campos curtos** (código, nome, caminho, método, atraso, autenticação, cabeçalhos, nome do projeto) salvam ao sair do campo ou com Enter. Se falhar, o texto digitado fica no campo, com o erro embaixo e `aria-invalid`. Sucesso é anunciado ao leitor de tela, sem aviso na tela.

**Botões.** Principal cheio, secundário com contorno, terciário só texto. No máximo um cheio por área. Destrutivo cheio só dentro da confirmação.

**Aviso.** Embaixo ao centro, `role="status"`, no máximo dois empilhados: um aviso comum nunca descarta outro que tenha ação, e o de alteração feita em outra janela fica até ser fechado. 4 s; 10 s com Desfazer; espera se houver mouse ou foco em cima. Sem contagem na tela. `Ctrl Z` fora de campo aciona Desfazer. Erro de ação usa o mesmo aviso, com 10 s.

**Apagar e desfazer.** O `DELETE` sai na hora. Desfazer recria com `POST` e, se for o caso, refaz `active` e a ordem. Apagar a resposta ativa avisa qual assumiu. Com uma só resposta, o botão fica desligado e um texto visível explica. Os desfazeres formam uma pilha: `Ctrl Z` repetido volta um a um.

**Diálogo.** `<dialog>` modal nativo ou Radix: foco preso, `Esc` e toque fora fecham, foco volta a quem abriu. 520 px; no celular, folha presa embaixo. Foco inicial: primeiro campo, ou Cancelar em ação destrutiva.

**Menu.** Setas, `Home`, `End`, `Esc`; `Tab` fecha. Fica com Copiar endereço, Copiar como curl, Duplicar, Mover para cima, Mover para baixo, Apagar.

**Reordenar.** Arrastar com o mouse; `Alt ↑/↓` com a rota em foco; Mover no menu, para o toque. Desligado com filtro ativo. A nova posição é anunciada.

**Chamadas.** Código, método, caminho, hora. Mais nova em cima. Com a lista rolada, ela não pula: aparece “3 chamadas novas”, que leva ao topo. Sem rota: linha extra com Criar rota, que vira Abrir rota quando já houver uma que atenda. O detalhe toma o lugar da lista, e a coluna vai de 344 para 468 px.
`EventSource` não manda `Authorization`: ler o SSE com `fetch`. Ao reconectar, buscar o histórico outra vez para cobrir o intervalo. Enquanto isso, “ao vivo” some e uma linha embaixo do título diz que está reconectando, sem cor.

**Testar.** Um campo por `:parâmetro`, parâmetros da URL e corpo (POST, PUT, PATCH, DELETE). A autenticação da rota vai junto. Usa os corpos salvos, e diz isso se houver pendência. O resultado entra à vista sem rolar à mão. O tempo é o medido no navegador. Um 401 vindo do mock é resultado do teste, não sessão vencida. Resposta 3xx com `Location`: chamar com `redirect: 'manual'`, que esconde o código, e ler o código na chamada que chega pelo SSE.

**Criar rota de uma chamada 404.** Método e caminho preenchidos. Trechos numéricos ou de identificador geram o botão “Usar `/pedidos/:id`”. Criada, a rota abre com o corpo pronto para editar.

**Carregando.** Só depois de 200 ms: barras paradas no lugar do conteúdo, `aria-busy` e anúncio. **Erro de carga:** o que falhou, o que conferir e Tentar de novo, dentro da área que falhou. **401 em qualquer chamada:** vai para Entrar com “Sua sessão terminou. Entre de novo.” e volta ao mesmo endereço depois.

## Tamanhos de tela

| | ≥ 1180 | 720 a 1179 | < 720 |
|---|---|---|---|
| Projeto | 296 px, livre, 344 px (468 com detalhe) | 304 px e livre; Rotas e Chamadas são abas na esquerda | uma coisa por vez; Rotas e Chamadas fixas embaixo |
| Detalhe da chamada | coluna da direita | no lugar da rota | tela inteira |
| Abrir projeto | primeira rota já aberta | primeira rota já aberta | lista de rotas |
| Rolagem | cada coluna | cada coluna | página inteira |
| Endereço do projeto na barra | sim | não (está em Configurações) | não |

No celular, dentro da rota, a barra do alto dá lugar a Voltar e ao caminho. Com pendência, o rodapé do editor gruda embaixo. Com o corpo em foco, Rotas e Chamadas somem para dar lugar ao teclado (`interactive-widget=resizes-content` no `viewport`). **Tocar em Salvar não pode tirar o foco do corpo antes do clique**: o rodapé mudaria de lugar e o toque erraria (`preventDefault` no `mousedown`). Caminho longo quebra depois da `/` (`<wbr>`).

## Teclado e leitor de tela

`Ctrl` vale `⌘` no Mac, e a tela mostra a tecla certa.

| Tecla | Faz |
|---|---|
| `Ctrl K` | buscar |
| `Ctrl S` | salvar corpo (sempre impede o “salvar página”) |
| `Ctrl Enter` | fazer chamada, na aba Testar |
| `Ctrl Z` | desfazer o último apagado, fora de campo |
| `1` a `9` | trocar para a resposta |
| `J` / `K` | próxima rota, rota anterior |
| `N`, `/`, `T`, `?` | nova rota, filtrar, testar, ajuda |
| `Alt ↑` / `Alt ↓` | mover a rota em foco |
| `Esc` | fechar; no filtro, limpar; no detalhe, voltar |

Atalhos de uma tecla não valem em campo nem com diálogo aberto, e podem ser desligados em Conta (guardado no navegador).

- Um `h1` por tela: o caminho da rota; sem rota, o nome do projeto. Ao navegar, o foco vai para ele, menos quando a pessoa está andando na lista de rotas.
- Regiões: `main` com a rota, `nav` Rotas, seção Chamadas. Na tela estreita, `main` é o que estiver à vista.
- Rota aberta com `aria-current="page"`. Abas com setas. Busca como `combobox` com `aria-activedescendant`.
- Anunciar: troca (“Respondendo 201, Pedido criado”), campo salvo, posição ao mover. **Não** anunciar cada chamada que chega.
- Foco: 2 px `tinta`, sempre visível. Depois de apagar, foco no vizinho.
- O rótulo acessível começa pelo texto visível.

## Textos

`{x}` é valor. Nome de tecla, `curl`, `JSON`, `OpenAPI`, `Bearer` e `Basic` não se traduzem. Datas e números pelo idioma (`Intl`).

### Erros da API, por `code`

| code | Português | English |
|---|---|---|
| `INVALID_INPUT` | Confira este campo. | Check this field. |
| `UNAUTHORIZED` | Sua sessão terminou. Entre de novo. | Your session ended. Sign in again. |
| `INVALID_CREDENTIALS` | Usuário ou senha incorretos. | Wrong username or password. |
| `FORBIDDEN_ORIGIN` | Este endereço não está em ALLOWED_ORIGINS no servidor. | This address is not in ALLOWED_ORIGINS on the server. |
| `REGISTRATION_CLOSED` | Este servidor não aceita contas novas. | This server is not accepting new accounts. |
| `NOT_FOUND` | Não encontrado. Pode ter sido apagado em outra janela. | Not found. It may have been deleted in another window. |
| `ROUTE_EXISTS` | Já existe {método} {caminho}. Escolha outro caminho. | {method} {path} already exists. Choose another path. |
| `LOGIN_TAKEN` | Este usuário já existe. Escolha outro. | That username is taken. Choose another. |
| `WRONG_PASSWORD` | A senha atual não confere. | Current password is wrong. |
| `LAST_RESPONSE` | A rota precisa de ao menos uma resposta. | A route needs at least one response. |
| `TOO_LARGE` | Passou do tamanho aceito: 1 MB por corpo, 5 MB por arquivo. | Too large: 1 MB per body, 5 MB per file. |
| `RATE_LIMITED` | Muitas tentativas. Espere alguns minutos e tente de novo. | Too many attempts. Wait a few minutes and try again. |
| `INVALID_IMPORT` | Não reconheci o formato. Use OpenAPI 3 ou um arquivo exportado do Mockingbird. | Unrecognized format. Use OpenAPI 3 or a file exported from Mockingbird. |
| `INTERNAL` | O servidor falhou. Tente de novo. | The server failed. Try again. |
| sem resposta | O servidor não respondeu. Confira se ele está no ar e tente de novo. | The server did not respond. Check that it is running and try again. |

`INVALID_INPUT` com `field` usa o texto do campo:

| Campo | Português | English |
|---|---|---|
| nome (conta) | Escreva seu nome. | Enter your name. |
| usuário | Escreva seu usuário. | Enter your username. |
| senha vazia | Escreva sua senha. | Enter your password. |
| senha curta | Use pelo menos 10 caracteres. | Use at least 10 characters. |
| nome (projeto) | Dê um nome ao projeto. | Name the project. |
| código | Use um código de 200 a 599. | Use a code from 200 to 599. |
| atraso | Use um número de 0 a 30000. | Use a number from 0 to 30000. |
| parâmetro do teste | Preencha para chamar. | Fill this in to call. |
| caminho | Este caminho não é válido. Comece com / e use :nome para trechos que variam. | This path is not valid. Start with / and use :name for parts that vary. |

Motivos de rota pulada: `ROUTE_EXISTS` “Já existe uma rota {método} com esse formato.” / “A {method} route with this shape already exists.”; `UNSUPPORTED_METHOD` “O método {método} não é aceito.” / “{method} is not supported.”; `INVALID_ROUTE` “O caminho ou a resposta não é válido.” / “The path or response is not valid.”

### Interface

| Português | English |
|---|---|
| Entrar / Criar conta / Sair | Sign in / Create account / Sign out |
| Usuário / Senha / Nome / Mostrar / Ocultar | Username / Password / Name / Show / Hide |
| Primeira vez aqui? Criar conta | First time here? Create account |
| Já tem conta? Entrar | Already have an account? Sign in |
| A mesma rota, com a voz que você escolher. Toque em uma resposta. | The same route, in the voice you choose. Tap a response. |
| Projetos / Novo projeto / Importar | Projects / New project / Import |
| Rotas / Chamadas em 24 h / Última chamada / Nenhuma chamada | Routes / Calls in 24 h / Last call / No calls |
| Nenhum projeto ainda | No projects yet |
| Um projeto reúne as rotas de uma API e ganha um endereço só dele. Aponte seu aplicativo para esse endereço e escolha o que cada rota responde. | A project groups the routes of one API and gets its own address. Point your app at that address and choose what each route responds. |
| Criar projeto / Importar OpenAPI | Create project / Import OpenAPI |
| Descrição, se quiser | Description (optional) |
| Já tem as rotas em um arquivo? Importar em vez disso | Already have the routes in a file? Import instead |
| Nova rota / Filtrar rotas / Limpar filtro | New route / Filter routes / Clear filter |
| Nenhuma rota com “{x}”. | No routes match “{x}”. |
| Este projeto ainda não tem rotas. | This project has no routes yet. |
| Crie a primeira rota | Create the first route |
| Escolha um método e um caminho. Ela já nasce respondendo 200, e você troca a resposta quando quiser. | Pick a method and a path. It starts out responding 200, and you can switch the response any time. |
| Ou aponte seu aplicativo para o endereço abaixo: cada chamada aparece em Chamadas, e dali você cria a rota. | Or point your app at the address below: each call shows up in Calls, and you can create the route from there. |
| Importar arquivo | Import file |
| Copiar endereço / Copiar endereço do projeto / Copiar como curl | Copy address / Copy project address / Copy as curl |
| Mais ações da rota | More route actions |
| Duplicar rota / Mover para cima / Mover para baixo / Apagar rota | Duplicate route / Move up / Move down / Delete route |
| Respostas / Nova resposta / Sem nome | Responses / New response / Untitled |
| respondendo / Editar / Editando | responding / Edit / Editing |
| corpo não salvo | unsaved body |
| Corpo / Testar / Ajustes / {n} cab. | Body / Test / Settings / {n} headers |
| Código / Nome da resposta / Formatar / Apagar resposta | Code / Response name / Format / Delete response |
| JSON válido, {tamanho} / Resposta sem corpo | Valid JSON, {size} / No body |
| JSON inválido na linha {n}. / JSON inválido no fim do texto. / Ir até o erro | Invalid JSON on line {n}. / Invalid JSON at the end. / Go to error |
| Não salvo. A rota ainda responde com o corpo anterior. | Not saved. The route still responds with the previous body. |
| Salvar corpo / Descartar | Save body / Discard |
| Salvar antes de sair? | Save before leaving? |
| O corpo de {código} {nome} tem alterações não salvas. / {n} corpos desta rota têm alterações não salvas. | The body of {code} {name} has unsaved changes. / {n} bodies in this route have unsaved changes. |
| Continuar editando / Descartar / Salvar e sair | Keep editing / Discard / Save and leave |
| Parâmetros da URL / Corpo enviado | URL parameters / Request body |
| Fazer chamada / Chamando… | Make call / Calling… |
| O teste usa os corpos salvos, não o que ainda está no editor. | The test uses saved bodies, not what is still in the editor. |
| A autenticação {tipo} da rota vai junto. | The route’s {type} auth is included. |
| Resposta sem corpo. | Response has no body. |
| Método / Caminho / Nome da rota | Method / Path / Route name |
| Use :nome para um trecho que varia, como /pedidos/:id | Use :name for a part that varies, like /orders/:id |
| Atraso, em ms / Espera antes de responder, até 30000. | Delay, in ms / Waits before responding, up to 30000. |
| Autenticação / Nenhuma | Authentication / None |
| Token aceito / Chamadas sem esse token recebem 401. | Accepted token / Calls without this token get 401. |
| Usuário e senha aceitos / No formato usuario:senha. Chamadas sem eles recebem 401. | Accepted username and password / As username:password. Calls without them get 401. |
| Cabeçalhos da resposta / Cabeçalho / Tirar cabeçalho {x} | Response headers / Header / Remove header {x} |
| Só os padrões: Content-Type e CORS aberto. | Defaults only: Content-Type and open CORS. |
| Chamadas / ao vivo / Só desta rota / Limpar chamadas | Calls / live / This route only / Clear calls |
| Reconectando… As chamadas voltam a aparecer quando o servidor responder. | Reconnecting… Calls will show up again once the server responds. |
| {n} chamada nova / {n} chamadas novas | {n} new call / {n} new calls |
| Sem rota. Criar rota | No route. Create route |
| Nenhuma chamada ainda. Elas aparecem aqui assim que seu aplicativo usar o endereço do projeto. | No calls yet. They show up here as soon as your app uses the project address. |
| Nenhuma chamada para esta rota ainda. | No calls to this route yet. |
| Chamada das {hora} / Mais nova / Mais antiga / Abrir rota | Call at {time} / Newer / Older / Open route |
| Parâmetros / Corpo recebido / Corpo respondido / Cabeçalhos recebidos | Parameters / Body received / Body sent back / Headers received |
| Sem corpo. / Cortado em 64 KB. / valor oculto | No body. / Cut at 64 KB. / hidden value |
| Nenhuma rota atende este caminho. | No route matches this path. |
| Criar rota a partir da chamada / Usar {caminho} / Criar rota | Create route from call / Use {path} / Create route |
| Ela começa respondendo 200 com {}. | It starts out responding 200 with {}. |
| A rota continua respondendo como está. Para trocar, toque na resposta nova. / Criar resposta | The route keeps responding as it does now. To switch, tap the new response. / Create response |
| Limpar as chamadas do projeto? O histórico inteiro some, de todas as rotas. Não dá para desfazer. | Clear this project’s calls? The whole history goes, for every route. This can’t be undone. |
| Configurações do projeto / Voltar às rotas | Project settings / Back to routes |
| Nome e descrição / Valem assim que você sai do campo. | Name and description / Saved as soon as you leave the field. |
| Endereço / É o que seu aplicativo chama. Quem tem o endereço consegue chamar as rotas. / Trocar endereço | Address / This is what your app calls. Anyone with the address can call the routes. / Change address |
| Exportar / Um arquivo JSON com todas as rotas e respostas, inclusive os tokens de autenticação delas. / Exportar projeto | Export / One JSON file with every route and response, including their auth tokens. / Export project |
| Importar rotas / De OpenAPI ou de outro projeto. Rotas que já existem não mudam. | Import routes / From OpenAPI or another project. Existing routes don’t change. |
| Apagar projeto / Apaga rotas, respostas e chamadas. O endereço para de responder. | Delete project / Deletes routes, responses and calls. The address stops responding. |
| Apagar {nome}? As {n} rotas, suas respostas e o histórico de chamadas somem de vez. | Delete {name}? Its {n} routes, their responses and the call history are gone for good. |
| Trocar o endereço? O endereço atual para de responder na hora. Você precisa atualizar o aplicativo com o novo. | Change the address? The current address stops responding right away. You need to update your app with the new one. |
| Digite {nome} para confirmar | Type {name} to confirm |
| Importar projeto / Importar rotas / Importando… | Import project / Import routes / Importing… |
| OpenAPI 3.0 ou 3.1, ou um arquivo exportado do Mockingbird. JSON ou YAML, até 5 MB. | OpenAPI 3.0 or 3.1, or a file exported from Mockingbird. JSON or YAML, up to 5 MB. |
| Escolher arquivo / ou solte aqui / Ou cole o conteúdo | Choose file / or drop it here / Or paste the content |
| Escolha um arquivo ou cole o conteúdo. | Choose a file or paste the content. |
| {n} rotas criadas / {n} puladas / No projeto {nome}. / Abrir projeto / Ver rotas | {n} routes created / {n} skipped / In project {name}. / Open project / See routes |
| Conta / Você entra com o usuário {x}. | Account / You sign in as {x}. |
| Aparência / Sistema acompanha o aparelho. / Tema / Claro / Escuro / Sistema / Idioma | Appearance / System follows your device. / Theme / Light / Dark / System / Language |
| Teclado / Desligue se usa comandos de voz ou se eles atrapalham. / Atalhos de uma tecla só / Ver atalhos | Keyboard / Turn off if you use voice control or they get in the way. / Single-key shortcuts / See shortcuts |
| Senha / Você continua conectado neste aparelho. / Senha atual / Senha nova / Pelo menos 10 caracteres. / Trocar senha | Password / You stay signed in on this device. / Current password / New password / At least 10 characters. / Change password |
| Voltar para projetos / Voltar para rotas / Voltar para chamadas / Conta e ajuda / Fechar busca | Back to projects / Back to routes / Back to calls / Account and help / Close search |
| Já é a primeira rota / Já é a última rota / {rota}, posição {n} de {total} | Already the first route / Already the last route / {route}, position {n} of {total} |
| Carregando projeto / Carregando projetos | Loading project / Loading projects |
| Sair / Encerra a sessão neste aparelho. | Sign out / Ends the session on this device. |
| Buscar / Rota, projeto ou ação / Nada com “{x}”. / Ações | Search / Route, project or action / Nothing matches “{x}”. / Actions |
| Atalhos do teclado / Em qualquer lugar / No projeto / Na rota | Keyboard shortcuts / Anywhere / In a project / In a route |
| Não foi possível carregar o projeto / os projetos / as chamadas | Couldn’t load the project / the projects / the calls |
| Tentar de novo / Cancelar / Fechar aviso / Desfazer | Try again / Cancel / Dismiss / Undo |

Avisos: Corpo salvo / Body saved. Endereço copiado / Address copied. Comando curl copiado / curl command copied. Rota criada / Route created. Rota duplicada / Route duplicated. Rota {caminho} apagada / Route {path} deleted. Resposta criada / Response created. Resposta apagada / Response deleted. Resposta apagada. Agora responde {código} / Response deleted. Now responding {code}. Alterações descartadas / Changes discarded. Cabeçalho retirado / Header removed. Chamadas limpas / Calls cleared. Projeto criado / Project created. Projeto apagado / Project deleted. Projeto exportado / Project exported. Endereço trocado / Address changed. Senha trocada / Password changed. Não foi possível trocar a resposta. Continua respondendo {código} / Couldn’t switch the response. Still responding {code}. Não foi possível salvar. Seu texto continua aqui / Couldn’t save. Your text is still here. Não foi possível copiar. Selecione e copie à mão / Couldn’t copy. Select and copy it yourself.

## Critérios de aceite

Conferir em 1360×820, 820×1100 e 390×800, claro e escuro, com o servidor de verdade.

**Geral**
1. Amarelo (`olho`) só aparece na íris de olho aberto.
2. Nenhuma tela tem rolagem horizontal, inclusive em 320 px.
3. axe sem violação A ou AA em todas as telas, menus e diálogos, nos dois temas.
4. No celular, todo controle fora de texto corrido tem ao menos 44×44 px.
5. Foco visível em todo controle; nenhuma tarefa exige mouse.
6. Nenhuma requisição a outro domínio (sem AdSense configurado); fontes e marca vêm do próprio site.
7. Primeira carga até 200 KB comprimidos, sem o editor; o SVG de 2,6 MB não é baixado.
8. Tema e idioma mudam sem recarregar, valem na próxima visita e o tema não pisca ao abrir.
9. Em inglês, nenhum texto em português, e `<html lang>` acompanha.
10. Nenhum rótulo em caixa alta, sombra fora de camada flutuante, nem animação de entrada em lista.
11. Com `prefers-reduced-motion`, nada se move.

**Entrar**
12. Criar conta só aparece com `registrationOpen`; criar já entra.
13. Erro de credencial aparece acima do formulário, mantém o usuário digitado e foca a senha.
14. Com a sessão vencida, entrar devolve à tela em que a pessoa estava.
15. A demonstração troca a resposta ao toque e some abaixo de 720 px.

**Projetos**
16. Cada projeto mostra rotas, chamadas em 24 h e última chamada vindas da API; nada decorativo.
17. A linha inteira abre o projeto.
18. Vazio explica e oferece Criar projeto e Importar OpenAPI.

**Projeto: trocar a resposta**
19. Um clique na linha troca, sem salvar, e a próxima chamada ao mock já devolve a nova.
20. O código na lista de rotas muda junto.
21. No celular, da lista de rotas à troca são dois toques.
22. `1` a `9` trocam; a troca é anunciada.
23. Editar abre o corpo sem trocar a resposta.
24. Se a API falhar, a tela volta à resposta anterior e avisa.

**Projeto: editar**
25. Digitar mostra “Não salvo.”; salvar pelo botão e por `Ctrl S` grava e tira a marca.
26. Trocar a resposta com pendência não pergunta, não perde o texto e o editor fica nele.
27. Sair da rota por lista, `J/K`, busca, Voltar do navegador ou link pergunta; as três saídas funcionam.
28. JSON inválido marca a linha, “Ir até o erro” leva até ela, e dá para salvar.
29. Formatar não muda o conteúdo, só a forma.
30. No celular, com pendência e o corpo em foco, Salvar corpo está à vista e salva no primeiro toque. A linha digitada fica sempre visível acima do rodapé.
31. `Tab` entra e sai do editor.
32. Salvar com o servidor fora do ar mantém o texto.

**Projeto: rotas**
33. Conflito de caminho aparece no campo, com o texto digitado preservado.
34. Apagar rota e resposta: some, oferece Desfazer, e desfazer (também várias vezes seguidas) devolve nome, corpos, ajustes, resposta ativa e posição (posição da resposta: ver Lacunas).
35. A última resposta não pode ser apagada, e a tela diz por quê.
36. Reordenar por mouse, `Alt ↑/↓` e menu; a ordem continua depois de recarregar.
37. Caminho longo aparece inteiro, quebrado na `/`.
38. Projeto sem rotas mostra o convite e o endereço copiável.
39. O resumo em Ajustes mostra atraso, autenticação e cabeçalhos quando houver.

**Projeto: testar e chamadas**
40. O teste chama o mock de verdade e mostra código, tempo, tamanho e corpo; a chamada entra na lista.
41. Parâmetro vazio impede a chamada e foca o campo.
42. O `curl` copiado funciona colado no terminal, com autenticação.
43. Chamada nova aparece em até 1 s sem recarregar, e o olho da rota responde.
44. Com a lista rolada, a chegada não desloca o que está sendo lido.
45. Queda do servidor mostra “Reconectando…”; ao voltar, não falta chamada.
46. “Só desta rota” filtra e acompanha a rota aberta.
47. O detalhe mostra parâmetros, corpos, cabeçalhos com segredo oculto e aviso de corte.
48. De uma chamada 404, criar rota leva dois cliques e abre a rota criada.
49. Caminho com número oferece a versão com `:id`.

**Configurações, importar e conta**
50. Apagar projeto e trocar endereço só liberam o botão com o nome exato.
51. Importar mostra quantas criou e lista cada pulada com o motivo no idioma da tela.
52. Arquivo não reconhecido avisa sem perder o texto colado. Soltar arquivo funciona.
53. Exportar baixa um arquivo que, importado, recria o projeto.
54. Trocar senha errada aponta o campo Senha atual.

**Busca, ajuda e estados**
55. `Ctrl K` abre de qualquer tela autenticada; setas e Enter funcionam; ignora acento.
56. Todos os atalhos da ajuda funcionam; os de uma tecla não disparam em campo e podem ser desligados.
57. Fechar diálogo ou menu devolve o foco a quem abriu.
58. Carregando e erro existem em Projetos, Projeto e Chamadas; Tentar de novo funciona.

## Lacunas no contrato

Nada aqui foi mudado por conta própria. São pedidos à coordenação.

- **Posição ao desfazer.** `POST /routes/:id/responses` não recebe `order`: a resposta recriada vai para o fim. Pedido: aceitar `order?`.
- **Chamadas de rota recriada.** Desfazer cria outro `id`, e as chamadas antigas ficam sem o vínculo. Elas continuam no histórico, mas saem de “Só desta rota” e parecem “Sem rota”. Pedido: `routeId` nulo não basta para dizer que não havia rota; até lá, a tela só mostra “Sem rota” com `routeId` nulo **e** código 404.
- **Motivo da rota pulada.** `reason` precisa ser um código traduzível, e não texto livre. Os textos acima usam `ROUTE_EXISTS`, `UNSUPPORTED_METHOD` e `INVALID_ROUTE`.

## Validação

Feita no protótipo, com Chromium, dados de exemplo e sem servidor de verdade.

- **Olhado, tela por tela:** 12 telas e diálogos em 1360×820, 820×1100 e 390×800, claro e escuro (72 fotos), e outros 12 estados nas mesmas condições (mais 72): busca, ajuda, menu, ajustes, teste, desfazer, apagar, criar de 404, detalhe de chamada, carregando, erro e reconectando.
- **Tarefas:** 61 verificações passando. No mouse, só no teclado e no toque: trocar resposta, editar e salvar, criar rota de um 404. Também desfazer, reordenar, conflito de caminho, sair com pendência, busca, teste, chamada ao vivo, confirmar pelo nome, soltar arquivo, tema guardado, atalhos desligados e amarelo só na íris.
- **axe 4.14:** 160 combinações de tela, estado, tema e largura (as três acima e 320), sem nenhuma violação A, AA ou de boa prática. Contraste de texto incluído; o menor par de código de status fica em 4,6:1 e contorno de controle em ao menos 3:1 sobre as três superfícies.
- **Largura:** nenhuma dessas combinações rola na horizontal. **Toque:** no celular, nenhum controle abaixo de 44 px fora de texto corrido.

**Achados corrigidos**

| Achado | Mudança |
|---|---|
| No celular, tocar em Salvar tirava o foco do corpo, o rodapé descia e o toque errava o botão | o toque no rodapé não tira mais o foco |
| 5xx em vermelho cheio chamava mais atenção que o olho | fundo claro com contorno |
| Em 320 px, as abas passavam da largura e a página inteira se deslocava | resumo de Ajustes some abaixo de 380 px |
| O nome da resposta ficava espremido no celular | Formatar foi para o rodapé, e “respondendo” para baixo do nome |
| Caminho longo quebrava no meio da palavra | quebra depois da `/` |
| “Aberto”, na resposta em edição, parecia estado do mock | virou “Editando” |
| O resultado do teste nascia fora da tela | entra à vista sozinho |
| O aviso cobria Salvar corpo | subiu para 72 px da base |
| No tablet, Salvar corpo caía sozinho para outra linha | os três botões andam juntos |
| Duas setas de voltar no detalhe da chamada, no celular | a barra do alto sai |
| Contorno de controle no limite (3,0:1) sobre o dorso claro | escurecido |
| Chamada de rota apagada aparecia como “Sem rota” | só com código 404 |
| “reconectando…” batia em “Só desta rota” | aviso em linha própria |
| Rótulo acessível diferente do texto, e telas sem `h1` ou `main` | corrigidos |

**Não verificado aqui:** aparelho de verdade e teclado virtual do iPhone e do Android, leitor de tela com voz, Firefox e Safari, textos em inglês na tela, rede lenta, CodeMirror e desempenho com 500 rotas ou corpo de 1 MB.
