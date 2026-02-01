# Setup do Projeto Mockingbird

## Opção 1: Desenvolvimento com Docker (PostgreSQL)

### Requisitos
- Docker
- Docker Compose

### Passos
```bash
# Na raiz do projeto
docker compose up --build
```

O projeto será iniciado com:
- Backend: http://localhost:3000
- Frontend: http://localhost:5173
- PostgreSQL: localhost:5432

Banco de dados padrão:
- User: mockingbird
- Password: mockingbird
- Database: mockingbird

---

## Opção 2: Desenvolvimento Nativo (SQLite)

### Requisitos
- Node.js 22+
- npm/pnpm/yarn

### Passos

1. **Instale as dependências:**
```bash
# Backend
cd app/backend
npm install

# Frontend (em outro terminal)
cd app/frontend
npm install
```

2. **Configure as variáveis de ambiente:**

O projeto já vem com `.env.local` configurado para SQLite local. Se precisar customizar:

```bash
# app/backend/.env.local
DATABASE_PROVIDER=sqlite
DATABASE_URL=file:./prisma/dev.db
JWT_SECRET=dev-secret-key-change-in-production
NODE_ENV=development
VITE_API_BASE=http://localhost:3000
```

3. **Inicie o backend (na pasta `app/backend`):**
```bash
npm run dev
```

O script vai:
- Gerar o cliente Prisma
- Executar migrações do banco SQLite
- Iniciar o servidor com hot-reload (nodemon)

4. **Inicie o frontend (em outro terminal, na pasta `app/frontend`):**
```bash
npm run dev
```

---

## Diferenças entre os Modos

| Recurso | Docker | Nativo |
|---------|--------|--------|
| Banco de Dados | PostgreSQL | SQLite |
| Porta Backend | 3000 | 3000 |
| Porta Frontend | 5173 | 5173 |
| Arquivo do Banco | Externo (container) | `app/backend/prisma/dev.db` |
| Hot Reload | Volumes Docker | Nodemon/Vite |
| Isolamento | Total (containers) | Do sistema |

---

## Dicas Úteis

### Limpar dados do banco SQLite
```bash
rm app/backend/prisma/dev.db
# Será criado automaticamente na próxima execução
```

### Resetar o banco (ambos os modos)
```bash
cd app/backend
npx prisma migrate reset
```

### Acessar o banco SQLite em desenvolvimento
```bash
cd app/backend
npx prisma studio
```

### Parar tudo (Docker)
```bash
docker compose down
```

---

## Troubleshooting

### Banco não inicia no SQLite
- Verifique se a pasta `app/backend/prisma` existe e tem permissões de escrita
- Delete `app/backend/prisma/dev.db` e tente novamente

### Porta 3000/5173 já está em uso
```bash
# Mude a porta via variável de ambiente
PORT=3001 npm run dev
```

### Erro de conexão com PostgreSQL (Docker)
```bash
# Verifique se os containers estão rodando
docker compose ps

# Reinicie tudo
docker compose down
docker compose up --build
```
