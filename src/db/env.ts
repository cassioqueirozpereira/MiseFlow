import { z } from 'zod';

const ServerDbEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória para acessar o PostgreSQL em runtime.'),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  MISEFLOW_LOAD_DEMO_DATA: z
    .enum(['true', 'false'])
    .optional()
    .default('false'),
  MISEFLOW_DEFAULT_TIMEZONE: z.string().min(1).optional().default('America/Sao_Paulo'),
  MISEFLOW_BOOTSTRAP_TOKEN: z.string().optional(),
  MISEFLOW_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).optional().default(168),
});

export type ServerDbEnv = z.infer<typeof ServerDbEnvSchema>;

function resolveRawDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || undefined;
}

function resolveRawUnpooledDatabaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.DIRECT_URL?.trim() ||
    undefined
  );
}

/**
 * Validação lazy das variáveis de ambiente do banco de dados.
 * Não executa no top-level do módulo para garantir que `next build`
 * funcione mesmo antes da configuração das variáveis na Vercel/CI.
 */
export function getServerDbEnv(): ServerDbEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerDbEnv() só pode ser executado no servidor.');
  }

  const parsed = ServerDbEnvSchema.safeParse({
    DATABASE_URL: resolveRawDatabaseUrl(),
    DATABASE_URL_UNPOOLED: resolveRawUnpooledDatabaseUrl(),
    MISEFLOW_LOAD_DEMO_DATA: process.env.MISEFLOW_LOAD_DEMO_DATA,
    MISEFLOW_DEFAULT_TIMEZONE: process.env.MISEFLOW_DEFAULT_TIMEZONE,
    MISEFLOW_BOOTSTRAP_TOKEN: process.env.MISEFLOW_BOOTSTRAP_TOKEN,
    MISEFLOW_SESSION_TTL_HOURS: process.env.MISEFLOW_SESSION_TTL_HOURS,
  });

  if (!parsed.success) {
    throw new Error(
      `Configuração de banco inválida: ${parsed.error.issues.map((i) => i.message).join('; ')}`
    );
  }

  return parsed.data;
}

export function isDatabaseConfigured(): boolean {
  return typeof window === 'undefined' && Boolean(resolveRawDatabaseUrl());
}

export function shouldLoadDemoEventsInDb(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.MISEFLOW_LOAD_DEMO_DATA === 'true'
  );
}
