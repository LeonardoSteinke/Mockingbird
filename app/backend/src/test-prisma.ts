console.log('[TEST] Starting...');

const main = async () => {
  console.log('[TEST] Main function started');
  console.log('[TEST] DATABASE_URL:', process.env.DATABASE_URL);
  
  try {
    const { PrismaClient } = await import('@prisma/client');
    console.log('[TEST] PrismaClient imported');
    
    const { PrismaLibSQL } = await import('@prisma/adapter-libsql');
    console.log('[TEST] PrismaLibSQL imported');
    
    const { createClient } = await import('@libsql/client');
    console.log('[TEST] createClient imported');
    
    const libsql = createClient({ url: 'file:./prisma/dev.db' });
    console.log('[TEST] libsql client created');
    
    const adapter = new PrismaLibSQL(libsql);
    console.log('[TEST] adapter created');
    
    const prisma = new PrismaClient({ adapter } as any);
    console.log('[TEST] PrismaClient created');
    
    console.log('[TEST] Success!');
  } catch (error) {
    console.error('[TEST] Error:', error);
  }
};

main();
