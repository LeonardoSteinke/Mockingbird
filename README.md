# Mockingbird

Mockingbird é um simulador dinâmico de API desenvolvido como um monorepo Node.js. O projeto permite que usuários cadastrem diversos endpoints e elaborem mocks para respostas, além de alterar dinamicamente o status de resposta vindo do servidor. Isso facilita o desenvolvimento e teste de aplicações que dependem de APIs externas, simulando comportamentos variados sem necessidade de um servidor real.

## Funcionalidades

- **Cadastro de Endpoints**: Adicione e configure múltiplos endpoints personalizados.
- **Mocks Dinâmicos**: Crie respostas mockadas para simular diferentes cenários.
- **Alteração de Status**: Modifique dinamicamente o código de status HTTP das respostas.
- **Interface Web**: Frontend em React com Tailwind CSS para gerenciamento visual.
- **Backend Robusto**: Servidor Node.js com TypeScript para processamento das simulações.

## Instalação e Execução

### Opção 1: Docker (Recomendado para produção)

**Requisitos:** Docker e Docker Compose

```bash
docker compose up --build
```

**Acesso:**
- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Banco: PostgreSQL (localhost:5432)

### Opção 2: Desenvolvimento Nativo (SQLite)

**Requisitos:** Node.js 22+

#### Setup Rápido
```bash
./setup-native.sh
```

#### Setup Manual

1. **Backend:**
```bash
cd app/backend
npm install
npm run dev
```

2. **Frontend (em outro terminal):**
```bash
cd app/frontend
npm install
npm run dev
```

**Acesso:**
- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Banco: SQLite (app/backend/prisma/dev.db)

### Diferenças

| Aspecto | Docker | Nativo |
|--------|--------|--------|
| Banco de Dados | PostgreSQL | SQLite |
| Setup | `docker compose up` | `./setup-native.sh` |
| Isolamento | Total | Do sistema |
| Para produção | ✅ | ❌ |
| Para desenvolvimento | ✅ | ✅ (recomendado) |

---

## Documentação Completa

Veja [SETUP.md](./SETUP.md) para instruções detalhadas e troubleshooting.

```bash
cp .env.example .env
docker compose up --build
```

Serviços:
- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Postgres: localhost:5432 (db: mockingbird)

## Testes

O backend inclui testes automatizados com Jest. Para executá-los:

```bash
npm run --workspace=backend test
```

## Estrutura do Projeto

- `app/frontend/`: Aplicação React com Vite e Tailwind CSS.
- `app/backend/`: Servidor Node.js com TypeScript e Express.