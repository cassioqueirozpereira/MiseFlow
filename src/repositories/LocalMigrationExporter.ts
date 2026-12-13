import { exportBackupJson, parseAndValidateBackup } from '@/services/BackupService';
import { STORAGE_KEY } from './StorageAdapter';

export const DEMO_EVENT_IDS_SET = new Set(['evt_demo_a', 'evt_demo_b', 'evt_demo_c']);

export interface LocalStorageSnapshotSummary {
  present: boolean;
  schemaVersion: number | null;
  lastUpdatedAt: string | null;
  packagesCount: number;
  dishesCount: number;
  productsCount: number;
  preparationsCount: number;
  meatCutsCount: number;
  clientsCount: number;
  eventsCount: number;
  demoEventsCount: number;
  productionEventsCount: number;
  rawBackupJson: string | null;
  parseError: string | null;
}

/**
 * Lê SOMENTE-LEITURA o estado salvo no localStorage do navegador para exportação
 * ou envio seguro à migração PostgreSQL. Nunca grava, altera ou apaga o localStorage.
 */
export function inspectLocalStorageForMigration(): LocalStorageSnapshotSummary {
  if (typeof window === 'undefined') {
    return {
      present: false,
      schemaVersion: null,
      lastUpdatedAt: null,
      packagesCount: 0,
      dishesCount: 0,
      productsCount: 0,
      preparationsCount: 0,
      meatCutsCount: 0,
      clientsCount: 0,
      eventsCount: 0,
      demoEventsCount: 0,
      productionEventsCount: 0,
      rawBackupJson: null,
      parseError: null,
    };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        present: false,
        schemaVersion: null,
        lastUpdatedAt: null,
        packagesCount: 0,
        dishesCount: 0,
        productsCount: 0,
        preparationsCount: 0,
        meatCutsCount: 0,
        clientsCount: 0,
        eventsCount: 0,
        demoEventsCount: 0,
        productionEventsCount: 0,
        rawBackupJson: null,
        parseError: null,
      };
    }

    const parsedJson = JSON.parse(raw) as unknown;
    let stateCandidate = parsedJson;

    // Caso o usuário tenha armazenado envelope de backup ou estado direto
    if (parsedJson && typeof parsedJson === 'object' && 'appName' in parsedJson) {
      const check = parseAndValidateBackup(raw);
      if (!check.ok) {
        return {
          present: true,
          schemaVersion: null,
          lastUpdatedAt: null,
          packagesCount: 0,
          dishesCount: 0,
          productsCount: 0,
          preparationsCount: 0,
          meatCutsCount: 0,
          clientsCount: 0,
          eventsCount: 0,
          demoEventsCount: 0,
          productionEventsCount: 0,
          rawBackupJson: null,
          parseError: check.error,
        };
      }
      stateCandidate = check.envelope.data;
    }

    if (!stateCandidate || typeof stateCandidate !== 'object') {
      throw new Error('Conteúdo local não representa uma base MiseFlow válida.');
    }

    const data = stateCandidate as Record<string, unknown>;
    const packagesArr = Array.isArray(data.packages) ? data.packages : [];
    const dishesArr = Array.isArray(data.dishes) ? data.dishes : [];
    const productsArr = Array.isArray(data.products) ? data.products : [];
    const prepsArr = Array.isArray(data.preparations) ? data.preparations : [];
    const meatsArr = Array.isArray(data.meatCuts) ? data.meatCuts : [];
    const clientsArr = Array.isArray(data.clients) ? data.clients : [];
    const eventsArr = Array.isArray(data.events) ? data.events : [];

    const demoEventsCount = eventsArr.filter(
      (e) => e && typeof e === 'object' && 'id' in e && DEMO_EVENT_IDS_SET.has(String(e.id))
    ).length;

    const rawBackupJson = exportBackupJson(data as unknown as Parameters<typeof exportBackupJson>[0]);

    return {
      present: true,
      schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : null,
      lastUpdatedAt: typeof data.lastUpdatedAt === 'string' ? data.lastUpdatedAt : null,
      packagesCount: packagesArr.length,
      dishesCount: dishesArr.length,
      productsCount: productsArr.length,
      preparationsCount: prepsArr.length,
      meatCutsCount: meatsArr.length,
      clientsCount: clientsArr.length,
      eventsCount: eventsArr.length,
      demoEventsCount,
      productionEventsCount: Math.max(0, eventsArr.length - demoEventsCount),
      rawBackupJson,
      parseError: null,
    };
  } catch (err) {
    return {
      present: true,
      schemaVersion: null,
      lastUpdatedAt: null,
      packagesCount: 0,
      dishesCount: 0,
      productsCount: 0,
      preparationsCount: 0,
      meatCutsCount: 0,
      clientsCount: 0,
      eventsCount: 0,
      demoEventsCount: 0,
      productionEventsCount: 0,
      rawBackupJson: null,
      parseError: err instanceof Error ? err.message : 'Erro ao inspecionar localStorage.',
    };
  }
}
