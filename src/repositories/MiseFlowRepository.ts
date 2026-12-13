import {
  CURRENT_SCHEMA_VERSION,
  LocalStorageAdapter,
  type IStorageAdapter,
} from '@/repositories/StorageAdapter';
import { exportBackupJson, parseAndValidateBackup } from '@/services/BackupService';
import type {
  Client,
  Dish,
  MenuPackage,
  MiseFlowDatabaseState,
  MiseFlowEvent,
  Preparation,
  Product,
} from '@/types';

export class MiseFlowRepository {
  private readonly adapter: IStorageAdapter;
  private readonly seedFactory: () => MiseFlowDatabaseState;

  constructor(
    seedFactory: () => MiseFlowDatabaseState,
    adapter: IStorageAdapter = new LocalStorageAdapter()
  ) {
    this.seedFactory = seedFactory;
    this.adapter = adapter;
  }

  public async initialize(): Promise<MiseFlowDatabaseState> {
    const existing = await this.adapter.load();
    if (existing && existing.schemaVersion === CURRENT_SCHEMA_VERSION) {
      return existing;
    }
    const seeded = this.seedFactory();
    await this.adapter.save(seeded);
    return seeded;
  }

  public async saveDatabase(state: MiseFlowDatabaseState): Promise<MiseFlowDatabaseState> {
    const next: MiseFlowDatabaseState = {
      ...state,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      lastUpdatedAt: new Date().toISOString(),
    };
    await this.adapter.save(next);
    return next;
  }

  public async resetToSeed(): Promise<MiseFlowDatabaseState> {
    const seeded = this.seedFactory();
    await this.adapter.save(seeded);
    return seeded;
  }

  public async upsertEvent(
    state: MiseFlowDatabaseState,
    event: MiseFlowEvent
  ): Promise<MiseFlowDatabaseState> {
    const clonedEvent = structuredClone(event);
    const duplicateCode = state.events.some(
      (e) => e.id !== clonedEvent.id && e.code.toLowerCase() === clonedEvent.code.toLowerCase()
    );
    if (duplicateCode) {
      throw new Error(`Já existe um evento cadastrado com o código ${clonedEvent.code}.`);
    }

    const exists = state.events.some((e) => e.id === clonedEvent.id);
    const events = exists
      ? state.events.map((e) => (e.id === clonedEvent.id ? clonedEvent : e))
      : [...state.events, clonedEvent];

    return this.saveDatabase({ ...state, events });
  }

  public async upsertClient(
    state: MiseFlowDatabaseState,
    client: Client
  ): Promise<MiseFlowDatabaseState> {
    const exists = state.clients.some((c) => c.id === client.id);
    const clients = exists
      ? state.clients.map((c) => (c.id === client.id ? client : c))
      : [...state.clients, client];
    return this.saveDatabase({ ...state, clients });
  }

  public async upsertPackage(
    state: MiseFlowDatabaseState,
    pkg: MenuPackage
  ): Promise<MiseFlowDatabaseState> {
    // Integridade: alterar pacote nunca modifica snapshots de eventos já criados
    const exists = state.packages.some((p) => p.id === pkg.id);
    const packages = exists
      ? state.packages.map((p) => (p.id === pkg.id ? pkg : p))
      : [...state.packages, pkg];
    return this.saveDatabase({ ...state, packages });
  }

  public async upsertProduct(
    state: MiseFlowDatabaseState,
    product: Product
  ): Promise<MiseFlowDatabaseState> {
    const duplicate = state.products.some(
      (p) => p.id !== product.id && p.name.trim().toLowerCase() === product.name.trim().toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Já existe um produto cadastrado com o nome "${product.name}".`);
    }
    const exists = state.products.some((p) => p.id === product.id);
    const products = exists
      ? state.products.map((p) => (p.id === product.id ? product : p))
      : [...state.products, product];
    return this.saveDatabase({ ...state, products });
  }

  public async upsertPreparation(
    state: MiseFlowDatabaseState,
    preparation: Preparation
  ): Promise<MiseFlowDatabaseState> {
    const exists = state.preparations.some((p) => p.id === preparation.id);
    const preparations = exists
      ? state.preparations.map((p) => (p.id === preparation.id ? preparation : p))
      : [...state.preparations, preparation];
    return this.saveDatabase({ ...state, preparations });
  }

  public async upsertDish(
    state: MiseFlowDatabaseState,
    dish: Dish
  ): Promise<MiseFlowDatabaseState> {
    const exists = state.dishes.some((d) => d.id === dish.id);
    const dishes = exists
      ? state.dishes.map((d) => (d.id === dish.id ? dish : d))
      : [...state.dishes, dish];
    return this.saveDatabase({ ...state, dishes });
  }

  public exportJson(state: MiseFlowDatabaseState): string {
    return exportBackupJson(state);
  }

  public async importJson(rawJson: string): Promise<{
    state: MiseFlowDatabaseState;
    checksumVerified: boolean;
  }> {
    const result = parseAndValidateBackup(rawJson);
    if (!result.ok) {
      throw new Error(result.error);
    }
    const saved = await this.saveDatabase(result.envelope.data);
    return { state: saved, checksumVerified: result.checksumVerified };
  }
}
