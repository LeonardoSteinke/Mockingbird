#!/bin/bash
# Prepara o desenvolvimento sem Docker, com SQLite.
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null || [ "$(node -p 'parseInt(process.versions.node)')" -lt 22 ]; then
  echo "Instale o Node.js 22 ou mais novo: https://nodejs.org" >&2
  exit 1
fi

npm install
[ -f app/backend/.env ] || cp app/backend/.env.example app/backend/.env

echo "Pronto. Rode: npm run dev"
echo "Site em http://localhost:5173, servidor em http://localhost:3000"
