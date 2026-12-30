/** Dados no formato anterior à migração 20261230230000, com os casos difíceis. */
export const LEGACY_DATA = `
INSERT INTO "User" ("id","login","name","password") VALUES (1,'ana','Ana','x');
INSERT INTO "Project" ("id","name","token","userId","updatedAt") VALUES (1,'Loja','tok',1,'2025-01-01 00:00:00');
INSERT INTO "Endpoint" ("id","path","method","statusCode","headers","responseBody","activeResponseStatusCode","order","projectId","createdAt","updatedAt") VALUES
 (1,'/ativa','GET',200,NULL,'{}',404,0,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (2,'/sem-codigo-ativo','GET',200,NULL,'{}',NULL,1,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (3,'/codigo-que-nao-existe','GET',200,NULL,'{}',418,2,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (4,'/sem-respostas','GET',202,NULL,'{"guardada":1}',202,3,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (5,'/sem-respostas-e-sem-corpo','GET',200,NULL,'',0,3,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (6,'/repetida','GET',200,'{"X-A":"1","X-N":2}','{}',500,5,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (7,'/barra','GET',200,NULL,'{}',200,6,1,'2025-01-01 00:00:00','2025-01-01 00:00:00'),
 (8,'/barra/','GET',200,NULL,'{}',200,7,1,'2025-01-01 00:00:00','2025-01-01 00:00:00');
INSERT INTO "Response" ("id","statusCode","responseBody","endpointId") VALUES
 (10,200,'{"r":10}',1),(11,404,'{"r":11}',1),(12,201,'{"r":12}',2),(13,200,'{"r":13}',2),(14,200,'{"r":14}',3),
 (15,200,'{"r":15}',6),(16,500,'{"r":16}',6),(17,500,'{"r":17}',6),(18,200,'{"r":18}',7),(19,200,'{"r":19}',8);
`;

/** Rota, resposta que o mock antigo devolvia (ou a criada) e ordem das respostas. */
export const EXPECTED = [
  [1, 404, '{"r":11}'], [2, 201, '{"r":12}'], [3, 200, '{"r":14}'], [4, 202, '{"guardada":1}'],
  [5, 200, '{}'], [6, 500, '{"r":16}'], [7, 200, '{"r":18}'], [8, 200, '{"r":19}'],
];
export const ACTIVE = `SELECT e."id", r."statusCode", r."responseBody" FROM "Endpoint" e
  JOIN "Response" r ON r."id" = e."activeResponseId" AND r."endpointId" = e."id" ORDER BY e."id"`;
export const ORDERS = `SELECT "order" FROM "Response" WHERE "endpointId" = 6 ORDER BY "id"`;
