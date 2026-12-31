FROM node:24-slim AS base

# O motor de migração do Prisma precisa do OpenSSL
RUN apt-get update -y \
	&& apt-get install -y openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /app
# --chown: num clone feito com umask 077, só o dono lê os arquivos
COPY --chown=node:node package*.json ./

FROM base AS build

RUN npm ci
COPY tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
# A URL só escolhe o tipo do banco; nada se conecta durante o build
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate
RUN npm run build

FROM base AS production

ENV NODE_ENV=production
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node prisma.config.ts ./
COPY --chown=node:node prisma ./prisma
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate
COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000

CMD ["sh", "-c", "node dist/migrate.js && exec node dist/server.js"]
