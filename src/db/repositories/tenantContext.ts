import type { PgDatabase, PgTransaction } from 'drizzle-orm/pg-core';
import type * as schema from '../schema';
import { tenants } from '../schema';

export const DEFAULT_TENANT_ID = 'ten_miseflow_default';
export const DEFAULT_TENANT_SLUG = 'miseflow-padrao';
export const DEFAULT_TENANT_NAME = 'MiseFlow Buffet (Padrão)';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbExecutor = PgDatabase<any, typeof schema> | PgTransaction<any, typeof schema, any>;

export function assertServerContext(): void {
  if (typeof window !== 'undefined') {
    throw new Error('Repositórios PostgreSQL/Drizzle só podem ser executados no servidor.');
  }
}

/**
 * Garante a existência do registro de tenant antes de gravar dados isolados por tenant_id.
 */
export async function ensureTenantExists(
  executor: DbExecutor,
  tenantId: string = DEFAULT_TENANT_ID,
  metadata?: { slug?: string; name?: string; timezone?: string }
): Promise<void> {
  assertServerContext();
  const slug =
    metadata?.slug ??
    (tenantId === DEFAULT_TENANT_ID ? DEFAULT_TENANT_SLUG : tenantId.toLowerCase().replace(/[^a-z0-9_-]/g, '-'));
  const name =
    metadata?.name ??
    (tenantId === DEFAULT_TENANT_ID ? DEFAULT_TENANT_NAME : `Tenant ${tenantId}`);

  const defaultTz =
    metadata?.timezone ??
    (process.env.MISEFLOW_DEFAULT_TIMEZONE?.trim() || 'America/Sao_Paulo');

  await executor
    .insert(tenants)
    .values({
      id: tenantId,
      slug,
      name,
      defaultTimezone: defaultTz,
      active: true,
      version: 1,
    })
    .onConflictDoNothing({ target: tenants.id });
}
