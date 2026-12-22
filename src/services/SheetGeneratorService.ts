import { calculationEngine } from '@/engine/CalculationEngine';
import type {
  AppSettingsCatalog,
  CalculationContext,
  ColdChamberChecklistItem,
  ColdChamberSection,
  Dish,
  DryChecklistItem,
  DrySection,
  EventContractSnapshot,
  EventOperationalSheets,
  EventVariables,
  FinalConferenceSheet,
  HortifrutiChecklistItem,
  MeatCutCatalogItem,
  MeatSheetItem,
  Preparation,
  Product,
  ProductionSheetItem,
  TablewareCategory,
  TablewareSheetItem,
  WaiterCoffeeTrackedField,
  WaiterDanceFloorTrackedField,
  WaiterDrinkItem,
  WaiterFieldOrigin,
  WaiterReceptionTrackedField,
  WaiterSetupSheet,
  WaiterTableTrackedField,
} from '@/types';

export interface SheetGenerationInput {
  eventId: string;
  adultsCount: number;
  childrenCount: number;
  specialGuestsCount: number;
  staffGuestsCount: number;
  notes?: string;
  contractSnapshot: EventContractSnapshot;
  variables: EventVariables;
  previousSheets?: EventOperationalSheets;
  /** Indica troca de pacote contratado para atualizar padrões de contrato (ex.: taça de cristal) sem sobrescrever customizações manuais */
  packageChanged?: boolean;
  timestamp?: string;
}

export interface SheetCatalogContext {
  settings: AppSettingsCatalog;
  products: Product[];
  preparations: Preparation[];
  meatCuts: MeatCutCatalogItem[];
  dishes: Dish[];
}

/**
 * Resolve flags operacionais de corte de carne diferenciando padrões automáticos
 * (vinculado vs. sem vínculo no cardápio) de edições manuais do usuário.
 */
function resolveMeatOperationFlag(
  prevValue: boolean | undefined,
  wasLinked: boolean,
  isLinked: boolean,
  defaultWhenLinked: boolean,
  defaultWhenUnlinked = false
): boolean {
  const targetAutoValue = isLinked ? defaultWhenLinked : defaultWhenUnlinked;
  if (prevValue === undefined) {
    return targetAutoValue;
  }
  const prevAutoValue = wasLinked ? defaultWhenLinked : defaultWhenUnlinked;
  if (prevValue !== prevAutoValue) {
    return prevValue;
  }
  return targetAutoValue;
}

function resolveProductSheetNote(
  prevItem: { notes?: string; sourceDishIds: string[] } | undefined,
  linkedDishes: Dish[],
  dishMap: Map<string, Dish>,
  defaultUnlinkedNote?: string
): string | undefined {
  const targetAutoNote =
    linkedDishes.length > 0
      ? `Cardápio: ${linkedDishes.map((d) => d.name).join(', ')}`
      : defaultUnlinkedNote;

  if (!prevItem) {
    return targetAutoNote;
  }

  const prevNotes = prevItem.notes?.trim();
  if (!prevNotes) {
    return targetAutoNote;
  }

  if (defaultUnlinkedNote && prevNotes === defaultUnlinkedNote.trim()) {
    return targetAutoNote;
  }

  if (prevItem.sourceDishIds.length > 0) {
    const prevDishNames = prevItem.sourceDishIds
      .map((id) => dishMap.get(id)?.name)
      .filter((name): name is string => Boolean(name));
    if (prevDishNames.length > 0 && prevNotes === `Cardápio: ${prevDishNames.join(', ')}`) {
      return targetAutoNote;
    }
  }

  return prevItem.notes;
}

function getUnitLabel(settings: AppSettingsCatalog, unitId: string): string {
  return settings.units.find((u) => u.id === unitId)?.code ?? unitId.toUpperCase();
}

const ALCOHOLIC_WAITER_DRINK_PRODUCT_IDS = new Set([
  'prod_beb_cerveja',
  'prod_beb_vodka',
  'prod_beb_whisky',
  'prod_beb_energetico',
  'prod_beb_espumante',
  'prod_beb_vinho',
]);

function resolveWaiterTrackedField<T>(
  prevValue: T,
  origin: WaiterFieldOrigin | undefined,
  targetAutoValue: T
): { value: T; origin: WaiterFieldOrigin | undefined } {
  // Regra A: campos ausentes em eventos antigos ou marcados como 'manual' nunca são sobrescritos.
  if (origin === 'auto') {
    return { value: targetAutoValue, origin: 'auto' };
  }
  return { value: prevValue, origin };
}

function buildWaiterFieldSources<K extends string>(
  entries: Array<[K, WaiterFieldOrigin | undefined]>
): Partial<Record<K, WaiterFieldOrigin>> | undefined {
  const result: Partial<Record<K, WaiterFieldOrigin>> = {};
  let hasAny = false;
  for (const [key, origin] of entries) {
    if (origin !== undefined) {
      result[key] = origin;
      hasAny = true;
    }
  }
  return hasAny ? result : undefined;
}

function resolveSelectedDishes(snapshot: EventContractSnapshot, allDishes: Dish[]): Dish[] {
  const dishMap = new Map(allDishes.map((d) => [d.id, d]));
  const selectedIds = new Set<string>();

  for (const rule of snapshot.categoryRules) {
    if (rule.fixedDishIds) {
      for (const fixedId of rule.fixedDishIds) {
        if (!snapshot.removedDishIds.includes(fixedId)) {
          selectedIds.add(fixedId);
        }
      }
    }
  }

  for (const sel of snapshot.selections) {
    if (!snapshot.removedDishIds.includes(sel.selectedDishId)) {
      selectedIds.add(sel.selectedDishId);
    }
  }

  return Array.from(selectedIds)
    .map((id) => dishMap.get(id))
    .filter((d): d is Dish => Boolean(d));
}

export function generateOperationalSheets(
  input: SheetGenerationInput,
  catalog: SheetCatalogContext
): EventOperationalSheets {
  const nowIso = input.timestamp ?? new Date().toISOString();
  const prev = input.previousSheets;

  const calcContext: CalculationContext = {
    eventId: input.eventId,
    adultsCount: input.adultsCount,
    childrenCount: input.childrenCount,
    specialGuestsCount: input.specialGuestsCount,
    staffGuestsCount: input.staffGuestsCount,
    publicProfileId: input.variables.publicProfileId,
    climateId: input.variables.climateId,
    periodId: input.variables.periodId,
    safetyMarginPercent: input.variables.customSafetyMarginPercent ?? 0,
    specialNotes: input.notes,
  };

  const dishMap = new Map(catalog.dishes.map((d) => [d.id, d]));
  const selectedDishes = resolveSelectedDishes(input.contractSnapshot, catalog.dishes);
  const prepMap = new Map(catalog.preparations.map((p) => [p.id, p]));
  const productMap = new Map(catalog.products.map((p) => [p.id, p]));

  // Mapear preparações e produtos vinculados ao cardápio selecionado
  const prepToDishes = new Map<string, Dish[]>();
  const productToDishes = new Map<string, Dish[]>();
  const meatToDishes = new Map<string, Dish[]>();

  for (const dish of selectedDishes) {
    for (const prepId of dish.preparationIds) {
      const list = prepToDishes.get(prepId) ?? [];
      list.push(dish);
      prepToDishes.set(prepId, list);

      const prep = prepMap.get(prepId);
      if (prep?.linkedProductIds) {
        for (const prodId of prep.linkedProductIds) {
          const pList = productToDishes.get(prodId) ?? [];
          pList.push(dish);
          productToDishes.set(prodId, pList);
        }
      }
      if (prep?.linkedMeatIds) {
        for (const mId of prep.linkedMeatIds) {
          const mList = meatToDishes.get(mId) ?? [];
          mList.push(dish);
          meatToDishes.set(mId, mList);
        }
      }
    }
    for (const prodId of dish.directProductIds) {
      const pList = productToDishes.get(prodId) ?? [];
      pList.push(dish);
      productToDishes.set(prodId, pList);
    }
    for (const meatId of dish.meatIds) {
      const mList = meatToDishes.get(meatId) ?? [];
      mList.push(dish);
      meatToDishes.set(meatId, mList);
    }
  }

  // --------------------------------------------------------------------------
  // 5.1 FICHA DE PRODUÇÃO
  // --------------------------------------------------------------------------
  const prevProdMap = new Map((prev?.production ?? []).map((i) => [i.preparationId, i]));
  const production: ProductionSheetItem[] = [];

  for (const [prepId, linkedDishes] of prepToDishes.entries()) {
    const prep = prepMap.get(prepId);
    if (!prep || !prep.active) continue;
    const prevItem = prevProdMap.get(prepId);
    const uniqueDishes = Array.from(new Map(linkedDishes.map((d) => [d.id, d])).values());

    production.push({
      id: prevItem?.id ?? `${input.eventId}_sheet_prod_${prepId}`,
      preparationId: prep.id,
      name: prep.name,
      category: prep.category,
      contextNote: uniqueDishes.map((d) => d.name).join(' · '),
      requiresPanType: prep.requiresPanType,
      sourceDishIds: uniqueDishes.map((d) => d.id),
      quantity: calculationEngine.resolveQuantity(
        'preparation',
        prep.id,
        prep.defaultUnitId,
        calcContext
      ),
      unitLabel: getUnitLabel(catalog.settings, prep.defaultUnitId),
      responsible: prevItem?.responsible ?? '',
      status: prevItem?.status ?? 'pendente',
      notes: prevItem?.notes ?? prep.notes,
    });
  }

  // Preservar itens manuais extras adicionados na produção pelo chefe
  for (const prevItem of prev?.production ?? []) {
    if (prevItem.sourceDishIds.length === 0 && !prepToDishes.has(prevItem.preparationId)) {
      production.push(prevItem);
    }
  }

  // --------------------------------------------------------------------------
  // 5.2 FICHA DE CARNES
  // --------------------------------------------------------------------------
  const prevMeatMap = new Map((prev?.meats ?? []).map((i) => [i.meatCutId, i]));
  const meats: MeatSheetItem[] = catalog.meatCuts
    .filter((m) => m.active)
    .map((cut) => {
      const prevItem = prevMeatMap.get(cut.id);
      const linkedDishes = Array.from(
        new Map((meatToDishes.get(cut.id) ?? []).map((d) => [d.id, d])).values()
      );
      const wasLinked = (prevItem?.sourceDishIds.length ?? 0) > 0;
      const isLinked = linkedDishes.length > 0;

      return {
        id: prevItem?.id ?? `${input.eventId}_sheet_meat_${cut.id}`,
        meatCutId: cut.id,
        productId: cut.productId,
        name: cut.name,
        unitId: cut.defaultUnitId,
        unitLabel: cut.unitLabel,
        contextNote: isLinked
          ? linkedDishes.map((d) => d.name).join(' · ')
          : undefined,
        sourceDishIds: linkedDishes.map((d) => d.id),
        quantity: calculationEngine.resolveQuantity(
          'meat',
          cut.id,
          cut.defaultUnitId,
          calcContext
        ),
        temperar: resolveMeatOperationFlag(
          prevItem?.temperar,
          wasLinked,
          isLinked,
          cut.defaultTemperar,
          false
        ),
        levarGrelhado: resolveMeatOperationFlag(
          prevItem?.levarGrelhado,
          wasLinked,
          isLinked,
          cut.defaultLevarGrelhado,
          cut.defaultLevarGrelhado
        ),
        levarReserva: resolveMeatOperationFlag(
          prevItem?.levarReserva,
          wasLinked,
          isLinked,
          cut.defaultLevarReserva,
          false
        ),
        notes: prevItem?.notes ?? cut.notes,
      };
    });

  // --------------------------------------------------------------------------
  // 5.3 CHECKLIST INSUMOS SECOS + ACESSÓRIOS + ESPORÁDICOS
  // --------------------------------------------------------------------------
  const prevDryMap = new Map((prev?.dryGoods ?? []).map((i) => [i.productId, i]));
  const dryGoods: DryChecklistItem[] = [];

  for (const prod of catalog.products) {
    if (!prod.active) continue;
    let section: DrySection | null = null;
    if (prod.sheetTags.includes('seco')) section = 'insumos_secos';
    else if (prod.sheetTags.includes('acessorios')) section = 'acessorios';
    else if (prod.sheetTags.includes('esporadicos')) section = 'esporadicos';
    if (!section) continue;

    const prevItem = prevDryMap.get(prod.id);
    const linkedDishes = Array.from(
      new Map((productToDishes.get(prod.id) ?? []).map((d) => [d.id, d])).values()
    );

    const fixedOverride =
      prod.id === 'prod_teflon_azul'
        ? { amount: 1, reason: '1 unidade por festa (regra da ficha original)' }
        : undefined;

    dryGoods.push({
      id: prevItem?.id ?? `${input.eventId}_sheet_dry_${prod.id}`,
      productId: prod.id,
      name: prod.name,
      section,
      unitId: prod.defaultUnitId,
      unitLabel: getUnitLabel(catalog.settings, prod.defaultUnitId),
      portionSpec: prod.portionSpec,
      selectedVariant: prevItem?.selectedVariant ?? prod.variantOptions?.[0],
      sourceDishIds: linkedDishes.map((d) => d.id),
      quantity: calculationEngine.resolveQuantity(
        'product',
        prod.id,
        prod.defaultUnitId,
        calcContext,
        fixedOverride
      ),
      separated: prevItem?.separated ?? false,
      checked: prevItem?.checked ?? false,
      notes: resolveProductSheetNote(prevItem, linkedDishes, dishMap, prod.notes),
    });
  }

  // --------------------------------------------------------------------------
  // 5.4 CHECKLIST CÂMARA FRIA (ÚMIDOS, BEBIDAS E GELO)
  // --------------------------------------------------------------------------
  const prevColdMap = new Map((prev?.coldChamber ?? []).map((i) => [i.productId, i]));
  const coldChamber: ColdChamberChecklistItem[] = [];

  for (const prod of catalog.products) {
    if (!prod.active || !prod.sheetTags.includes('camara_fria')) continue;
    const prevItem = prevColdMap.get(prod.id);
    const linkedDishes = Array.from(
      new Map((productToDishes.get(prod.id) ?? []).map((d) => [d.id, d])).values()
    );

    let section: ColdChamberSection = 'insumos_umidos';
    if (prod.id === 'prod_gelo') section = 'gelo';
    else if (prod.category === 'bebidas') section = 'bebidas';

    coldChamber.push({
      id: prevItem?.id ?? `${input.eventId}_sheet_cold_${prod.id}`,
      productId: prod.id,
      name: prod.name,
      section,
      unitId: prod.defaultUnitId,
      unitLabel: getUnitLabel(catalog.settings, prod.defaultUnitId),
      portionSpec: prod.portionSpec,
      selectedVariant: prevItem?.selectedVariant ?? prod.variantOptions?.[0],
      sourceDishIds: linkedDishes.map((d) => d.id),
      quantity: calculationEngine.resolveQuantity(
        'product',
        prod.id,
        prod.defaultUnitId,
        calcContext
      ),
      separated: prevItem?.separated ?? false,
      checked: prevItem?.checked ?? false,
      notes: resolveProductSheetNote(prevItem, linkedDishes, dishMap, prod.notes),
    });
  }

  // --------------------------------------------------------------------------
  // 4.x FICHA STRAPASSON (HORTIFRÚTI)
  // --------------------------------------------------------------------------
  const prevHortiMap = new Map((prev?.hortifruti ?? []).map((i) => [i.productId, i]));
  const hortifruti: HortifrutiChecklistItem[] = [];

  for (const prod of catalog.products) {
    if (!prod.active || !prod.sheetTags.includes('hortifruti_strapasson')) continue;
    const prevItem = prevHortiMap.get(prod.id);
    const linkedDishes = Array.from(
      new Map((productToDishes.get(prod.id) ?? []).map((d) => [d.id, d])).values()
    );

    hortifruti.push({
      id: prevItem?.id ?? `${input.eventId}_sheet_hf_${prod.id}`,
      productId: prod.id,
      name: prod.name,
      supplier: 'STRAPASSON',
      unitId: prod.defaultUnitId,
      unitLabel: getUnitLabel(catalog.settings, prod.defaultUnitId),
      sourceDishIds: linkedDishes.map((d) => d.id),
      quantity: calculationEngine.resolveQuantity(
        'product',
        prod.id,
        prod.defaultUnitId,
        calcContext
      ),
      separated: prevItem?.separated ?? false,
      checked: prevItem?.checked ?? false,
      notes: resolveProductSheetNote(prevItem, linkedDishes, dishMap),
    });
  }

  // --------------------------------------------------------------------------
  // 5.5 FICHA DE LOUÇAS E UTENSÍLIOS
  // --------------------------------------------------------------------------
  const prevTablewareMap = new Map((prev?.tableware ?? []).map((i) => [i.productId, i]));
  const tableware: TablewareSheetItem[] = [];

  for (const prod of catalog.products) {
    if (!prod.active || !prod.sheetTags.includes('loucas')) continue;
    const prevItem = prevTablewareMap.get(prod.id);
    const category = (prod.subcategory as TablewareCategory | undefined) ?? 'outros';

    tableware.push({
      id: prevItem?.id ?? `${input.eventId}_sheet_louca_${prod.id}`,
      productId: prod.id,
      name: prod.name,
      category,
      unitId: prod.defaultUnitId,
      unitLabel: getUnitLabel(catalog.settings, prod.defaultUnitId),
      selectedVariant: prevItem?.selectedVariant ?? prod.variantOptions?.[0],
      quantityNeeded: calculationEngine.resolveQuantity(
        'tableware',
        prod.id,
        prod.defaultUnitId,
        calcContext
      ),
      quantitySeparated: prevItem?.quantitySeparated ?? null,
      checked: prevItem?.checked ?? false,
      notes: prevItem?.notes ?? prod.notes,
      isStandardItem: prod.notes === 'padrão',
    });
  }

  // --------------------------------------------------------------------------
  // 5.6 FICHA DE MONTAGEM DE GARÇONS
  // --------------------------------------------------------------------------
  const isEvangelical = input.variables.publicProfileId === 'perfil_evangelico';
  const hasFlavoredWater = selectedDishes.some((d) => d.id === 'dish_agua_saborizada');
  const hasIcedTea = selectedDishes.some((d) => d.id === 'dish_cha_gelado');
  const hasFingerFood = selectedDishes.some((d) => d.courseCategory === 'finger_food');
  const hasCoffeeTable = selectedDishes.some(
    (d) => d.id === 'dish_mesa_cafe_petit_four' || d.courseCategory === 'mesa_cafe'
  );
  const lateNightDish = selectedDishes.find((d) => d.courseCategory === 'lanche_madrugada');
  const dessertDish = selectedDishes.find((d) => d.courseCategory === 'sobremesa');
  const totalGuests = input.adultsCount + input.childrenCount + input.specialGuestsCount;

  const defaultDrinks: WaiterDrinkItem[] = [
    { id: `${input.eventId}_wdrink_cerveja`, productId: 'prod_beb_cerveja', name: 'CERVEJA', included: !isEvangelical, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_cerveja', 'unid', calcContext), hasOperator: false },
    { id: `${input.eventId}_wdrink_chopp`, productId: 'prod_beb_chopp', name: 'CHOPP', included: false, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_chopp', 'l', calcContext) },
    { id: `${input.eventId}_wdrink_coca_normal`, productId: 'prod_beb_coca_normal', name: 'COCA NORMAL', included: true, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_coca_normal', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_coca_zero`, productId: 'prod_beb_coca_zero', name: 'COCA ZERO', included: true, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_coca_zero', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_guarana`, productId: 'prod_beb_guarana', name: 'GUARANÁ NORMAL', included: true, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_guarana', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_agua_com_gas`, productId: 'prod_beb_agua_com_gas', name: 'ÁGUA COM GÁS', included: true, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_agua_com_gas', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_agua_sem_gas`, productId: 'prod_beb_agua_sem_gas', name: 'ÁGUA SEM GÁS', included: true, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_agua_sem_gas', 'galao', calcContext) },
    { id: `${input.eventId}_wdrink_vodka`, productId: 'prod_beb_vodka', name: 'VODKA', included: !isEvangelical, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_vodka', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_whisky`, productId: 'prod_beb_whisky', name: 'WHISKY', included: !isEvangelical, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_whisky', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_energetico`, productId: 'prod_beb_energetico', name: 'ENERGÉTICO', included: !isEvangelical, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_energetico', 'unid', calcContext) },
    { id: `${input.eventId}_wdrink_suco`, productId: 'prod_beb_suco_laranja', name: 'SUCO (Laranja / Uva)', included: true, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_suco_laranja', 'galao', calcContext) },
    { id: `${input.eventId}_wdrink_espumante`, productId: 'prod_beb_espumante', name: 'ESPUMANTE', included: !isEvangelical, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_espumante', 'unid', calcContext), sparklingMode: 'so_brinde' },
    { id: `${input.eventId}_wdrink_vinho`, productId: 'prod_beb_vinho', name: 'VINHO', included: !isEvangelical, isManualOverride: false, quantity: calculationEngine.resolveQuantity('drink', 'prod_beb_vinho', 'unid', calcContext) },
  ];

  const prevWaiter = prev?.waiterSetup;
  const resolvedGlassType = (() => {
    const defaultGlassType = input.contractSnapshot.crystalGlassIncluded
      ? 'cristal'
      : 'vidro_lirio';
    if (!prevWaiter) return defaultGlassType;
    if (!input.packageChanged) return prevWaiter.tableSetup.glassType;
    const prevGlass = prevWaiter.tableSetup.glassType;
    if (input.contractSnapshot.crystalGlassIncluded) {
      return prevGlass === 'vidro_lirio' || prevGlass === 'nao_definido'
        ? 'cristal'
        : prevGlass;
    }
    return prevGlass === 'cristal' || prevGlass === 'nao_definido'
      ? 'vidro_lirio'
      : prevGlass;
  })();

  const waiterSetup: WaiterSetupSheet = prevWaiter
    ? (() => {
        const prevTableSources = prevWaiter.tableSetup.fieldSources;
        const resolvedTotalSeats = resolveWaiterTrackedField(
          prevWaiter.tableSetup.totalTableSeats,
          prevTableSources?.totalTableSeats,
          totalGuests
        );
        const resolvedGuestSeats = resolveWaiterTrackedField(
          prevWaiter.tableSetup.guestSeats,
          prevTableSources?.guestSeats,
          totalGuests
        );
        const resolvedHasWineGlass = resolveWaiterTrackedField(
          prevWaiter.tableSetup.hasWineGlass,
          prevTableSources?.hasWineGlass,
          !isEvangelical
        );
        const resolvedHasSparklingGlass = resolveWaiterTrackedField(
          prevWaiter.tableSetup.hasSparklingGlass,
          prevTableSources?.hasSparklingGlass,
          !isEvangelical
        );
        const nextTableFieldSources = buildWaiterFieldSources<WaiterTableTrackedField>([
          ['totalTableSeats', resolvedTotalSeats.origin],
          ['guestSeats', resolvedGuestSeats.origin],
          ['hasWineGlass', resolvedHasWineGlass.origin],
          ['hasSparklingGlass', resolvedHasSparklingGlass.origin],
        ]);

        const prevRecSources = prevWaiter.receptionSetup.fieldSources;
        const resolvedFlavoredWaterIncluded = resolveWaiterTrackedField(
          prevWaiter.receptionSetup.flavoredWaterIncluded,
          prevRecSources?.flavoredWaterIncluded,
          hasFlavoredWater
        );
        const resolvedBeverageDispenser = resolveWaiterTrackedField(
          prevWaiter.receptionSetup.hasBeverageDispenser,
          prevRecSources?.hasBeverageDispenser,
          hasFlavoredWater
        );
        const resolvedRecUniversalGlass = resolveWaiterTrackedField(
          prevWaiter.receptionSetup.hasUniversalGlass,
          prevRecSources?.hasUniversalGlass,
          hasFlavoredWater
        );
        const resolvedRecBicoDeJaca = resolveWaiterTrackedField(
          prevWaiter.receptionSetup.hasBicoDeJacaGlass,
          prevRecSources?.hasBicoDeJacaGlass,
          hasFlavoredWater
        );
        const nextReceptionFieldSources = buildWaiterFieldSources<WaiterReceptionTrackedField>([
          ['flavoredWaterIncluded', resolvedFlavoredWaterIncluded.origin],
          ['hasBeverageDispenser', resolvedBeverageDispenser.origin],
          ['hasUniversalGlass', resolvedRecUniversalGlass.origin],
          ['hasBicoDeJacaGlass', resolvedRecBicoDeJaca.origin],
        ]);

        const prevCoffeeSources = prevWaiter.coffeeTableSetup.fieldSources;
        const resolvedCoffeeIncluded = resolveWaiterTrackedField(
          prevWaiter.coffeeTableSetup.included,
          prevCoffeeSources?.included,
          hasCoffeeTable
        );
        const resolvedHasSamovar = resolveWaiterTrackedField(
          prevWaiter.coffeeTableSetup.hasSamovar,
          prevCoffeeSources?.hasSamovar,
          hasCoffeeTable
        );
        const resolvedHasCups = resolveWaiterTrackedField(
          prevWaiter.coffeeTableSetup.hasCups,
          prevCoffeeSources?.hasCups,
          hasCoffeeTable
        );
        const resolvedHasSweetener = resolveWaiterTrackedField(
          prevWaiter.coffeeTableSetup.hasSweetenerAndSugar,
          prevCoffeeSources?.hasSweetenerAndSugar,
          hasCoffeeTable
        );
        const resolvedHasPetitFour = resolveWaiterTrackedField(
          prevWaiter.coffeeTableSetup.hasPetitFour,
          prevCoffeeSources?.hasPetitFour,
          hasCoffeeTable
        );
        const nextCoffeeFieldSources = buildWaiterFieldSources<WaiterCoffeeTrackedField>([
          ['included', resolvedCoffeeIncluded.origin],
          ['hasSamovar', resolvedHasSamovar.origin],
          ['hasCups', resolvedHasCups.origin],
          ['hasSweetenerAndSugar', resolvedHasSweetener.origin],
          ['hasPetitFour', resolvedHasPetitFour.origin],
        ]);

        const resolvedSetupBar = resolveWaiterTrackedField(
          prevWaiter.danceFloorBar.setupBar,
          prevWaiter.danceFloorBar.fieldSources?.setupBar,
          !isEvangelical
        );
        const nextDanceFloorFieldSources = buildWaiterFieldSources<WaiterDanceFloorTrackedField>([
          ['setupBar', resolvedSetupBar.origin],
        ]);

        const nextDrinksServed = prevWaiter.drinksServed.map((drink) => {
          if (
            drink.isManualOverride === false &&
            drink.productId &&
            ALCOHOLIC_WAITER_DRINK_PRODUCT_IDS.has(drink.productId)
          ) {
            return {
              ...drink,
              included: !isEvangelical,
            };
          }
          return drink;
        });

        const prevChecklistConfig = prevWaiter.maitreInstructions.checklistConfig;
        const resolvedFingerFoodEnabled = resolveWaiterTrackedField(
          prevChecklistConfig?.fingerFoodEnabled ?? hasFingerFood,
          prevChecklistConfig?.fieldSources?.fingerFoodEnabled,
          hasFingerFood
        );

        return {
          ...prevWaiter,
          maitreInstructions: {
            ...prevWaiter.maitreInstructions,
            checklistConfig: {
              ...prevChecklistConfig,
              fingerFoodEnabled: resolvedFingerFoodEnabled.value,
              cakeEnabled: prevChecklistConfig?.cakeEnabled ?? true,
              cakeTriggerMode: prevChecklistConfig?.cakeTriggerMode ?? 'event',
              ...(resolvedFingerFoodEnabled.origin
                ? {
                    fieldSources: {
                      ...prevChecklistConfig?.fieldSources,
                      fingerFoodEnabled: resolvedFingerFoodEnabled.origin,
                    },
                  }
                : {}),
            },
          },
          tableSetup: {
            ...prevWaiter.tableSetup,
            glassType: resolvedGlassType,
            totalTableSeats: resolvedTotalSeats.value,
            guestSeats: resolvedGuestSeats.value,
            hasWineGlass: resolvedHasWineGlass.value,
            hasSparklingGlass: resolvedHasSparklingGlass.value,
            ...(nextTableFieldSources ? { fieldSources: nextTableFieldSources } : {}),
          },
          receptionSetup: {
            ...prevWaiter.receptionSetup,
            flavoredWaterIncluded: resolvedFlavoredWaterIncluded.value,
            hasBeverageDispenser: resolvedBeverageDispenser.value,
            hasUniversalGlass: resolvedRecUniversalGlass.value,
            hasBicoDeJacaGlass: resolvedRecBicoDeJaca.value,
            icedTeaIncluded: hasIcedTea,
            ...(nextReceptionFieldSources ? { fieldSources: nextReceptionFieldSources } : {}),
          },
          coffeeTableSetup: {
            ...prevWaiter.coffeeTableSetup,
            included: resolvedCoffeeIncluded.value,
            hasSamovar: resolvedHasSamovar.value,
            hasCups: resolvedHasCups.value,
            hasSweetenerAndSugar: resolvedHasSweetener.value,
            hasPetitFour: resolvedHasPetitFour.value,
            ...(nextCoffeeFieldSources ? { fieldSources: nextCoffeeFieldSources } : {}),
          },
          lateNightSnackSetup: {
            ...prevWaiter.lateNightSnackSetup,
            included: Boolean(lateNightDish),
            selectedOptionName: lateNightDish?.name,
          },
          cakeAndDessertsSetup: {
            ...prevWaiter.cakeAndDessertsSetup,
            platedDessertFromKitchen:
              dessertDish?.name ??
              (input.packageChanged
                ? undefined
                : prevWaiter.cakeAndDessertsSetup.platedDessertFromKitchen),
          },
          drinksServed: nextDrinksServed,
          danceFloorBar: {
            ...prevWaiter.danceFloorBar,
            setupBar: resolvedSetupBar.value,
            ...(nextDanceFloorFieldSources ? { fieldSources: nextDanceFloorFieldSources } : {}),
          },
        };
      })()
    : {
        waitersAssigned: '',
        stewardsAssigned: '',
        tableSetup: {
          platesOnTable: '1_G_P',
          cutlerySet: '1_G_P',
          glassesOnTableCount: 3,
          glassType: input.contractSnapshot.crystalGlassIncluded ? 'cristal' : 'vidro_lirio',
          hasUniversalGlass: true,
          hasSparklingGlass: !isEvangelical,
          hasWaterGlass: true,
          hasWineGlass: !isEvangelical,
          sousplastSource: 'elcio',
          napkinSource: 'elcio',
          napkinOrnament: 'ver_no_local',
          menuDisplay: 'por_mesa',
          hasBemCasado: false,
          totalTableSeats: totalGuests,
          brideGroomSeats: null,
          guestSeats: totalGuests,
          fieldSources: {
            totalTableSeats: 'auto',
            guestSeats: 'auto',
            hasWineGlass: 'auto',
            hasSparklingGlass: 'auto',
          },
        },
        receptionSetup: {
          flavoredWaterIncluded: hasFlavoredWater,
          flavoredWaterQuantity: calculationEngine.resolveQuantity(
            'product',
            'prod_frutas_agua_saborizada',
            'kit',
            calcContext
          ),
          hasBeverageDispenser: hasFlavoredWater,
          hasUniversalGlass: hasFlavoredWater,
          hasBicoDeJacaGlass: hasFlavoredWater,
          icedTeaIncluded: hasIcedTea,
          fieldSources: {
            flavoredWaterIncluded: 'auto',
            hasBeverageDispenser: 'auto',
            hasUniversalGlass: 'auto',
            hasBicoDeJacaGlass: 'auto',
          },
        },
        coffeeTableSetup: {
          included: hasCoffeeTable,
          hasSamovar: hasCoffeeTable,
          hasCups: hasCoffeeTable,
          hasSweetenerAndSugar: hasCoffeeTable,
          hasPetitFour: hasCoffeeTable,
          setupBeforeEvent: null,
          serveAfterMeal: true,
          fieldSources: {
            included: 'auto',
            hasSamovar: 'auto',
            hasCups: 'auto',
            hasSweetenerAndSugar: 'auto',
            hasPetitFour: 'auto',
          },
        },
        cakeAndDessertsSetup: {
          cakePlateType: 'louca',
          cakeForkType: 'inox',
          platedDessertFromKitchen: dessertDish?.name,
        },
        brideGroomTableSetup: {
          serveTable: false,
          theyOpenBuffet: true,
          peopleCount: null,
        },
        lateNightSnackSetup: {
          included: Boolean(lateNightDish),
          selectedOptionName: lateNightDish?.name,
        },
        maitreInstructions: {
          maitreName: '',
          waitersTeam: [''],
          standardChecklistNotes: [
            'Se apresentar para cerimonial como responsável pela frente de salão e tudo que precisar se direcionar a você e você delega para o restante da equipe.',
            'Avisar a cozinha dos horários com precisão de entradas e jantar.',
          ],
          staffKit: {
            plates: 'Separar com antecedência para staff',
            cutlery: 'Garfo e faca',
            disposableCups: 'Copos descartáveis',
            paperNapkins: 'Guardanapo de papel',
            serveNonAlcoholicToStaff: true,
          },
          checklistConfig: {
            fingerFoodEnabled: hasFingerFood,
            cakeEnabled: true,
            cakeTriggerMode: 'event',
            cakeTriggerEvent: 'Depois dos Parabéns',
            fieldSources: {
              fingerFoodEnabled: 'auto',
            },
          },
          checklistExecutions: {},
        },
        drinksServed: defaultDrinks,
        danceFloorBar: {
          setupBar: !isEvangelical,
          verifyOnSite: true,
          hasBartender: null,
          ruleReminder:
            'Garçons sempre que tiver bebida alcoólica montar o bar na pista (exceto se noivos não quiserem ou local não permitir). Continuar rodando com bebidas nas mesas.',
          fieldSources: {
            setupBar: 'auto',
          },
        },
      };

  // --------------------------------------------------------------------------
  // 5.7 FICHA DE CONFERÊNCIA FINAL
  // --------------------------------------------------------------------------
  const finalConference: FinalConferenceSheet = prev?.finalConference ?? {
    breakages: [
      { id: 'brk_taca_vidro', itemType: 'TAÇA MISTA VIDRO', quantity: null, replacementUnitPrice: 15 },
      { id: 'brk_taca_cristal', itemType: 'TAÇA MISTA CRISTAL', quantity: null, replacementUnitPrice: 40 },
      { id: 'brk_finger_food', itemType: 'MATERIAL DE FINGER FOOD', quantity: null, replacementUnitPrice: null },
      { id: 'brk_jarra', itemType: 'JARRA', quantity: null, replacementUnitPrice: null },
      { id: 'brk_prato_grande', itemType: 'PRATO GRANDE', quantity: null, replacementUnitPrice: null },
      { id: 'brk_prato_sobremesa', itemType: 'PRATO DE SOBREMESA', quantity: null, replacementUnitPrice: null },
    ],
    extraHoursWaiters: {
      hours: null,
      waitersCount: null,
      hourlyRate: 50,
      subtotal: null,
    },
    extraHoursDrinks: {
      hours: null,
      hourlyRate: 180,
      subtotal: null,
    },
    leftoverDrinks: [
      { id: 'left_cerveja', drinkType: 'Cerveja', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'left_vinho', drinkType: 'Vinho', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'left_espumante', drinkType: 'Espumante', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'left_whisky', drinkType: 'Whisky', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'left_chopp', drinkType: 'Chopp', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'left_energeticos', drinkType: 'Energéticos', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'left_vodka', drinkType: 'Vodka', quantityText: '', leftWhereOrWithWhom: '' },
    ],
    extraMaterialsReturn: [
      { id: 'ret_guardanapo_pers', materialType: 'Guardanapo personalizado', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'ret_sousplast_pers', materialType: 'Sousplast personalizado', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'ret_enfeite_guardanapo', materialType: 'Enfeite de guardanapo', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'ret_suporte_bolo', materialType: 'Suporte de bolo', quantityText: '', leftWhereOrWithWhom: '' },
      { id: 'ret_toalhas_buffet', materialType: 'Toalhas buffet', quantityText: '', leftWhereOrWithWhom: '' },
    ],
    photoInstruction: 'Após a conferência e assinatura enviar uma foto deste fechamento para o número 41 999093385',
    photoSentConfirmed: false,
  };

  // Suprimir aviso de variável não usada caso productMap seja usado para extensões futuras
  void productMap;

  return {
    generatedAt: nowIso,
    production,
    meats,
    meatDepartureForecast: prev?.meatDepartureForecast ?? '',
    dryGoods,
    coldChamber,
    hortifruti,
    tableware,
    waiterSetup,
    finalConference,
  };
}
