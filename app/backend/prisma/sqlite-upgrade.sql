-- Bancos SQLite criados antes da migração 20261230230000 (o desenvolvimento
-- usa `prisma db push`, que apagaria as colunas sem levar os dados). A tabela
-- "Call" e os índices dela ficam por conta do próprio `db push`.
BEGIN;
ALTER TABLE "Response" ADD COLUMN "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Response" ADD COLUMN "order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Endpoint" ADD COLUMN "activeResponseId" INTEGER;
-- Antes das consultas por rota abaixo, que sem ele leriam a tabela toda a cada rota
CREATE INDEX "Response_endpointId_idx" ON "Response"("endpointId");

INSERT INTO "Response" ("statusCode", "responseBody", "endpointId", "createdAt")
SELECT e."statusCode", COALESCE(NULLIF(e."responseBody", ''), '{}'), e."id", e."createdAt"
FROM "Endpoint" e
WHERE NOT EXISTS (SELECT 1 FROM "Response" r WHERE r."endpointId" = e."id");

UPDATE "Response" SET "order" = n."position"
FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "endpointId" ORDER BY "id") - 1 AS "position" FROM "Response") n
WHERE n."id" = "Response"."id";

UPDATE "Endpoint" SET "activeResponseId" = COALESCE(
  (SELECT MIN(r."id") FROM "Response" r
   WHERE r."endpointId" = "Endpoint"."id" AND r."statusCode" = "Endpoint"."activeResponseStatusCode"),
  (SELECT MIN(r."id") FROM "Response" r WHERE r."endpointId" = "Endpoint"."id")
);

ALTER TABLE "Endpoint" DROP COLUMN "statusCode";
ALTER TABLE "Endpoint" DROP COLUMN "responseBody";
ALTER TABLE "Endpoint" DROP COLUMN "activeResponseStatusCode";
COMMIT;
