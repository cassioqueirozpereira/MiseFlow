import { formatQuantityDisplay } from '@/engine/CalculationEngine';
import type {
  ConsolidatedItem,
  ConsolidatedOriginRef,
  ConsolidationCategory,
  DailyConsolidationReport,
  Dish,
  EventConsolidationBreakdown,
  MiseFlowEvent,
  QuantityValue,
} from '@/types';

export const CONSOLIDATION_CATEGORY_LABELS: Record<ConsolidationCategory, string> = {
  producao: 'Produção (Cozinha)',
  carnes: 'Carnes e Proteínas',
  insumos_secos: 'Insumos Secos',
  camara_fria: 'Câmara Fria (Úmidos)',
  hortifruti: 'Hortifrúti (Strapasson)',
  bebidas: 'Bebidas e Gelo',
  loucas: 'Louças',
  utensilios: 'Utensílios e Acessórios',
  materiais_salao: 'Materiais de Salão e Limpeza',
};

function mergeQuantities(origins: ConsolidatedOriginRef[], unitId: string): {
  totalQuantity: QuantityValue;
  hasPending: boolean;
} {
  if (origins.length === 0) {
    return {
      totalQuantity: { status: 'pending', amount: null, unitId, reason: 'Pendente de cálculo' },
      hasPending: true,
    };
  }

  const hasPending = origins.some(
    (o) => o.quantity.status === 'pending' || o.quantity.amount === null
  );

  if (hasPending) {
    return {
      totalQuantity: {
        status: 'pending',
        amount: null,
        unitId,
        reason: 'Pendente de cálculo',
      },
      hasPending: true,
    };
  }

  const sum = origins.reduce((acc, o) => acc + (o.quantity.amount ?? 0), 0);
  const allFixed = origins.every((o) => o.quantity.status === 'fixed');
  return {
    totalQuantity: {
      status: allFixed ? 'fixed' : 'calculated',
      amount: sum,
      unitId,
      reason: allFixed ? 'Soma de quantidades fixas' : undefined,
    },
    hasPending: false,
  };
}

function resolveDishNames(dishIds: string[], dishMap: Map<string, Dish>): string[] {
  return dishIds
    .map((id) => dishMap.get(id)?.name)
    .filter((n): n is string => Boolean(n));
}

interface RawBucketEntry {
  canonicalId: string;
  name: string;
  category: ConsolidationCategory;
  unitId: string;
  unitLabel: string;
  origin: ConsolidatedOriginRef;
}

function extractEntriesForEvent(
  event: MiseFlowEvent,
  dishMap: Map<string, Dish>
): RawBucketEntry[] {
  const totalGuests = event.adultsCount + event.childrenCount + event.specialGuestsCount;
  const sheets = event.operationalSheets;
  const entries: RawBucketEntry[] = [];

  const makeOrigin = (
    quantity: QuantityValue,
    contextNote?: string,
    sourceDishIds: string[] = []
  ): ConsolidatedOriginRef => ({
    eventId: event.id,
    eventCode: event.code,
    eventName: event.name,
    totalGuests,
    quantity,
    contextNotes: contextNote ? [contextNote] : [],
    sourceDishNames: resolveDishNames(sourceDishIds, dishMap),
  });

  // 1. Produção
  for (const item of sheets.production) {
    entries.push({
      canonicalId: item.preparationId,
      name: item.name,
      category: 'producao',
      unitId: item.quantity.unitId,
      unitLabel: item.unitLabel,
      origin: makeOrigin(item.quantity, item.contextNote, item.sourceDishIds),
    });
  }

  // 2. Carnes
  for (const item of sheets.meats) {
    // Incluir no consolidado se tiver vínculo com cardápio ou alguma marcação ativa
    if (
      item.sourceDishIds.length > 0 ||
      item.temperar ||
      item.levarGrelhado ||
      item.levarReserva ||
      item.quantity.status !== 'pending'
    ) {
      entries.push({
        canonicalId: item.meatCutId,
        name: item.name,
        category: 'carnes',
        unitId: item.unitId,
        unitLabel: item.unitLabel,
        origin: makeOrigin(item.quantity, item.contextNote, item.sourceDishIds),
      });
    }
  }

  // 3. Insumos secos, Acessórios & Esporádicos
  for (const item of sheets.dryGoods) {
    if (
      item.section === 'insumos_secos' &&
      item.sourceDishIds.length === 0 &&
      !item.separated &&
      !item.checked &&
      item.quantity.status === 'pending'
    ) {
      // Ainda assim, manter apenas se vinculado ao cardápio ou já separado/marcado
      continue;
    }
    const cat: ConsolidationCategory =
      item.section === 'insumos_secos' ? 'insumos_secos' : 'utensilios';
    entries.push({
      canonicalId: item.productId,
      name: item.name,
      category: cat,
      unitId: item.unitId,
      unitLabel: item.unitLabel,
      origin: makeOrigin(item.quantity, item.selectedVariant, item.sourceDishIds),
    });
  }

  // 4. Câmara fria & Bebidas
  for (const item of sheets.coldChamber) {
    const isDrinkOrIce = item.section === 'bebidas' || item.section === 'gelo';
    if (
      !isDrinkOrIce &&
      item.sourceDishIds.length === 0 &&
      !item.separated &&
      !item.checked &&
      item.quantity.status === 'pending'
    ) {
      continue;
    }
    entries.push({
      canonicalId: item.productId,
      name: item.name,
      category: isDrinkOrIce ? 'bebidas' : 'camara_fria',
      unitId: item.unitId,
      unitLabel: item.unitLabel,
      origin: makeOrigin(item.quantity, item.portionSpec, item.sourceDishIds),
    });
  }

  // 5. Hortifrúti Strapasson
  for (const item of sheets.hortifruti) {
    if (
      item.sourceDishIds.length === 0 &&
      !item.separated &&
      !item.checked &&
      item.quantity.status === 'pending'
    ) {
      continue;
    }
    entries.push({
      canonicalId: item.productId,
      name: item.name,
      category: 'hortifruti',
      unitId: item.unitId,
      unitLabel: item.unitLabel,
      origin: makeOrigin(item.quantity, undefined, item.sourceDishIds),
    });
  }

  // 6. Louças, Utensílios de buffet e Materiais de salão/limpeza
  for (const item of sheets.tableware) {
    let cat: ConsolidationCategory = 'loucas';
    if (item.category === 'limpeza' || item.category === 'material_salao') {
      cat = 'materiais_salao';
    } else if (item.category === 'buffet' || item.category === 'outros') {
      cat = 'utensilios';
    }
    entries.push({
      canonicalId: item.productId,
      name: item.name,
      category: cat,
      unitId: item.unitId,
      unitLabel: item.unitLabel,
      origin: makeOrigin(item.quantityNeeded, item.notes),
    });
  }

  return entries;
}

function aggregateEntries(entries: RawBucketEntry[]): ConsolidatedItem[] {
  const groups = new Map<string, ConsolidatedItem>();

  for (const entry of entries) {
    // Regra crítica: agrupar SOMENTE por categoria + ID único + unidade compatível
    const groupKey = `${entry.category}::${entry.canonicalId}::${entry.unitId}`;
    const existing = groups.get(groupKey);

    if (!existing) {
      const merged = mergeQuantities([entry.origin], entry.unitId);
      groups.set(groupKey, {
        groupKey,
        canonicalId: entry.canonicalId,
        name: entry.name,
        category: entry.category,
        unitId: entry.unitId,
        unitLabel: entry.unitLabel,
        totalQuantity: merged.totalQuantity,
        hasPendingQuantities: merged.hasPending,
        origins: [entry.origin],
      });
    } else {
      existing.origins.push(entry.origin);
      const merged = mergeQuantities(existing.origins, existing.unitId);
      existing.totalQuantity = merged.totalQuantity;
      existing.hasPendingQuantities = merged.hasPending;
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function buildDailyConsolidation(
  date: string,
  events: MiseFlowEvent[],
  dishes: Dish[],
  filterEventIds?: string[]
): DailyConsolidationReport {
  const dishMap = new Map(dishes.map((d) => [d.id, d]));

  const dayEvents = events.filter((e) => {
    if (e.status === 'cancelado') return false;
    if (e.date !== date) return false;
    if (filterEventIds && filterEventIds.length > 0) {
      return filterEventIds.includes(e.id);
    }
    return true;
  });

  const allEntries: RawBucketEntry[] = [];
  const byEvent: EventConsolidationBreakdown[] = [];

  for (const evt of dayEvents) {
    const evtEntries = extractEntriesForEvent(evt, dishMap);
    allEntries.push(...evtEntries);
    byEvent.push({
      eventId: evt.id,
      eventCode: evt.code,
      eventName: evt.name,
      clientName: evt.clientName,
      venueName: evt.venueName,
      startTime: evt.startTime,
      totalGuests: evt.adultsCount + evt.childrenCount + evt.specialGuestsCount,
      packageName: evt.contractSnapshot.packageName,
      items: aggregateEntries(evtEntries),
    });
  }

  const consolidatedItems = aggregateEntries(allEntries);

  return {
    date,
    eventsCount: dayEvents.length,
    totalAdults: dayEvents.reduce((s, e) => s + e.adultsCount, 0),
    totalChildren: dayEvents.reduce((s, e) => s + e.childrenCount, 0),
    totalSpecialGuests: dayEvents.reduce((s, e) => s + e.specialGuestsCount, 0),
    totalGuests: dayEvents.reduce(
      (s, e) => s + e.adultsCount + e.childrenCount + e.specialGuestsCount,
      0
    ),
    pendingQuantitiesCount: consolidatedItems.filter((i) => i.hasPendingQuantities).length,
    items: consolidatedItems,
    byEvent,
  };
}

export function formatConsolidationAsText(report: DailyConsolidationReport): string {
  const lines: string[] = [
    `MISEFLOW — CONSOLIDADO DO DIA (${report.date})`,
    `Eventos: ${report.eventsCount} | Total de Convidados: ${report.totalGuests} (${report.totalAdults} adultos / ${report.totalChildren} crianças / ${report.totalSpecialGuests} especiais)`,
    '',
    'EVENTOS DO DIA:',
    ...report.byEvent.map(
      (e) => `• ${e.eventName} (${e.startTime}) — ${e.totalGuests} pax — ${e.packageName} — ${e.venueName}`
    ),
    '',
  ];

  const categories = Array.from(new Set(report.items.map((i) => i.category)));
  for (const cat of categories) {
    lines.push(`=== ${CONSOLIDATION_CATEGORY_LABELS[cat].toUpperCase()} ===`);
    const catItems = report.items.filter((i) => i.category === cat);
    for (const item of catItems) {
      const qtyText = formatQuantityDisplay(item.totalQuantity, item.unitLabel);
      const originText = item.origins.map((o) => o.eventName).join(', ');
      lines.push(`- ${item.name} [${qtyText}] (${originText})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
