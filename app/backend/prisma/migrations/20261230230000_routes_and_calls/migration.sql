-- Várias respostas por rota com o mesmo código, resposta ativa por id e
-- histórico de chamadas. Preserva os dados: nenhuma rota muda de resposta,
-- salvo a que não tinha nenhuma (abaixo).
--
-- Numa transação só: interrompida, não deixa nada pela metade (src/migrate.ts).
BEGIN;

ALTER TABLE "Response"
  ADD COLUMN "name" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Endpoint" ADD COLUMN "activeResponseId" INTEGER;
-- Antes das consultas por rota abaixo, que sem ele leriam a tabela toda a cada rota
CREATE INDEX "Response_endpointId_idx" ON "Response"("endpointId");

-- Rota sem resposta devolvia 404. Agora toda rota tem ao menos uma: ela ganha a
-- que estava guardada na própria rota e passa a responder.
INSERT INTO "Response" ("statusCode", "responseBody", "endpointId", "createdAt")
SELECT e."statusCode", COALESCE(NULLIF(e."responseBody", ''), '{}'), e."id", e."createdAt"
FROM "Endpoint" e
WHERE NOT EXISTS (SELECT 1 FROM "Response" r WHERE r."endpointId" = e."id");

UPDATE "Response" SET "order" = n."position"
FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "endpointId" ORDER BY "id") - 1 AS "position" FROM "Response") n
WHERE n."id" = "Response"."id";

-- A mesma escolha que o mock fazia: a primeira com o código ativo; senão, a primeira
UPDATE "Endpoint" SET "activeResponseId" = COALESCE(
  (SELECT MIN(r."id") FROM "Response" r
   WHERE r."endpointId" = "Endpoint"."id" AND r."statusCode" = "Endpoint"."activeResponseStatusCode"),
  (SELECT MIN(r."id") FROM "Response" r WHERE r."endpointId" = "Endpoint"."id")
);

ALTER TABLE "Endpoint"
  DROP COLUMN "statusCode",
  DROP COLUMN "responseBody",
  DROP COLUMN "activeResponseStatusCode";

CREATE TABLE "Call" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "endpointId" INTEGER,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "requestHeaders" TEXT NOT NULL,
    "requestBody" TEXT,
    "requestTruncated" BOOLEAN NOT NULL DEFAULT false,
    "statusCode" INTEGER NOT NULL,
    "responseBody" TEXT,
    "responseTruncated" BOOLEAN NOT NULL DEFAULT false,
    "durationMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Call_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Call_projectId_id_idx" ON "Call"("projectId", "id");
CREATE INDEX "Call_endpointId_id_idx" ON "Call"("endpointId", "id");

ALTER TABLE "Call" ADD CONSTRAINT "Call_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Call" ADD CONSTRAINT "Call_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "Endpoint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
