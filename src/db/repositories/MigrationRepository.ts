import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { parseAndValidateBackup } from '@/services/BackupService';
import type {
  AppSettingsCatalog,
  Client,
  Dish,
  MeatCutCatalogItem,
  MenuPackage,
  MiseFlowDatabaseState,
  MiseFlowEvent,
  Preparation,
  Product,
} from '@/types';
import {
  climateConditions,
  clients,
  dishMeats,
  dishPreparations,
  dishProducts,
  dishes,
  eventAuditLogs,
  eventColdItems,
  eventContractSnapshots,
  eventDryItems,
  eventFinalConferences,
  eventHortifrutiItems,
  eventMeatItems,
  eventPeriods,
  eventProductionItems,
  eventTablewareItems,
  eventTypes,
  eventVariables,
  eventWaiterDrinks,
  eventWaiterSetups,
  events,
  meatCuts,
  menuPackages,
  packageCategoryRules,
  packageRuleDishes,
  preparationIngredients,
  preparationMeatLinks,
  preparationProductLinks,
  preparations,
  products,
  publicProfiles,
  safetyMargins,
  standardNotes,
  units,
} from '../schema';
import {
  ClientSchema,
  ClimateConditionConfigSchema,
  DishSchema,
  EventPeriodConfigSchema,
  EventTypeConfigSchema,
  MeatCutCatalogItemSchema,
  MenuPackageSchema,
  MiseFlowEventSchema,
  PreparationSchema,
  ProductSchema,
  PublicProfileConfigSchema,
  SafetyMarginConfigSchema,
  StandardNoteTemplateSchema,
  UnitOfMeasureSchema,
} from '../validators/miseflowSchemas';
import { insertFullEventInTx } from './ClientAndEventRepository';
import { ServerValidationError } from './errors';
import { replaceFullTenantStateInTx } from './StateAndBackupRepository';
import { assertServerContext, ensureTenantExists, type DbExecutor } from './tenantContext';

export const DEMO_EVENT_IDS = new Set(['evt_demo_a', 'evt_demo_b', 'evt_demo_c']);
export const DEMO_CLIENT_IDS = new Set([
  'cli_mariana_lucas',
  'cli_fernanda_rafael',
  'cli_camila_thiago',
]);

export type MigrationMode = 'merge_idempotent' | 'replace_confirmed';

export interface MigrationOptions {
  mode?: MigrationMode;
  dryRun?: boolean;
  confirmOverwrite?: boolean;
  includeDemoEvents?: boolean;
  allowPartialSkip?: boolean;
}

export type MigrationEntityType =
  | 'units'
  | 'publicProfiles'
  | 'climates'
  | 'periods'
  | 'eventTypes'
  | 'safetyMargins'
  | 'standardNotes'
  | 'products'
  | 'meatCuts'
  | 'preparations'
  | 'dishes'
  | 'packages'
  | 'clients'
  | 'events';

export interface EntityMigrationStats {
  sourceCount: number;
  beforeDbCount: number;
  imported: number;
  ignored: number;
  rejected: number;
  afterDbCount: number;
}

export interface MigrationIssue {
  entityType: MigrationEntityType;
  entityId: string;
  entityLabel?: string;
  status: 'ignored' | 'rejected';
  reason: string;
}

export interface TenantDbCounts {
  units: number;
  publicProfiles: number;
  climates: number;
  periods: number;
  eventTypes: number;
  safetyMargins: number;
  standardNotes: number;
  products: number;
  meatCuts: number;
  preparations: number;
  dishes: number;
  packages: number;
  clients: number;
  events: number;
  contractSnapshots: number;
  variables: number;
  auditLogs: number;
  sheetProductionItems: number;
  sheetMeatItems: number;
  sheetDryItems: number;
  sheetColdItems: number;
  sheetHortifrutiItems: number;
  sheetTablewareItems: number;
  sheetWaiterSetups: number;
  sheetWaiterDrinks: number;
  sheetFinalConferences: number;
}

export interface TenantIntegritySummary {
  tenantId: string;
  counts: TenantDbCounts;
  snapshotsMatchEvents: boolean;
  variablesMatchEvents: boolean;
  waiterSetupsMatchEvents: boolean;
  finalConferencesMatchEvents: boolean;
  pendingQuantitiesCount: number;
  calculationEngineDisabled: boolean;
  allChecksPassed: boolean;
}

export interface MigrationReport {
  tenantId: string;
  mode: MigrationMode;
  dryRun: boolean;
  aborted: boolean;
  executedAt: string;
  checksumVerified: boolean | null;
  includeDemoEventsEffective: boolean;
  remappedIdsCount: number;
  byEntity: Record<MigrationEntityType, EntityMigrationStats>;
  totals: {
    sourceCount: number;
    imported: number;
    ignored: number;
    rejected: number;
  };
  issues: MigrationIssue[];
  integrityAfter: TenantIntegritySummary;
  readyForProduction: boolean;
}

const RawContainerSchema = z.object({
  schemaVersion: z.number().int().positive(),
  lastUpdatedAt: z.string().min(1),
  settings: z.object({
    units: z.array(z.unknown()),
    publicProfiles: z.array(z.unknown()),
    climates: z.array(z.unknown()),
    periods: z.array(z.unknown()),
    eventTypes: z.array(z.unknown()),
    safetyMargins: z.array(z.unknown()),
    standardNotes: z.array(z.unknown()),
  }),
  products: z.array(z.unknown()),
  preparations: z.array(z.unknown()),
  meatCuts: z.array(z.unknown()),
  dishes: z.array(z.unknown()),
  packages: z.array(z.unknown()),
  clients: z.array(z.unknown()),
  events: z.array(z.unknown()),
});

async function countForTenant(
  executor: DbExecutor,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any,
  tenantId: string
): Promise<number> {
  const rows = await executor
    .select({ cnt: sql<number>`count(*)::int` })
    .from(table)
    .where(eq(table.tenantId, tenantId));
  return Number(rows[0]?.cnt ?? 0);
}

export async function getTenantIntegritySummary(
  executor: DbExecutor,
  tenantId: string
): Promise<TenantIntegritySummary> {
  assertServerContext();

  const [
    unitCnt,
    profCnt,
    climCnt,
    perCnt,
    typeCnt,
    marginCnt,
    noteCnt,
    prodCnt,
    meatCnt,
    prepCnt,
    dishCnt,
    pkgCnt,
    cliCnt,
    evtCnt,
    snapCnt,
    varCnt,
    auditCnt,
    shProdCnt,
    shMeatCnt,
    shDryCnt,
    shColdCnt,
    shHortiCnt,
    shTableCnt,
    shWaiterCnt,
    shDrinkCnt,
    shConfCnt,
    pendingProdRows,
    pendingMeatRows,
    pendingDryRows,
    pendingColdRows,
    pendingHortiRows,
    pendingTableRows,
  ] = await Promise.all([
    countForTenant(executor, units, tenantId),
    countForTenant(executor, publicProfiles, tenantId),
    countForTenant(executor, climateConditions, tenantId),
    countForTenant(executor, eventPeriods, tenantId),
    countForTenant(executor, eventTypes, tenantId),
    countForTenant(executor, safetyMargins, tenantId),
    countForTenant(executor, standardNotes, tenantId),
    countForTenant(executor, products, tenantId),
    countForTenant(executor, meatCuts, tenantId),
    countForTenant(executor, preparations, tenantId),
    countForTenant(executor, dishes, tenantId),
    countForTenant(executor, menuPackages, tenantId),
    countForTenant(executor, clients, tenantId),
    countForTenant(executor, events, tenantId),
    countForTenant(executor, eventContractSnapshots, tenantId),
    countForTenant(executor, eventVariables, tenantId),
    countForTenant(executor, eventAuditLogs, tenantId),
    countForTenant(executor, eventProductionItems, tenantId),
    countForTenant(executor, eventMeatItems, tenantId),
    countForTenant(executor, eventDryItems, tenantId),
    countForTenant(executor, eventColdItems, tenantId),
    countForTenant(executor, eventHortifrutiItems, tenantId),
    countForTenant(executor, eventTablewareItems, tenantId),
    countForTenant(executor, eventWaiterSetups, tenantId),
    countForTenant(executor, eventWaiterDrinks, tenantId),
    countForTenant(executor, eventFinalConferences, tenantId),
    executor
      .select({ cnt: sql<number>`count(*)::int` })
      .from(eventProductionItems)
      .where(and(eq(eventProductionItems.tenantId, tenantId), eq(eventProductionItems.quantityStatus, 'pending'))),
    executor
      .select({ cnt: sql<number>`count(*)::int` })
      .from(eventMeatItems)
      .where(and(eq(eventMeatItems.tenantId, tenantId), eq(eventMeatItems.quantityStatus, 'pending'))),
    executor
      .select({ cnt: sql<number>`count(*)::int` })
      .from(eventDryItems)
      .where(and(eq(eventDryItems.tenantId, tenantId), eq(eventDryItems.quantityStatus, 'pending'))),
    executor
      .select({ cnt: sql<number>`count(*)::int` })
      .from(eventColdItems)
      .where(and(eq(eventColdItems.tenantId, tenantId), eq(eventColdItems.quantityStatus, 'pending'))),
    executor
      .select({ cnt: sql<number>`count(*)::int` })
      .from(eventHortifrutiItems)
      .where(and(eq(eventHortifrutiItems.tenantId, tenantId), eq(eventHortifrutiItems.quantityStatus, 'pending'))),
    executor
      .select({ cnt: sql<number>`count(*)::int` })
      .from(eventTablewareItems)
      .where(and(eq(eventTablewareItems.tenantId, tenantId), eq(eventTablewareItems.quantityStatus, 'pending'))),
  ]);

  const counts: TenantDbCounts = {
    units: unitCnt,
    publicProfiles: profCnt,
    climates: climCnt,
    periods: perCnt,
    eventTypes: typeCnt,
    safetyMargins: marginCnt,
    standardNotes: noteCnt,
    products: prodCnt,
    meatCuts: meatCnt,
    preparations: prepCnt,
    dishes: dishCnt,
    packages: pkgCnt,
    clients: cliCnt,
    events: evtCnt,
    contractSnapshots: snapCnt,
    variables: varCnt,
    auditLogs: auditCnt,
    sheetProductionItems: shProdCnt,
    sheetMeatItems: shMeatCnt,
    sheetDryItems: shDryCnt,
    sheetColdItems: shColdCnt,
    sheetHortifrutiItems: shHortiCnt,
    sheetTablewareItems: shTableCnt,
    sheetWaiterSetups: shWaiterCnt,
    sheetWaiterDrinks: shDrinkCnt,
    sheetFinalConferences: shConfCnt,
  };

  const pendingQuantitiesCount =
    Number(pendingProdRows[0]?.cnt ?? 0) +
    Number(pendingMeatRows[0]?.cnt ?? 0) +
    Number(pendingDryRows[0]?.cnt ?? 0) +
    Number(pendingColdRows[0]?.cnt ?? 0) +
    Number(pendingHortiRows[0]?.cnt ?? 0) +
    Number(pendingTableRows[0]?.cnt ?? 0);

  const snapshotsMatchEvents = snapCnt === evtCnt;
  const variablesMatchEvents = varCnt === evtCnt;
  const waiterSetupsMatchEvents = shWaiterCnt === evtCnt;
  const finalConferencesMatchEvents = shConfCnt === evtCnt;
  const calculationEngineDisabled = evtCnt === 0 || pendingQuantitiesCount > 0;

  return {
    tenantId,
    counts,
    snapshotsMatchEvents,
    variablesMatchEvents,
    waiterSetupsMatchEvents,
    finalConferencesMatchEvents,
    pendingQuantitiesCount,
    calculationEngineDisabled,
    allChecksPassed:
      snapshotsMatchEvents &&
      variablesMatchEvents &&
      waiterSetupsMatchEvents &&
      finalConferencesMatchEvents,
  };
}

function parseMigrationSourceJson(rawJson: string): {
  rawContainer: z.infer<typeof RawContainerSchema>;
  checksumVerified: boolean | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new ServerValidationError('Arquivo JSON malformado ou ilegível.');
  }

  if (parsed && typeof parsed === 'object' && 'appName' in parsed) {
    const backupCheck = parseAndValidateBackup(rawJson);
    if (!backupCheck.ok) {
      throw new ServerValidationError(backupCheck.error);
    }
    if (!backupCheck.checksumVerified) {
      throw new ServerValidationError(
        'Checksum do backup inválido: o arquivo foi modificado ou está corrompido.'
      );
    }
    const container = RawContainerSchema.safeParse(backupCheck.envelope.data);
    if (!container.success) {
      throw new ServerValidationError(
        `Estrutura de dados inválida no envelope: ${container.error.issues[0]?.message ?? 'formato incompatível'}`
      );
    }
    return { rawContainer: container.data, checksumVerified: true };
  }

  const direct = RawContainerSchema.safeParse(parsed);
  if (!direct.success) {
    throw new ServerValidationError(
      `Estrutura de dados inválida: ${direct.error.issues[0]?.message ?? 'coleções obrigatórias ausentes'}`
    );
  }
  return { rawContainer: direct.data, checksumVerified: null };
}

async function resolveCollisionRemapMap(
  tx: DbExecutor,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any,
  tenantId: string,
  candidateIds: string[]
): Promise<{ sameTenantIds: Set<string>; remapMap: Map<string, string> }> {
  const candidateSet = new Set(candidateIds.filter(Boolean));
  const sameTenantIds = new Set<string>();
  const remapMap = new Map<string, string>();
  if (candidateSet.size === 0) return { sameTenantIds, remapMap };

  const prefixedToRaw = new Map<string, string>();
  for (const rawId of candidateSet) {
    const prefixed = rawId.startsWith(`${tenantId}__`) ? rawId : `${tenantId}__${rawId}`;
    if (prefixed !== rawId) {
      prefixedToRaw.set(prefixed, rawId);
    }
  }

  const allLookupIds = [...new Set([...candidateSet, ...prefixedToRaw.keys()])];
  const otherTenantCollisions: string[] = [];

  const chunkSize = 200;
  for (let i = 0; i < allLookupIds.length; i += chunkSize) {
    const chunk = allLookupIds.slice(i, i + chunkSize);
    const existingRows = (await tx
      .select({ id: table.id, tenantId: table.tenantId })
      .from(table)
      .where(inArray(table.id, chunk))) as Array<{ id: string; tenantId: string }>;

    for (const row of existingRows) {
      if (row.tenantId === tenantId) {
        if (candidateSet.has(row.id)) {
          sameTenantIds.add(row.id);
        }
        const rawFromPrefixed = prefixedToRaw.get(row.id);
        if (rawFromPrefixed) {
          sameTenantIds.add(rawFromPrefixed);
          remapMap.set(rawFromPrefixed, row.id);
        }
      } else if (candidateSet.has(row.id)) {
        otherTenantCollisions.push(row.id);
      }
    }
  }

  for (const rawId of otherTenantCollisions) {
    if (!sameTenantIds.has(rawId) && !remapMap.has(rawId)) {
      // ID já pertence a outro tenant: remapeia para garantir isolamento total sem colisão de PK
      remapMap.set(rawId, `${tenantId}__${rawId}`);
    }
  }

  return { sameTenantIds, remapMap };
}

async function insertInChunks<T extends Record<string, unknown>>(
  tx: DbExecutor,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any,
  rows: T[],
  chunkSize = 150
): Promise<void> {
  for (let i = 0; i < rows.length; i += chunkSize) {
    await tx.insert(table).values(rows.slice(i, i + chunkSize));
  }
}

function validateItems<T extends { id: string }>(
  entityType: MigrationEntityType,
  rawItems: unknown[],
  schema: z.ZodType<T>,
  issues: MigrationIssue[],
  labelFn: (item: T) => string
): { valid: T[]; rejectedCount: number } {
  const valid: T[] = [];
  const seenIds = new Set<string>();
  let rejectedCount = 0;

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const raw = rawItems[idx];
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const rawId =
        raw && typeof raw === 'object' && 'id' in raw && typeof raw.id === 'string'
          ? raw.id
          : `index_${idx}`;
      issues.push({
        entityType,
        entityId: rawId,
        status: 'rejected',
        reason: `Validação Zod falhou: ${parsed.error.issues[0]?.path?.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? 'inválido'}`.trim(),
      });
      rejectedCount += 1;
      continue;
    }

    const item = parsed.data;
    if (seenIds.has(item.id)) {
      issues.push({
        entityType,
        entityId: item.id,
        entityLabel: labelFn(item),
        status: 'rejected',
        reason: `ID duplicado no arquivo de origem (${item.id}).`,
      });
      rejectedCount += 1;
      continue;
    }

    seenIds.add(item.id);
    valid.push(item);
  }

  return { valid, rejectedCount };
}

function getIdMapper(remap: Map<string, string>): (id: string) => string {
  return (id: string) => remap.get(id) ?? id;
}

export async function runSafeMigrationToPostgres(
  executor: DbExecutor,
  tenantId: string,
  rawJson: string,
  options: MigrationOptions = {}
): Promise<MigrationReport> {
  assertServerContext();
  const mode: MigrationMode = options.mode ?? 'merge_idempotent';
  const dryRun = options.dryRun ?? false;
  const allowPartialSkip = options.allowPartialSkip ?? false;

  if (mode === 'replace_confirmed' && !options.confirmOverwrite && !dryRun) {
    throw new ServerValidationError(
      'Modo replace_confirmed exige confirmação explícita (confirmOverwrite: true).'
    );
  }

  // Em produção, eventos demonstrativos nunca são importados automaticamente
  const includeDemoEventsEffective =
    process.env.NODE_ENV === 'production' ? false : Boolean(options.includeDemoEvents);

  const { rawContainer, checksumVerified } = parseMigrationSourceJson(rawJson);
  const issues: MigrationIssue[] = [];

  // 1. Validação Zod por entidade e detecção de IDs duplicados na origem
  const uRes = validateItems('units', rawContainer.settings.units, UnitOfMeasureSchema, issues, (u) => u.code);
  const profRes = validateItems('publicProfiles', rawContainer.settings.publicProfiles, PublicProfileConfigSchema, issues, (p) => p.name);
  const climRes = validateItems('climates', rawContainer.settings.climates, ClimateConditionConfigSchema, issues, (c) => c.name);
  const perRes = validateItems('periods', rawContainer.settings.periods, EventPeriodConfigSchema, issues, (p) => p.name);
  const typeRes = validateItems('eventTypes', rawContainer.settings.eventTypes, EventTypeConfigSchema, issues, (t) => t.name);
  const marginRes = validateItems('safetyMargins', rawContainer.settings.safetyMargins, SafetyMarginConfigSchema, issues, (m) => m.name);
  const noteRes = validateItems('standardNotes', rawContainer.settings.standardNotes, StandardNoteTemplateSchema, issues, (n) => n.title);
  const prodRes = validateItems('products', rawContainer.products, ProductSchema, issues, (p) => p.name);
  const meatRes = validateItems('meatCuts', rawContainer.meatCuts, MeatCutCatalogItemSchema, issues, (m) => m.name);
  const prepRes = validateItems('preparations', rawContainer.preparations, PreparationSchema, issues, (p) => p.name);
  const dishRes = validateItems('dishes', rawContainer.dishes, DishSchema, issues, (d) => d.name);
  const pkgRes = validateItems('packages', rawContainer.packages, MenuPackageSchema, issues, (p) => p.name);
  const cliRes = validateItems('clients', rawContainer.clients, ClientSchema, issues, (c) => c.name);
  const evtRes = validateItems('events', rawContainer.events, MiseFlowEventSchema, issues, (e) => e.name);

  return executor.transaction(async (tx) => {
    await ensureTenantExists(tx, tenantId);
    const beforeIntegrity = await getTenantIntegritySummary(tx, tenantId);
    const beforeCounts = beforeIntegrity.counts;

    const effectiveBefore = (key: keyof TenantDbCounts) =>
      mode === 'replace_confirmed' && !dryRun ? 0 : beforeCounts[key];

    // Carregar IDs e chaves naturais já presentes neste tenant (para idempotência real)
    const [
      unitLookup,
      profLookup,
      climLookup,
      perLookup,
      typeLookup,
      marginLookup,
      noteLookup,
      prodLookup,
      meatLookup,
      prepLookup,
      dishLookup,
      pkgLookup,
      cliLookup,
      evtLookup,
      existingTenantProducts,
      existingTenantPackages,
      existingTenantEvents,
      existingTenantProfiles,
      existingTenantClimates,
      existingTenantPeriods,
      existingTenantTypes,
      existingTenantUnits,
    ] = await Promise.all([
      resolveCollisionRemapMap(tx, units, tenantId, uRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, publicProfiles, tenantId, profRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, climateConditions, tenantId, climRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, eventPeriods, tenantId, perRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, eventTypes, tenantId, typeRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, safetyMargins, tenantId, marginRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, standardNotes, tenantId, noteRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, products, tenantId, prodRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, meatCuts, tenantId, meatRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, preparations, tenantId, prepRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, dishes, tenantId, dishRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, menuPackages, tenantId, pkgRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, clients, tenantId, cliRes.valid.map((x) => x.id)),
      resolveCollisionRemapMap(tx, events, tenantId, evtRes.valid.map((x) => x.id)),
      tx.select({ id: products.id, name: products.name }).from(products).where(eq(products.tenantId, tenantId)),
      tx.select({ id: menuPackages.id, slug: menuPackages.slug }).from(menuPackages).where(eq(menuPackages.tenantId, tenantId)),
      tx.select({ id: events.id, code: events.code }).from(events).where(eq(events.tenantId, tenantId)),
      tx.select({ id: publicProfiles.id, name: publicProfiles.name }).from(publicProfiles).where(eq(publicProfiles.tenantId, tenantId)),
      tx.select({ id: climateConditions.id, name: climateConditions.name }).from(climateConditions).where(eq(climateConditions.tenantId, tenantId)),
      tx.select({ id: eventPeriods.id, name: eventPeriods.name }).from(eventPeriods).where(eq(eventPeriods.tenantId, tenantId)),
      tx.select({ id: eventTypes.id, name: eventTypes.name }).from(eventTypes).where(eq(eventTypes.tenantId, tenantId)),
      tx.select({ id: units.id, code: units.code }).from(units).where(eq(units.tenantId, tenantId)),
    ]);

    const replaceMode = mode === 'replace_confirmed';
    const clearSame = <T extends Set<string>>(s: T): Set<string> => (replaceMode ? new Set() : s);

    const sameUnits = clearSame(unitLookup.sameTenantIds);
    const sameProfiles = clearSame(profLookup.sameTenantIds);
    const sameClimates = clearSame(climLookup.sameTenantIds);
    const samePeriods = clearSame(perLookup.sameTenantIds);
    const sameTypes = clearSame(typeLookup.sameTenantIds);
    const sameMargins = clearSame(marginLookup.sameTenantIds);
    const sameNotes = clearSame(noteLookup.sameTenantIds);
    const sameProds = clearSame(prodLookup.sameTenantIds);
    const sameMeats = clearSame(meatLookup.sameTenantIds);
    const samePreps = clearSame(prepLookup.sameTenantIds);
    const sameDishes = clearSame(dishLookup.sameTenantIds);
    const samePkgs = clearSame(pkgLookup.sameTenantIds);
    const sameClients = clearSame(cliLookup.sameTenantIds);
    const sameEvents = clearSame(evtLookup.sameTenantIds);

    const mapUnit = getIdMapper(unitLookup.remapMap);
    const mapProfile = getIdMapper(profLookup.remapMap);
    const mapClimate = getIdMapper(climLookup.remapMap);
    const mapPeriod = getIdMapper(perLookup.remapMap);
    const mapType = getIdMapper(typeLookup.remapMap);
    const mapMargin = getIdMapper(marginLookup.remapMap);
    const mapNote = getIdMapper(noteLookup.remapMap);
    const mapProd = getIdMapper(prodLookup.remapMap);
    const mapMeat = getIdMapper(meatLookup.remapMap);
    const mapPrep = getIdMapper(prepLookup.remapMap);
    const mapDish = getIdMapper(dishLookup.remapMap);
    const mapPkg = getIdMapper(pkgLookup.remapMap);
    const mapCli = getIdMapper(cliLookup.remapMap);
    const mapEvt = getIdMapper(evtLookup.remapMap);

    const remappedIdsCount =
      unitLookup.remapMap.size +
      profLookup.remapMap.size +
      climLookup.remapMap.size +
      perLookup.remapMap.size +
      typeLookup.remapMap.size +
      marginLookup.remapMap.size +
      noteLookup.remapMap.size +
      prodLookup.remapMap.size +
      meatLookup.remapMap.size +
      prepLookup.remapMap.size +
      dishLookup.remapMap.size +
      pkgLookup.remapMap.size +
      cliLookup.remapMap.size +
      evtLookup.remapMap.size;

    // Conjuntos válidos conhecidos (origem + DB existente) para checar integridade referencial
    const validUnitIds = new Set<string>(
      replaceMode ? [] : existingTenantUnits.map((u) => u.id)
    );
    const unitCodeToId = new Map<string, string>(
      replaceMode ? [] : existingTenantUnits.map((u) => [u.code.trim().toLowerCase(), u.id])
    );

    const toInsertUnits: AppSettingsCatalog['units'] = [];
    let ignUnits = 0;
    let rejUnits = uRes.rejectedCount;
    for (const u of uRes.valid) {
      const codeNorm = u.code.trim().toLowerCase();
      const mappedId = mapUnit(u.id);
      if (sameUnits.has(u.id)) {
        ignUnits += 1;
        issues.push({
          entityType: 'units',
          entityId: u.id,
          entityLabel: u.code,
          status: 'ignored',
          reason: 'Unidade já cadastrada neste tenant (idempotente).',
        });
      } else if (unitCodeToId.has(codeNorm)) {
        const existingId = unitCodeToId.get(codeNorm)!;
        if (!replaceMode && existingTenantUnits.some((eu) => eu.id === existingId)) {
          unitLookup.remapMap.set(u.id, existingId);
          ignUnits += 1;
          issues.push({
            entityType: 'units',
            entityId: u.id,
            entityLabel: u.code,
            status: 'ignored',
            reason: `Código de unidade '${u.code}' já existente neste tenant (idempotente -> ${existingId}).`,
          });
        } else {
          rejUnits += 1;
          issues.push({
            entityType: 'units',
            entityId: u.id,
            entityLabel: u.code,
            status: 'rejected',
            reason: `Código de unidade duplicado no arquivo de origem: '${u.code}'.`,
          });
        }
      } else {
        toInsertUnits.push({ ...u, id: mappedId });
        validUnitIds.add(mappedId);
        unitCodeToId.set(codeNorm, mappedId);
      }
    }

    const processSimpleSetting = <T extends { id: string }>(
      entityType: MigrationEntityType,
      items: T[],
      sameSet: Set<string>,
      remapMap: Map<string, string>,
      existingRows: Array<{ id: string; name: string }>,
      nameFn: (i: T) => string,
      mapFn: (id: string) => string,
      initialRejected: number
    ) => {
      const toInsert: T[] = [];
      const validIds = new Set<string>(replaceMode ? [] : existingRows.map((r) => r.id));
      const existingDbIds = new Set<string>(replaceMode ? [] : existingRows.map((r) => r.id));
      const knownNames = new Map<string, string>(
        replaceMode ? [] : existingRows.map((r) => [r.name.trim().toLowerCase(), r.id])
      );
      let ignored = 0;
      let rejected = initialRejected;
      for (const item of items) {
        const mappedId = mapFn(item.id);
        const normName = nameFn(item).trim().toLowerCase();
        if (sameSet.has(item.id)) {
          ignored += 1;
          issues.push({
            entityType,
            entityId: item.id,
            entityLabel: nameFn(item),
            status: 'ignored',
            reason: 'Parâmetro já existente neste tenant (idempotente).',
          });
        } else if (knownNames.has(normName)) {
          const existingId = knownNames.get(normName)!;
          if (!replaceMode && existingDbIds.has(existingId)) {
            remapMap.set(item.id, existingId);
            ignored += 1;
            issues.push({
              entityType,
              entityId: item.id,
              entityLabel: nameFn(item),
              status: 'ignored',
              reason: `Parâmetro '${nameFn(item)}' já existente neste tenant (idempotente -> ${existingId}).`,
            });
          } else {
            rejected += 1;
            issues.push({
              entityType,
              entityId: item.id,
              entityLabel: nameFn(item),
              status: 'rejected',
              reason: `Nome duplicado no arquivo de origem: '${nameFn(item)}'.`,
            });
          }
        } else {
          toInsert.push({ ...item, id: mappedId });
          validIds.add(mappedId);
          knownNames.set(normName, mappedId);
        }
      }
      return { toInsert, validIds, ignored, rejected };
    };

    const profProc = processSimpleSetting('publicProfiles', profRes.valid, sameProfiles, profLookup.remapMap, existingTenantProfiles, (p) => p.name, mapProfile, profRes.rejectedCount);
    const climProc = processSimpleSetting('climates', climRes.valid, sameClimates, climLookup.remapMap, existingTenantClimates, (c) => c.name, mapClimate, climRes.rejectedCount);
    const perProc = processSimpleSetting('periods', perRes.valid, samePeriods, perLookup.remapMap, existingTenantPeriods, (p) => p.name, mapPeriod, perRes.rejectedCount);
    const typeProc = processSimpleSetting('eventTypes', typeRes.valid, sameTypes, typeLookup.remapMap, existingTenantTypes, (t) => t.name, mapType, typeRes.rejectedCount);

    const validMarginIds = new Set<string>(replaceMode ? [] : sameMargins);
    const toInsertMargins: AppSettingsCatalog['safetyMargins'] = [];
    let ignMargins = 0;
    for (const m of marginRes.valid) {
      const mappedId = mapMargin(m.id);
      if (sameMargins.has(m.id)) {
        ignMargins += 1;
        issues.push({ entityType: 'safetyMargins', entityId: m.id, entityLabel: m.name, status: 'ignored', reason: 'Margem já existente (idempotente).' });
      } else {
        toInsertMargins.push({ ...m, id: mappedId });
        validMarginIds.add(mappedId);
      }
    }

    const toInsertNotes: AppSettingsCatalog['standardNotes'] = [];
    let ignNotes = 0;
    for (const n of noteRes.valid) {
      if (sameNotes.has(n.id)) {
        ignNotes += 1;
        issues.push({ entityType: 'standardNotes', entityId: n.id, entityLabel: n.title, status: 'ignored', reason: 'Observação padrão já existente (idempotente).' });
      } else {
        toInsertNotes.push({ ...n, id: mapNote(n.id) });
      }
    }

    // Produtos (valida unitId FK + unicidade de nome no tenant)
    const existingDbProdIds = new Set<string>(
      replaceMode ? [] : existingTenantProducts.map((p) => p.id)
    );
    const validProductIds = new Set<string>(existingDbProdIds);
    const knownProdNames = new Map<string, string>(
      replaceMode ? [] : existingTenantProducts.map((p) => [p.name.trim().toLowerCase(), p.id])
    );
    const toInsertProds: Product[] = [];
    let ignProds = 0;
    let rejProds = prodRes.rejectedCount;
    for (const p of prodRes.valid) {
      const unitId = mapUnit(p.defaultUnitId);
      if (!validUnitIds.has(unitId)) {
        rejProds += 1;
        issues.push({
          entityType: 'products',
          entityId: p.id,
          entityLabel: p.name,
          status: 'rejected',
          reason: `Unidade de medida inexistente (FK): ${p.defaultUnitId}`,
        });
        continue;
      }
      const normName = p.name.trim().toLowerCase();
      if (sameProds.has(p.id)) {
        ignProds += 1;
        issues.push({
          entityType: 'products',
          entityId: p.id,
          entityLabel: p.name,
          status: 'ignored',
          reason: 'Produto já cadastrado neste tenant (idempotente).',
        });
        continue;
      }
      if (knownProdNames.has(normName)) {
        const existingId = knownProdNames.get(normName)!;
        if (!replaceMode && existingDbProdIds.has(existingId)) {
          prodLookup.remapMap.set(p.id, existingId);
          ignProds += 1;
          issues.push({
            entityType: 'products',
            entityId: p.id,
            entityLabel: p.name,
            status: 'ignored',
            reason: `Produto '${p.name}' já cadastrado neste tenant (idempotente -> ${existingId}).`,
          });
        } else {
          rejProds += 1;
          issues.push({
            entityType: 'products',
            entityId: p.id,
            entityLabel: p.name,
            status: 'rejected',
            reason: `Nome de produto duplicado no arquivo de origem: '${p.name}'.`,
          });
        }
        continue;
      }
      const mappedId = mapProd(p.id);
      toInsertProds.push({ ...p, id: mappedId, defaultUnitId: unitId });
      validProductIds.add(mappedId);
      knownProdNames.set(normName, mappedId);
    }

    // Cortes de carne (valida productId + defaultUnitId)
    const validMeatIds = new Set<string>(replaceMode ? [] : sameMeats);
    if (!replaceMode) {
      const existingMeats = await tx
        .select({ id: meatCuts.id })
        .from(meatCuts)
        .where(eq(meatCuts.tenantId, tenantId));
      for (const m of existingMeats) validMeatIds.add(m.id);
    }
    const toInsertMeats: MeatCutCatalogItem[] = [];
    let ignMeats = 0;
    let rejMeats = meatRes.rejectedCount;
    for (const m of meatRes.valid) {
      const productId = mapProd(m.productId);
      const unitId = mapUnit(m.defaultUnitId);
      if (!validProductIds.has(productId) || !validUnitIds.has(unitId)) {
        rejMeats += 1;
        issues.push({
          entityType: 'meatCuts',
          entityId: m.id,
          entityLabel: m.name,
          status: 'rejected',
          reason: `Produto ou unidade inexistente para corte de carne (${m.productId} / ${m.defaultUnitId}).`,
        });
        continue;
      }
      if (sameMeats.has(m.id)) {
        ignMeats += 1;
        issues.push({ entityType: 'meatCuts', entityId: m.id, entityLabel: m.name, status: 'ignored', reason: 'Corte já existente (idempotente).' });
        continue;
      }
      const mappedId = mapMeat(m.id);
      toInsertMeats.push({ ...m, id: mappedId, productId, defaultUnitId: unitId });
      validMeatIds.add(mappedId);
    }

    // Preparações
    const validPrepIds = new Set<string>(replaceMode ? [] : samePreps);
    if (!replaceMode) {
      const existingPreps = await tx
        .select({ id: preparations.id })
        .from(preparations)
        .where(eq(preparations.tenantId, tenantId));
      for (const p of existingPreps) validPrepIds.add(p.id);
    }
    const toInsertPreps: Preparation[] = [];
    let ignPreps = 0;
    let rejPreps = prepRes.rejectedCount;
    for (const prep of prepRes.valid) {
      const defUnit = mapUnit(prep.defaultUnitId);
      if (!validUnitIds.has(defUnit)) {
        rejPreps += 1;
        issues.push({
          entityType: 'preparations',
          entityId: prep.id,
          entityLabel: prep.name,
          status: 'rejected',
          reason: `Unidade inexistente (FK): ${prep.defaultUnitId}`,
        });
        continue;
      }
      if (samePreps.has(prep.id)) {
        ignPreps += 1;
        issues.push({ entityType: 'preparations', entityId: prep.id, entityLabel: prep.name, status: 'ignored', reason: 'Preparação já existente (idempotente).' });
        continue;
      }
      const mappedId = mapPrep(prep.id);
      toInsertPreps.push({
        ...prep,
        id: mappedId,
        defaultUnitId: defUnit,
        linkedProductIds: prep.linkedProductIds?.map(mapProd).filter((id) => validProductIds.has(id)),
        linkedMeatIds: prep.linkedMeatIds?.map(mapMeat).filter((id) => validMeatIds.has(id)),
        yieldSpec: prep.yieldSpec
          ? { ...prep.yieldSpec, yieldUnitId: mapUnit(prep.yieldSpec.yieldUnitId) }
          : undefined,
        ingredients: prep.ingredients.map((ing) => ({
          ...ing,
          productId: mapProd(ing.productId),
          unitId: mapUnit(ing.unitId),
          quantity: { ...ing.quantity, unitId: mapUnit(ing.quantity.unitId) },
        })),
      });
      validPrepIds.add(mappedId);
    }

    // Pratos
    const validDishIds = new Set<string>(replaceMode ? [] : sameDishes);
    if (!replaceMode) {
      const existingDishes = await tx
        .select({ id: dishes.id })
        .from(dishes)
        .where(eq(dishes.tenantId, tenantId));
      for (const d of existingDishes) validDishIds.add(d.id);
    }
    const toInsertDishes: Dish[] = [];
    let ignDishes = 0;
    let rejDishes = dishRes.rejectedCount;
    for (const d of dishRes.valid) {
      if (sameDishes.has(d.id)) {
        ignDishes += 1;
        issues.push({ entityType: 'dishes', entityId: d.id, entityLabel: d.name, status: 'ignored', reason: 'Prato já existente (idempotente).' });
        continue;
      }
      const prepIds = d.preparationIds.map(mapPrep);
      const prodIds = d.directProductIds.map(mapProd);
      const meatIds = d.meatIds.map(mapMeat);
      const brokenLink =
        prepIds.find((id) => !validPrepIds.has(id)) ??
        prodIds.find((id) => !validProductIds.has(id)) ??
        meatIds.find((id) => !validMeatIds.has(id));
      if (brokenLink) {
        rejDishes += 1;
        issues.push({
          entityType: 'dishes',
          entityId: d.id,
          entityLabel: d.name,
          status: 'rejected',
          reason: `Vínculo inexistente (FK) no prato: ${brokenLink}`,
        });
        continue;
      }
      const mappedId = mapDish(d.id);
      toInsertDishes.push({
        ...d,
        id: mappedId,
        preparationIds: prepIds,
        directProductIds: prodIds,
        meatIds,
      });
      validDishIds.add(mappedId);
    }

    // Pacotes
    const existingDbPkgIds = new Set<string>(
      replaceMode ? [] : existingTenantPackages.map((p) => p.id)
    );
    const validPkgIds = new Set<string>(existingDbPkgIds);
    const knownPkgSlugs = new Map<string, string>(
      replaceMode ? [] : existingTenantPackages.map((p) => [p.slug.trim().toLowerCase(), p.id])
    );
    const toInsertPkgs: MenuPackage[] = [];
    let ignPkgs = 0;
    let rejPkgs = pkgRes.rejectedCount;
    const ruleIdRemap = new Map<string, string>();
    for (const pkg of pkgRes.valid) {
      const slugNorm = pkg.slug.trim().toLowerCase();
      if (samePkgs.has(pkg.id)) {
        ignPkgs += 1;
        issues.push({ entityType: 'packages', entityId: pkg.id, entityLabel: pkg.name, status: 'ignored', reason: 'Pacote já existente neste tenant (idempotente).' });
        continue;
      }
      if (knownPkgSlugs.has(slugNorm)) {
        const existingId = knownPkgSlugs.get(slugNorm)!;
        if (!replaceMode && existingDbPkgIds.has(existingId)) {
          pkgLookup.remapMap.set(pkg.id, existingId);
          ignPkgs += 1;
          issues.push({
            entityType: 'packages',
            entityId: pkg.id,
            entityLabel: pkg.name,
            status: 'ignored',
            reason: `Slug de pacote '${pkg.slug}' já existente neste tenant (idempotente -> ${existingId}).`,
          });
        } else {
          rejPkgs += 1;
          issues.push({
            entityType: 'packages',
            entityId: pkg.id,
            entityLabel: pkg.name,
            status: 'rejected',
            reason: `Slug de pacote duplicado no arquivo de origem: '${pkg.slug}'.`,
          });
        }
        continue;
      }
      const mappedPkgId = mapPkg(pkg.id);
      const mappedRules = pkg.categoryRules.map((rule) => {
        const mappedRuleId =
          tenantId === 'ten_miseflow_default' && remappedIdsCount === 0
            ? rule.id
            : `${mappedPkgId}_${rule.id}`;
        ruleIdRemap.set(rule.id, mappedRuleId);
        return {
          ...rule,
          id: mappedRuleId,
          allowedDishIds: rule.allowedDishIds.map(mapDish).filter((id) => validDishIds.has(id)),
          fixedDishIds: rule.fixedDishIds?.map(mapDish).filter((id) => validDishIds.has(id)),
        };
      });
      toInsertPkgs.push({ ...pkg, id: mappedPkgId, categoryRules: mappedRules });
      validPkgIds.add(mappedPkgId);
      knownPkgSlugs.set(slugNorm, mappedPkgId);
    }

    // Filtrar eventos primeiro para identificar quais clientes demo realmente são necessários
    const existingDbEvtCodes = new Set<string>(
      replaceMode ? [] : existingTenantEvents.map((e) => e.code.trim().toLowerCase())
    );
    const seenBatchEvtCodes = new Set<string>();
    const keptCandidateEvents: MiseFlowEvent[] = [];
    let ignEvts = 0;
    let rejEvts = evtRes.rejectedCount;

    for (const evt of evtRes.valid) {
      if (!includeDemoEventsEffective && DEMO_EVENT_IDS.has(evt.id)) {
        ignEvts += 1;
        issues.push({
          entityType: 'events',
          entityId: evt.id,
          entityLabel: evt.name,
          status: 'ignored',
          reason: 'Evento demonstrativo ignorado automaticamente para proteção da base de produção.',
        });
        continue;
      }
      const codeNorm = evt.code.trim().toLowerCase();
      if (sameEvents.has(evt.id) || (!replaceMode && existingDbEvtCodes.has(codeNorm))) {
        ignEvts += 1;
        issues.push({
          entityType: 'events',
          entityId: evt.id,
          entityLabel: evt.name,
          status: 'ignored',
          reason: 'Evento já existente neste tenant (idempotente).',
        });
        continue;
      }
      if (seenBatchEvtCodes.has(codeNorm)) {
        rejEvts += 1;
        issues.push({
          entityType: 'events',
          entityId: evt.id,
          entityLabel: evt.name,
          status: 'rejected',
          reason: `Código de evento duplicado no arquivo de origem: '${evt.code}'.`,
        });
        continue;
      }
      seenBatchEvtCodes.add(codeNorm);
      keptCandidateEvents.push(evt);
    }

    const usedClientIdsInKeptEvents = new Set(keptCandidateEvents.map((e) => e.clientId));

    // Clientes
    const validClientIds = new Set<string>(replaceMode ? [] : sameClients);
    if (!replaceMode) {
      const existingClients = await tx
        .select({ id: clients.id })
        .from(clients)
        .where(eq(clients.tenantId, tenantId));
      for (const c of existingClients) validClientIds.add(c.id);
    }
    const toInsertClients: Client[] = [];
    let ignClients = 0;
    for (const c of cliRes.valid) {
      if (!includeDemoEventsEffective && DEMO_CLIENT_IDS.has(c.id) && !usedClientIdsInKeptEvents.has(c.id)) {
        ignClients += 1;
        issues.push({
          entityType: 'clients',
          entityId: c.id,
          entityLabel: c.name,
          status: 'ignored',
          reason: 'Cliente demonstrativo ignorado junto com eventos de demonstração.',
        });
        continue;
      }
      if (sameClients.has(c.id)) {
        ignClients += 1;
        issues.push({ entityType: 'clients', entityId: c.id, entityLabel: c.name, status: 'ignored', reason: 'Cliente já existente (idempotente).' });
        continue;
      }
      const mappedId = mapCli(c.id);
      toInsertClients.push({ ...c, id: mappedId });
      validClientIds.add(mappedId);
    }

    // Validar FKs dos eventos candidatos (cliente, tipo de evento, pacote, variáveis, seleções)
    const toInsertEvents: MiseFlowEvent[] = [];
    for (const evt of keptCandidateEvents) {
      const clientId = mapCli(evt.clientId);
      const eventTypeId = mapType(evt.eventTypeId);
      const pkgId = mapPkg(evt.contractPackageId);
      const profileId = mapProfile(evt.variables.publicProfileId);
      const climateId = mapClimate(evt.variables.climateId);
      const periodId = mapPeriod(evt.variables.periodId);

      const brokenRefs: string[] = [];
      if (!validClientIds.has(clientId)) brokenRefs.push(`clientId=${evt.clientId}`);
      if (!typeProc.validIds.has(eventTypeId)) brokenRefs.push(`eventTypeId=${evt.eventTypeId}`);
      if (!validPkgIds.has(pkgId)) brokenRefs.push(`contractPackageId=${evt.contractPackageId}`);
      if (!profProc.validIds.has(profileId)) brokenRefs.push(`publicProfileId=${evt.variables.publicProfileId}`);
      if (!climProc.validIds.has(climateId)) brokenRefs.push(`climateId=${evt.variables.climateId}`);
      if (!perProc.validIds.has(periodId)) brokenRefs.push(`periodId=${evt.variables.periodId}`);
      if (!validPkgIds.has(mapPkg(evt.contractSnapshot.packageId))) {
        brokenRefs.push(`snapshot.packageId=${evt.contractSnapshot.packageId}`);
      }
      for (const s of evt.contractSnapshot.selections) {
        if (!validDishIds.has(mapDish(s.selectedDishId))) {
          brokenRefs.push(`selection.selectedDishId=${s.selectedDishId}`);
        }
        if (s.originalDishId && !validDishIds.has(mapDish(s.originalDishId))) {
          brokenRefs.push(`selection.originalDishId=${s.originalDishId}`);
        }
        if (!validPkgIds.has(mapPkg(s.sourcePackageId))) {
          brokenRefs.push(`selection.sourcePackageId=${s.sourcePackageId}`);
        }
      }
      for (const p of evt.operationalSheets.production) {
        if (!validPrepIds.has(mapPrep(p.preparationId))) brokenRefs.push(`production.preparationId=${p.preparationId}`);
        if (!validUnitIds.has(mapUnit(p.quantity.unitId))) brokenRefs.push(`production.unitId=${p.quantity.unitId}`);
      }
      for (const m of evt.operationalSheets.meats) {
        if (!validMeatIds.has(mapMeat(m.meatCutId))) brokenRefs.push(`meats.meatCutId=${m.meatCutId}`);
        if (!validProductIds.has(mapProd(m.productId))) brokenRefs.push(`meats.productId=${m.productId}`);
        if (!validUnitIds.has(mapUnit(m.unitId))) brokenRefs.push(`meats.unitId=${m.unitId}`);
      }
      for (const d of evt.operationalSheets.dryGoods) {
        if (!validProductIds.has(mapProd(d.productId))) brokenRefs.push(`dryGoods.productId=${d.productId}`);
        if (!validUnitIds.has(mapUnit(d.unitId))) brokenRefs.push(`dryGoods.unitId=${d.unitId}`);
      }
      for (const c of evt.operationalSheets.coldChamber) {
        if (!validProductIds.has(mapProd(c.productId))) brokenRefs.push(`coldChamber.productId=${c.productId}`);
        if (!validUnitIds.has(mapUnit(c.unitId))) brokenRefs.push(`coldChamber.unitId=${c.unitId}`);
      }
      for (const h of evt.operationalSheets.hortifruti) {
        if (!validProductIds.has(mapProd(h.productId))) brokenRefs.push(`hortifruti.productId=${h.productId}`);
        if (!validUnitIds.has(mapUnit(h.unitId))) brokenRefs.push(`hortifruti.unitId=${h.unitId}`);
      }
      for (const t of evt.operationalSheets.tableware) {
        if (!validProductIds.has(mapProd(t.productId))) brokenRefs.push(`tableware.productId=${t.productId}`);
        if (!validUnitIds.has(mapUnit(t.unitId))) brokenRefs.push(`tableware.unitId=${t.unitId}`);
      }
      for (const dr of evt.operationalSheets.waiterSetup.drinksServed) {
        if (dr.productId && !validProductIds.has(mapProd(dr.productId))) {
          brokenRefs.push(`waiterDrinks.productId=${dr.productId}`);
        }
        if (!validUnitIds.has(mapUnit(dr.quantity.unitId))) {
          brokenRefs.push(`waiterDrinks.unitId=${dr.quantity.unitId}`);
        }
      }

      if (brokenRefs.length > 0) {
        rejEvts += 1;
        issues.push({
          entityType: 'events',
          entityId: evt.id,
          entityLabel: evt.name,
          status: 'rejected',
          reason: `Integridade referencial inválida (FK): ${brokenRefs.join(', ')}`,
        });
        continue;
      }

      const mappedEventId = mapEvt(evt.id);
      const scopeChildId = (rawId: string) =>
        rawId.startsWith(mappedEventId) ? rawId : `${mappedEventId}__${rawId}`;

      const mappedEvent: MiseFlowEvent = {
        ...evt,
        id: mappedEventId,
        clientId,
        eventTypeId,
        contractPackageId: pkgId,
        contractSnapshot: {
          ...evt.contractSnapshot,
          packageId: mapPkg(evt.contractSnapshot.packageId),
          removedDishIds: evt.contractSnapshot.removedDishIds.map(mapDish),
          categoryRules: evt.contractSnapshot.categoryRules.map((r) => ({
            ...r,
            id: ruleIdRemap.get(r.id) ?? r.id,
            allowedDishIds: r.allowedDishIds.map(mapDish),
            fixedDishIds: r.fixedDishIds?.map(mapDish),
          })),
          selections: evt.contractSnapshot.selections.map((s) => ({
            ...s,
            id: scopeChildId(s.id),
            originalDishId: s.originalDishId ? mapDish(s.originalDishId) : undefined,
            selectedDishId: mapDish(s.selectedDishId),
            sourcePackageId: mapPkg(s.sourcePackageId),
          })),
        },
        variables: {
          ...evt.variables,
          publicProfileId: profileId,
          climateId,
          periodId,
          safetyMarginId: evt.variables.safetyMarginId ? mapMargin(evt.variables.safetyMarginId) : undefined,
        },
        operationalSheets: {
          ...evt.operationalSheets,
          production: evt.operationalSheets.production.map((p) => ({
            ...p,
            id: scopeChildId(p.id),
            preparationId: mapPrep(p.preparationId),
            sourceDishIds: p.sourceDishIds.map(mapDish),
            quantity: { ...p.quantity, unitId: mapUnit(p.quantity.unitId) },
          })),
          meats: evt.operationalSheets.meats.map((m) => ({
            ...m,
            id: scopeChildId(m.id),
            meatCutId: mapMeat(m.meatCutId),
            productId: mapProd(m.productId),
            unitId: mapUnit(m.unitId),
            sourceDishIds: m.sourceDishIds.map(mapDish),
            quantity: { ...m.quantity, unitId: mapUnit(m.quantity.unitId) },
          })),
          dryGoods: evt.operationalSheets.dryGoods.map((d) => ({
            ...d,
            id: scopeChildId(d.id),
            productId: mapProd(d.productId),
            unitId: mapUnit(d.unitId),
            sourceDishIds: d.sourceDishIds.map(mapDish),
            quantity: { ...d.quantity, unitId: mapUnit(d.quantity.unitId) },
          })),
          coldChamber: evt.operationalSheets.coldChamber.map((c) => ({
            ...c,
            id: scopeChildId(c.id),
            productId: mapProd(c.productId),
            unitId: mapUnit(c.unitId),
            sourceDishIds: c.sourceDishIds.map(mapDish),
            quantity: { ...c.quantity, unitId: mapUnit(c.quantity.unitId) },
          })),
          hortifruti: evt.operationalSheets.hortifruti.map((h) => ({
            ...h,
            id: scopeChildId(h.id),
            productId: mapProd(h.productId),
            unitId: mapUnit(h.unitId),
            sourceDishIds: h.sourceDishIds.map(mapDish),
            quantity: { ...h.quantity, unitId: mapUnit(h.quantity.unitId) },
          })),
          tableware: evt.operationalSheets.tableware.map((t) => ({
            ...t,
            id: scopeChildId(t.id),
            productId: mapProd(t.productId),
            unitId: mapUnit(t.unitId),
            quantityNeeded: { ...t.quantityNeeded, unitId: mapUnit(t.quantityNeeded.unitId) },
          })),
          waiterSetup: {
            ...evt.operationalSheets.waiterSetup,
            receptionSetup: {
              ...evt.operationalSheets.waiterSetup.receptionSetup,
              flavoredWaterQuantity: {
                ...evt.operationalSheets.waiterSetup.receptionSetup.flavoredWaterQuantity,
                unitId: mapUnit(evt.operationalSheets.waiterSetup.receptionSetup.flavoredWaterQuantity.unitId),
              },
            },
            drinksServed: evt.operationalSheets.waiterSetup.drinksServed.map((dr) => ({
              ...dr,
              id: scopeChildId(dr.id),
              productId: dr.productId ? mapProd(dr.productId) : undefined,
              quantity: { ...dr.quantity, unitId: mapUnit(dr.quantity.unitId) },
            })),
          },
        },
        auditLog: evt.auditLog.map((a) => ({
          ...a,
          id: scopeChildId(a.id),
        })),
      };

      toInsertEvents.push(mappedEvent);
    }

    const totalRejected =
      rejUnits +
      profProc.rejected +
      climProc.rejected +
      perProc.rejected +
      typeProc.rejected +
      marginRes.rejectedCount +
      noteRes.rejectedCount +
      rejProds +
      rejMeats +
      rejPreps +
      rejDishes +
      rejPkgs +
      cliRes.rejectedCount +
      rejEvts;

    const aborted = totalRejected > 0 && !allowPartialSkip;

    // 2. Gravação transacional (apenas quando não é dryRun e não foi abortada por rejeições)
    if (!dryRun && !aborted) {
      if (replaceMode) {
        const replacementState: MiseFlowDatabaseState = {
          schemaVersion: rawContainer.schemaVersion,
          lastUpdatedAt: new Date().toISOString(),
          settings: {
            units: toInsertUnits,
            publicProfiles: profProc.toInsert,
            climates: climProc.toInsert,
            periods: perProc.toInsert,
            eventTypes: typeProc.toInsert,
            safetyMargins: toInsertMargins,
            standardNotes: toInsertNotes,
          },
          products: toInsertProds,
          preparations: toInsertPreps,
          meatCuts: toInsertMeats,
          dishes: toInsertDishes,
          packages: toInsertPkgs,
          clients: toInsertClients,
          events: toInsertEvents,
        };
        await replaceFullTenantStateInTx(tx, tenantId, replacementState);
      } else {
        const now = new Date();
        await insertInChunks(
          tx,
          units,
          toInsertUnits.map((u) => ({
            id: u.id,
            tenantId,
            code: u.code,
            label: u.label,
            pluralLabel: u.pluralLabel,
            group: u.group,
            baseUnitCode: u.baseUnitCode ?? null,
            conversionFactorToBase: u.conversionFactorToBase ?? null,
            active: u.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          publicProfiles,
          profProc.toInsert.map((p) => ({
            id: p.id,
            tenantId,
            name: p.name,
            description: p.description,
            futureImpactKey: p.futureImpactKey ?? null,
            active: p.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          climateConditions,
          climProc.toInsert.map((c) => ({
            id: c.id,
            tenantId,
            name: c.name,
            description: c.description,
            futureImpactKey: c.futureImpactKey ?? null,
            active: c.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          eventPeriods,
          perProc.toInsert.map((p) => ({
            id: p.id,
            tenantId,
            name: p.name,
            description: p.description,
            active: p.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          eventTypes,
          typeProc.toInsert.map((t) => ({
            id: t.id,
            tenantId,
            name: t.name,
            active: t.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          safetyMargins,
          toInsertMargins.map((m) => ({
            id: m.id,
            tenantId,
            name: m.name,
            percentage: m.percentage,
            isDefault: m.isDefault,
            description: m.description ?? null,
            active: m.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          standardNotes,
          toInsertNotes.map((n) => ({
            id: n.id,
            tenantId,
            module: n.module,
            title: n.title,
            content: n.content,
            active: n.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          products,
          toInsertProds.map((p) => ({
            id: p.id,
            tenantId,
            name: p.name.trim(),
            category: p.category,
            subcategory: p.subcategory ?? null,
            defaultUnitId: p.defaultUnitId,
            portionSpec: p.portionSpec ?? null,
            variantOptions: p.variantOptions ?? null,
            sheetTags: p.sheetTags,
            notes: p.notes ?? null,
            active: p.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          meatCuts,
          toInsertMeats.map((m) => ({
            id: m.id,
            tenantId,
            name: m.name,
            productId: m.productId,
            defaultUnitId: m.defaultUnitId,
            unitLabel: m.unitLabel,
            defaultTemperar: m.defaultTemperar,
            defaultLevarGrelhado: m.defaultLevarGrelhado,
            defaultLevarReserva: m.defaultLevarReserva,
            notes: m.notes ?? null,
            active: m.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          preparations,
          toInsertPreps.map((prep) => ({
            id: prep.id,
            tenantId,
            name: prep.name.trim(),
            category: prep.category,
            defaultUnitId: prep.defaultUnitId,
            requiresPanType: prep.requiresPanType ?? null,
            contextPlaceholder: prep.contextPlaceholder ?? null,
            yieldAmount: prep.yieldSpec?.yieldAmount ?? null,
            yieldUnitId: prep.yieldSpec?.yieldUnitId ?? null,
            yieldNotes: prep.yieldSpec?.notes ?? null,
            notes: prep.notes ?? null,
            active: prep.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          preparationIngredients,
          toInsertPreps.flatMap((prep) =>
            prep.ingredients.map((ing, idx) => ({
              id: `${prep.id}_ing_${idx}_${ing.productId}`,
              tenantId,
              preparationId: prep.id,
              productId: ing.productId,
              unitId: ing.unitId,
              quantityStatus: ing.quantity.status,
              quantityAmount: ing.quantity.amount,
              quantityReason: ing.quantity.reason ?? null,
              notes: ing.notes ?? null,
            }))
          )
        );
        await insertInChunks(
          tx,
          preparationProductLinks,
          toInsertPreps.flatMap((prep) =>
            [...new Set(prep.linkedProductIds ?? [])].map((productId) => ({
              tenantId,
              preparationId: prep.id,
              productId,
            }))
          )
        );
        await insertInChunks(
          tx,
          preparationMeatLinks,
          toInsertPreps.flatMap((prep) =>
            [...new Set(prep.linkedMeatIds ?? [])].map((meatCutId) => ({
              tenantId,
              preparationId: prep.id,
              meatCutId,
            }))
          )
        );
        await insertInChunks(
          tx,
          dishes,
          toInsertDishes.map((d) => ({
            id: d.id,
            tenantId,
            name: d.name.trim(),
            description: d.description ?? null,
            courseCategory: d.courseCategory,
            requiresFreezer: d.requiresFreezer ?? false,
            tags: d.tags ?? null,
            active: d.active,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          dishPreparations,
          toInsertDishes.flatMap((d) =>
            [...new Set(d.preparationIds)].map((preparationId) => ({
              tenantId,
              dishId: d.id,
              preparationId,
            }))
          )
        );
        await insertInChunks(
          tx,
          dishProducts,
          toInsertDishes.flatMap((d) =>
            [...new Set(d.directProductIds)].map((productId) => ({
              tenantId,
              dishId: d.id,
              productId,
            }))
          )
        );
        await insertInChunks(
          tx,
          dishMeats,
          toInsertDishes.flatMap((d) =>
            [...new Set(d.meatIds)].map((meatCutId) => ({
              tenantId,
              dishId: d.id,
              meatCutId,
            }))
          )
        );
        await insertInChunks(
          tx,
          menuPackages,
          toInsertPkgs.map((pkg) => ({
            id: pkg.id,
            tenantId,
            slug: pkg.slug.trim(),
            name: pkg.name.trim(),
            year: pkg.year,
            subtitle: pkg.subtitle,
            summary: pkg.summary,
            buffetDishCountLabel: pkg.buffetDishCountLabel,
            waiterPerGuests: pkg.staffRules.waiterPerGuests,
            maitrePerGuests: pkg.staffRules.maitrePerGuests ?? null,
            stewardPerGuests: pkg.staffRules.stewardPerGuests,
            contractHours: pkg.staffRules.contractHours,
            crystalGlassIncluded: pkg.crystalGlassIncluded,
            generalConditions: pkg.generalConditions,
            paymentConditions: pkg.paymentConditions,
            active: pkg.active,
            version: 1,
            createdAt: pkg.createdAt ? new Date(pkg.createdAt) : now,
            updatedAt: now,
          }))
        );
        await insertInChunks(
          tx,
          packageCategoryRules,
          toInsertPkgs.flatMap((pkg) =>
            pkg.categoryRules.map((rule, idx) => ({
              id: rule.id,
              tenantId,
              packageId: pkg.id,
              sortOrder: idx,
              courseCategory: rule.courseCategory,
              label: rule.label,
              selectionLimit: rule.selectionLimit,
              isIncluded: rule.isIncluded,
              isOptionalExtra: rule.isOptionalExtra,
              extraCostNote: rule.extraCostNote ?? null,
              notes: rule.notes ?? null,
            }))
          )
        );
        const ruleDishRows: Array<{
          tenantId: string;
          ruleId: string;
          dishId: string;
          isFixed: boolean;
        }> = [];
        for (const pkg of toInsertPkgs) {
          for (const rule of pkg.categoryRules) {
            const seen = new Set<string>();
            for (const dId of rule.fixedDishIds ?? []) {
              if (!seen.has(dId)) {
                seen.add(dId);
                ruleDishRows.push({ tenantId, ruleId: rule.id, dishId: dId, isFixed: true });
              }
            }
            for (const dId of rule.allowedDishIds) {
              if (!seen.has(dId)) {
                seen.add(dId);
                ruleDishRows.push({ tenantId, ruleId: rule.id, dishId: dId, isFixed: false });
              }
            }
          }
        }
        await insertInChunks(tx, packageRuleDishes, ruleDishRows);
        await insertInChunks(
          tx,
          clients,
          toInsertClients.map((c) => ({
            id: c.id,
            tenantId,
            name: c.name.trim(),
            phone: c.phone.trim(),
            email: c.email ?? null,
            notes: c.notes ?? null,
            version: 1,
            createdAt: c.createdAt ? new Date(c.createdAt) : now,
            updatedAt: now,
          }))
        );
        for (const evt of toInsertEvents) {
          await insertFullEventInTx(tx, tenantId, evt);
        }
      }
    }

    const integrityAfter = await getTenantIntegritySummary(tx, tenantId);
    const ac = integrityAfter.counts;

    const buildStats = (
      sourceCount: number,
      beforeKey: keyof TenantDbCounts,
      plannedInsert: number,
      ignored: number,
      rejected: number
    ): EntityMigrationStats => ({
      sourceCount,
      beforeDbCount: beforeCounts[beforeKey],
      imported: aborted ? 0 : plannedInsert,
      ignored,
      rejected,
      afterDbCount: ac[beforeKey],
    });

    const byEntity: Record<MigrationEntityType, EntityMigrationStats> = {
      units: buildStats(rawContainer.settings.units.length, 'units', toInsertUnits.length, ignUnits, rejUnits),
      publicProfiles: buildStats(rawContainer.settings.publicProfiles.length, 'publicProfiles', profProc.toInsert.length, profProc.ignored, profProc.rejected),
      climates: buildStats(rawContainer.settings.climates.length, 'climates', climProc.toInsert.length, climProc.ignored, climProc.rejected),
      periods: buildStats(rawContainer.settings.periods.length, 'periods', perProc.toInsert.length, perProc.ignored, perProc.rejected),
      eventTypes: buildStats(rawContainer.settings.eventTypes.length, 'eventTypes', typeProc.toInsert.length, typeProc.ignored, typeProc.rejected),
      safetyMargins: buildStats(rawContainer.settings.safetyMargins.length, 'safetyMargins', toInsertMargins.length, ignMargins, marginRes.rejectedCount),
      standardNotes: buildStats(rawContainer.settings.standardNotes.length, 'standardNotes', toInsertNotes.length, ignNotes, noteRes.rejectedCount),
      products: buildStats(rawContainer.products.length, 'products', toInsertProds.length, ignProds, rejProds),
      meatCuts: buildStats(rawContainer.meatCuts.length, 'meatCuts', toInsertMeats.length, ignMeats, rejMeats),
      preparations: buildStats(rawContainer.preparations.length, 'preparations', toInsertPreps.length, ignPreps, rejPreps),
      dishes: buildStats(rawContainer.dishes.length, 'dishes', toInsertDishes.length, ignDishes, rejDishes),
      packages: buildStats(rawContainer.packages.length, 'packages', toInsertPkgs.length, ignPkgs, rejPkgs),
      clients: buildStats(rawContainer.clients.length, 'clients', toInsertClients.length, ignClients, cliRes.rejectedCount),
      events: buildStats(rawContainer.events.length, 'events', toInsertEvents.length, ignEvts, rejEvts),
    };

    const countsMatchExpected =
      dryRun || aborted
        ? true
        : Object.entries(byEntity).every(([k, stat]) => {
            const key = k as keyof TenantDbCounts;
            return stat.afterDbCount === effectiveBefore(key) + stat.imported;
          });

    const totalSource = Object.values(byEntity).reduce((s, v) => s + v.sourceCount, 0);
    const totalImported = Object.values(byEntity).reduce((s, v) => s + v.imported, 0);
    const totalIgnored = Object.values(byEntity).reduce((s, v) => s + v.ignored, 0);

    return {
      tenantId,
      mode,
      dryRun,
      aborted,
      executedAt: new Date().toISOString(),
      checksumVerified,
      includeDemoEventsEffective,
      remappedIdsCount,
      byEntity,
      totals: {
        sourceCount: totalSource,
        imported: totalImported,
        ignored: totalIgnored,
        rejected: totalRejected,
      },
      issues,
      integrityAfter,
      readyForProduction:
        !dryRun &&
        !aborted &&
        totalRejected === 0 &&
        countsMatchExpected &&
        integrityAfter.allChecksPassed &&
        integrityAfter.calculationEngineDisabled,
    };
  });
}
