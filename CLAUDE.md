# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Mockingbird is a dynamic API mock server that allows users to create projects with custom endpoints, define multiple response scenarios per endpoint, and switch between them at runtime. It supports real-time API call monitoring via Server-Sent Events (SSE).

## Development Commands

### Running the Application

**Full monorepo (both frontend and backend):**

```bash
npm run dev
```

**Backend only:**

```bash
cd app/backend && npm run dev
```

**Frontend only:**

```bash
cd app/frontend && npm run dev
```

**Docker (PostgreSQL):**

```bash
cp .env.example .env   # see docs/INSTALACAO.md
docker compose up -d --build
```

### Testing

```bash
npm run --workspace=backend test
```

### Linting

```bash
cd app/frontend && npm run lint
```

### Building

```bash
# Backend
cd app/backend && npm run build

# Frontend
cd app/frontend && npm run build
```

### Database Operations

```bash
# Open Prisma Studio GUI
cd app/backend && npx prisma studio

# Reset database
cd app/backend && npx prisma migrate reset

# Push schema changes
cd app/backend && npx prisma db push

# Regenerate Prisma client
cd app/backend && npx prisma generate
```

## Architecture

### Monorepo Structure

- `app/backend/` - Express.js 5 API server (TypeScript, ES modules)
- `app/frontend/` - React 19 SPA with Vite

### Backend

Single-file server at `app/backend/src/server.ts` containing all routes:

- Auth routes: `/register`, `/login`, `/profile`
- Project CRUD: `/projects`
- Endpoint CRUD: `/projects/:projectId/endpoints`
- Mock serving: `/mock/:projectToken/*` - dynamically serves configured responses
- SSE logs: `/api/logs/:projectToken` - real-time API call monitoring, owner only (JWT in `Authorization`, so the frontend reads it with `fetch`, not `EventSource`)

**Database:** Prisma ORM with automatic provider detection (PostgreSQL for Docker, SQLite for native dev). The `scripts/prepare-schema.js` script modifies the schema provider based on environment.

### Frontend

- **Pages:** `src/pages/` - Auth, Projects, Emulator (endpoint testing)
- **State:** Zustand for global state, React Query for server state
- **UI:** Radix UI primitives with Tailwind CSS
- **Routing:** Wouter

### Data Models

- **User** - Authentication with hashed passwords
- **Project** - Container for endpoints, has unique token for public mock access
- **Endpoint** - HTTP method + path + auth config + delay + headers
- **Response** - Multiple response bodies per endpoint with different status codes

### Environment Differences

| Aspect      | Docker                          | Native Dev                  |
| ----------- | ------------------------------- | --------------------------- |
| Database    | PostgreSQL                      | SQLite                      |
| DB Location | Container                       | `app/backend/prisma/dev.db` |
| Ports       | 5173 (site and /api)            | 3000, 5173                      |
