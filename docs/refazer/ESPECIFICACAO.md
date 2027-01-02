# Refazer o Mockingbird: especificação

Fonte única para back, front, UX e revisão. Dúvida de contrato: vale este arquivo. Mudou o contrato? Muda aqui primeiro.

## Para quem e para quê

Quem programa, sozinho ou em equipe pequena, e instala no próprio servidor. O trabalho principal: **trocar a resposta que uma rota devolve com um clique** e ver as chamadas chegando, sem mexer no aplicativo que está testando.

Não é objetivo: serviço aberto ao público, cobrança, equipes com permissões, proxy para API real, respostas com lógica ou modelos.

Seria um fracasso se: a troca de resposta ficasse escondida; algum dado, conta ou endereço de mock atual deixasse de funcionar; ficasse bonito e lento, ou inutilizável no celular.

## Abordagem

Site refeito do zero; API evoluída sobre o banco atual, com migração. Descartado: maquiar as telas atuais (o problema é a estrutura) e reescrever o back noutra tecnologia (sem ganho para quem usa).

## Vocabulário (use estes nomes na tela)

Projeto, **Rota** (antes "endpoint"), **Resposta** (antes "cenário"), **respondendo** (a resposta ativa), **Chamada** (antes "log"). Inglês: Project, Route, Response, Live, Call.

## Regras do mock

- `ANY /mock/:token/*`: endereço **não muda**. Token inválido: 401 `{"error":"Invalid project token"}`. Sem rota: 404 `{"error":"Endpoint not found"}`.
- Caminho com parâmetros: segmento `:nome` casa com exatamente um segmento, decodificado. Barra final é ignorada na comparação. Ganha a rota com mais segmentos fixos, comparando da esquerda para a direita; exata sempre vence.
- Duas rotas de mesmo método com a mesma forma (`/a/:id` e `/a/:x`) são conflito: 409.
- `HEAD` sem rota própria usa a de `GET`, sem corpo. `OPTIONS` com `Access-Control-Request-Method` é preflight: 204. Outro `OPTIONS` pode ter rota.
- Autenticação da rota (bearer/basic), atraso, cabeçalhos, CORS aberto, cabeçalhos bloqueados (`security.ts`) e o isolamento por CSP `sandbox` continuam iguais. Nenhuma dessas proteções pode sair, nem em resposta de erro. Também são bloqueados, ao salvar e ao responder, os cabeçalhos que mexem no transporte ou no proxy: `Trailer`, `Transfer-Encoding`, `Content-Length`, `Connection`, `Keep-Alive`, `Upgrade` e `X-Accel-*`. `Content-Type` inválido é recusado ao salvar.
- Corpo aceito em qualquer tipo, até 1 MB. Se for JSON inválido, o mock responde normalmente: não é papel dele validar.
- A resposta sai **exatamente como foi escrita**, com o `Content-Type` da rota (JSON, se não houver). Corpo vazio sai vazio e JSON inválido sai inválido: testar resposta quebrada é um uso legítimo, e quem avisa do erro é o editor. 204 e 304 nunca têm corpo. O mock não inventa erro 500, nem 304 por ETag próprio.
- Toda chamada é registrada, inclusive 404 e 401 de rota; token inválido não.

## Banco

Mudanças, com uma migração nova em SQL que **preserva os dados** e roda sozinha ao subir:

- `Response`: `+ name String @default("")`, `+ order Int @default(0)`. Pode haver várias com o mesmo código.
- `Endpoint`: `+ activeResponseId Int?`. Saem `statusCode`, `responseBody` e `activeResponseStatusCode`, depois de a migração: criar uma resposta para rota que não tenha nenhuma, e preencher `activeResponseId` com a resposta que o mock **atual** devolveria (código `activeResponseStatusCode`, senão a primeira).
- `Call`: `id, projectId, endpointId?, method, path, query, requestHeaders, requestBody, statusCode, responseBody, durationMs, createdAt`. Corpos cortados em 64 KB, com indicação de corte. `Authorization`, `Cookie`, `Proxy-Authorization` e `X-Api-Key` guardados só como `•••`. Mantém as 500 mais recentes por projeto. Sem IP. Apagar rota mantém as chamadas.
- A migração é atômica: interrompida, não deixa nada pela metade, e a subida seguinte se resolve sozinha.
- SQLite (sem Docker) continua funcionando.

## API

Prefixo público `/api`, removido pelo proxy. JSON. `Authorization: Bearer <jwt>` em tudo, menos `/`, `/health`, `/config`, `/login`, `/register`, `/auth/*`, `/mock`.
Erro: `{ "error": "texto em inglês", "code": "CODIGO" }`. O site traduz pelo `code`. Códigos: `INVALID_INPUT` (com `field` quando couber) 400, `UNAUTHORIZED` 401, `INVALID_CREDENTIALS` 401, `FORBIDDEN_ORIGIN` 403, `REGISTRATION_CLOSED` 403, `NOT_FOUND` 404, `ROUTE_EXISTS` 409, `LOGIN_TAKEN` 409, `WRONG_PASSWORD` 400, `SIGN_IN_FAILED` 400, `SIGN_IN_AGAIN` 403, `LAST_ACCESS` 409, `IDENTITY_TAKEN` 409, `LAST_RESPONSE` 409, `LIMIT_REACHED` 409, `TOO_LARGE` 413, `RATE_LIMITED` 429, `INVALID_IMPORT` 400, `INTERNAL` 500. Recurso de outra conta: 404.

```ts
type User     = { id: number; login: string; name: string }
type Project  = { id: number; name: string; description: string | null; token: string; createdAt: string; updatedAt: string }
type ProjectSummary = Project & { routeCount: number; callCount24h: number; lastCallAt: string | null }
type MockResponse = { id: number; name: string; statusCode: number; body: string; order: number }
type Route    = { id: number; projectId: number; name: string; method: Method; path: string;
                  delay: number; authType: 'none'|'bearer'|'basic'; authValue: string;
                  headers: Record<string,string>; order: number;
                  activeResponseId: number; responses: MockResponse[]; updatedAt: string }
type Call     = { id: number; routeId: number | null; method: string; path: string; query: string;
                  requestHeaders: Record<string,string>; requestBody: string | null; requestTruncated: boolean;
                  statusCode: number; responseBody: string | null; responseTruncated: boolean;
                  durationMs: number; createdAt: string }
type Method   = 'GET'|'POST'|'PUT'|'PATCH'|'DELETE'|'HEAD'|'OPTIONS'
```

| Rota | Corpo | Devolve |
|---|---|---|
| `GET /config` | | `{ registrationOpen, providers? }`; `providers` só com o login de fora configurado |
| `POST /register` | `{login,name,password}` | 201 `{token,user}` (já entra) |
| `POST /login` | `{login,password}` | `{token,user}` |
| `GET /me` | | `User` |
| `PUT /me` | `{name?, currentPassword?, newPassword?}` | `{token,user}` |
| `GET /auth/github` | | leva ao GitHub |
| `GET /auth/github/callback` | | volta ao site: `/auth`, `/auth?error=CODIGO`, `/account?linked=github` ou `/account?error=CODIGO` |
| `POST /auth/session` | cookie deixado pela volta, 60 s | `{token,user}` |
| `GET /me/access` | | `{password: boolean, identities: {provider,label}[]}` |
| `POST /me/identities/github` | `{password?}` | `{url}` para conectar |
| `DELETE /me/identities/github` | `{password?}` | 204; o único jeito de entrar não sai (`LAST_ACCESS`) |
| `GET /projects` | | `ProjectSummary[]`, mais recentes primeiro |
| `POST /projects` | `{name, description?}` | 201 `Project` |
| `GET/PUT/DELETE /projects/:id` | PUT `{name?, description?}` (`null` limpa) | `Project` / `Project` / 204 |
| `POST /projects/:id/rotate-token` | | `Project` com endereço novo; o antigo para na hora |
| `GET /projects/:id/export` | | arquivo `mockingbird` (abaixo) |
| `POST /projects/import` | `{content: string, name?}` | 201 `{project, created, skipped: [{method,path,reason}]}` |
| `POST /projects/:id/import` | `{content: string}` | `{project, created, skipped}`; rota existente é pulada, nunca sobrescrita |
| `GET /projects/:id/routes` | | `Route[]` por `order` |
| `POST /projects/:id/routes` | `{method, path, name?, delay?, authType?, authValue?, headers?, responses?: {name?,statusCode,body}[], activeIndex?}` | 201 `Route`; sem `responses`, cria uma 200 `{}` |
| `PUT /projects/:id/routes/order` | `{ids: number[]}` | 204 |
| `PATCH /routes/:id` | qualquer campo da rota, menos respostas | `Route` |
| `DELETE /routes/:id` | | 204 |
| `POST /routes/:id/duplicate` | | 201 `Route`, com caminho livre (`-copy`, `-copy-2`) |
| `PUT /routes/:id/active` | `{responseId}` | `Route`. **É a troca com um clique** |
| `POST /routes/:id/responses` | `{name?, statusCode, body, order?}` | 201 `Route`; `order` é a posição (0 = primeira) e empurra as seguintes; sem ele, vai para o fim |
| `PATCH /responses/:id` | `{name?, statusCode?, body?}` | `Route` |
| `DELETE /responses/:id` | | `Route`; a última não pode (`LAST_RESPONSE`); se era a ativa, a primeira restante assume |
| `GET /projects/:id/calls?limit=100&before=<id>&routeId=` | | `{calls: Call[], hasMore}`, mais nova primeiro |
| `DELETE /projects/:id/calls` | | 204 |
| `GET /projects/:id/calls/stream` | | SSE: `data: <Call>`; `: heartbeat` a cada 25 s |

Limites: nome 100, descrição 500, caminho 2048, corpo da resposta 1 MB, atraso 0–30000 ms, código 200–599, 50 respostas por rota, 50 MB de respostas por projeto (`TOO_LARGE`; projeto antigo acima disso continua respondendo e só não cresce), importação 5 MB e 500 rotas. Chamadas em atraso ao mesmo tempo: 100 por projeto e 500 no servidor; além disso, 429 `RATE_LIMITED`. Senha de 10 caracteres a 72 bytes; trocá-la encerra as outras sessões, e `PUT /me` devolve um token novo. Na atualização, todos entram de novo uma vez. Cadastro só com `ALLOW_REGISTRATION=true`. `DELETE /me` com `{ password }` apaga a conta. Conta sem senha, criada pelo GitHub: criar senha, conectar e excluir exigem ter entrado há no máximo 10 minutos (`SIGN_IN_AGAIN`). O pedido ao GitHub leva `state` e PKCE, presos ao navegador por cookie `HttpOnly` só em `/api/auth`, que nunca chega aos mocks; a sessão nunca passa pelo endereço, e o token do GitHub não é guardado. Com `PUBLIC_MODE=true` valem os tetos de `limits.ts` e o bloqueio de `shield.ts`, e `GET /config` traz também `publicMode` e `contactUrl`. Login: 10 tentativas erradas por IP a cada 15 minutos; acertar não apaga as erradas.

`callCount24h` conta só o que está guardado (500 por projeto): de 500 para cima, a tela mostra "500+". `limit` de chamadas vai até 100. Até 20 transmissões ao vivo por projeto.

**Importação:** aceita o formato próprio e OpenAPI 3.0/3.1, em JSON ou YAML, detectado pelo conteúdo. No OpenAPI: `{id}` vira `:id`; cada código vira uma resposta, com nome tirado da descrição; corpo do `example`, do primeiro `examples` ou gerado pelo esquema (com `$ref` local, sem laço infinito); a primeira 2xx fica respondendo; `default` é ignorado. Só `$ref` interno: **nunca buscar endereço externo**.
`reason` das puladas: `ROUTE_EXISTS`, `UNSUPPORTED_METHOD` ou `INVALID_ROUTE`; o site traduz.
**Exportação:** `{"mockingbird":1,"name","description","routes":[{method,path,name,delay,authType,authValue,headers,responses:[{name,statusCode,body}],activeIndex}]}`. Exportar e importar devolve o mesmo projeto.

## Telas

1. **Entrar / criar conta** (criar só se `registrationOpen`). AdSense opcional continua, só aqui e só se configurado.
2. **Projetos:** lista com dados reais (rotas, chamadas nas últimas 24 h, última chamada). Novo projeto: em branco ou importando arquivo. Vazio: explica e convida.
3. **Projeto**, a tela de trabalho: rotas, rota aberta e chamadas à vista ao mesmo tempo no computador.
   - Rota na lista: método, **caminho**, código que está respondendo. Reordenar com mouse e teclado.
   - Rota aberta: respostas com troca imediata, sem salvar. Corpo editado com destaque de JSON, erro de sintaxe apontado e botão de formatar. Método, caminho, atraso, cabeçalhos e autenticação acessíveis sem disputar atenção com as respostas.
   - **Testar:** faz a chamada de verdade, com corpo e parâmetros preenchíveis, e mostra resposta, código e tempo. Copiar endereço e copiar como `curl`.
   - Chamadas ao vivo, com histórico, filtro pela rota aberta, detalhe (cabeçalhos, parâmetros, corpos), limpar. Em chamada 404: **criar rota a partir dela**.
4. **Configurações do projeto:** nome, descrição, endereço (trocar), exportar, importar, apagar.
5. **Conta:** nome, senha, tema (claro, escuro, sistema), idioma (português, inglês), sair.
6. **Busca rápida** (Ctrl/⌘ K): rotas, projetos e ações. Atalhos funcionam de verdade e aparecem numa ajuda (`?`).

Salvar: a troca de resposta e os campos curtos valem na hora; o **corpo** tem Salvar explícito (Ctrl/⌘ S), aviso de alteração pendente e nunca se perde ao trocar de rota sem perguntar. Apagar resposta ou rota: some e oferece **Desfazer**. Apagar projeto e trocar endereço: confirmação digitando o nome. Nada de contagem regressiva.

## Direção visual

- O assunto é o pássaro que imita vozes. Paleta: cinzas frios da plumagem e **um único amarelo**, o do olho do mockingbird, reservado para "respondendo agora". Amarelo em qualquer outro lugar é erro. Botão principal não é amarelo.
- Códigos 2xx/3xx/4xx/5xx e métodos precisam ser distinguíveis sem depender só de cor.
- Tema claro e escuro de verdade, cada um desenhado, não invertido.
- Evitar: tudo em cartão arredondado com sombra, rótulos em CAIXA ALTA, gradiente, emoji como ícone, animação de entrada em lista, Inter como fonte padrão, preto com verde-ácido, creme com terracota.
- Escala de espaço de 4 px; alvos de toque de 44 px no celular; contraste AA; foco visível; `prefers-reduced-motion`.
- Fontes hospedadas junto do site, sem Google Fonts.
- O logotipo atual (`public/images/mockingbird-logo.svg`) continua sendo a marca.
- Texto: frases curtas, caixa normal, verbo que diz o que acontece. Português e inglês completos.

## Técnica

- **Back:** Express 5, Prisma, TypeScript. Quebrar o `server.ts` único em módulos por assunto. Validação com zod. App exportável para teste, sem abrir porta. Testes de integração com SQLite temporário **e** uma verificação da migração num PostgreSQL com dados do formato antigo.
- **Front:** React 19, Vite, Tailwind 4, TanStack Query, wouter, Radix só no que for usado, CodeMirror 6 carregado sob demanda. Sem componente morto. Tipos do contrato num arquivo só. Teste ponta a ponta com Playwright.
- `Dockerfile`, `docker-compose.yml`, nomes de container, variáveis do `.env` e portas continuam compatíveis com quem já instalou. O proxy aceita corpo de até 12 MB (`client_max_body_size 12m`), senão a importação falha. `ALLOWED_ORIGINS` continua valendo.
- Lockfiles: ver `docs/DESENVOLVIMENTO.md`; o Docker usa o de cada app.
- Metas: primeira carga até 200 KB comprimidos sem o editor; sem vulnerabilidade conhecida em produção.

## Regras da equipe

- Pasta: `~/workspace/mock-novo` (branch `refazer`). **Repositório público**: nada de IP, domínio, e-mail ou nome próprio em arquivo ou commit.
- Não tocar em `~/workspace/Media_Server`, nem em containers, volumes ou portas que você não criou. Os containers `mockingbird-*` estão em uso. Os seus começam com `mocknovo-`. Remova os seus ao terminar.
- Portas: back 3100, front 5190, banco 5490, UX 5180, revisão 5199. Só em `127.0.0.1`.
- Máquina pequena (2 núcleos, ~4 GB livres): um Docker build ou navegador por vez; comandos longos em segundo plano.
- Commits pequenos, só dos seus arquivos (`git add <caminhos>`), sem `push`. Final da mensagem: `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- **O histórico conta a construção**, em ordem: cada commit é um passo completo, que monta e passa nos testes, com os testes daquele passo junto. Título `tipo(área): o que passa a existir`, em português, até 72 letras (`feat(api): troca da resposta ativa com uma chamada`); tipos `feat`, `fix`, `refactor`, `test`, `docs`, `build`; áreas `api`, `banco`, `site`, `design`. Corpo curto só quando houver um porquê. Nada de "ajustes", "wip" ou commit gigante: erro de um passo seu ainda não entregue entra no próprio passo.
- **Documentação faz parte da entrega.** Mudou função, instalação, variável, porta, comando ou tela? README, `docs/*.md`, `CLAUDE.md` e fotos acompanham. A coordenação escreve; cada agente lista no relatório o que mudou para quem usa, instala ou desenvolve. A revisão confere os comandos escritos rodando-os.
- Donos: back `app/backend/`; front `app/frontend/`; UX `docs/refazer/`. Raiz e `docs/*.md`: coordenação.
