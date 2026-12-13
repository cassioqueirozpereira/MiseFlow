import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  climateConditions,
  dishMeats,
  dishPreparations,
  dishProducts,
  dishes,
  eventPeriods,
  eventTypes,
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
import type {
  AppSettingsCatalog,
  Dish,
  MeatCutCatalogItem,
  MenuPackage,
  PackageCategoryRule,
  Preparation,
  Product,
  SheetOriginTag,
} from '@/types';
import { generateUniqueId } from '@/services/EventService';
import {
  ConcurrencyConflictError,
  DuplicateEntityError,
  EntityNotFoundError,
} from './errors';
import { assertServerContext, ensureTenantExists, type DbExecutor } from './tenantContext';

async function runInTx<T>(
  executor: DbExecutor,
  fn: (tx: DbExecutor) => Promise<T>
): Promise<T> {
  assertServerContext();
  return executor.transaction(async (tx) => fn(tx));
}

export async function loadSettingsForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<AppSettingsCatalog> {
  assertServerContext();

  const [
    unitRows,
    profileRows,
    climateRows,
    periodRows,
    typeRows,
    marginRows,
    noteRows,
  ] = await Promise.all([
    executor.select().from(units).where(eq(units.tenantId, tenantId)).orderBy(asc(units.code)),
    executor
      .select()
      .from(publicProfiles)
      .where(eq(publicProfiles.tenantId, tenantId))
      .orderBy(asc(publicProfiles.name)),
    executor
      .select()
      .from(climateConditions)
      .where(eq(climateConditions.tenantId, tenantId))
      .orderBy(asc(climateConditions.name)),
    executor
      .select()
      .from(eventPeriods)
      .where(eq(eventPeriods.tenantId, tenantId))
      .orderBy(asc(eventPeriods.name)),
    executor
      .select()
      .from(eventTypes)
      .where(eq(eventTypes.tenantId, tenantId))
      .orderBy(asc(eventTypes.name)),
    executor
      .select()
      .from(safetyMargins)
      .where(eq(safetyMargins.tenantId, tenantId))
      .orderBy(asc(safetyMargins.percentage)),
    executor
      .select()
      .from(standardNotes)
      .where(eq(standardNotes.tenantId, tenantId))
      .orderBy(asc(standardNotes.title)),
  ]);

  return {
    units: unitRows.map((u) => ({
      id: u.id,
      code: u.code,
      label: u.label,
      pluralLabel: u.pluralLabel,
      group: u.group,
      baseUnitCode: u.baseUnitCode ?? undefined,
      conversionFactorToBase: u.conversionFactorToBase ?? undefined,
      active: u.active,
    })),
    publicProfiles: profileRows.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      active: p.active,
      futureImpactKey: p.futureImpactKey ?? undefined,
    })),
    climates: climateRows.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      active: c.active,
      futureImpactKey: c.futureImpactKey ?? undefined,
    })),
    periods: periodRows.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      active: p.active,
    })),
    eventTypes: typeRows.map((t) => ({
      id: t.id,
      name: t.name,
      active: t.active,
    })),
    safetyMargins: marginRows.map((m) => ({
      id: m.id,
      name: m.name,
      percentage: m.percentage,
      isDefault: m.isDefault,
      description: m.description ?? undefined,
      active: m.active,
    })),
    standardNotes: noteRows.map((n) => ({
      id: n.id,
      module: n.module,
      title: n.title,
      content: n.content,
      active: n.active,
    })),
  };
}

export async function syncSettingsInTx(
  tx: DbExecutor,
  tenantId: string,
  settings: AppSettingsCatalog
): Promise<AppSettingsCatalog> {
  const now = new Date();
  await ensureTenantExists(tx, tenantId);

  for (const unit of settings.units) {
    await tx
      .insert(units)
      .values({
        id: unit.id,
        tenantId,
        code: unit.code,
        label: unit.label,
        pluralLabel: unit.pluralLabel,
        group: unit.group,
        baseUnitCode: unit.baseUnitCode ?? null,
        conversionFactorToBase: unit.conversionFactorToBase ?? null,
        active: unit.active,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: units.id,
        setWhere: eq(units.tenantId, tenantId),
        set: {
          code: unit.code,
          label: unit.label,
          pluralLabel: unit.pluralLabel,
          group: unit.group,
          baseUnitCode: unit.baseUnitCode ?? null,
          conversionFactorToBase: unit.conversionFactorToBase ?? null,
          active: unit.active,
          updatedAt: now,
        },
      });
  }

  for (const profile of settings.publicProfiles) {
    await tx
      .insert(publicProfiles)
      .values({
        id: profile.id,
        tenantId,
        name: profile.name,
        description: profile.description,
        futureImpactKey: profile.futureImpactKey ?? null,
        active: profile.active,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: publicProfiles.id,
        setWhere: eq(publicProfiles.tenantId, tenantId),
        set: {
          name: profile.name,
          description: profile.description,
          futureImpactKey: profile.futureImpactKey ?? null,
          active: profile.active,
          updatedAt: now,
        },
      });
  }

  for (const climate of settings.climates) {
    await tx
      .insert(climateConditions)
      .values({
        id: climate.id,
        tenantId,
        name: climate.name,
        description: climate.description,
        futureImpactKey: climate.futureImpactKey ?? null,
        active: climate.active,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: climateConditions.id,
        setWhere: eq(climateConditions.tenantId, tenantId),
        set: {
          name: climate.name,
          description: climate.description,
          futureImpactKey: climate.futureImpactKey ?? null,
          active: climate.active,
          updatedAt: now,
        },
      });
  }

  for (const period of settings.periods) {
    await tx
      .insert(eventPeriods)
      .values({
        id: period.id,
        tenantId,
        name: period.name,
        description: period.description,
        active: period.active,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: eventPeriods.id,
        setWhere: eq(eventPeriods.tenantId, tenantId),
        set: {
          name: period.name,
          description: period.description,
          active: period.active,
          updatedAt: now,
        },
      });
  }

  for (const eventType of settings.eventTypes) {
    await tx
      .insert(eventTypes)
      .values({
        id: eventType.id,
        tenantId,
        name: eventType.name,
        active: eventType.active,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: eventTypes.id,
        setWhere: eq(eventTypes.tenantId, tenantId),
        set: {
          name: eventType.name,
          active: eventType.active,
          updatedAt: now,
        },
      });
  }

  for (const margin of settings.safetyMargins) {
    await tx
      .insert(safetyMargins)
      .values({
        id: margin.id,
        tenantId,
        name: margin.name,
        percentage: margin.percentage,
        isDefault: margin.isDefault,
        description: margin.description ?? null,
        active: margin.active,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: safetyMargins.id,
        setWhere: eq(safetyMargins.tenantId, tenantId),
        set: {
          name: margin.name,
          percentage: margin.percentage,
          isDefault: margin.isDefault,
          description: margin.description ?? null,
          active: margin.active,
          updatedAt: now,
        },
      });
  }

  // Standard notes não têm FKs RESTRICT de eventos — podem ser substituídas com segurança
  await tx.delete(standardNotes).where(eq(standardNotes.tenantId, tenantId));
  if (settings.standardNotes.length > 0) {
    await tx.insert(standardNotes).values(
      settings.standardNotes.map((n) => ({
        id: n.id,
        tenantId,
        module: n.module,
        title: n.title,
        content: n.content,
        active: n.active,
        updatedAt: now,
      }))
    );
  }

  return loadSettingsForTenant(tx, tenantId);
}

export async function updateSettingsForTenant(
  executor: DbExecutor,
  tenantId: string,
  settings: AppSettingsCatalog
): Promise<AppSettingsCatalog> {
  return runInTx(executor, (tx) => syncSettingsInTx(tx, tenantId, settings));
}

export async function listProductsForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<Product[]> {
  assertServerContext();
  const rows = await executor
    .select()
    .from(products)
    .where(eq(products.tenantId, tenantId))
    .orderBy(asc(products.name));

  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    subcategory: p.subcategory ?? undefined,
    defaultUnitId: p.defaultUnitId,
    portionSpec: p.portionSpec ?? undefined,
    variantOptions: p.variantOptions ?? undefined,
    sheetTags: (p.sheetTags ?? []) as SheetOriginTag[],
    notes: p.notes ?? undefined,
    active: p.active,
    version: p.version,
  }));
}

export async function upsertProductInTx(
  tx: DbExecutor,
  tenantId: string,
  product: Product,
  expectedVersion?: number
): Promise<Product> {
  await ensureTenantExists(tx, tenantId);
  const now = new Date();
  const normalizedName = product.name.trim();

  const existingByTenant = await tx
    .select({ id: products.id, name: products.name, version: products.version })
    .from(products)
    .where(eq(products.tenantId, tenantId));

  const duplicate = existingByTenant.find(
    (p) => p.id !== product.id && p.name.trim().toLowerCase() === normalizedName.toLowerCase()
  );
  if (duplicate) {
    throw new DuplicateEntityError(`Já existe um produto cadastrado com o nome "${normalizedName}".`);
  }

  const current = existingByTenant.find((p) => p.id === product.id);
  if (current) {
    const targetVersion = expectedVersion ?? product.version;
    if (targetVersion !== undefined) {
      const updated = await tx
        .update(products)
        .set({
          name: normalizedName,
          category: product.category,
          subcategory: product.subcategory ?? null,
          defaultUnitId: product.defaultUnitId,
          portionSpec: product.portionSpec ?? null,
          variantOptions: product.variantOptions ?? null,
          sheetTags: product.sheetTags,
          notes: product.notes ?? null,
          active: product.active,
          version: current.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(products.id, product.id),
            eq(products.tenantId, tenantId),
            eq(products.version, targetVersion)
          )
        )
        .returning({ version: products.version });

      if (updated.length === 0) {
        throw new ConcurrencyConflictError('Produto', product.id, targetVersion, current.version);
      }

      return { ...product, name: normalizedName, version: updated[0].version };
    }

    const updated = await tx
      .update(products)
      .set({
        name: normalizedName,
        category: product.category,
        subcategory: product.subcategory ?? null,
        defaultUnitId: product.defaultUnitId,
        portionSpec: product.portionSpec ?? null,
        variantOptions: product.variantOptions ?? null,
        sheetTags: product.sheetTags,
        notes: product.notes ?? null,
        active: product.active,
        version: current.version + 1,
        updatedAt: now,
      })
      .where(and(eq(products.id, product.id), eq(products.tenantId, tenantId)))
      .returning({ version: products.version });

    return { ...product, name: normalizedName, version: updated[0]?.version ?? current.version + 1 };
  }

  await tx.insert(products).values({
    id: product.id,
    tenantId,
    name: normalizedName,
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
  });

  return { ...product, name: normalizedName, version: 1 };
}

export async function upsertProductForTenant(
  executor: DbExecutor,
  tenantId: string,
  product: Product,
  expectedVersion?: number
): Promise<Product> {
  return runInTx(executor, (tx) => upsertProductInTx(tx, tenantId, product, expectedVersion));
}

export async function listMeatCutsForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<MeatCutCatalogItem[]> {
  assertServerContext();
  const rows = await executor
    .select()
    .from(meatCuts)
    .where(eq(meatCuts.tenantId, tenantId))
    .orderBy(asc(meatCuts.name));

  return rows.map((m) => ({
    id: m.id,
    name: m.name,
    productId: m.productId,
    defaultUnitId: m.defaultUnitId,
    unitLabel: m.unitLabel,
    defaultTemperar: m.defaultTemperar,
    defaultLevarGrelhado: m.defaultLevarGrelhado,
    defaultLevarReserva: m.defaultLevarReserva,
    notes: m.notes ?? undefined,
    active: m.active,
    version: m.version,
  }));
}

export async function listPreparationsForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<Preparation[]> {
  assertServerContext();
  const prepRows = await executor
    .select()
    .from(preparations)
    .where(eq(preparations.tenantId, tenantId))
    .orderBy(asc(preparations.name));

  if (prepRows.length === 0) return [];

  const [ingRows, prodLinkRows, meatLinkRows] = await Promise.all([
    executor
      .select()
      .from(preparationIngredients)
      .where(eq(preparationIngredients.tenantId, tenantId)),
    executor
      .select()
      .from(preparationProductLinks)
      .where(eq(preparationProductLinks.tenantId, tenantId)),
    executor
      .select()
      .from(preparationMeatLinks)
      .where(eq(preparationMeatLinks.tenantId, tenantId)),
  ]);

  const ingByPrep = new Map<string, Preparation['ingredients']>();
  for (const ing of ingRows) {
    const arr = ingByPrep.get(ing.preparationId) ?? [];
    arr.push({
      productId: ing.productId,
      unitId: ing.unitId,
      quantity: {
        status: ing.quantityStatus,
        amount: ing.quantityAmount ?? null,
        unitId: ing.unitId,
        reason: ing.quantityReason ?? undefined,
      },
      notes: ing.notes ?? undefined,
    });
    ingByPrep.set(ing.preparationId, arr);
  }

  const prodLinksByPrep = new Map<string, string[]>();
  for (const link of prodLinkRows) {
    const arr = prodLinksByPrep.get(link.preparationId) ?? [];
    arr.push(link.productId);
    prodLinksByPrep.set(link.preparationId, arr);
  }

  const meatLinksByPrep = new Map<string, string[]>();
  for (const link of meatLinkRows) {
    const arr = meatLinksByPrep.get(link.preparationId) ?? [];
    arr.push(link.meatCutId);
    meatLinksByPrep.set(link.preparationId, arr);
  }

  return prepRows.map((p) => {
    const linkedProducts = prodLinksByPrep.get(p.id);
    const linkedMeats = meatLinksByPrep.get(p.id);
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      defaultUnitId: p.defaultUnitId,
      requiresPanType: p.requiresPanType ?? undefined,
      contextPlaceholder: p.contextPlaceholder ?? undefined,
      ingredients: ingByPrep.get(p.id) ?? [],
      linkedProductIds: linkedProducts && linkedProducts.length > 0 ? linkedProducts : undefined,
      linkedMeatIds: linkedMeats && linkedMeats.length > 0 ? linkedMeats : undefined,
      yieldSpec: p.yieldUnitId
        ? {
            yieldAmount: p.yieldAmount ?? null,
            yieldUnitId: p.yieldUnitId,
            notes: p.yieldNotes ?? undefined,
          }
        : undefined,
      notes: p.notes ?? undefined,
      active: p.active,
      version: p.version,
    };
  });
}

export async function upsertPreparationInTx(
  tx: DbExecutor,
  tenantId: string,
  prep: Preparation,
  expectedVersion?: number
): Promise<Preparation> {
  await ensureTenantExists(tx, tenantId);
  const now = new Date();
  const [existing] = await tx
    .select({ id: preparations.id, version: preparations.version })
    .from(preparations)
    .where(and(eq(preparations.id, prep.id), eq(preparations.tenantId, tenantId)));

  let nextVersion = 1;
  if (existing) {
    const targetVersion = expectedVersion ?? prep.version;
    if (targetVersion !== undefined) {
      const updated = await tx
        .update(preparations)
        .set({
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
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(preparations.id, prep.id),
            eq(preparations.tenantId, tenantId),
            eq(preparations.version, targetVersion)
          )
        )
        .returning({ version: preparations.version });

      if (updated.length === 0) {
        throw new ConcurrencyConflictError('Preparação', prep.id, targetVersion, existing.version);
      }
      nextVersion = updated[0].version;
    } else {
      const updated = await tx
        .update(preparations)
        .set({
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
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(and(eq(preparations.id, prep.id), eq(preparations.tenantId, tenantId)))
        .returning({ version: preparations.version });
      nextVersion = updated[0]?.version ?? existing.version + 1;
    }
  } else {
    await tx.insert(preparations).values({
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
    });
  }

  await Promise.all([
    tx
      .delete(preparationIngredients)
      .where(and(eq(preparationIngredients.preparationId, prep.id), eq(preparationIngredients.tenantId, tenantId))),
    tx
      .delete(preparationProductLinks)
      .where(and(eq(preparationProductLinks.preparationId, prep.id), eq(preparationProductLinks.tenantId, tenantId))),
    tx
      .delete(preparationMeatLinks)
      .where(and(eq(preparationMeatLinks.preparationId, prep.id), eq(preparationMeatLinks.tenantId, tenantId))),
  ]);

  if (prep.ingredients.length > 0) {
    await tx.insert(preparationIngredients).values(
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
  }

  const uniqueProducts = [...new Set(prep.linkedProductIds ?? [])];
  if (uniqueProducts.length > 0) {
    await tx.insert(preparationProductLinks).values(
      uniqueProducts.map((productId) => ({
        tenantId,
        preparationId: prep.id,
        productId,
      }))
    );
  }

  const uniqueMeats = [...new Set(prep.linkedMeatIds ?? [])];
  if (uniqueMeats.length > 0) {
    await tx.insert(preparationMeatLinks).values(
      uniqueMeats.map((meatCutId) => ({
        tenantId,
        preparationId: prep.id,
        meatCutId,
      }))
    );
  }

  return { ...prep, name: prep.name.trim(), version: nextVersion };
}

export async function upsertPreparationForTenant(
  executor: DbExecutor,
  tenantId: string,
  prep: Preparation,
  expectedVersion?: number
): Promise<Preparation> {
  return runInTx(executor, (tx) => upsertPreparationInTx(tx, tenantId, prep, expectedVersion));
}

export async function listDishesForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<Dish[]> {
  assertServerContext();
  const dishRows = await executor
    .select()
    .from(dishes)
    .where(eq(dishes.tenantId, tenantId))
    .orderBy(asc(dishes.name));

  if (dishRows.length === 0) return [];

  const [prepLinks, prodLinks, meatLinks] = await Promise.all([
    executor.select().from(dishPreparations).where(eq(dishPreparations.tenantId, tenantId)),
    executor.select().from(dishProducts).where(eq(dishProducts.tenantId, tenantId)),
    executor.select().from(dishMeats).where(eq(dishMeats.tenantId, tenantId)),
  ]);

  const prepsByDish = new Map<string, string[]>();
  for (const r of prepLinks) {
    const arr = prepsByDish.get(r.dishId) ?? [];
    arr.push(r.preparationId);
    prepsByDish.set(r.dishId, arr);
  }

  const prodsByDish = new Map<string, string[]>();
  for (const r of prodLinks) {
    const arr = prodsByDish.get(r.dishId) ?? [];
    arr.push(r.productId);
    prodsByDish.set(r.dishId, arr);
  }

  const meatsByDish = new Map<string, string[]>();
  for (const r of meatLinks) {
    const arr = meatsByDish.get(r.dishId) ?? [];
    arr.push(r.meatCutId);
    meatsByDish.set(r.dishId, arr);
  }

  return dishRows.map((d) => ({
    id: d.id,
    name: d.name,
    description: d.description ?? undefined,
    courseCategory: d.courseCategory,
    preparationIds: prepsByDish.get(d.id) ?? [],
    directProductIds: prodsByDish.get(d.id) ?? [],
    meatIds: meatsByDish.get(d.id) ?? [],
    requiresFreezer: d.requiresFreezer,
    tags: d.tags ?? undefined,
    active: d.active,
    version: d.version,
  }));
}

export async function upsertDishInTx(
  tx: DbExecutor,
  tenantId: string,
  dish: Dish,
  expectedVersion?: number
): Promise<Dish> {
  await ensureTenantExists(tx, tenantId);
  const now = new Date();
  const [existing] = await tx
    .select({ id: dishes.id, version: dishes.version })
    .from(dishes)
    .where(and(eq(dishes.id, dish.id), eq(dishes.tenantId, tenantId)));

  let nextVersion = 1;
  if (existing) {
    const targetVersion = expectedVersion ?? dish.version;
    if (targetVersion !== undefined) {
      const updated = await tx
        .update(dishes)
        .set({
          name: dish.name.trim(),
          description: dish.description ?? null,
          courseCategory: dish.courseCategory,
          requiresFreezer: dish.requiresFreezer ?? false,
          tags: dish.tags ?? null,
          active: dish.active,
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(dishes.id, dish.id),
            eq(dishes.tenantId, tenantId),
            eq(dishes.version, targetVersion)
          )
        )
        .returning({ version: dishes.version });
      if (updated.length === 0) {
        throw new ConcurrencyConflictError('Prato', dish.id, targetVersion, existing.version);
      }
      nextVersion = updated[0].version;
    } else {
      const updated = await tx
        .update(dishes)
        .set({
          name: dish.name.trim(),
          description: dish.description ?? null,
          courseCategory: dish.courseCategory,
          requiresFreezer: dish.requiresFreezer ?? false,
          tags: dish.tags ?? null,
          active: dish.active,
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(and(eq(dishes.id, dish.id), eq(dishes.tenantId, tenantId)))
        .returning({ version: dishes.version });
      nextVersion = updated[0]?.version ?? existing.version + 1;
    }
  } else {
    await tx.insert(dishes).values({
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
    });
  }

  await Promise.all([
    tx
      .delete(dishPreparations)
      .where(and(eq(dishPreparations.dishId, dish.id), eq(dishPreparations.tenantId, tenantId))),
    tx
      .delete(dishProducts)
      .where(and(eq(dishProducts.dishId, dish.id), eq(dishProducts.tenantId, tenantId))),
    tx
      .delete(dishMeats)
      .where(and(eq(dishMeats.dishId, dish.id), eq(dishMeats.tenantId, tenantId))),
  ]);

  const uniquePreps = [...new Set(dish.preparationIds)];
  if (uniquePreps.length > 0) {
    await tx.insert(dishPreparations).values(
      uniquePreps.map((preparationId) => ({
        tenantId,
        dishId: dish.id,
        preparationId,
      }))
    );
  }

  const uniqueProducts = [...new Set(dish.directProductIds)];
  if (uniqueProducts.length > 0) {
    await tx.insert(dishProducts).values(
      uniqueProducts.map((productId) => ({
        tenantId,
        dishId: dish.id,
        productId,
      }))
    );
  }

  const uniqueMeats = [...new Set(dish.meatIds)];
  if (uniqueMeats.length > 0) {
    await tx.insert(dishMeats).values(
      uniqueMeats.map((meatCutId) => ({
        tenantId,
        dishId: dish.id,
        meatCutId,
      }))
    );
  }

  return { ...dish, name: dish.name.trim(), version: nextVersion };
}

export async function upsertDishForTenant(
  executor: DbExecutor,
  tenantId: string,
  dish: Dish,
  expectedVersion?: number
): Promise<Dish> {
  return runInTx(executor, (tx) => upsertDishInTx(tx, tenantId, dish, expectedVersion));
}

export async function listPackagesForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<MenuPackage[]> {
  assertServerContext();
  const pkgRows = await executor
    .select()
    .from(menuPackages)
    .where(eq(menuPackages.tenantId, tenantId))
    .orderBy(asc(menuPackages.createdAt));

  if (pkgRows.length === 0) return [];

  const ruleRows = await executor
    .select()
    .from(packageCategoryRules)
    .where(eq(packageCategoryRules.tenantId, tenantId))
    .orderBy(asc(packageCategoryRules.sortOrder));

  const ruleIds = ruleRows.map((r) => r.id);
  const ruleDishRows =
    ruleIds.length > 0
      ? await executor
          .select()
          .from(packageRuleDishes)
          .where(
            and(
              eq(packageRuleDishes.tenantId, tenantId),
              inArray(packageRuleDishes.ruleId, ruleIds)
            )
          )
      : [];

  const allowedByRule = new Map<string, string[]>();
  const fixedByRule = new Map<string, string[]>();
  for (const rd of ruleDishRows) {
    if (rd.isFixed) {
      const fixed = fixedByRule.get(rd.ruleId) ?? [];
      fixed.push(rd.dishId);
      fixedByRule.set(rd.ruleId, fixed);
    } else {
      const allowed = allowedByRule.get(rd.ruleId) ?? [];
      allowed.push(rd.dishId);
      allowedByRule.set(rd.ruleId, allowed);
    }
  }

  const rulesByPkg = new Map<string, PackageCategoryRule[]>();
  for (const r of ruleRows) {
    const fixed = fixedByRule.get(r.id);
    const arr = rulesByPkg.get(r.packageId) ?? [];
    arr.push({
      id: r.id,
      courseCategory: r.courseCategory,
      label: r.label,
      selectionLimit: r.selectionLimit,
      isIncluded: r.isIncluded,
      isOptionalExtra: r.isOptionalExtra,
      extraCostNote: r.extraCostNote ?? undefined,
      allowedDishIds: allowedByRule.get(r.id) ?? [],
      fixedDishIds: fixed && fixed.length > 0 ? fixed : undefined,
      notes: r.notes ?? undefined,
    });
    rulesByPkg.set(r.packageId, arr);
  }

  return pkgRows.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    year: p.year,
    subtitle: p.subtitle,
    summary: p.summary,
    buffetDishCountLabel: p.buffetDishCountLabel,
    staffRules: {
      waiterPerGuests: p.waiterPerGuests,
      maitrePerGuests: p.maitrePerGuests ?? undefined,
      stewardPerGuests: p.stewardPerGuests,
      contractHours: p.contractHours,
    },
    crystalGlassIncluded: p.crystalGlassIncluded,
    categoryRules: rulesByPkg.get(p.id) ?? [],
    generalConditions: p.generalConditions ?? [],
    paymentConditions: p.paymentConditions ?? [],
    active: p.active,
    version: p.version,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));
}

export async function upsertPackageInTx(
  tx: DbExecutor,
  tenantId: string,
  pkg: MenuPackage,
  expectedVersion?: number
): Promise<MenuPackage> {
  await ensureTenantExists(tx, tenantId);
  const now = new Date();

  const existingByTenant = await tx
    .select({ id: menuPackages.id, slug: menuPackages.slug, version: menuPackages.version })
    .from(menuPackages)
    .where(eq(menuPackages.tenantId, tenantId));

  const duplicateSlug = existingByTenant.find(
    (p) => p.id !== pkg.id && p.slug.toLowerCase() === pkg.slug.trim().toLowerCase()
  );
  if (duplicateSlug) {
    throw new DuplicateEntityError(`Já existe um pacote com o slug "${pkg.slug}".`);
  }

  const existing = existingByTenant.find((p) => p.id === pkg.id);
  let nextVersion = 1;

  if (existing) {
    const targetVersion = expectedVersion ?? pkg.version;
    if (targetVersion !== undefined) {
      const updated = await tx
        .update(menuPackages)
        .set({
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
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(menuPackages.id, pkg.id),
            eq(menuPackages.tenantId, tenantId),
            eq(menuPackages.version, targetVersion)
          )
        )
        .returning({ version: menuPackages.version });
      if (updated.length === 0) {
        throw new ConcurrencyConflictError('Pacote', pkg.id, targetVersion, existing.version);
      }
      nextVersion = updated[0].version;
    } else {
      const updated = await tx
        .update(menuPackages)
        .set({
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
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(and(eq(menuPackages.id, pkg.id), eq(menuPackages.tenantId, tenantId)))
        .returning({ version: menuPackages.version });
      nextVersion = updated[0]?.version ?? existing.version + 1;
    }
  } else {
    await tx.insert(menuPackages).values({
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
    });
  }

  // Substitui regras comerciais do pacote sem alterar event_contract_snapshots existentes
  await tx
    .delete(packageCategoryRules)
    .where(
      and(
        eq(packageCategoryRules.packageId, pkg.id),
        eq(packageCategoryRules.tenantId, tenantId)
      )
    );

  if (pkg.categoryRules.length > 0) {
    await tx.insert(packageCategoryRules).values(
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

    const ruleDishInserts: Array<{
      tenantId: string;
      ruleId: string;
      dishId: string;
      isFixed: boolean;
    }> = [];

    for (const rule of pkg.categoryRules) {
      const seenDishes = new Set<string>();
      for (const dishId of rule.fixedDishIds ?? []) {
        if (!seenDishes.has(dishId)) {
          seenDishes.add(dishId);
          ruleDishInserts.push({ tenantId, ruleId: rule.id, dishId, isFixed: true });
        }
      }
      for (const dishId of rule.allowedDishIds) {
        if (!seenDishes.has(dishId)) {
          seenDishes.add(dishId);
          ruleDishInserts.push({ tenantId, ruleId: rule.id, dishId, isFixed: false });
        }
      }
    }

    if (ruleDishInserts.length > 0) {
      await tx.insert(packageRuleDishes).values(ruleDishInserts);
    }
  }

  return {
    ...pkg,
    slug: pkg.slug.trim(),
    name: pkg.name.trim(),
    version: nextVersion,
    updatedAt: now.toISOString(),
  };
}

export async function upsertPackageForTenant(
  executor: DbExecutor,
  tenantId: string,
  pkg: MenuPackage,
  expectedVersion?: number
): Promise<MenuPackage> {
  return runInTx(executor, (tx) => upsertPackageInTx(tx, tenantId, pkg, expectedVersion));
}

export async function duplicatePackageForTenant(
  executor: DbExecutor,
  tenantId: string,
  sourcePackageId: string,
  newName: string
): Promise<MenuPackage> {
  return runInTx(executor, async (tx) => {
    const allPkgs = await listPackagesForTenant(tx, tenantId);
    const source = allPkgs.find((p) => p.id === sourcePackageId);
    if (!source) {
      throw new EntityNotFoundError('Pacote de origem', sourcePackageId);
    }

    const nowIso = new Date().toISOString();
    const newPkgId = generateUniqueId('pkg');
    const copy: MenuPackage = {
      ...structuredClone(source),
      id: newPkgId,
      slug: `${source.slug}_copy_${Date.now().toString(36)}`,
      name: newName.trim(),
      categoryRules: source.categoryRules.map((rule) => ({
        ...rule,
        id: `${newPkgId}_${rule.courseCategory}_${generateUniqueId('rule')}`,
      })),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    return upsertPackageInTx(tx, tenantId, copy);
  });
}
