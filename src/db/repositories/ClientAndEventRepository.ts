import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  clients,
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
  eventWaiterAttachments,
  eventWaiterDrinks,
  eventWaiterSetups,
  events,
  menuPackages,
} from '../schema';
import {
  createEventWithSheets,
  generateUniqueId,
  regenerateEventSheets,
  swapEventMenuDish,
} from '@/services/EventService';
import type { SheetCatalogContext } from '@/services/SheetGeneratorService';
import type {
  Client,
  DishCourseCategory,
  EventAuditEntry,
  EventMenuSelectionItem,
  EventStatus,
  EventVariables,
  MiseFlowEvent,
  WaiterChecklistAttachmentMeta,
} from '@/types';
import type { z } from 'zod';
import type {
  CreateEventRequestSchema,
  UpdateSheetRequestSchema,
} from '../validators/miseflowSchemas';
import {
  listDishesForTenant,
  listMeatCutsForTenant,
  listPackagesForTenant,
  listPreparationsForTenant,
  listProductsForTenant,
  loadSettingsForTenant,
} from './CatalogRepository';
import {
  ConcurrencyConflictError,
  DuplicateEntityError,
  EntityNotFoundError,
  ServerValidationError,
} from './errors';
import {
  MAX_WAITER_ATTACHMENTS_PER_EVENT,
  MAX_WAITER_ATTACHMENT_BYTES,
  verifyAttachmentMagicBytes,
  type AllowedAttachmentMime,
} from '@/lib/attachmentSecurity';
import { assertServerContext, ensureTenantExists, type DbExecutor } from './tenantContext';

export type CreateEventRequest = z.infer<typeof CreateEventRequestSchema>;
export type UpdateSheetRequest = z.infer<typeof UpdateSheetRequestSchema>;

// ----------------------------------------------------------------------------
// CLIENTES
// ----------------------------------------------------------------------------

export async function listClientsForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<Client[]> {
  assertServerContext();
  const rows = await executor
    .select()
    .from(clients)
    .where(eq(clients.tenantId, tenantId))
    .orderBy(asc(clients.name));

  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email ?? undefined,
    notes: c.notes ?? undefined,
    version: c.version,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));
}

export async function upsertClientInTx(
  tx: DbExecutor,
  tenantId: string,
  client: Client,
  expectedVersion?: number
): Promise<Client> {
  await ensureTenantExists(tx, tenantId);
  const now = new Date();
  const [existing] = await tx
    .select({ id: clients.id, version: clients.version })
    .from(clients)
    .where(and(eq(clients.id, client.id), eq(clients.tenantId, tenantId)));

  if (existing) {
    const targetVersion = expectedVersion ?? client.version;
    if (targetVersion !== undefined) {
      const updated = await tx
        .update(clients)
        .set({
          name: client.name.trim(),
          phone: client.phone.trim(),
          email: client.email ?? null,
          notes: client.notes ?? null,
          version: existing.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(clients.id, client.id),
            eq(clients.tenantId, tenantId),
            eq(clients.version, targetVersion)
          )
        )
        .returning({ version: clients.version });

      if (updated.length === 0) {
        throw new ConcurrencyConflictError('Cliente', client.id, targetVersion, existing.version);
      }

      return {
        ...client,
        name: client.name.trim(),
        phone: client.phone.trim(),
        version: updated[0].version,
        updatedAt: now.toISOString(),
      };
    }

    const updated = await tx
      .update(clients)
      .set({
        name: client.name.trim(),
        phone: client.phone.trim(),
        email: client.email ?? null,
        notes: client.notes ?? null,
        version: existing.version + 1,
        updatedAt: now,
      })
      .where(and(eq(clients.id, client.id), eq(clients.tenantId, tenantId)))
      .returning({ version: clients.version });

    return {
      ...client,
      name: client.name.trim(),
      phone: client.phone.trim(),
      version: updated[0]?.version ?? existing.version + 1,
      updatedAt: now.toISOString(),
    };
  }

  await tx.insert(clients).values({
    id: client.id,
    tenantId,
    name: client.name.trim(),
    phone: client.phone.trim(),
    email: client.email ?? null,
    notes: client.notes ?? null,
    version: 1,
    createdAt: client.createdAt ? new Date(client.createdAt) : now,
    updatedAt: now,
  });

  return {
    ...client,
    name: client.name.trim(),
    phone: client.phone.trim(),
    version: 1,
    updatedAt: now.toISOString(),
  };
}

export async function upsertClientForTenant(
  executor: DbExecutor,
  tenantId: string,
  client: Client,
  expectedVersion?: number
): Promise<Client> {
  assertServerContext();
  return executor.transaction((tx) => upsertClientInTx(tx, tenantId, client, expectedVersion));
}

// ----------------------------------------------------------------------------
// HIDRATAÇÃO E SINCRONIZAÇÃO DE EVENTOS + 7 FICHAS
// ----------------------------------------------------------------------------

export async function hydrateEventsByRows(
  executor: DbExecutor,
  tenantId: string,
  eventRows: Array<typeof events.$inferSelect>
): Promise<MiseFlowEvent[]> {
  if (eventRows.length === 0) return [];
  const eventIds = eventRows.map((e) => e.id);

  const [
    snapshots,
    selections,
    variablesRows,
    auditRows,
    prodRows,
    meatRows,
    dryRows,
    coldRows,
    hortiRows,
    tablewareRows,
    waiterSetupRows,
    waiterDrinkRows,
    waiterAttachmentRows,
    conferenceRows,
  ] = await Promise.all([
    executor
      .select()
      .from(eventContractSnapshots)
      .where(and(eq(eventContractSnapshots.tenantId, tenantId), inArray(eventContractSnapshots.eventId, eventIds))),
    executor
      .select()
      .from(eventMenuSelections)
      .where(and(eq(eventMenuSelections.tenantId, tenantId), inArray(eventMenuSelections.eventId, eventIds))),
    executor
      .select()
      .from(eventVariables)
      .where(and(eq(eventVariables.tenantId, tenantId), inArray(eventVariables.eventId, eventIds))),
    executor
      .select()
      .from(eventAuditLogs)
      .where(and(eq(eventAuditLogs.tenantId, tenantId), inArray(eventAuditLogs.eventId, eventIds)))
      .orderBy(asc(eventAuditLogs.timestamp)),
    executor
      .select()
      .from(eventProductionItems)
      .where(and(eq(eventProductionItems.tenantId, tenantId), inArray(eventProductionItems.eventId, eventIds))),
    executor
      .select()
      .from(eventMeatItems)
      .where(and(eq(eventMeatItems.tenantId, tenantId), inArray(eventMeatItems.eventId, eventIds))),
    executor
      .select()
      .from(eventDryItems)
      .where(and(eq(eventDryItems.tenantId, tenantId), inArray(eventDryItems.eventId, eventIds))),
    executor
      .select()
      .from(eventColdItems)
      .where(and(eq(eventColdItems.tenantId, tenantId), inArray(eventColdItems.eventId, eventIds))),
    executor
      .select()
      .from(eventHortifrutiItems)
      .where(and(eq(eventHortifrutiItems.tenantId, tenantId), inArray(eventHortifrutiItems.eventId, eventIds))),
    executor
      .select()
      .from(eventTablewareItems)
      .where(and(eq(eventTablewareItems.tenantId, tenantId), inArray(eventTablewareItems.eventId, eventIds))),
    executor
      .select()
      .from(eventWaiterSetups)
      .where(and(eq(eventWaiterSetups.tenantId, tenantId), inArray(eventWaiterSetups.eventId, eventIds))),
    executor
      .select()
      .from(eventWaiterDrinks)
      .where(and(eq(eventWaiterDrinks.tenantId, tenantId), inArray(eventWaiterDrinks.eventId, eventIds))),
    executor
      .select({
        id: eventWaiterAttachments.id,
        eventId: eventWaiterAttachments.eventId,
        fileName: eventWaiterAttachments.fileName,
        mimeType: eventWaiterAttachments.mimeType,
        sizeBytes: eventWaiterAttachments.sizeBytes,
        uploadedBy: eventWaiterAttachments.uploadedBy,
        createdAt: eventWaiterAttachments.createdAt,
      })
      .from(eventWaiterAttachments)
      .where(and(eq(eventWaiterAttachments.tenantId, tenantId), inArray(eventWaiterAttachments.eventId, eventIds)))
      .orderBy(asc(eventWaiterAttachments.createdAt)),
    executor
      .select()
      .from(eventFinalConferences)
      .where(and(eq(eventFinalConferences.tenantId, tenantId), inArray(eventFinalConferences.eventId, eventIds))),
  ]);

  const snapMap = new Map(snapshots.map((s) => [s.eventId, s]));
  const varMap = new Map(variablesRows.map((v) => [v.eventId, v]));
  const waiterMap = new Map(waiterSetupRows.map((w) => [w.eventId, w]));
  const confMap = new Map(conferenceRows.map((c) => [c.eventId, c]));

  const groupByEvent = <T extends { eventId: string }>(rows: T[]): Map<string, T[]> => {
    const map = new Map<string, T[]>();
    for (const r of rows) {
      const list = map.get(r.eventId) ?? [];
      list.push(r);
      map.set(r.eventId, list);
    }
    return map;
  };

  const selMap = groupByEvent(selections);
  const auditMap = groupByEvent(auditRows);
  const prodMap = groupByEvent(prodRows);
  const meatMap = groupByEvent(meatRows);
  const dryMap = groupByEvent(dryRows);
  const coldMap = groupByEvent(coldRows);
  const hortiMap = groupByEvent(hortiRows);
  const tablewareMap = groupByEvent(tablewareRows);
  const drinkMap = groupByEvent(waiterDrinkRows);
  const attachmentMap = groupByEvent(waiterAttachmentRows);

  return eventRows.map((row) => {
    const snap = snapMap.get(row.id);
    const vars = varMap.get(row.id);
    const waiter = waiterMap.get(row.id);
    const conf = confMap.get(row.id);

    const selList: EventMenuSelectionItem[] = (selMap.get(row.id) ?? []).map((s) => ({
      id: s.id,
      courseCategory: s.courseCategory,
      originalDishId: s.originalDishId ?? undefined,
      selectedDishId: s.selectedDishId,
      sourcePackageId: s.sourcePackageId,
      isCrossPackageSwap: s.isCrossPackageSwap,
      isExtraItem: s.isExtraItem,
      notes: s.notes ?? undefined,
    }));

    const variables: EventVariables = vars
      ? {
          publicProfileId: vars.publicProfileId,
          climateId: vars.climateId,
          periodId: vars.periodId,
          safetyMarginId: vars.safetyMarginId ?? undefined,
          customSafetyMarginPercent: vars.customSafetyMarginPercent ?? undefined,
          customVariables: vars.customVariables ?? [],
        }
      : {
          publicProfileId: 'prof_padrao',
          climateId: 'clim_ameno',
          periodId: 'per_jantar',
          customVariables: [],
        };

    const auditLog: EventAuditEntry[] = (auditMap.get(row.id) ?? []).map((a) => ({
      id: a.id,
      timestamp: a.timestamp.toISOString(),
      action: a.action,
      summary: a.summary,
      details: a.details ?? undefined,
    }));

    return {
      id: row.id,
      code: row.code,
      name: row.name,
      clientId: row.clientId,
      clientName: row.clientName,
      clientPhone: row.clientPhone,
      date: row.eventDate,
      startTime: row.startTime,
      endTime: row.endTime ?? undefined,
      venueName: row.venueName,
      venueAddress: row.venueAddress,
      eventTypeId: row.eventTypeId,
      notes: row.notes ?? undefined,
      adultsCount: row.adultsCount,
      childrenCount: row.childrenCount,
      specialGuestsCount: row.specialGuestsCount,
      staffGuestsCount: row.staffGuestsCount,
      status: row.status,
      contractPackageId: row.contractPackageId,
      contractSnapshot: snap
        ? {
            packageId: snap.packageId,
            packageSlug: snap.packageSlug,
            packageName: snap.packageName,
            snapshotAt: snap.snapshotAt.toISOString(),
            staffRules: snap.staffRules,
            crystalGlassIncluded: snap.crystalGlassIncluded,
            categoryRules: snap.categoryRules,
            selections: selList,
            removedDishIds: snap.removedDishIds ?? [],
          }
        : {
            packageId: row.contractPackageId,
            packageSlug: row.contractPackageId,
            packageName: row.contractPackageId,
            snapshotAt: row.createdAt.toISOString(),
            staffRules: { waiterPerGuests: 20, stewardPerGuests: 100, contractHours: 8 },
            crystalGlassIncluded: false,
            categoryRules: [],
            selections: selList,
            removedDishIds: [],
          },
      variables,
      operationalSheets: {
        generatedAt: row.sheetsGeneratedAt.toISOString(),
        meatDepartureForecast: row.meatDepartureForecast ?? undefined,
        production: (prodMap.get(row.id) ?? []).map((p) => ({
          id: p.id,
          preparationId: p.preparationId,
          name: p.name,
          category: p.category,
          contextNote: p.contextNote ?? undefined,
          requiresPanType: p.requiresPanType ?? undefined,
          sourceDishIds: p.sourceDishIds ?? [],
          quantity: {
            status: p.quantityStatus,
            amount: p.quantityAmount ?? null,
            unitId: p.quantityUnitId,
            reason: p.quantityReason ?? undefined,
          },
          unitLabel: p.unitLabel,
          responsible: p.responsible ?? undefined,
          status: p.status,
          notes: p.notes ?? undefined,
        })),
        meats: (meatMap.get(row.id) ?? []).map((m) => ({
          id: m.id,
          meatCutId: m.meatCutId,
          productId: m.productId,
          name: m.name,
          unitId: m.unitId,
          unitLabel: m.unitLabel,
          contextNote: m.contextNote ?? undefined,
          sourceDishIds: m.sourceDishIds ?? [],
          quantity: {
            status: m.quantityStatus,
            amount: m.quantityAmount ?? null,
            unitId: m.unitId,
            reason: m.quantityReason ?? undefined,
          },
          temperar: m.temperar,
          levarGrelhado: m.levarGrelhado,
          levarReserva: m.levarReserva,
          notes: m.notes ?? undefined,
        })),
        dryGoods: (dryMap.get(row.id) ?? []).map((d) => ({
          id: d.id,
          productId: d.productId,
          name: d.name,
          section: d.section,
          unitId: d.unitId,
          unitLabel: d.unitLabel,
          portionSpec: d.portionSpec ?? undefined,
          selectedVariant: d.selectedVariant ?? undefined,
          sourceDishIds: d.sourceDishIds ?? [],
          quantity: {
            status: d.quantityStatus,
            amount: d.quantityAmount ?? null,
            unitId: d.unitId,
            reason: d.quantityReason ?? undefined,
          },
          separated: d.separated,
          checked: d.checked,
          notes: d.notes ?? undefined,
        })),
        coldChamber: (coldMap.get(row.id) ?? []).map((c) => ({
          id: c.id,
          productId: c.productId,
          name: c.name,
          section: c.section,
          unitId: c.unitId,
          unitLabel: c.unitLabel,
          portionSpec: c.portionSpec ?? undefined,
          selectedVariant: c.selectedVariant ?? undefined,
          sourceDishIds: c.sourceDishIds ?? [],
          quantity: {
            status: c.quantityStatus,
            amount: c.quantityAmount ?? null,
            unitId: c.unitId,
            reason: c.quantityReason ?? undefined,
          },
          separated: c.separated,
          checked: c.checked,
          notes: c.notes ?? undefined,
        })),
        hortifruti: (hortiMap.get(row.id) ?? []).map((h) => ({
          id: h.id,
          productId: h.productId,
          name: h.name,
          supplier: h.supplier,
          unitId: h.unitId,
          unitLabel: h.unitLabel,
          sourceDishIds: h.sourceDishIds ?? [],
          quantity: {
            status: h.quantityStatus,
            amount: h.quantityAmount ?? null,
            unitId: h.unitId,
            reason: h.quantityReason ?? undefined,
          },
          separated: h.separated,
          checked: h.checked,
          notes: h.notes ?? undefined,
        })),
        tableware: (tablewareMap.get(row.id) ?? []).map((t) => ({
          id: t.id,
          productId: t.productId,
          name: t.name,
          category: t.category,
          unitId: t.unitId,
          unitLabel: t.unitLabel,
          selectedVariant: t.selectedVariant ?? undefined,
          quantityNeeded: {
            status: t.quantityStatus,
            amount: t.quantityAmount ?? null,
            unitId: t.unitId,
            reason: t.quantityReason ?? undefined,
          },
          quantitySeparated: t.quantitySeparated ?? null,
          checked: t.checked,
          notes: t.notes ?? undefined,
          isStandardItem: t.isStandardItem,
        })),
        waiterSetup: {
          waitersAssigned: waiter?.waitersAssigned ?? '',
          stewardsAssigned: waiter?.stewardsAssigned ?? '',
          deliveryLabel: waiter?.deliveryLabel ?? undefined,
          tableSetup: waiter?.tableSetup ?? {
            platesOnTable: 'nao_definido',
            cutlerySet: 'nao_definido',
            glassesOnTableCount: null,
            glassType: 'nao_definido',
            hasUniversalGlass: false,
            hasSparklingGlass: false,
            hasWaterGlass: false,
            hasWineGlass: false,
            sousplastSource: 'nao_usa',
            napkinSource: 'nao_usa',
            napkinOrnament: 'nao_definido',
            menuDisplay: 'nao_definido',
            hasBemCasado: false,
            totalTableSeats: null,
            brideGroomSeats: null,
            guestSeats: null,
          },
          receptionSetup: waiter?.receptionSetup ?? {
            flavoredWaterIncluded: false,
            flavoredWaterQuantity: { status: 'pending', amount: null, unitId: 'unit_l' },
            hasBeverageDispenser: false,
            hasUniversalGlass: false,
            hasBicoDeJacaGlass: false,
            icedTeaIncluded: false,
          },
          coffeeTableSetup: waiter?.coffeeTableSetup ?? {
            included: false,
            hasSamovar: false,
            hasCups: false,
            hasSweetenerAndSugar: false,
            hasPetitFour: false,
            setupBeforeEvent: null,
            serveAfterMeal: false,
          },
          cakeAndDessertsSetup: waiter?.cakeAndDessertsSetup ?? {
            cakePlateType: 'nao_definido',
            cakeForkType: 'nao_definido',
          },
          brideGroomTableSetup: waiter?.brideGroomTableSetup ?? {
            serveTable: true,
            theyOpenBuffet: true,
            peopleCount: null,
          },
          lateNightSnackSetup: waiter?.lateNightSnackSetup ?? { included: false },
          maitreInstructions: waiter?.maitreInstructions ?? {
            standardChecklistNotes: [],
            staffKit: {
              plates: '',
              cutlery: '',
              disposableCups: '',
              paperNapkins: '',
              serveNonAlcoholicToStaff: true,
            },
          },
          drinksServed: (drinkMap.get(row.id) ?? []).map((dr) => ({
            id: dr.id,
            productId: dr.productId ?? undefined,
            name: dr.name,
            included: dr.included,
            isManualOverride: dr.isManualOverride,
            quantity: {
              status: dr.quantityStatus,
              amount: dr.quantityAmount ?? null,
              unitId: dr.quantityUnitId,
              reason: dr.quantityReason ?? undefined,
            },
            hasOperator: dr.hasOperator ?? undefined,
            sparklingMode: (dr.sparklingMode as 'so_brinde' | 'brinde_e_festa' | undefined) ?? undefined,
            sparklingToastGuests: dr.sparklingToastGuests ?? undefined,
            notes: dr.notes ?? undefined,
          })),
          danceFloorBar: waiter?.danceFloorBar ?? {
            setupBar: false,
            verifyOnSite: false,
            hasBartender: null,
            ruleReminder: '',
          },
          attachments: (attachmentMap.get(row.id) ?? []).map((att) => ({
            id: att.id,
            fileName: att.fileName,
            mimeType: att.mimeType,
            sizeBytes: att.sizeBytes,
            uploadedBy: att.uploadedBy ?? undefined,
            createdAt: att.createdAt.toISOString(),
          })),
        },
        finalConference: {
          eventStartedAt: conf?.eventStartedAt ?? undefined,
          contractEndsAt: conf?.contractEndsAt ?? undefined,
          conferenceTime: conf?.conferenceTime ?? undefined,
          elcioTeamResponsible: conf?.elcioTeamResponsible ?? undefined,
          cerimonialCheckerName: conf?.cerimonialCheckerName ?? undefined,
          maitreSignature: conf?.maitreSignature ?? undefined,
          cerimonialSignature: conf?.cerimonialSignature ?? undefined,
          breakages: conf?.breakages ?? [],
          extraHoursWaiters: conf?.extraHoursWaiters ?? {
            hours: null,
            waitersCount: null,
            hourlyRate: null,
            subtotal: null,
          },
          extraHoursDrinks: conf?.extraHoursDrinks ?? {
            hours: null,
            hourlyRate: null,
            subtotal: null,
          },
          leftoverDrinks: conf?.leftoverDrinks ?? [],
          extraMaterialsReturn: conf?.extraMaterialsReturn ?? [],
          photoInstruction: conf?.photoInstruction ?? '',
          photoSentConfirmed: conf?.photoSentConfirmed ?? false,
          notes: conf?.notes ?? undefined,
        },
      },
      auditLog,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

async function syncProductionSheetInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  items: MiseFlowEvent['operationalSheets']['production']
): Promise<void> {
  const now = new Date();
  await tx
    .delete(eventProductionItems)
    .where(and(eq(eventProductionItems.eventId, eventId), eq(eventProductionItems.tenantId, tenantId)));

  if (items.length > 0) {
    await tx.insert(eventProductionItems).values(
      items.map((p) => ({
        id: p.id,
        tenantId,
        eventId,
        preparationId: p.preparationId,
        name: p.name,
        category: p.category,
        contextNote: p.contextNote ?? null,
        requiresPanType: p.requiresPanType ?? null,
        sourceDishIds: p.sourceDishIds,
        quantityStatus: p.quantity.status,
        quantityAmount: p.quantity.amount,
        quantityUnitId: p.quantity.unitId,
        quantityReason: p.quantity.reason ?? null,
        unitLabel: p.unitLabel,
        responsible: p.responsible ?? null,
        status: p.status,
        notes: p.notes ?? null,
        updatedAt: now,
      }))
    );
  }
}

async function syncMeatsSheetInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  items: MiseFlowEvent['operationalSheets']['meats']
): Promise<void> {
  const now = new Date();
  await tx
    .delete(eventMeatItems)
    .where(and(eq(eventMeatItems.eventId, eventId), eq(eventMeatItems.tenantId, tenantId)));

  if (items.length > 0) {
    await tx.insert(eventMeatItems).values(
      items.map((m) => ({
        id: m.id,
        tenantId,
        eventId,
        meatCutId: m.meatCutId,
        productId: m.productId,
        name: m.name,
        unitId: m.unitId,
        unitLabel: m.unitLabel,
        contextNote: m.contextNote ?? null,
        sourceDishIds: m.sourceDishIds,
        quantityStatus: m.quantity.status,
        quantityAmount: m.quantity.amount,
        quantityReason: m.quantity.reason ?? null,
        temperar: m.temperar,
        levarGrelhado: m.levarGrelhado,
        levarReserva: m.levarReserva,
        notes: m.notes ?? null,
        updatedAt: now,
      }))
    );
  }
}

async function syncDrySheetInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  items: MiseFlowEvent['operationalSheets']['dryGoods']
): Promise<void> {
  const now = new Date();
  await tx
    .delete(eventDryItems)
    .where(and(eq(eventDryItems.eventId, eventId), eq(eventDryItems.tenantId, tenantId)));

  if (items.length > 0) {
    await tx.insert(eventDryItems).values(
      items.map((d) => ({
        id: d.id,
        tenantId,
        eventId,
        productId: d.productId,
        name: d.name,
        section: d.section,
        unitId: d.unitId,
        unitLabel: d.unitLabel,
        portionSpec: d.portionSpec ?? null,
        selectedVariant: d.selectedVariant ?? null,
        sourceDishIds: d.sourceDishIds,
        quantityStatus: d.quantity.status,
        quantityAmount: d.quantity.amount,
        quantityReason: d.quantity.reason ?? null,
        separated: d.separated,
        checked: d.checked,
        notes: d.notes ?? null,
        updatedAt: now,
      }))
    );
  }
}

async function syncColdSheetInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  items: MiseFlowEvent['operationalSheets']['coldChamber']
): Promise<void> {
  const now = new Date();
  await tx
    .delete(eventColdItems)
    .where(and(eq(eventColdItems.eventId, eventId), eq(eventColdItems.tenantId, tenantId)));

  if (items.length > 0) {
    await tx.insert(eventColdItems).values(
      items.map((c) => ({
        id: c.id,
        tenantId,
        eventId,
        productId: c.productId,
        name: c.name,
        section: c.section,
        unitId: c.unitId,
        unitLabel: c.unitLabel,
        portionSpec: c.portionSpec ?? null,
        selectedVariant: c.selectedVariant ?? null,
        sourceDishIds: c.sourceDishIds,
        quantityStatus: c.quantity.status,
        quantityAmount: c.quantity.amount,
        quantityReason: c.quantity.reason ?? null,
        separated: c.separated,
        checked: c.checked,
        notes: c.notes ?? null,
        updatedAt: now,
      }))
    );
  }
}

async function syncHortifrutiSheetInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  items: MiseFlowEvent['operationalSheets']['hortifruti']
): Promise<void> {
  const now = new Date();
  await tx
    .delete(eventHortifrutiItems)
    .where(and(eq(eventHortifrutiItems.eventId, eventId), eq(eventHortifrutiItems.tenantId, tenantId)));

  if (items.length > 0) {
    await tx.insert(eventHortifrutiItems).values(
      items.map((h) => ({
        id: h.id,
        tenantId,
        eventId,
        productId: h.productId,
        name: h.name,
        supplier: h.supplier,
        unitId: h.unitId,
        unitLabel: h.unitLabel,
        sourceDishIds: h.sourceDishIds,
        quantityStatus: h.quantity.status,
        quantityAmount: h.quantity.amount,
        quantityReason: h.quantity.reason ?? null,
        separated: h.separated,
        checked: h.checked,
        notes: h.notes ?? null,
        updatedAt: now,
      }))
    );
  }
}

async function syncTablewareSheetInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  items: MiseFlowEvent['operationalSheets']['tableware']
): Promise<void> {
  const now = new Date();
  await tx
    .delete(eventTablewareItems)
    .where(and(eq(eventTablewareItems.eventId, eventId), eq(eventTablewareItems.tenantId, tenantId)));

  if (items.length > 0) {
    await tx.insert(eventTablewareItems).values(
      items.map((t) => ({
        id: t.id,
        tenantId,
        eventId,
        productId: t.productId,
        name: t.name,
        category: t.category,
        unitId: t.unitId,
        unitLabel: t.unitLabel,
        selectedVariant: t.selectedVariant ?? null,
        quantityStatus: t.quantityNeeded.status,
        quantityAmount: t.quantityNeeded.amount,
        quantityReason: t.quantityNeeded.reason ?? null,
        quantitySeparated: t.quantitySeparated ?? null,
        checked: t.checked,
        notes: t.notes ?? null,
        isStandardItem: t.isStandardItem ?? false,
        updatedAt: now,
      }))
    );
  }
}

async function syncWaiterSetupInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  setup: MiseFlowEvent['operationalSheets']['waiterSetup']
): Promise<void> {
  const now = new Date();
  await tx
    .insert(eventWaiterSetups)
    .values({
      eventId,
      tenantId,
      waitersAssigned: setup.waitersAssigned,
      stewardsAssigned: setup.stewardsAssigned,
      deliveryLabel: setup.deliveryLabel ?? null,
      tableSetup: setup.tableSetup,
      receptionSetup: setup.receptionSetup,
      coffeeTableSetup: setup.coffeeTableSetup,
      cakeAndDessertsSetup: setup.cakeAndDessertsSetup,
      brideGroomTableSetup: setup.brideGroomTableSetup,
      lateNightSnackSetup: setup.lateNightSnackSetup,
      maitreInstructions: setup.maitreInstructions,
      danceFloorBar: setup.danceFloorBar,
      version: 1,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: eventWaiterSetups.eventId,
      setWhere: eq(eventWaiterSetups.tenantId, tenantId),
      set: {
        waitersAssigned: setup.waitersAssigned,
        stewardsAssigned: setup.stewardsAssigned,
        deliveryLabel: setup.deliveryLabel ?? null,
        tableSetup: setup.tableSetup,
        receptionSetup: setup.receptionSetup,
        coffeeTableSetup: setup.coffeeTableSetup,
        cakeAndDessertsSetup: setup.cakeAndDessertsSetup,
        brideGroomTableSetup: setup.brideGroomTableSetup,
        lateNightSnackSetup: setup.lateNightSnackSetup,
        maitreInstructions: setup.maitreInstructions,
        danceFloorBar: setup.danceFloorBar,
        updatedAt: now,
      },
    });

  await tx
    .delete(eventWaiterDrinks)
    .where(and(eq(eventWaiterDrinks.eventId, eventId), eq(eventWaiterDrinks.tenantId, tenantId)));

  if (setup.drinksServed.length > 0) {
    await tx.insert(eventWaiterDrinks).values(
      setup.drinksServed.map((d) => ({
        id: d.id,
        tenantId,
        eventId,
        productId: d.productId ?? null,
        name: d.name,
        included: d.included,
        isManualOverride: d.isManualOverride ?? true,
        quantityStatus: d.quantity.status,
        quantityAmount: d.quantity.amount,
        quantityUnitId: d.quantity.unitId,
        quantityReason: d.quantity.reason ?? null,
        hasOperator: d.hasOperator ?? null,
        sparklingMode: d.sparklingMode ?? null,
        sparklingToastGuests: d.sparklingToastGuests ?? null,
        notes: d.notes ?? null,
        updatedAt: now,
      }))
    );
  }
}

async function syncFinalConferenceInTx(
  tx: DbExecutor,
  tenantId: string,
  eventId: string,
  conf: MiseFlowEvent['operationalSheets']['finalConference']
): Promise<void> {
  const now = new Date();
  await tx
    .insert(eventFinalConferences)
    .values({
      eventId,
      tenantId,
      eventStartedAt: conf.eventStartedAt ?? null,
      contractEndsAt: conf.contractEndsAt ?? null,
      conferenceTime: conf.conferenceTime ?? null,
      elcioTeamResponsible: conf.elcioTeamResponsible ?? null,
      cerimonialCheckerName: conf.cerimonialCheckerName ?? null,
      maitreSignature: conf.maitreSignature ?? null,
      cerimonialSignature: conf.cerimonialSignature ?? null,
      breakages: conf.breakages,
      extraHoursWaiters: conf.extraHoursWaiters,
      extraHoursDrinks: conf.extraHoursDrinks,
      leftoverDrinks: conf.leftoverDrinks,
      extraMaterialsReturn: conf.extraMaterialsReturn,
      photoInstruction: conf.photoInstruction,
      photoSentConfirmed: conf.photoSentConfirmed,
      notes: conf.notes ?? null,
      version: 1,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: eventFinalConferences.eventId,
      setWhere: eq(eventFinalConferences.tenantId, tenantId),
      set: {
        eventStartedAt: conf.eventStartedAt ?? null,
        contractEndsAt: conf.contractEndsAt ?? null,
        conferenceTime: conf.conferenceTime ?? null,
        elcioTeamResponsible: conf.elcioTeamResponsible ?? null,
        cerimonialCheckerName: conf.cerimonialCheckerName ?? null,
        maitreSignature: conf.maitreSignature ?? null,
        cerimonialSignature: conf.cerimonialSignature ?? null,
        breakages: conf.breakages,
        extraHoursWaiters: conf.extraHoursWaiters,
        extraHoursDrinks: conf.extraHoursDrinks,
        leftoverDrinks: conf.leftoverDrinks,
        extraMaterialsReturn: conf.extraMaterialsReturn,
        photoInstruction: conf.photoInstruction,
        photoSentConfirmed: conf.photoSentConfirmed,
        notes: conf.notes ?? null,
        updatedAt: now,
      },
    });
}

export async function syncEventChildrenInTx(
  tx: DbExecutor,
  tenantId: string,
  event: MiseFlowEvent,
  options: { preserveImmutableSnapshot: boolean; allowSnapshotReplace?: boolean }
): Promise<void> {
  const now = new Date();
  const snap = event.contractSnapshot;

  if (options.allowSnapshotReplace) {
    // Troca explícita do pacote contratado deste evento: substitui o snapshot congelado pelo novo pacote
    await tx
      .insert(eventContractSnapshots)
      .values({
        eventId: event.id,
        tenantId,
        packageId: snap.packageId,
        packageSlug: snap.packageSlug,
        packageName: snap.packageName,
        snapshotAt: new Date(snap.snapshotAt),
        staffRules: snap.staffRules,
        crystalGlassIncluded: snap.crystalGlassIncluded,
        categoryRules: snap.categoryRules,
        removedDishIds: snap.removedDishIds,
        version: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: eventContractSnapshots.eventId,
        setWhere: eq(eventContractSnapshots.tenantId, tenantId),
        set: {
          packageId: snap.packageId,
          packageSlug: snap.packageSlug,
          packageName: snap.packageName,
          snapshotAt: new Date(snap.snapshotAt),
          staffRules: snap.staffRules,
          crystalGlassIncluded: snap.crystalGlassIncluded,
          categoryRules: snap.categoryRules,
          removedDishIds: snap.removedDishIds,
          updatedAt: now,
        },
      });
  } else if (options.preserveImmutableSnapshot) {
    // Integridade contratual: apenas removedDishIds pode ser atualizado sem alterar o pacote congelado
    await tx
      .insert(eventContractSnapshots)
      .values({
        eventId: event.id,
        tenantId,
        packageId: snap.packageId,
        packageSlug: snap.packageSlug,
        packageName: snap.packageName,
        snapshotAt: new Date(snap.snapshotAt),
        staffRules: snap.staffRules,
        crystalGlassIncluded: snap.crystalGlassIncluded,
        categoryRules: snap.categoryRules,
        removedDishIds: snap.removedDishIds,
        version: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: eventContractSnapshots.eventId,
        setWhere: eq(eventContractSnapshots.tenantId, tenantId),
        set: {
          removedDishIds: snap.removedDishIds,
          updatedAt: now,
        },
      });
  } else {
    await tx.insert(eventContractSnapshots).values({
      eventId: event.id,
      tenantId,
      packageId: snap.packageId,
      packageSlug: snap.packageSlug,
      packageName: snap.packageName,
      snapshotAt: new Date(snap.snapshotAt),
      staffRules: snap.staffRules,
      crystalGlassIncluded: snap.crystalGlassIncluded,
      categoryRules: snap.categoryRules,
      removedDishIds: snap.removedDishIds,
      version: 1,
      updatedAt: now,
    });
  }

  await tx
    .delete(eventMenuSelections)
    .where(and(eq(eventMenuSelections.eventId, event.id), eq(eventMenuSelections.tenantId, tenantId)));

  if (snap.selections.length > 0) {
    await tx.insert(eventMenuSelections).values(
      snap.selections.map((s) => ({
        id: s.id,
        tenantId,
        eventId: event.id,
        courseCategory: s.courseCategory,
        originalDishId: s.originalDishId ?? null,
        selectedDishId: s.selectedDishId,
        sourcePackageId: s.sourcePackageId,
        isCrossPackageSwap: s.isCrossPackageSwap,
        isExtraItem: s.isExtraItem,
        notes: s.notes ?? null,
        updatedAt: now,
      }))
    );
  }

  await tx
    .insert(eventVariables)
    .values({
      eventId: event.id,
      tenantId,
      publicProfileId: event.variables.publicProfileId,
      climateId: event.variables.climateId,
      periodId: event.variables.periodId,
      safetyMarginId: event.variables.safetyMarginId ?? null,
      customSafetyMarginPercent: event.variables.customSafetyMarginPercent ?? null,
      customVariables: event.variables.customVariables,
      version: 1,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: eventVariables.eventId,
      setWhere: eq(eventVariables.tenantId, tenantId),
      set: {
        publicProfileId: event.variables.publicProfileId,
        climateId: event.variables.climateId,
        periodId: event.variables.periodId,
        safetyMarginId: event.variables.safetyMarginId ?? null,
        customSafetyMarginPercent: event.variables.customSafetyMarginPercent ?? null,
        customVariables: event.variables.customVariables,
        updatedAt: now,
      },
    });

  await Promise.all([
    syncProductionSheetInTx(tx, tenantId, event.id, event.operationalSheets.production),
    syncMeatsSheetInTx(tx, tenantId, event.id, event.operationalSheets.meats),
    syncDrySheetInTx(tx, tenantId, event.id, event.operationalSheets.dryGoods),
    syncColdSheetInTx(tx, tenantId, event.id, event.operationalSheets.coldChamber),
    syncHortifrutiSheetInTx(tx, tenantId, event.id, event.operationalSheets.hortifruti),
    syncTablewareSheetInTx(tx, tenantId, event.id, event.operationalSheets.tableware),
    syncWaiterSetupInTx(tx, tenantId, event.id, event.operationalSheets.waiterSetup),
    syncFinalConferenceInTx(tx, tenantId, event.id, event.operationalSheets.finalConference),
  ]);

  if (event.auditLog.length > 0) {
    await tx
      .insert(eventAuditLogs)
      .values(
        event.auditLog.map((a) => ({
          id: a.id,
          tenantId,
          eventId: event.id,
          timestamp: new Date(a.timestamp),
          action: a.action,
          summary: a.summary,
          details: a.details ?? null,
        }))
      )
      .onConflictDoNothing({ target: eventAuditLogs.id });
  }
}

// ----------------------------------------------------------------------------
// CONSULTAS E OPERAÇÕES PRINCIPAIS DE EVENTOS
// ----------------------------------------------------------------------------

async function loadSheetCatalogContextInTx(
  tx: DbExecutor,
  tenantId: string
): Promise<SheetCatalogContext> {
  const [settings, prods, preps, meats, dishList] = await Promise.all([
    loadSettingsForTenant(tx, tenantId),
    listProductsForTenant(tx, tenantId),
    listPreparationsForTenant(tx, tenantId),
    listMeatCutsForTenant(tx, tenantId),
    listDishesForTenant(tx, tenantId),
  ]);

  return {
    settings,
    products: prods,
    preparations: preps,
    meatCuts: meats,
    dishes: dishList,
  };
}

export async function listEventsForTenant(
  executor: DbExecutor,
  tenantId: string,
  filters?: { date?: string; status?: EventStatus; clientId?: string }
): Promise<MiseFlowEvent[]> {
  assertServerContext();
  const conditions = [eq(events.tenantId, tenantId)];
  if (filters?.date) conditions.push(eq(events.eventDate, filters.date));
  if (filters?.status) conditions.push(eq(events.status, filters.status));
  if (filters?.clientId) conditions.push(eq(events.clientId, filters.clientId));

  const rows = await executor
    .select()
    .from(events)
    .where(and(...conditions))
    .orderBy(asc(events.eventDate), asc(events.startTime));

  return hydrateEventsByRows(executor, tenantId, rows);
}

export async function getEventByIdForTenant(
  executor: DbExecutor,
  tenantId: string,
  eventId: string
): Promise<MiseFlowEvent | null> {
  assertServerContext();
  const rows = await executor
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.tenantId, tenantId)));

  if (rows.length === 0) return null;
  const hydrated = await hydrateEventsByRows(executor, tenantId, rows);
  return hydrated[0] ?? null;
}

export async function insertFullEventInTx(
  tx: DbExecutor,
  tenantId: string,
  event: MiseFlowEvent
): Promise<MiseFlowEvent> {
  await ensureTenantExists(tx, tenantId);
  const createdAt = new Date(event.createdAt);
  const updatedAt = new Date(event.updatedAt);

  await tx.insert(events).values({
    id: event.id,
    tenantId,
    code: event.code,
    clientId: event.clientId,
    clientName: event.clientName,
    clientPhone: event.clientPhone,
    name: event.name,
    eventDate: event.date,
    startTime: event.startTime,
    endTime: event.endTime ?? null,
    timezone: 'America/Sao_Paulo',
    venueName: event.venueName,
    venueAddress: event.venueAddress,
    eventTypeId: event.eventTypeId,
    notes: event.notes ?? null,
    adultsCount: event.adultsCount,
    childrenCount: event.childrenCount,
    specialGuestsCount: event.specialGuestsCount,
    staffGuestsCount: event.staffGuestsCount,
    status: event.status,
    contractPackageId: event.contractPackageId,
    meatDepartureForecast: event.operationalSheets.meatDepartureForecast ?? null,
    sheetsGeneratedAt: new Date(event.operationalSheets.generatedAt),
    version: 1,
    createdAt,
    updatedAt,
  });

  await syncEventChildrenInTx(tx, tenantId, event, { preserveImmutableSnapshot: false });
  return { ...event, version: 1 };
}

export async function createEventForTenant(
  executor: DbExecutor,
  tenantId: string,
  input: CreateEventRequest
): Promise<{ event: MiseFlowEvent; client: Client }> {
  assertServerContext();
  return executor.transaction(async (tx) => {
    await ensureTenantExists(tx, tenantId);

    const [catalog, pkgList, clientList] = await Promise.all([
      loadSheetCatalogContextInTx(tx, tenantId),
      listPackagesForTenant(tx, tenantId),
      listClientsForTenant(tx, tenantId),
    ]);

    const contractPackage = pkgList.find((p) => p.id === input.contractPackageId);
    if (!contractPackage) {
      throw new EntityNotFoundError('Pacote de cardápio', input.contractPackageId);
    }

    const nowIso = new Date().toISOString();
    let resolvedClient: Client | undefined;

    if (input.clientId) {
      resolvedClient = clientList.find((c) => c.id === input.clientId);
      if (!resolvedClient) {
        throw new EntityNotFoundError('Cliente', input.clientId);
      }
    } else {
      resolvedClient = clientList.find(
        (c) =>
          c.name.trim().toLowerCase() === input.clientName.trim().toLowerCase() &&
          c.phone.trim() === input.clientPhone.trim()
      );
      if (!resolvedClient) {
        resolvedClient = await upsertClientInTx(tx, tenantId, {
          id: generateUniqueId('cli'),
          name: input.clientName.trim(),
          phone: input.clientPhone.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    if (input.code) {
      const existingCode = await tx
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.tenantId, tenantId), eq(events.code, input.code)));
      if (existingCode.length > 0) {
        throw new DuplicateEntityError(`Já existe um evento cadastrado com o código ${input.code}.`);
      }
    }

    const created = createEventWithSheets(
      {
        id: input.id,
        code: input.code,
        name: input.name,
        clientId: resolvedClient.id,
        clientName: input.clientName.trim(),
        clientPhone: input.clientPhone.trim(),
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        venueName: input.venueName.trim(),
        venueAddress: input.venueAddress ?? '',
        eventTypeId: input.eventTypeId,
        notes: input.notes,
        adultsCount: input.adultsCount,
        childrenCount: input.childrenCount,
        specialGuestsCount: input.specialGuestsCount,
        staffGuestsCount: input.staffGuestsCount ?? 0,
        status: input.status,
        contractPackage,
        selections: input.selections,
        removedDishIds: input.removedDishIds,
        variables: input.variables,
        timestamp: nowIso,
      },
      catalog
    );

    // insertFullEventInTx já grava todas as tabelas filhas na mesma transação e devolve
    // o objeto MiseFlowEvent completo (versão 1, contrato, variáveis, histórico e 7 fichas),
    // evitando 13 consultas extras de re-hidratação.
    const persisted = await insertFullEventInTx(tx, tenantId, created);
    return { event: persisted, client: resolvedClient };
  });
}

export async function updateEventForTenant(
  executor: DbExecutor,
  tenantId: string,
  event: MiseFlowEvent,
  options?: {
    regenerateSheets?: boolean;
    replaceContractPackage?: boolean;
    auditSummary?: string;
    expectedVersion?: number;
  }
): Promise<MiseFlowEvent> {
  assertServerContext();
  return executor.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: events.id, version: events.version, code: events.code })
      .from(events)
      .where(and(eq(events.id, event.id), eq(events.tenantId, tenantId)));

    if (!existing) {
      throw new EntityNotFoundError('Evento', event.id);
    }

    const duplicateCode = await tx
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.tenantId, tenantId), eq(events.code, event.code)));
    if (duplicateCode.some((r) => r.id !== event.id)) {
      throw new DuplicateEntityError(`Já existe outro evento com o código ${event.code}.`);
    }

    const nowIso = new Date().toISOString();
    let finalEvent = structuredClone(event);

    if (options?.replaceContractPackage) {
      const [targetPkg] = await tx
        .select({ id: menuPackages.id })
        .from(menuPackages)
        .where(and(eq(menuPackages.id, finalEvent.contractPackageId), eq(menuPackages.tenantId, tenantId)));
      if (!targetPkg) {
        throw new EntityNotFoundError('Pacote de cardápio', finalEvent.contractPackageId);
      }
    }

    if (options?.regenerateSheets) {
      const catalog = await loadSheetCatalogContextInTx(tx, tenantId);
      finalEvent = regenerateEventSheets(
        finalEvent,
        catalog,
        options.auditSummary ?? 'Evento atualizado e fichas operacionais sincronizadas.',
        { replaceContractPackage: Boolean(options?.replaceContractPackage) }
      );
    } else if (options?.auditSummary) {
      finalEvent.auditLog.push({
        id: generateUniqueId('aud'),
        timestamp: nowIso,
        action: 'evento_atualizado',
        summary: options.auditSummary,
      });
      finalEvent.updatedAt = nowIso;
    } else {
      finalEvent.updatedAt = nowIso;
    }

    const expectedVersion = options?.expectedVersion ?? event.version ?? existing.version;
    const updated = await tx
      .update(events)
      .set({
        code: finalEvent.code,
        clientId: finalEvent.clientId,
        clientName: finalEvent.clientName,
        clientPhone: finalEvent.clientPhone,
        name: finalEvent.name,
        eventDate: finalEvent.date,
        startTime: finalEvent.startTime,
        endTime: finalEvent.endTime ?? null,
        venueName: finalEvent.venueName,
        venueAddress: finalEvent.venueAddress,
        eventTypeId: finalEvent.eventTypeId,
        notes: finalEvent.notes ?? null,
        adultsCount: finalEvent.adultsCount,
        childrenCount: finalEvent.childrenCount,
        specialGuestsCount: finalEvent.specialGuestsCount,
        staffGuestsCount: finalEvent.staffGuestsCount,
        status: finalEvent.status,
        ...(options?.replaceContractPackage
          ? { contractPackageId: finalEvent.contractPackageId }
          : {}),
        meatDepartureForecast: finalEvent.operationalSheets.meatDepartureForecast ?? null,
        sheetsGeneratedAt: new Date(finalEvent.operationalSheets.generatedAt),
        version: existing.version + 1,
        updatedAt: new Date(finalEvent.updatedAt),
      })
      .where(
        and(
          eq(events.id, finalEvent.id),
          eq(events.tenantId, tenantId),
          eq(events.version, expectedVersion)
        )
      )
      .returning({ version: events.version });

    if (updated.length === 0) {
      throw new ConcurrencyConflictError('Evento', finalEvent.id, expectedVersion, existing.version);
    }

    await syncEventChildrenInTx(tx, tenantId, finalEvent, {
      preserveImmutableSnapshot: !options?.replaceContractPackage,
      allowSnapshotReplace: Boolean(options?.replaceContractPackage),
    });
    const hydrated = await getEventByIdForTenant(tx, tenantId, finalEvent.id);
    if (!hydrated) {
      throw new EntityNotFoundError('Evento', finalEvent.id);
    }
    return hydrated;
  });
}

export async function updateEventSheetForTenant(
  executor: DbExecutor,
  tenantId: string,
  eventId: string,
  payload: UpdateSheetRequest
): Promise<MiseFlowEvent> {
  assertServerContext();
  return executor.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: events.id, version: events.version })
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.tenantId, tenantId)));

    if (!existing) {
      throw new EntityNotFoundError('Evento', eventId);
    }

    const expectedVersion = payload.expectedVersion ?? existing.version;
    const now = new Date();

    const updated = await tx
      .update(events)
      .set({
        ...(payload.sheetType === 'meats' && payload.meatDepartureForecast !== undefined
          ? { meatDepartureForecast: payload.meatDepartureForecast ?? null }
          : {}),
        version: existing.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(events.id, eventId),
          eq(events.tenantId, tenantId),
          eq(events.version, expectedVersion)
        )
      )
      .returning({ version: events.version });

    if (updated.length === 0) {
      throw new ConcurrencyConflictError('Evento', eventId, expectedVersion, existing.version);
    }

    switch (payload.sheetType) {
      case 'production':
        await syncProductionSheetInTx(tx, tenantId, eventId, payload.items);
        break;
      case 'meats':
        await syncMeatsSheetInTx(tx, tenantId, eventId, payload.items);
        break;
      case 'dryGoods':
        await syncDrySheetInTx(tx, tenantId, eventId, payload.items);
        break;
      case 'coldChamber':
        await syncColdSheetInTx(tx, tenantId, eventId, payload.items);
        break;
      case 'hortifruti':
        await syncHortifrutiSheetInTx(tx, tenantId, eventId, payload.items);
        break;
      case 'tableware':
        await syncTablewareSheetInTx(tx, tenantId, eventId, payload.items);
        break;
      case 'waiterSetup':
        await syncWaiterSetupInTx(tx, tenantId, eventId, payload.setup);
        break;
      case 'finalConference':
        await syncFinalConferenceInTx(tx, tenantId, eventId, payload.conference);
        break;
    }

    await tx.insert(eventAuditLogs).values({
      id: generateUniqueId('aud'),
      tenantId,
      eventId,
      timestamp: now,
      action: payload.sheetType === 'finalConference' ? 'conferencia_atualizada' : 'evento_atualizado',
      summary: payload.auditSummary ?? `Ficha operacional (${payload.sheetType}) atualizada.`,
    });

    const hydrated = await getEventByIdForTenant(tx, tenantId, eventId);
    if (!hydrated) {
      throw new EntityNotFoundError('Evento', eventId);
    }
    return hydrated;
  });
}

export async function swapEventDishForTenant(
  executor: DbExecutor,
  tenantId: string,
  eventId: string,
  input: {
    courseCategory: DishCourseCategory;
    originalDishId: string;
    replacementDishId: string;
    replacementSourcePackageId: string;
    note?: string;
    expectedVersion?: number;
  }
): Promise<MiseFlowEvent> {
  assertServerContext();
  return executor.transaction(async (tx) => {
    const current = await getEventByIdForTenant(tx, tenantId, eventId);
    if (!current) {
      throw new EntityNotFoundError('Evento', eventId);
    }

    const expectedVersion = input.expectedVersion ?? current.version ?? 1;
    if (current.version !== undefined && expectedVersion !== current.version) {
      throw new ConcurrencyConflictError('Evento', eventId, expectedVersion, current.version);
    }

    const catalog = await loadSheetCatalogContextInTx(tx, tenantId);
    const swapped = swapEventMenuDish(
      current,
      input.courseCategory,
      input.originalDishId,
      input.replacementDishId,
      input.replacementSourcePackageId,
      catalog,
      input.note
    );

    const updated = await tx
      .update(events)
      .set({
        sheetsGeneratedAt: new Date(swapped.operationalSheets.generatedAt),
        version: expectedVersion + 1,
        updatedAt: new Date(swapped.updatedAt),
      })
      .where(
        and(
          eq(events.id, eventId),
          eq(events.tenantId, tenantId),
          eq(events.version, expectedVersion)
        )
      )
      .returning({ version: events.version });

    if (updated.length === 0) {
      throw new ConcurrencyConflictError('Evento', eventId, expectedVersion, current.version);
    }

    await syncEventChildrenInTx(tx, tenantId, swapped, { preserveImmutableSnapshot: true });

    const hydrated = await getEventByIdForTenant(tx, tenantId, eventId);
    if (!hydrated) {
      throw new EntityNotFoundError('Evento', eventId);
    }
    return hydrated;
  });
}

export async function deleteEventForTenant(
  executor: DbExecutor,
  tenantId: string,
  eventId: string,
  expectedVersion?: number
): Promise<void> {
  assertServerContext();
  const [existing] = await executor
    .select({ id: events.id, version: events.version })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.tenantId, tenantId)));

  if (!existing) {
    throw new EntityNotFoundError('Evento', eventId);
  }

  if (expectedVersion !== undefined && existing.version !== expectedVersion) {
    throw new ConcurrencyConflictError('Evento', eventId, expectedVersion, existing.version);
  }

  const deleted = await executor
    .delete(events)
    .where(
      expectedVersion !== undefined
        ? and(
            eq(events.id, eventId),
            eq(events.tenantId, tenantId),
            eq(events.version, expectedVersion)
          )
        : and(eq(events.id, eventId), eq(events.tenantId, tenantId))
    )
    .returning({ id: events.id });

  if (deleted.length === 0) {
    throw new ConcurrencyConflictError('Evento', eventId, expectedVersion, existing.version);
  }
}

export async function createWaiterAttachmentForEvent(
  executor: DbExecutor,
  tenantId: string,
  eventId: string,
  input: {
    fileName: string;
    mimeType: AllowedAttachmentMime;
    contentBase64: string;
    uploadedBy?: string;
  }
): Promise<WaiterChecklistAttachmentMeta> {
  assertServerContext();
  const normalizedBase64 = input.contentBase64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalizedBase64)) {
    throw new ServerValidationError('Conteúdo base64 do anexo inválido.');
  }

  const buffer = Buffer.from(normalizedBase64, 'base64');
  const sizeBytes = buffer.byteLength;
  if (sizeBytes <= 0 || sizeBytes > MAX_WAITER_ATTACHMENT_BYTES) {
    throw new ServerValidationError(
      'Tamanho do arquivo inválido ou acima do limite permitido (3,8 MB).'
    );
  }

  if (!verifyAttachmentMagicBytes(buffer, input.mimeType)) {
    throw new ServerValidationError(
      'Arquivo rejeitado: o conteúdo binário não corresponde ao tipo declarado (PDF/JPEG/PNG/WebP).'
    );
  }

  return executor.transaction(async (tx) => {
    const [eventRow] = await tx
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.tenantId, tenantId)))
      .for('update');

    if (!eventRow) {
      throw new EntityNotFoundError('Evento', eventId);
    }

    const existingRows = await tx
      .select({ id: eventWaiterAttachments.id })
      .from(eventWaiterAttachments)
      .where(
        and(
          eq(eventWaiterAttachments.eventId, eventId),
          eq(eventWaiterAttachments.tenantId, tenantId)
        )
      );

    if (existingRows.length >= MAX_WAITER_ATTACHMENTS_PER_EVENT) {
      throw new ServerValidationError(
        `Limite máximo de ${MAX_WAITER_ATTACHMENTS_PER_EVENT} anexos por evento atingido. Remova um anexo antigo antes de enviar outro.`
      );
    }

    const id = generateUniqueId('att');
    const now = new Date();

    await tx.insert(eventWaiterAttachments).values({
      id,
      tenantId,
      eventId,
      fileName: input.fileName.trim(),
      mimeType: input.mimeType,
      sizeBytes,
      contentBase64: normalizedBase64,
      uploadedBy: input.uploadedBy ?? null,
      createdAt: now,
    });

    return {
      id,
      fileName: input.fileName.trim(),
      mimeType: input.mimeType,
      sizeBytes,
      uploadedBy: input.uploadedBy,
      createdAt: now.toISOString(),
    };
  });
}

export async function getWaiterAttachmentForEvent(
  executor: DbExecutor,
  tenantId: string,
  eventId: string,
  attachmentId: string
): Promise<{
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  contentBase64: string;
} | null> {
  assertServerContext();
  const [row] = await executor
    .select({
      id: eventWaiterAttachments.id,
      fileName: eventWaiterAttachments.fileName,
      mimeType: eventWaiterAttachments.mimeType,
      sizeBytes: eventWaiterAttachments.sizeBytes,
      contentBase64: eventWaiterAttachments.contentBase64,
    })
    .from(eventWaiterAttachments)
    .where(
      and(
        eq(eventWaiterAttachments.id, attachmentId),
        eq(eventWaiterAttachments.eventId, eventId),
        eq(eventWaiterAttachments.tenantId, tenantId)
      )
    );

  return row ?? null;
}

export async function deleteWaiterAttachmentForEvent(
  executor: DbExecutor,
  tenantId: string,
  eventId: string,
  attachmentId: string
): Promise<void> {
  assertServerContext();
  const deleted = await executor
    .delete(eventWaiterAttachments)
    .where(
      and(
        eq(eventWaiterAttachments.id, attachmentId),
        eq(eventWaiterAttachments.eventId, eventId),
        eq(eventWaiterAttachments.tenantId, tenantId)
      )
    )
    .returning({ id: eventWaiterAttachments.id });

  if (deleted.length === 0) {
    throw new EntityNotFoundError('Anexo', attachmentId);
  }
}
