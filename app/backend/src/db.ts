import { PrismaClient } from '@prisma/client';

export const DEFAULT_DATABASE_URL = 'file:./prisma/dev.db';
export const isPostgres = (url: string) => /^postgres(ql)?:\/\//.test(url);

/** PostgreSQL no Docker, SQLite no desenvolvimento: decide pela DATABASE_URL. */
export async function createPrisma(url: string): Promise<PrismaClient> {
  // Os erros já chegam a quem chamou; no log o Prisma repetiria os dados da consulta
  const log: 'warn'[] = ['warn'];
  if (isPostgres(url)) {
    const { PrismaPg } = await import('@prisma/adapter-pg');
    return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }), log });
  }
  const { PrismaLibSql } = await import('@prisma/adapter-libsql');
  return new PrismaClient({ adapter: new PrismaLibSql({ url }), log });
}
