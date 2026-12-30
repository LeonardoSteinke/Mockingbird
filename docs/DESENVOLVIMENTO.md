# Desenvolver o Mockingbird

Precisa de Node 22 ou mais novo. Usa SQLite, sem Docker.

```bash
npm install                                        # na raiz: instala os dois apps
cp app/backend/.env.example app/backend/.env
npm run dev                                        # servidor na 3000 e interface na 5173
```

O `./setup-native.sh` faz os dois primeiros passos. O banco fica em `app/backend/prisma/dev.db`; apague o arquivo para recomeçar.

Ao iniciar, o servidor ajusta `app/backend/prisma/schema.prisma` para SQLite. **Não envie essa mudança no commit**: a versão do repositório é a do PostgreSQL. Para desfazer, use `git checkout app/backend/prisma/schema.prisma`.

## Testes

```bash
npm run --workspace=backend test
npm run --workspace=frontend lint
```

## Estrutura

- `app/backend`: Express, TypeScript e Prisma. As rotas ficam em `src/server.ts`.
- `app/frontend`: React, Vite e Tailwind.

## Lockfiles

Os builds Docker usam `npm ci` com o `package-lock.json` de cada app
(`app/backend` e `app/frontend`), porque o contexto do build é a pasta do app e
não enxerga o lock da raiz (workspaces). Ao mudar dependências, regenere o lock
do app num diretório isolado:

```bash
d=$(mktemp -d) && cp app/backend/package.json "$d" && (cd "$d" && npm install --package-lock-only) && cp "$d/package-lock.json" app/backend/
# frontend: o mesmo, com --legacy-peer-deps
```
