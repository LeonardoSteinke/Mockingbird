# Desenvolver o Mockingbird

Precisa de Node 22 ou mais novo. Usa SQLite, sem Docker.

```bash
npm install                                        # na raiz: instala os dois apps
cp app/backend/.env.example app/backend/.env
npm run dev                                        # servidor na 3000 e site na 5173
```

O `./setup-native.sh` faz os dois primeiros passos. O banco fica em `app/backend/prisma/dev.db`; apague o arquivo para recomeçar. Um banco da versão antiga é atualizado sozinho.

Para testar como em produção, com o site chamando `/api` no mesmo endereço, suba o site com `VITE_API_URL=/api`. O Vite encaminha para `http://localhost:3000`, ou para o que estiver em `API_PROXY`.

O login com GitHub precisa disso também: crie um OAuth App com o retorno `http://localhost:5173/api/auth/github/callback` e ponha `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET` em `app/backend/.env`.

## Testes

```bash
npm run --workspace=backend test        # API e mocks, em SQLite
npm run --workspace=frontend test       # lógica do site
npm run --workspace=frontend lint
npm run --workspace=frontend e2e        # navegador, contra o servidor de verdade
```

- O `e2e` usa o Chromium do Playwright: instale com `npx playwright install chromium` ou aponte um que já exista em `CHROMIUM_PATH`.
- Ele sobe tudo sozinho e precisa das portas 3100, 5190 e 5191 livres.
- Os testes da migração só rodam com PostgreSQL. Informe em `TEST_POSTGRES_URL` um usuário que possa criar bancos:

```bash
docker run -d --rm --name mock-teste -e POSTGRES_PASSWORD=teste -p 127.0.0.1:5490:5432 postgres:16-alpine
TEST_POSTGRES_URL=postgresql://postgres:teste@127.0.0.1:5490/postgres npm run --workspace=backend test
docker stop mock-teste
```

## Fotos das telas

```bash
npm run --workspace=frontend photos
```

Cria dados de exemplo e grava em `app/frontend/photos` cada tela em três tamanhos e dois temas. Mudou o visual? Refaça as imagens de `docs/telas` a partir delas.

## Estrutura

| Pasta | O que tem |
|---|---|
| `app/backend/src` | Express, TypeScript e Prisma, um arquivo por assunto. Comece por `app.ts`; o mock está em `mock.ts`. |
| `app/backend/src/import` | Leitura de OpenAPI e do formato próprio, numa thread separada, com limite de memória e de tempo. |
| `app/backend/prisma` | Banco e migrações. |
| `app/frontend/src/pages` | Telas. A principal fica em `pages/project`. |
| `app/frontend/src/lib` | Regras do site: sessão, chamadas ao vivo, rascunhos e atalhos. `contract.ts` descreve a API. |
| `app/frontend/src/i18n` | Textos em português e inglês. Faltou uma tradução, o build acusa. |
| `docs/refazer` | [Contrato da API e regras do mock](refazer/ESPECIFICACAO.md), [guia do desenho](refazer/DESIGN.md) e protótipo. |

## Mudar o banco

O `schema.prisma` é o do PostgreSQL. O do SQLite é gerado a partir dele e fica fora do git. Ao mudar o schema:

1. Escreva uma migração nova em `app/backend/prisma/migrations`, entre `BEGIN;` e `COMMIT;`. Nunca edite uma já publicada.
2. Teste com dados no formato anterior: as contas e os endereços de quem já usa precisam continuar valendo.

## Lockfiles

Os builds Docker usam `npm ci` com o `package-lock.json` de cada app
(`app/backend` e `app/frontend`), porque o contexto do build é a pasta do app e
não enxerga o lock da raiz (workspaces). Ao mudar dependências, regenere o lock
do app num diretório isolado:

```bash
d=$(mktemp -d) && cp app/backend/package.json "$d" && (cd "$d" && npm install --package-lock-only) && cp "$d/package-lock.json" app/backend/
# frontend: o mesmo, com --legacy-peer-deps
```
