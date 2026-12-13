import { generateOperationalSheets, type SheetCatalogContext } from '@/services/SheetGeneratorService';
import type {
  DishCourseCategory,
  EventAuditEntry,
  EventContractSnapshot,
  EventMenuSelectionItem,
  EventStatus,
  EventVariables,
  MenuPackage,
  MiseFlowEvent,
} from '@/types';

export interface CreateEventInput {
  id?: string;
  code?: string;
  name: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  date: string;
  startTime: string;
  endTime?: string;
  venueName: string;
  venueAddress: string;
  eventTypeId: string;
  notes?: string;
  adultsCount: number;
  childrenCount: number;
  specialGuestsCount: number;
  staffGuestsCount?: number;
  status?: EventStatus;
  contractPackage: MenuPackage;
  selections: EventMenuSelectionItem[];
  removedDishIds?: string[];
  variables: EventVariables;
  timestamp?: string;
}

export function generateUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createContractSnapshotFromPackage(
  pkg: MenuPackage,
  selections: EventMenuSelectionItem[],
  removedDishIds: string[] = [],
  timestamp?: string
): EventContractSnapshot {
  return {
    packageId: pkg.id,
    packageSlug: pkg.slug,
    packageName: pkg.name,
    snapshotAt: timestamp ?? new Date().toISOString(),
    staffRules: structuredClone(pkg.staffRules),
    crystalGlassIncluded: pkg.crystalGlassIncluded,
    categoryRules: structuredClone(pkg.categoryRules),
    selections: structuredClone(selections),
    removedDishIds: [...removedDishIds],
  };
}

export function createEventWithSheets(
  input: CreateEventInput,
  catalog: SheetCatalogContext
): MiseFlowEvent {
  const nowIso = input.timestamp ?? new Date().toISOString();
  const eventId = input.id ?? generateUniqueId('evt');
  const code =
    input.code ??
    `EVT-${input.date.replaceAll('-', '')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

  const snapshot = createContractSnapshotFromPackage(
    input.contractPackage,
    input.selections,
    input.removedDishIds ?? [],
    nowIso
  );

  const sheets = generateOperationalSheets(
    {
      eventId,
      adultsCount: input.adultsCount,
      childrenCount: input.childrenCount,
      specialGuestsCount: input.specialGuestsCount,
      staffGuestsCount: input.staffGuestsCount ?? 0,
      notes: input.notes,
      contractSnapshot: snapshot,
      variables: input.variables,
      timestamp: nowIso,
    },
    catalog
  );

  const auditEntry: EventAuditEntry = {
    id: `${eventId}_aud_created`,
    timestamp: nowIso,
    action: 'evento_criado',
    summary: `Evento criado com pacote ${input.contractPackage.name} e fichas geradas automaticamente.`,
  };

  return {
    id: eventId,
    code,
    name: input.name,
    clientId: input.clientId,
    clientName: input.clientName,
    clientPhone: input.clientPhone,
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    venueName: input.venueName,
    venueAddress: input.venueAddress,
    eventTypeId: input.eventTypeId,
    notes: input.notes,
    adultsCount: input.adultsCount,
    childrenCount: input.childrenCount,
    specialGuestsCount: input.specialGuestsCount,
    staffGuestsCount: input.staffGuestsCount ?? 0,
    status: input.status ?? 'confirmado',
    contractPackageId: input.contractPackage.id,
    contractSnapshot: snapshot,
    variables: structuredClone(input.variables),
    operationalSheets: sheets,
    auditLog: [auditEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function swapEventMenuDish(
  event: MiseFlowEvent,
  courseCategory: DishCourseCategory,
  originalDishId: string,
  replacementDishId: string,
  replacementSourcePackageId: string,
  catalog: SheetCatalogContext,
  note?: string,
  timestamp?: string
): MiseFlowEvent {
  const nowIso = timestamp ?? new Date().toISOString();
  const cloned = structuredClone(event);
  const existingIdx = cloned.contractSnapshot.selections.findIndex(
    (s) => s.selectedDishId === originalDishId && s.courseCategory === courseCategory
  );

  const isCrossPackage = replacementSourcePackageId !== cloned.contractPackageId;

  const updatedSelection: EventMenuSelectionItem = {
    id: existingIdx >= 0 ? cloned.contractSnapshot.selections[existingIdx].id : generateUniqueId('sel'),
    courseCategory,
    originalDishId,
    selectedDishId: replacementDishId,
    sourcePackageId: replacementSourcePackageId,
    isCrossPackageSwap: isCrossPackage,
    isExtraItem: existingIdx < 0,
    notes: note,
  };

  if (existingIdx >= 0) {
    cloned.contractSnapshot.selections[existingIdx] = updatedSelection;
  } else {
    cloned.contractSnapshot.selections.push(updatedSelection);
  }

  cloned.operationalSheets = generateOperationalSheets(
    {
      eventId: cloned.id,
      adultsCount: cloned.adultsCount,
      childrenCount: cloned.childrenCount,
      specialGuestsCount: cloned.specialGuestsCount,
      staffGuestsCount: cloned.staffGuestsCount,
      notes: cloned.notes,
      contractSnapshot: cloned.contractSnapshot,
      variables: cloned.variables,
      previousSheets: cloned.operationalSheets,
      timestamp: nowIso,
    },
    catalog
  );

  const originalName = catalog.dishes.find((d) => d.id === originalDishId)?.name ?? originalDishId;
  const replacementName =
    catalog.dishes.find((d) => d.id === replacementDishId)?.name ?? replacementDishId;

  cloned.auditLog.push({
    id: timestamp ? `${cloned.id}_aud_swap` : generateUniqueId('aud'),
    timestamp: nowIso,
    action: isCrossPackage ? 'troca_entre_pacotes' : 'cardapio_atualizado',
    summary: isCrossPackage
      ? `Troca entre pacotes: "${originalName}" → "${replacementName}" (pacote original preservado).`
      : `Substituição no cardápio: "${originalName}" → "${replacementName}".`,
  });
  cloned.updatedAt = nowIso;

  return cloned;
}

export function regenerateEventSheets(
  event: MiseFlowEvent,
  catalog: SheetCatalogContext,
  auditReason = 'Fichas operacionais regeneradas a partir do cardápio.'
): MiseFlowEvent {
  const nowIso = new Date().toISOString();
  const cloned = structuredClone(event);
  cloned.operationalSheets = generateOperationalSheets(
    {
      eventId: cloned.id,
      adultsCount: cloned.adultsCount,
      childrenCount: cloned.childrenCount,
      specialGuestsCount: cloned.specialGuestsCount,
      staffGuestsCount: cloned.staffGuestsCount,
      notes: cloned.notes,
      contractSnapshot: cloned.contractSnapshot,
      variables: cloned.variables,
      previousSheets: cloned.operationalSheets,
    },
    catalog
  );
  cloned.auditLog.push({
    id: generateUniqueId('aud'),
    timestamp: nowIso,
    action: 'fichas_regeneradas',
    summary: auditReason,
  });
  cloned.updatedAt = nowIso;
  return cloned;
}
