import {
  SEED_MEAT_CUTS,
  SEED_PREPARATIONS,
  SEED_PRODUCTS,
  SEED_SETTINGS,
} from '@/data/catalogSeed';
import { DEMO_EVENT_DATE, SEED_CLIENTS, buildDemoEvents } from '@/data/eventsSeed';
import { SEED_DISHES, SEED_PACKAGES } from '@/data/menusSeed';
import { CURRENT_SCHEMA_VERSION } from '@/repositories/StorageAdapter';
import type { MiseFlowDatabaseState } from '@/types';

export {
  DEMO_EVENT_DATE,
  SEED_CLIENTS,
  SEED_DISHES,
  SEED_MEAT_CUTS,
  SEED_PACKAGES,
  SEED_PREPARATIONS,
  SEED_PRODUCTS,
  SEED_SETTINGS,
};

const SEED_TIMESTAMP = '2026-12-10T20:00:00.000Z';

export function buildInitialDatabaseState(): MiseFlowDatabaseState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    lastUpdatedAt: SEED_TIMESTAMP,
    settings: structuredClone(SEED_SETTINGS),
    products: structuredClone(SEED_PRODUCTS),
    preparations: structuredClone(SEED_PREPARATIONS),
    meatCuts: structuredClone(SEED_MEAT_CUTS),
    dishes: structuredClone(SEED_DISHES),
    packages: structuredClone(SEED_PACKAGES),
    clients: structuredClone(SEED_CLIENTS),
    events: buildDemoEvents(),
  };
}
