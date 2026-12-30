#!/bin/bash

# Setup script para desenvolvimento nativo (SQLite)

echo "🦜 Mockingbird - Setup Nativo (SQLite)"
echo "=================================="
echo ""

# Cores para output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Verificar Node.js
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Node.js não encontrado. Por favor, instale Node.js 22+${NC}"
    exit 1
fi

echo -e "${BLUE}Node.js ${GREEN}$(node -v)${NC}"
echo ""

# Backend setup
echo -e "${BLUE}Instalando dependências do backend...${NC}"
cd app/backend

if [ ! -d "node_modules" ]; then
    npm install
    if [ $? -ne 0 ]; then
        echo -e "${YELLOW}Erro ao instalar dependências do backend${NC}"
        exit 1
    fi
else
    echo "node_modules já existe, pulando npm install"
fi

[ -f .env ] || cp .env.example .env

echo -e "${GREEN}✓ Backend pronto${NC}"
echo ""

# Frontend setup
echo -e "${BLUE}Instalando dependências do frontend...${NC}"
cd ../frontend

if [ ! -d "node_modules" ]; then
    npm install
    if [ $? -ne 0 ]; then
        echo -e "${YELLOW}Erro ao instalar dependências do frontend${NC}"
        exit 1
    fi
else
    echo "node_modules já existe, pulando npm install"
fi

echo -e "${GREEN}✓ Frontend pronto${NC}"
echo ""

# Voltar à raiz
cd ../..

echo -e "${GREEN}=================================="
echo "✓ Setup concluído com sucesso!${NC}"
echo ""
echo -e "${BLUE}Para iniciar o desenvolvimento:${NC}"
echo ""
echo "Terminal 1 (Backend):"
echo -e "  ${YELLOW}cd app/backend && npm run dev${NC}"
echo ""
echo "Terminal 2 (Frontend):"
echo -e "  ${YELLOW}cd app/frontend && npm run dev${NC}"
echo ""
echo -e "${BLUE}URLs:${NC}"
echo "  Backend:  http://localhost:3000"
echo "  Frontend: http://localhost:5173"
echo ""
echo -e "${YELLOW}Banco de dados SQLite:${NC} app/backend/prisma/dev.db"
echo ""
