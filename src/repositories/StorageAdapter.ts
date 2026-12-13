import { fetchServerState, saveServerState } from '@/repositories/ServerApiClient';
import type { MiseFlowDatabaseState } from '@/types';

export const CURRENT_SCHEMA_VERSION = 1;
export const STORAGE_KEY = 'miseflow:db:v1';

/**
 * Contrato abstrato de persistência preparado para futura troca
 * transparente por SupabaseAdapter sem alterar regras de negócio ou UI.
 */
export interface IStorageAdapter {
  readonly driverName: 'localStorage' | 'memory' | 'postgres-api' | 'supabase';
  load(): Promise<MiseFlowDatabaseState | null>;
  save(state: MiseFlowDatabaseState): Promise<void>;
  clear(): Promise<void>;
}

export class LocalStorageAdapter implements IStorageAdapter {
  public readonly driverName = 'localStorage' as const;
  private readonly key: string;

  constructor(key = STORAGE_KEY) {
    this.key = key;
  }

  public async load(): Promise<MiseFlowDatabaseState | null> {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(this.key);
      if (!raw) return null;
      return JSON.parse(raw) as MiseFlowDatabaseState;
    } catch {
      return null;
    }
  }

  public async save(state: MiseFlowDatabaseState): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.setItem(this.key, JSON.stringify(state));
  }

  public async clear(): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.removeItem(this.key);
  }
}

export class InMemoryStorageAdapter implements IStorageAdapter {
  public readonly driverName = 'memory' as const;
  private state: MiseFlowDatabaseState | null = null;

  constructor(initialState: MiseFlowDatabaseState | null = null) {
    this.state = initialState ? structuredClone(initialState) : null;
  }

  public async load(): Promise<MiseFlowDatabaseState | null> {
    return this.state ? structuredClone(this.state) : null;
  }

  public async save(state: MiseFlowDatabaseState): Promise<void> {
    this.state = structuredClone(state);
  }

  public async clear(): Promise<void> {
    this.state = null;
  }
}

/**
 * Adaptador client-side que persiste via Route Handlers Next.js + Drizzle/PostgreSQL.
 * Nunca acessa credenciais do banco no navegador e nunca apaga o localStorage existente.
 */
export class PostgresApiStorageAdapter implements IStorageAdapter {
  public readonly driverName = 'postgres-api' as const;

  public async load(): Promise<MiseFlowDatabaseState | null> {
    if (typeof window === 'undefined') {
      return null;
    }
    return fetchServerState();
  }

  public async save(state: MiseFlowDatabaseState): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }
    await saveServerState(state);
  }

  public async clear(): Promise<void> {
    // Migração gradual segura: não apaga o localStorage existente.
  }
}
