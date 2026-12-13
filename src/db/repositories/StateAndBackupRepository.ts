import { eq } from 'drizzle-orm';
import { buildInitialDatabaseState } from '@/data/seedData';
import { CURRENT_SCHEMA_VERSION } from '@/repositories/StorageAdapter';
import { exportBackupJson, parseAndValidateBackup } from '@/services/BackupService';
import type { MiseFlowDatabaseState } from '@/types';
import {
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
  eventMenuSelections,
  eventProductionItems,
  eventTablewareItems,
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
  climateConditions,
  eventPeriods,
  eventTypes,
  safetyMargins,
  standardNotes,
  units,
} from '../schema';
import { FullDatabaseStateSchema } from '../validators/miseflowSchemas';
import {
  listDishesForTenant,
  listMeatCutsForTenant,
  listPackagesForTenant,
  listPreparationsForTenant,
  listProductsForTenant,
  loadSettingsForTenant,
  syncSettingsInTx,
} from './CatalogRepository';
import {
  insertFullEventInTx,
  listClientsForTenant,
  listEventsForTenant,
} from './ClientAndEventRepository';
import { ServerValidationError } from './errors';
import {
  DEFAULT_TENANT_ID,
  assertServerContext,
  ensureTenantExists,
  type DbExecutor,
} from './tenantContext';

/**
 * Gera seed inicial para um tenant:
 * - Catálogos oficiais (4 pacotes, pratos, produtos, preparações, cortes, configurações) sempre são carregados.
 * - Eventos demonstrativos e clientes fictícios NUNCA são carregados automaticamente se `allowDemoEvents = false`.
 */
export function buildSeedDatabaseStateForTenant(
  tenantId: string,
  options: { allowDemoEvents: boolean }
): MiseFlowDatabaseState {
  const base = buildInitialDatabaseState();
  const baseFiltered: MiseFlowDatabaseState = options.allowDemoEvents
    ? base
    : {
        ...base,
        clients: [],
        events: [],
      };

  if (tenantId === DEFAULT_TENANT_ID) {
    return baseFiltered;
  }

  // Isolamento multi-tenant em tabelas cuja PK é global: aplica namespace determinístico ao seed secundário
  const prefix = `${tenantId}__`;
  const scopeId = (id: string) => (id.startsWith(prefix) ? id : `${prefix}${id}`);

  return {
    ...baseFiltered,
    settings: {
      units: baseFiltered.settings.units.map((u) => ({ ...u, id: scopeId(u.id) })),
      publicProfiles: baseFiltered.settings.publicProfiles.map((p) => ({ ...p, id: scopeId(p.id) })),
      climates: baseFiltered.settings.climates.map((c) => ({ ...c, id: scopeId(c.id) })),
      periods: baseFiltered.settings.periods.map((p) => ({ ...p, id: scopeId(p.id) })),
      eventTypes: baseFiltered.settings.eventTypes.map((t) => ({ ...t, id: scopeId(t.id) })),
      safetyMargins: baseFiltered.settings.safetyMargins.map((m) => ({ ...m, id: scopeId(m.id) })),
      standardNotes: baseFiltered.settings.standardNotes.map((n) => ({ ...n, id: scopeId(n.id) })),
    },
    products: baseFiltered.products.map((p) => ({
      ...p,
      id: scopeId(p.id),
      defaultUnitId: scopeId(p.defaultUnitId),
    })),
    meatCuts: baseFiltered.meatCuts.map((m) => ({
      ...m,
      id: scopeId(m.id),
      productId: scopeId(m.productId),
      defaultUnitId: scopeId(m.defaultUnitId),
    })),
    preparations: baseFiltered.preparations.map((prep) => ({
      ...prep,
      id: scopeId(prep.id),
      defaultUnitId: scopeId(prep.defaultUnitId),
      linkedProductIds: prep.linkedProductIds?.map(scopeId),
      linkedMeatIds: prep.linkedMeatIds?.map(scopeId),
      yieldSpec: prep.yieldSpec
        ? { ...prep.yieldSpec, yieldUnitId: scopeId(prep.yieldSpec.yieldUnitId) }
        : undefined,
      ingredients: prep.ingredients.map((ing) => ({
        ...ing,
        productId: scopeId(ing.productId),
        unitId: scopeId(ing.unitId),
        quantity: { ...ing.quantity, unitId: scopeId(ing.quantity.unitId) },
      })),
    })),
    dishes: baseFiltered.dishes.map((d) => ({
      ...d,
      id: scopeId(d.id),
      preparationIds: d.preparationIds.map(scopeId),
      directProductIds: d.directProductIds.map(scopeId),
      meatIds: d.meatIds.map(scopeId),
    })),
    packages: baseFiltered.packages.map((pkg) => ({
      ...pkg,
      id: scopeId(pkg.id),
      categoryRules: pkg.categoryRules.map((rule) => ({
        ...rule,
        id: scopeId(rule.id),
        allowedDishIds: rule.allowedDishIds.map(scopeId),
        fixedDishIds: rule.fixedDishIds?.map(scopeId),
      })),
    })),
    clients: baseFiltered.clients.map((c) => ({ ...c, id: scopeId(c.id) })),
    events: baseFiltered.events.map((evt) => ({
      ...evt,
      id: scopeId(evt.id),
      clientId: scopeId(evt.clientId),
      eventTypeId: scopeId(evt.eventTypeId),
      contractPackageId: scopeId(evt.contractPackageId),
      contractSnapshot: {
        ...evt.contractSnapshot,
        packageId: scopeId(evt.contractSnapshot.packageId),
        removedDishIds: evt.contractSnapshot.removedDishIds.map(scopeId),
        categoryRules: evt.contractSnapshot.categoryRules.map((r) => ({
          ...r,
          id: scopeId(r.id),
          allowedDishIds: r.allowedDishIds.map(scopeId),
          fixedDishIds: r.fixedDishIds?.map(scopeId),
        })),
        selections: evt.contractSnapshot.selections.map((s) => ({
          ...s,
          id: scopeId(s.id),
          originalDishId: s.originalDishId ? scopeId(s.originalDishId) : undefined,
          selectedDishId: scopeId(s.selectedDishId),
          sourcePackageId: scopeId(s.sourcePackageId),
        })),
      },
      variables: {
        ...evt.variables,
        publicProfileId: scopeId(evt.variables.publicProfileId),
        climateId: scopeId(evt.variables.climateId),
        periodId: scopeId(evt.variables.periodId),
        safetyMarginId: evt.variables.safetyMarginId ? scopeId(evt.variables.safetyMarginId) : undefined,
      },
      operationalSheets: {
        ...evt.operationalSheets,
        production: evt.operationalSheets.production.map((p) => ({
          ...p,
          id: scopeId(p.id),
          preparationId: scopeId(p.preparationId),
          sourceDishIds: p.sourceDishIds.map(scopeId),
          quantity: { ...p.quantity, unitId: scopeId(p.quantity.unitId) },
        })),
        meats: evt.operationalSheets.meats.map((m) => ({
          ...m,
          id: scopeId(m.id),
          meatCutId: scopeId(m.meatCutId),
          productId: scopeId(m.productId),
          unitId: scopeId(m.unitId),
          sourceDishIds: m.sourceDishIds.map(scopeId),
          quantity: { ...m.quantity, unitId: scopeId(m.quantity.unitId) },
        })),
        dryGoods: evt.operationalSheets.dryGoods.map((d) => ({
          ...d,
          id: scopeId(d.id),
          productId: scopeId(d.productId),
          unitId: scopeId(d.unitId),
          sourceDishIds: d.sourceDishIds.map(scopeId),
          quantity: { ...d.quantity, unitId: scopeId(d.quantity.unitId) },
        })),
        coldChamber: evt.operationalSheets.coldChamber.map((c) => ({
          ...c,
          id: scopeId(c.id),
          productId: scopeId(c.productId),
          unitId: scopeId(c.unitId),
          sourceDishIds: c.sourceDishIds.map(scopeId),
          quantity: { ...c.quantity, unitId: scopeId(c.quantity.unitId) },
        })),
        hortifruti: evt.operationalSheets.hortifruti.map((h) => ({
          ...h,
          id: scopeId(h.id),
          productId: scopeId(h.productId),
          unitId: scopeId(h.unitId),
          sourceDishIds: h.sourceDishIds.map(scopeId),
          quantity: { ...h.quantity, unitId: scopeId(h.quantity.unitId) },
        })),
        tableware: evt.operationalSheets.tableware.map((t) => ({
          ...t,
          id: scopeId(t.id),
          productId: scopeId(t.productId),
          unitId: scopeId(t.unitId),
          quantityNeeded: { ...t.quantityNeeded, unitId: scopeId(t.quantityNeeded.unitId) },
        })),
        waiterSetup: {
          ...evt.operationalSheets.waiterSetup,
          receptionSetup: {
            ...evt.operationalSheets.waiterSetup.receptionSetup,
            flavoredWaterQuantity: {
              ...evt.operationalSheets.waiterSetup.receptionSetup.flavoredWaterQuantity,
              unitId: scopeId(
                evt.operationalSheets.waiterSetup.receptionSetup.flavoredWaterQuantity.unitId
              ),
            },
          },
          drinksServed: evt.operationalSheets.waiterSetup.drinksServed.map((dr) => ({
            ...dr,
            id: scopeId(dr.id),
            productId: dr.productId ? scopeId(dr.productId) : undefined,
            quantity: { ...dr.quantity, unitId: scopeId(dr.quantity.unitId) },
          })),
        },
      },
      auditLog: evt.auditLog.map((a) => ({ ...a, id: scopeId(a.id) })),
    })),
  };
}

export async function isTenantInitialized(
  executor: DbExecutor,
  tenantId: string
): Promise<boolean> {
  assertServerContext();
  const rows = await executor
    .select({ id: units.id })
    .from(units)
    .where(eq(units.tenantId, tenantId))
    .limit(1);
  return rows.length > 0;
}

export async function loadFullDatabaseStateForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<MiseFlowDatabaseState> {
  assertServerContext();
  const [settings, prods, preps, meats, dishList, pkgs, clientList, eventList] = await Promise.all([
    loadSettingsForTenant(executor, tenantId),
    listProductsForTenant(executor, tenantId),
    listPreparationsForTenant(executor, tenantId),
    listMeatCutsForTenant(executor, tenantId),
    listDishesForTenant(executor, tenantId),
    listPackagesForTenant(executor, tenantId),
    listClientsForTenant(executor, tenantId),
    listEventsForTenant(executor, tenantId),
  ]);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    lastUpdatedAt: new Date().toISOString(),
    settings,
    products: prods,
    preparations: preps,
    meatCuts: meats,
    dishes: dishList,
    packages: pkgs,
    clients: clientList,
    events: eventList,
  };
}

async function clearTenantOperationalDataInTx(tx: DbExecutor, tenantId: string): Promise<void> {
  // Ordem reversa de dependências FK para limpar apenas os dados deste tenant
  await tx.delete(eventAuditLogs).where(eq(eventAuditLogs.tenantId, tenantId));
  await tx.delete(eventFinalConferences).where(eq(eventFinalConferences.tenantId, tenantId));
  await tx.delete(eventWaiterDrinks).where(eq(eventWaiterDrinks.tenantId, tenantId));
  await tx.delete(eventWaiterSetups).where(eq(eventWaiterSetups.tenantId, tenantId));
  await tx.delete(eventTablewareItems).where(eq(eventTablewareItems.tenantId, tenantId));
  await tx.delete(eventHortifrutiItems).where(eq(eventHortifrutiItems.tenantId, tenantId));
  await tx.delete(eventColdItems).where(eq(eventColdItems.tenantId, tenantId));
  await tx.delete(eventDryItems).where(eq(eventDryItems.tenantId, tenantId));
  await tx.delete(eventMeatItems).where(eq(eventMeatItems.tenantId, tenantId));
  await tx.delete(eventProductionItems).where(eq(eventProductionItems.tenantId, tenantId));
  await tx.delete(eventVariables).where(eq(eventVariables.tenantId, tenantId));
  await tx.delete(eventMenuSelections).where(eq(eventMenuSelections.tenantId, tenantId));
  await tx.delete(eventContractSnapshots).where(eq(eventContractSnapshots.tenantId, tenantId));
  await tx.delete(events).where(eq(events.tenantId, tenantId));
  await tx.delete(clients).where(eq(clients.tenantId, tenantId));

  await tx.delete(packageRuleDishes).where(eq(packageRuleDishes.tenantId, tenantId));
  await tx.delete(packageCategoryRules).where(eq(packageCategoryRules.tenantId, tenantId));
  await tx.delete(menuPackages).where(eq(menuPackages.tenantId, tenantId));

  await tx.delete(dishMeats).where(eq(dishMeats.tenantId, tenantId));
  await tx.delete(dishProducts).where(eq(dishProducts.tenantId, tenantId));
  await tx.delete(dishPreparations).where(eq(dishPreparations.tenantId, tenantId));
  await tx.delete(dishes).where(eq(dishes.tenantId, tenantId));

  await tx.delete(preparationMeatLinks).where(eq(preparationMeatLinks.tenantId, tenantId));
  await tx.delete(preparationProductLinks).where(eq(preparationProductLinks.tenantId, tenantId));
  await tx.delete(preparationIngredients).where(eq(preparationIngredients.tenantId, tenantId));
  await tx.delete(preparations).where(eq(preparations.tenantId, tenantId));

  await tx.delete(meatCuts).where(eq(meatCuts.tenantId, tenantId));
  await tx.delete(products).where(eq(products.tenantId, tenantId));

  await tx.delete(standardNotes).where(eq(standardNotes.tenantId, tenantId));
  await tx.delete(safetyMargins).where(eq(safetyMargins.tenantId, tenantId));
  await tx.delete(eventTypes).where(eq(eventTypes.tenantId, tenantId));
  await tx.delete(eventPeriods).where(eq(eventPeriods.tenantId, tenantId));
  await tx.delete(climateConditions).where(eq(climateConditions.tenantId, tenantId));
  await tx.delete(publicProfiles).where(eq(publicProfiles.tenantId, tenantId));
  await tx.delete(units).where(eq(units.tenantId, tenantId));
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

export async function replaceFullTenantStateInTx(
  tx: DbExecutor,
  tenantId: string,
  state: MiseFlowDatabaseState
): Promise<MiseFlowDatabaseState> {
  await ensureTenantExists(tx, tenantId);
  await clearTenantOperationalDataInTx(tx, tenantId);

  const now = new Date();
  await syncSettingsInTx(tx, tenantId, state.settings);

  if (state.products.length > 0) {
    await insertInChunks(
      tx,
      products,
      state.products.map((product) => ({
        id: product.id,
        tenantId,
        name: product.name.trim(),
        category: product.category,
        subcategory: product.subcategory ?? null,
        defaultUnitId: product.defaultUnitId,
        portionSpec: product.portionSpec ?? null,
        variantOptions: product.variantOptions ?? null,
        sheetTags: product.sheetTags,
        notes: product.notes ?? null,
        active: product.active,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }))
    );
  }

  if (state.meatCuts.length > 0) {
    await insertInChunks(
      tx,
      meatCuts,
      state.meatCuts.map((m) => ({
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
  }

  if (state.preparations.length > 0) {
    await insertInChunks(
      tx,
      preparations,
      state.preparations.map((prep) => ({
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

    const prepIngRows = state.preparations.flatMap((prep) =>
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
    );
    await insertInChunks(tx, preparationIngredients, prepIngRows);

    const prepProdRows = state.preparations.flatMap((prep) =>
      [...new Set(prep.linkedProductIds ?? [])].map((productId) => ({
        tenantId,
        preparationId: prep.id,
        productId,
      }))
    );
    await insertInChunks(tx, preparationProductLinks, prepProdRows);

    const prepMeatRows = state.preparations.flatMap((prep) =>
      [...new Set(prep.linkedMeatIds ?? [])].map((meatCutId) => ({
        tenantId,
        preparationId: prep.id,
        meatCutId,
      }))
    );
    await insertInChunks(tx, preparationMeatLinks, prepMeatRows);
  }

  if (state.dishes.length > 0) {
    await insertInChunks(
      tx,
      dishes,
      state.dishes.map((dish) => ({
        id: dish.id,
        tenantId,
        name: dish.name.trim(),
        description: dish.description ?? null,
        courseCategory: dish.courseCategory,
        requiresFreezer: dish.requiresFreezer ?? false,
        tags: dish.tags ?? null,
        active: dish.active,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }))
    );

    const dishPrepRows = state.dishes.flatMap((dish) =>
      [...new Set(dish.preparationIds)].map((preparationId) => ({
        tenantId,
        dishId: dish.id,
        preparationId,
      }))
    );
    await insertInChunks(tx, dishPreparations, dishPrepRows);

    const dishProdRows = state.dishes.flatMap((dish) =>
      [...new Set(dish.directProductIds)].map((productId) => ({
        tenantId,
        dishId: dish.id,
        productId,
      }))
    );
    await insertInChunks(tx, dishProducts, dishProdRows);

    const dishMeatRows = state.dishes.flatMap((dish) =>
      [...new Set(dish.meatIds)].map((meatCutId) => ({
        tenantId,
        dishId: dish.id,
        meatCutId,
      }))
    );
    await insertInChunks(tx, dishMeats, dishMeatRows);
  }

  if (state.packages.length > 0) {
    await insertInChunks(
      tx,
      menuPackages,
      state.packages.map((pkg) => ({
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

    const pkgRuleRows = state.packages.flatMap((pkg) =>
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
    );
    await insertInChunks(tx, packageCategoryRules, pkgRuleRows);

    const pkgRuleDishRows: Array<{
      tenantId: string;
      ruleId: string;
      dishId: string;
      isFixed: boolean;
    }> = [];
    for (const pkg of state.packages) {
      for (const rule of pkg.categoryRules) {
        const seen = new Set<string>();
        for (const dishId of rule.fixedDishIds ?? []) {
          if (!seen.has(dishId)) {
            seen.add(dishId);
            pkgRuleDishRows.push({ tenantId, ruleId: rule.id, dishId, isFixed: true });
          }
        }
        for (const dishId of rule.allowedDishIds) {
          if (!seen.has(dishId)) {
            seen.add(dishId);
            pkgRuleDishRows.push({ tenantId, ruleId: rule.id, dishId, isFixed: false });
          }
        }
      }
    }
    await insertInChunks(tx, packageRuleDishes, pkgRuleDishRows);
  }

  if (state.clients.length > 0) {
    await insertInChunks(
      tx,
      clients,
      state.clients.map((client) => ({
        id: client.id,
        tenantId,
        name: client.name.trim(),
        phone: client.phone.trim(),
        email: client.email ?? null,
        notes: client.notes ?? null,
        version: 1,
        createdAt: client.createdAt ? new Date(client.createdAt) : now,
        updatedAt: now,
      }))
    );
  }

  for (const evt of state.events) {
    await insertFullEventInTx(tx, tenantId, evt);
  }

  return loadFullDatabaseStateForTenant(tx, tenantId);
}

export async function replaceFullTenantState(
  executor: DbExecutor,
  tenantId: string,
  state: MiseFlowDatabaseState
): Promise<MiseFlowDatabaseState> {
  assertServerContext();
  return executor.transaction((tx) => replaceFullTenantStateInTx(tx, tenantId, state));
}

export async function initializeTenantDatabase(
  executor: DbExecutor,
  tenantId: string,
  options: { allowDemoEvents: boolean }
): Promise<MiseFlowDatabaseState> {
  assertServerContext();
  const initialized = await isTenantInitialized(executor, tenantId);
  if (initialized) {
    return loadFullDatabaseStateForTenant(executor, tenantId);
  }

  const seedState = buildSeedDatabaseStateForTenant(tenantId, options);
  return replaceFullTenantState(executor, tenantId, seedState);
}

export async function exportTenantBackupJson(
  executor: DbExecutor,
  tenantId: string
): Promise<string> {
  const state = await loadFullDatabaseStateForTenant(executor, tenantId);
  return exportBackupJson(state);
}

export async function importTenantBackupJson(
  executor: DbExecutor,
  tenantId: string,
  rawJson: string
): Promise<{ state: MiseFlowDatabaseState; checksumVerified: boolean }> {
  assertServerContext();
  const parsedBackup = parseAndValidateBackup(rawJson);
  if (!parsedBackup.ok) {
    throw new ServerValidationError(parsedBackup.error);
  }

  const strictState = FullDatabaseStateSchema.safeParse(parsedBackup.envelope.data);
  if (!strictState.success) {
    throw new ServerValidationError(
      `Backup rejeitado na validação de schema: ${strictState.error.issues[0]?.message ?? 'dados inconsistentes'}`
    );
  }

  const restored = await replaceFullTenantState(executor, tenantId, strictState.data);
  return {
    state: restored,
    checksumVerified: parsedBackup.checksumVerified,
  };
}
