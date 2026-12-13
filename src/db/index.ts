import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getServerDbEnv } from './env';
import * as schema from './schema';

export type MiseFlowDb = NodePgDatabase<typeof schema>;

declare global {
  var __miseFlowPool: Pool | undefined;
  var __miseFlowDb: MiseFlowDb | undefined;
}

/**
 * Inicialização lazy da conexão PostgreSQL via pooler (Neon / PostgreSQL padrão).
 * Otimizada para funções serverless na Vercel: pool reduzido, idle curto,
 * timeout tolerante a cold-start (scale-to-zero do Neon) e zero exposição no navegador.
 */
export function getDb(): MiseFlowDb {
  if (typeof window !== 'undefined') {
    throw new Error('A camada Drizzle/PostgreSQL só pode ser executada no servidor.');
  }

  if (globalThis.__miseFlowDb) {
    return globalThis.__miseFlowDb;
  }

  const env = getServerDbEnv();
  const isVercelServerless = Boolean(process.env.VERCEL);

  const pool =
    globalThis.__miseFlowPool ??
    new Pool({
      connectionString: env.DATABASE_URL,
      max: isVercelServerless ? 5 : 10,
      idleTimeoutMillis: isVercelServerless ? 10_000 : 30_000,
      connectionTimeoutMillis: 15_000,
      allowExitOnIdle: isVercelServerless,
    });

  if (!globalThis.__miseFlowPool) {
    pool.on('error', (err) => {
      // Log seguro: nunca expõe connectionString ou segredos
      console.error('[MiseFlow DB Pool Error]', err.message);
    });
  }

  const db = drizzle(pool, { schema });

  globalThis.__miseFlowPool = pool;
  globalThis.__miseFlowDb = db;

  return db;
}

export { schema };
export {
  getServerDbEnv,
  isDatabaseConfigured,
  shouldLoadDemoEventsInDb,
  type ServerDbEnv,
} from './env';
