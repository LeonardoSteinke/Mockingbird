FROM node:22-slim AS development

RUN apt-get update -y \
	&& apt-get install -y openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY prisma ./prisma
COPY prisma.config.ts ./
COPY scripts ./scripts

COPY tsconfig.json babel.config.cjs jest.config.cjs ./

EXPOSE 3000

CMD ["sh", "-c", "node scripts/prepare-schema.js && npx prisma generate && npx prisma db push && npm run dev"]

FROM node:22-slim AS build

RUN apt-get update -y \
	&& apt-get install -y openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY prisma ./prisma
COPY prisma.config.ts ./
COPY scripts ./scripts
COPY tsconfig.json babel.config.cjs jest.config.cjs ./
COPY src ./src

ENV DATABASE_URL=postgresql://mockingbird:mockingbird@localhost:5432/mockingbird?schema=public
RUN node scripts/prepare-schema.js
RUN npx prisma generate
RUN npm run build

FROM node:22-slim AS production

RUN apt-get update -y \
	&& apt-get install -y openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm install --omit=dev

COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate
COPY --from=build /app/dist ./dist

ENV NODE_ENV=production
ENV DATABASE_PROVIDER=postgresql
ENV DATABASE_URL=postgresql://mockingbird:mockingbird@postgres:5432/mockingbird?schema=public

EXPOSE 3000

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
