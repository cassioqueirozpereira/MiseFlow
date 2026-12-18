import { formatQuantityDisplay } from '@/engine/CalculationEngine';
import type {
  ConsolidatedItem,
  ConsolidatedOriginRef,
  ConsolidationCategory,
  DailyConsolidationReport,
  Dish,
  DishCourseCategory,
  EventConsolidationBreakdown,
  MiseFlowEvent,
  QuantityValue,
  TablewareSheetItem,
  WaiterDrinkItem,
} from '@/types';

const CLEANING_DRY_PRODUCT_IDS = new Set(['prod_teflon_azul']);

const FOOD_ESPORADICOS_CATEGORY: Record<string, ConsolidationCategory> = {
  prod_pao_brioche: 'camara_fria',
  prod_pao_requinte: 'insumos_secos',
  prod_pao_hamburguer: 'insumos_secos',
  prod_grissinis: 'insumos_secos',
  prod_kit_lanche: 'insumos_secos',
};

/**
 * Reclassificação objetiva de itens originados em `tableware` para alinhar
 * a categoria do consolidado à natureza canônica do catálogo (`products.category`).
 */
const TABLEWARE_CONSOLIDATION_CATEGORY_OVERRIDES: Record<string, ConsolidationCategory> = {
  // 4 consumíveis de café -> insumos_secos
  prod_cafe_adocante: 'insumos_secos',
  prod_cafe_po: 'insumos_secos',
  prod_cafe_petit_four: 'insumos_secos',
  prod_cafe_caixa_chas: 'insumos_secos',
  // 14 utensílios/equipamentos de café, bolo e finger food -> utensilios
  prod_cafe_bule: 'utensilios',
  prod_cafe_garrafa_termica: 'utensilios',
  prod_cafe_mexedor: 'utensilios',
  prod_cafe_passador: 'utensilios',
  prod_cafe_samovar: 'utensilios',
  prod_cafe_suporte_petit_four: 'utensilios',
  prod_louca_espatula_bolo: 'utensilios',
  prod_ff_garfinho: 'utensilios',
  prod_ff_colherzinha: 'utensilios',
  prod_ff_tabuas_mini_hamb: 'utensilios',
  prod_ff_antepastos_cobre: 'utensilios',
  prod_ff_antepastos_madeira: 'utensilios',
  prod_ff_antepastos_prata: 'utensilios',
  prod_ff_borracha_preta: 'utensilios',
  // 6 peças de louça e vidro de buffet -> loucas
  prod_buf_bowl_branco: 'loucas',
  prod_buf_refrataria: 'loucas',
  prod_buf_refrataria_funda: 'loucas',
  prod_buf_saladeira_geral: 'loucas',
  prod_buf_saladeira_vidro: 'loucas',
  prod_buf_taca_bico_jaca: 'loucas',
};

const FINGER_ANTEPASTO_COURSES = new Set<DishCourseCategory>([
  'finger_food',
  'mesa_antepastos',
  'lanche_madrugada',
]);

function hasManualTablewareState(item: TablewareSheetItem): boolean {
  return (
    item.checked ||
    item.quantitySeparated !== null ||
    item.quantityNeeded.status !== 'pending'
  );
}

function buildCatalogLinkedProductIds(
  dishes: Dish[],
  events: MiseFlowEvent[]
): Set<string> {
  const linked = new Set<string>();
  for (const dish of dishes) {
    for (const prodId of dish.directProductIds) {
      linked.add(prodId);
    }
  }
  for (const evt of events) {
    for (const item of evt.operationalSheets.dryGoods) {
      if (item.sourceDishIds.length > 0) {
        linked.add(item.productId);
      }
    }
  }
  return linked;
}

function resolveSnapshotDishIds(event: MiseFlowEvent): Set<string> | null {
  const { categoryRules, selections, removedDishIds } = event.contractSnapshot;
  if (categoryRules.length === 0 && selections.length === 0) {
    return null;
  }
  const removed = new Set(removedDishIds);
  const selected = new Set<string>();
  for (const rule of categoryRules) {
    for (const fixedId of rule.fixedDishIds ?? []) {
      if (!removed.has(fixedId)) selected.add(fixedId);
    }
  }
  for (const sel of selections) {
    if (!removed.has(sel.selectedDishId)) selected.add(sel.selectedDishId);
  }
  return selected;
}

function resolveActiveEventDishIds(event: MiseFlowEvent): Set<string> {
  const snapshotIds = resolveSnapshotDishIds(event);
  const active = new Set<string>(snapshotIds ?? []);
  for (const list of [
    event.operationalSheets.production,
    event.operationalSheets.dryGoods,
    event.operationalSheets.coldChamber,
    event.operationalSheets.hortifruti,
  ]) {
    for (const item of list) {
      for (const dId of item.sourceDishIds) active.add(dId);
    }
  }
  return active;
}

function formatFallbackUnitLabel(unitId: string): string {
  if (unitId === 'galao') return 'GALÃO';
  return unitId.toUpperCase();
}

/**
 * Mapeia a inclusão explícita definida na Montagem de Garçons (`waiterSetup.drinksServed`)
 * por `productId`, tratando o toggle único `SUCO (Laranja / Uva)` para ambos os galões
 * (`prod_beb_suco_laranja` e `prod_beb_suco_uva`) caso não haja linha dedicada para uva.
 */
function buildWaiterDrinkInclusionMap(drinksServed: WaiterDrinkItem[]): Map<string, boolean> {
  const inclusionMap = new Map<string, boolean>();
  for (const drink of drinksServed) {
    if (!drink.productId) continue;
    inclusionMap.set(drink.productId, drink.included);
  }
  if (!inclusionMap.has('prod_beb_suco_uva')) {
    const combinedJuice = drinksServed.find(
      (d) =>
        d.productId === 'prod_beb_suco_laranja' &&
        (d.id.endsWith('_wdrink_suco') || d.name.toUpperCase().includes('UVA'))
    );
    if (combinedJuice) {
      inclusionMap.set('prod_beb_suco_uva', combinedJuice.included);
    }
  }
  return inclusionMap;
}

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
  dishMap: Map<string, Dish>,
  catalogLinkedProductIds: Set<string>
): RawBucketEntry[] {
  const totalGuests = event.adultsCount + event.childrenCount + event.specialGuestsCount;
  const sheets = event.operationalSheets;
  const snapshotDishIds = resolveSnapshotDishIds(event);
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
  const drySecoProductIds = new Set<string>();
  for (const item of sheets.dryGoods) {
    if (item.section === 'insumos_secos') {
      drySecoProductIds.add(item.productId);
    }
    const effectiveSourceDishIds = snapshotDishIds
      ? item.sourceDishIds.filter((id) => snapshotDishIds.has(id))
      : item.sourceDishIds;
    const foodEsporadicoCat = FOOD_ESPORADICOS_CATEGORY[item.productId];
    const isLinkedProduct =
      catalogLinkedProductIds.has(item.productId) || effectiveSourceDishIds.length > 0;
    const requiresDishOrManual =
      item.section === 'insumos_secos' ||
      Boolean(foodEsporadicoCat) ||
      isLinkedProduct;

    if (
      requiresDishOrManual &&
      effectiveSourceDishIds.length === 0 &&
      !item.separated &&
      !item.checked &&
      item.quantity.status === 'pending'
    ) {
      // Produtos vinculados a pratos (ou itens de despensa/alimentos) entram apenas quando o prato está selecionado no evento, salvo marcação manual ou regra fixa
      continue;
    }

    let cat: ConsolidationCategory = 'utensilios';
    if (CLEANING_DRY_PRODUCT_IDS.has(item.productId)) {
      cat = 'materiais_salao';
    } else if (foodEsporadicoCat) {
      cat = foodEsporadicoCat;
    } else if (item.section === 'insumos_secos') {
      cat = 'insumos_secos';
    }

    entries.push({
      canonicalId: item.productId,
      name: item.name,
      category: cat,
      unitId: item.unitId,
      unitLabel: item.unitLabel,
      origin: makeOrigin(item.quantity, item.selectedVariant, effectiveSourceDishIds),
    });
  }

  // 4. Câmara fria & Bebidas
  const waiterDrinkInclusion = buildWaiterDrinkInclusionMap(sheets.waiterSetup.drinksServed);
  const emittedColdBeverageIds = new Set<string>();
  for (const item of sheets.coldChamber) {
    const isDrink = item.section === 'bebidas';
    const isIce = item.section === 'gelo';
    const isDrinkOrIce = isDrink || isIce;
    if (
      !isDrinkOrIce &&
      item.sourceDishIds.length === 0 &&
      !item.separated &&
      !item.checked &&
      item.quantity.status === 'pending'
    ) {
      continue;
    }
    if (isDrink && waiterDrinkInclusion.get(item.productId) === false) {
      // Bebida explicitamente desmarcada na Montagem de Garçons não deve entrar via Câmara Fria
      continue;
    }
    if (isDrinkOrIce) {
      emittedColdBeverageIds.add(item.productId);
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

  // 4b. Bebidas do salão/bar (alcoólicas e adicionais) quando incluídas e não duplicadas da Câmara Fria
  for (const drink of sheets.waiterSetup.drinksServed) {
    if (!drink.included || !drink.productId || emittedColdBeverageIds.has(drink.productId)) {
      continue;
    }
    emittedColdBeverageIds.add(drink.productId);
    entries.push({
      canonicalId: drink.productId,
      name: drink.name,
      category: 'bebidas',
      unitId: drink.quantity.unitId,
      unitLabel: formatFallbackUnitLabel(drink.quantity.unitId),
      origin: makeOrigin(drink.quantity, drink.notes),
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
  const activeDishIds = resolveActiveEventDishIds(event);
  const activeDishes = Array.from(activeDishIds)
    .map((id) => dishMap.get(id))
    .filter((d): d is Dish => Boolean(d));

  const hasFingerOrAntepastoService =
    sheets.waiterSetup.lateNightSnackSetup.included ||
    activeDishes.some((d) => FINGER_ANTEPASTO_COURSES.has(d.courseCategory)) ||
    event.contractSnapshot.categoryRules.some(
      (r) => r.isIncluded && FINGER_ANTEPASTO_COURSES.has(r.courseCategory)
    );

  const hasCoffeeService =
    sheets.waiterSetup.coffeeTableSetup.included ||
    activeDishes.some((d) => d.courseCategory === 'mesa_cafe');

  const effectiveGlassType =
    sheets.waiterSetup.tableSetup.glassType !== 'nao_definido'
      ? sheets.waiterSetup.tableSetup.glassType
      : event.contractSnapshot.crystalGlassIncluded
        ? 'cristal'
        : 'vidro_lirio';

  for (const item of sheets.tableware) {
    const manualOverride = hasManualTablewareState(item);

    // Evitar duplicação de insumos secos que também possuem tag de louças (ex.: prod_acucar)
    if (drySecoProductIds.has(item.productId)) {
      continue;
    }

    if (!manualOverride) {
      if (item.category === 'finger_food' && !hasFingerOrAntepastoService) {
        continue;
      }
      if (
        item.category === 'cafe' &&
        !hasCoffeeService &&
        !(item.productId === 'prod_cafe_caixa_chas' && sheets.waiterSetup.receptionSetup.icedTeaIncluded)
      ) {
        continue;
      }
      if (effectiveGlassType === 'cristal' && item.productId.endsWith('_lirio')) {
        continue;
      }
      if (
        (effectiveGlassType === 'vidro_lirio' || effectiveGlassType === 'vidro_lisa') &&
        item.productId.endsWith('_cristal')
      ) {
        continue;
      }
    }

    let cat: ConsolidationCategory = TABLEWARE_CONSOLIDATION_CATEGORY_OVERRIDES[item.productId] ?? 'loucas';
    if (!TABLEWARE_CONSOLIDATION_CATEGORY_OVERRIDES[item.productId]) {
      if (item.category === 'limpeza' || item.category === 'material_salao') {
        cat = 'materiais_salao';
      } else if (item.category === 'buffet' || item.category === 'outros') {
        cat = 'utensilios';
      }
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
  const catalogLinkedProductIds = buildCatalogLinkedProductIds(dishes, dayEvents);

  for (const evt of dayEvents) {
    const evtEntries = extractEntriesForEvent(evt, dishMap, catalogLinkedProductIds);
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
