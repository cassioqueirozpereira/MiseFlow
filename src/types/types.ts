// ============================================================================
// MISEFLOW — MODELO DE DADOS & CONTRATOS DE ARQUITETURA (FASE 1)
// ============================================================================
// Nota arquitetural:
// - Nesta fase (MVP Fases 1-5), nenhuma quantidade dependente de cálculo
//   é inventada ou estimada. Campos não calculados usam `status: 'pending'`.
// - A camada `CalculationEngine` define as interfaces de entrada/saída para a Fase 6.
// ============================================================================

export type UnitGroup = 'weight' | 'volume' | 'count' | 'container' | 'portion';

export interface UnitOfMeasure {
  id: string;
  code: string;
  label: string;
  pluralLabel: string;
  group: UnitGroup;
  /** Reservado para Fase 6 (conversão de unidades) */
  baseUnitCode?: string;
  conversionFactorToBase?: number;
  active: boolean;
}

export type QuantityStatus = 'pending' | 'fixed' | 'calculated';

export interface QuantityValue {
  status: QuantityStatus;
  amount: number | null;
  unitId: string;
  /** Ex.: "Pendente de cálculo" ou justificativa de item fixo */
  reason?: string;
  /** Preenchido apenas na Fase 6 pelo CalculationEngine */
  formulaId?: string;
  calculatedAt?: string;
}

// ----------------------------------------------------------------------------
// VARIÁVEIS OPERACIONAIS CONFIGURÁVEIS (Módulo 02 e Módulo 07)
// ----------------------------------------------------------------------------

export interface PublicProfileConfig {
  id: string;
  name: string;
  description: string;
  active: boolean;
  /** Metadado reservado para Fase 6 (não aplicado nesta etapa) */
  futureImpactKey?: string;
}

export interface ClimateConditionConfig {
  id: string;
  name: string;
  description: string;
  active: boolean;
  futureImpactKey?: string;
}

export interface EventPeriodConfig {
  id: string;
  name: string;
  description: string;
  active: boolean;
}

export interface EventTypeConfig {
  id: string;
  name: string;
  active: boolean;
}

export interface SafetyMarginConfig {
  id: string;
  name: string;
  percentage: number;
  isDefault: boolean;
  description?: string;
  active: boolean;
}

export interface StandardNoteTemplate {
  id: string;
  module:
    | 'geral'
    | 'producao'
    | 'carnes'
    | 'seco'
    | 'camara_fria'
    | 'loucas'
    | 'montagem'
    | 'conferencia_final';
  title: string;
  content: string;
  active: boolean;
}

export interface CustomEventVariable {
  key: string;
  label: string;
  value: string;
}

// ----------------------------------------------------------------------------
// BASE DE PRODUTOS E PREPARAÇÕES (Módulo 04)
// ----------------------------------------------------------------------------

export type ProductCategory =
  | 'insumos_secos'
  | 'insumos_refrigerados'
  | 'carnes'
  | 'bebidas'
  | 'hortifruti'
  | 'limpeza'
  | 'utensilios'
  | 'loucas'
  | 'acessorios'
  | 'outros';

export type SheetOriginTag =
  | 'producao'
  | 'carnes'
  | 'seco'
  | 'acessorios'
  | 'esporadicos'
  | 'camara_fria'
  | 'hortifruti_strapasson'
  | 'loucas'
  | 'bebidas'
  | 'montagem'
  | 'conferencia_final';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  subcategory?: string;
  defaultUnitId: string;
  portionSpec?: string;
  /** Opções de marcação inline originais das fichas (ex: "( ) grande ( ) pequeno") */
  variantOptions?: string[];
  sheetTags: SheetOriginTag[];
  notes?: string;
  active: boolean;
  version?: number;
}

export type PreparationCategory =
  | 'cortes'
  | 'molhos'
  | 'pates'
  | 'terrines'
  | 'saladas'
  | 'acompanhamentos'
  | 'massas'
  | 'finger_food'
  | 'sobremesas'
  | 'antepastos'
  | 'outros';

export interface PreparationIngredient {
  productId: string;
  unitId: string;
  quantity: QuantityValue;
  notes?: string;
}

export interface PreparationYield {
  yieldAmount: number | null;
  yieldUnitId: string;
  notes?: string;
}

export interface Preparation {
  id: string;
  name: string;
  category: PreparationCategory;
  defaultUnitId: string;
  /** Ex.: "FUNDA" para MONTAR LASANHA / BATATA GRATINADA */
  requiresPanType?: string;
  /** Ex.: "p/" quando a ficha original pede o destino da preparação */
  contextPlaceholder?: string;
  ingredients: PreparationIngredient[];
  linkedMeatIds?: string[];
  linkedProductIds?: string[];
  yieldSpec?: PreparationYield;
  notes?: string;
  active: boolean;
  version?: number;
}

export interface MeatCutCatalogItem {
  id: string;
  name: string;
  productId: string;
  defaultUnitId: string;
  unitLabel: string;
  defaultTemperar: boolean;
  defaultLevarGrelhado: boolean;
  defaultLevarReserva: boolean;
  notes?: string;
  active: boolean;
  version?: number;
}
// ----------------------------------------------------------------------------
// CARDÁPIOS E PACOTES (Módulo 03)
// ----------------------------------------------------------------------------

export type DishCourseCategory =
  | 'recepcao'
  | 'entradas_volantes'
  | 'mesa_antepastos'
  | 'finger_food'
  | 'saladas'
  | 'bovina'
  | 'aves'
  | 'suino'
  | 'aves_ou_suino'
  | 'peixe'
  | 'massas'
  | 'acompanhamentos'
  | 'sobremesa'
  | 'lanche_madrugada'
  | 'mesa_cafe'
  | 'bebidas_nao_alcoolicas'
  | 'enxoval_opcional';

export interface Dish {
  id: string;
  name: string;
  description?: string;
  courseCategory: DishCourseCategory;
  preparationIds: string[];
  directProductIds: string[];
  meatIds: string[];
  requiresFreezer?: boolean;
  tags?: string[];
  active: boolean;
  version?: number;
}

export interface PackageCategoryRule {
  id: string;
  courseCategory: DishCourseCategory;
  label: string;
  /** Limite comercial de escolhas (0 quando é pacote fechado/incluso) */
  selectionLimit: number;
  isIncluded: boolean;
  isOptionalExtra: boolean;
  extraCostNote?: string;
  /** Itens selecionáveis para esta categoria neste pacote */
  allowedDishIds: string[];
  /** Itens fixos inclusos automaticamente (ex: Mesa de Antepastos 34 itens) */
  fixedDishIds?: string[];
  notes?: string;
}

export interface PackageStaffRule {
  waiterPerGuests: number; // ex.: 1 a cada 20
  maitrePerGuests?: number; // ex.: 1 a cada 100 (Diamante)
  stewardPerGuests: number; // copeira: 1 a cada 100
  contractHours: number; // 8h
}

export interface MenuPackage {
  id: string;
  slug: 'bronze' | 'prata' | 'ouro' | 'diamante' | string;
  name: string;
  year: number;
  subtitle: string;
  summary: string;
  buffetDishCountLabel: string;
  staffRules: PackageStaffRule;
  crystalGlassIncluded: boolean;
  categoryRules: PackageCategoryRule[];
  generalConditions: string[];
  paymentConditions: string[];
  active: boolean;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------------------------------
// CLIENTES, EVENTOS E SNAPSHOT CONTRATUAL (Módulo 02 e Integridade)
// ----------------------------------------------------------------------------

export interface Client {
  id: string;
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export type EventStatus =
  | 'rascunho'
  | 'confirmado'
  | 'em_preparacao'
  | 'finalizado'
  | 'cancelado';

export interface EventVariables {
  publicProfileId: string;
  climateId: string;
  periodId: string;
  safetyMarginId?: string;
  customSafetyMarginPercent?: number;
  customVariables: CustomEventVariable[];
}

export interface EventMenuSelectionItem {
  id: string;
  courseCategory: DishCourseCategory;
  /** ID do prato original do pacote quando houver troca */
  originalDishId?: string;
  /** ID do prato efetivamente escolhido para o evento */
  selectedDishId: string;
  /** Pacote de origem do prato escolhido (ex: 'diamante' em um evento 'bronze') */
  sourcePackageId: string;
  isCrossPackageSwap: boolean;
  isExtraItem: boolean;
  notes?: string;
}

export interface EventContractSnapshot {
  packageId: string;
  packageSlug: string;
  packageName: string;
  snapshotAt: string;
  staffRules: PackageStaffRule;
  crystalGlassIncluded: boolean;
  categoryRules: PackageCategoryRule[];
  selections: EventMenuSelectionItem[];
  removedDishIds: string[];
}

export interface EventAuditEntry {
  id: string;
  timestamp: string;
  action:
    | 'evento_criado'
    | 'evento_atualizado'
    | 'cardapio_atualizado'
    | 'troca_entre_pacotes'
    | 'fichas_regeneradas'
    | 'status_alterado'
    | 'conferencia_atualizada';
  summary: string;
  details?: string;
}

// ----------------------------------------------------------------------------
// FICHAS OPERACIONAIS (Módulo 05 — 5.1 a 5.7 + Strapasson)
// ----------------------------------------------------------------------------

export type SheetItemStatus = 'pendente' | 'em_andamento' | 'concluido';

export interface ProductionSheetItem {
  id: string;
  preparationId: string;
  name: string;
  category: PreparationCategory;
  contextNote?: string;
  requiresPanType?: string;
  sourceDishIds: string[];
  quantity: QuantityValue;
  unitLabel: string;
  responsible?: string;
  status: SheetItemStatus;
  notes?: string;
}

export interface MeatSheetItem {
  id: string;
  meatCutId: string;
  productId: string;
  name: string;
  unitId: string;
  unitLabel: string;
  contextNote?: string;
  sourceDishIds: string[];
  quantity: QuantityValue;
  temperar: boolean;
  levarGrelhado: boolean;
  levarReserva: boolean;
  notes?: string;
}

export type DrySection = 'insumos_secos' | 'acessorios' | 'esporadicos';

export interface DryChecklistItem {
  id: string;
  productId: string;
  name: string;
  section: DrySection;
  unitId: string;
  unitLabel: string;
  portionSpec?: string;
  selectedVariant?: string;
  sourceDishIds: string[];
  quantity: QuantityValue;
  separated: boolean;
  checked: boolean;
  notes?: string;
}

export type ColdChamberSection = 'insumos_umidos' | 'bebidas' | 'gelo';

export interface ColdChamberChecklistItem {
  id: string;
  productId: string;
  name: string;
  section: ColdChamberSection;
  unitId: string;
  unitLabel: string;
  portionSpec?: string;
  selectedVariant?: string;
  sourceDishIds: string[];
  quantity: QuantityValue;
  separated: boolean;
  checked: boolean;
  notes?: string;
}

export interface HortifrutiChecklistItem {
  id: string;
  productId: string;
  name: string;
  supplier: 'STRAPASSON' | string;
  unitId: string;
  unitLabel: string;
  sourceDishIds: string[];
  quantity: QuantityValue;
  separated: boolean;
  checked: boolean;
  notes?: string;
}

export type TablewareCategory =
  | 'mesa_posta'
  | 'cafe'
  | 'doces_bolo'
  | 'buffet'
  | 'limpeza'
  | 'material_salao'
  | 'finger_food'
  | 'outros';

export interface TablewareSheetItem {
  id: string;
  productId: string;
  name: string;
  category: TablewareCategory;
  unitId: string;
  unitLabel: string;
  selectedVariant?: string;
  quantityNeeded: QuantityValue;
  quantitySeparated: number | null;
  checked: boolean;
  notes?: string;
  isStandardItem?: boolean;
}

export type WaiterFieldOrigin = 'auto' | 'manual';

export type WaiterTableTrackedField =
  | 'totalTableSeats'
  | 'guestSeats'
  | 'hasWineGlass'
  | 'hasSparklingGlass';

export type WaiterReceptionTrackedField =
  | 'flavoredWaterIncluded'
  | 'hasBeverageDispenser'
  | 'hasUniversalGlass'
  | 'hasBicoDeJacaGlass';

export type WaiterCoffeeTrackedField =
  | 'included'
  | 'hasSamovar'
  | 'hasCups'
  | 'hasSweetenerAndSugar'
  | 'hasPetitFour';

export type WaiterDanceFloorTrackedField = 'setupBar';

export interface WaiterDrinkItem {
  id: string;
  productId?: string;
  name: string;
  included: boolean;
  isManualOverride?: boolean;
  quantity: QuantityValue;
  hasOperator?: boolean;
  sparklingMode?: 'so_brinde' | 'brinde_e_festa';
  sparklingToastGuests?: number | null;
  notes?: string;
}

export interface WaiterChecklistTaskConfig {
  tableSetupDeadline?: string;
  flavoredWaterDeadline?: string;
  drinksServiceStartTime?: string;
  fingerFoodEnabled: boolean;
  fingerFoodStartTime?: string;
  fingerFoodQuantity?: string;
  cakeEnabled: boolean;
  cakeTriggerMode: 'time' | 'event';
  cakeStartTime?: string;
  cakeTriggerEvent?: string;
  fieldSources?: {
    fingerFoodEnabled?: WaiterFieldOrigin;
  };
}

export interface WaiterChecklistExecution {
  checked: boolean;
  checkedAt?: string;
  checkedBy?: string;
  delayReason?: string;
}

export interface WaiterChecklistAttachmentMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy?: string;
  createdAt: string;
}

export interface WaiterSetupSheet {
  waitersAssigned: string;
  stewardsAssigned: string;
  deliveryLabel?: string;
  /** Montagem do salão */
  tableSetup: {
    platesOnTable: '1_G_P' | '2_G_P' | 'nao_definido';
    cutlerySet: '1_G_P' | '2_G_P' | 'nao_definido';
    glassesOnTableCount: number | null;
    glassType: 'vidro_lirio' | 'vidro_lisa' | 'cristal' | 'alugada' | 'nao_definido';
    glassRentedNotes?: string;
    hasUniversalGlass: boolean;
    hasSparklingGlass: boolean;
    hasWaterGlass: boolean;
    hasWineGlass: boolean;
    sousplastSource: 'elcio' | 'decoracao' | 'nao_usa';
    napkinSource: 'elcio' | 'decoracao' | 'nao_usa';
    napkinFold?: string;
    napkinOrnament: 'pata_de_vaca' | 'envelope' | 'ver_no_local' | 'nao_definido';
    menuDisplay: 'envelope' | 'por_mesa' | 'nao_definido';
    hasBemCasado: boolean;
    totalTableSeats: number | null;
    brideGroomSeats: number | null;
    guestSeats: number | null;
    fieldSources?: Partial<Record<WaiterTableTrackedField, WaiterFieldOrigin>>;
  };
  /** Recepção dos convidados */
  receptionSetup: {
    flavoredWaterIncluded: boolean;
    flavoredWaterTime?: string;
    flavoredWaterQuantity: QuantityValue;
    hasBeverageDispenser: boolean; // Suqueira
    hasUniversalGlass: boolean;
    hasBicoDeJacaGlass: boolean;
    icedTeaIncluded: boolean;
    specialNotes?: string;
    fieldSources?: Partial<Record<WaiterReceptionTrackedField, WaiterFieldOrigin>>;
  };
  /** Mesa de café */
  coffeeTableSetup: {
    included: boolean;
    hasSamovar: boolean;
    hasCups: boolean;
    hasSweetenerAndSugar: boolean;
    hasPetitFour: boolean;
    setupBeforeEvent: boolean | null;
    serveAfterMeal: boolean;
    fieldSources?: Partial<Record<WaiterCoffeeTrackedField, WaiterFieldOrigin>>;
  };
  /** Bolo e sobremesas */
  cakeAndDessertsSetup: {
    cakePlateType: 'louca' | 'plastico' | 'nao_definido';
    cakeForkType: 'inox' | 'plastico' | 'nao_definido';
    platedDessertFromKitchen?: string;
  };
  /** Mesa dos noivos */
  brideGroomTableSetup: {
    serveTable: boolean;
    theyOpenBuffet: boolean;
    peopleCount: number | null;
  };
  /** Lanche da madrugada */
  lateNightSnackSetup: {
    included: boolean;
    selectedOptionName?: string;
    otherOption?: string;
  };
  /** Atenção Maître e Staff */
  maitreInstructions: {
    maitreName?: string;
    waitersTeam?: string[];
    cerimonialName?: string;
    standardChecklistNotes: string[];
    staffKit: {
      plates: string;
      cutlery: string;
      disposableCups: string;
      paperNapkins: string;
      serveNonAlcoholicToStaff: boolean;
    };
    checklistConfig?: WaiterChecklistTaskConfig;
    checklistExecutions?: Record<string, WaiterChecklistExecution>;
  };
  /** Anexos complementares do checklist (PDF ou imagens) */
  attachments?: WaiterChecklistAttachmentMeta[];
  /** Bebidas servidas */
  drinksServed: WaiterDrinkItem[];
  /** Bar na pista & Recepção cerimônia */
  danceFloorBar: {
    setupBar: boolean;
    verifyOnSite: boolean;
    hasBartender: boolean | null;
    ruleReminder: string;
    receptionBeforeCeremony?: string;
    receptionAfterCeremony?: string;
    attentionNotes?: string;
    fieldSources?: Partial<Record<WaiterDanceFloorTrackedField, WaiterFieldOrigin>>;
  };
}

export interface FinalConferenceBreakageItem {
  id: string;
  itemType: string;
  quantity: number | null;
  replacementUnitPrice: number | null;
  checkerSignature?: string;
}

export interface FinalConferenceDrinkLeftover {
  id: string;
  drinkType: string;
  quantityText: string;
  leftWhereOrWithWhom: string;
  checkerSignature?: string;
}

export interface FinalConferenceReturnItem {
  id: string;
  materialType: string;
  quantityText: string;
  leftWhereOrWithWhom: string;
  checkerSignature?: string;
}

export interface DigitalSignatureCapture {
  signerName?: string;
  dataUrl: string;
  signedAt: string;
}

export interface FinalConferenceSheet {
  eventStartedAt?: string;
  contractEndsAt?: string;
  conferenceTime?: string;
  elcioTeamResponsible?: string;
  cerimonialCheckerName?: string;
  maitreSignature?: DigitalSignatureCapture;
  cerimonialSignature?: DigitalSignatureCapture;
  breakages: FinalConferenceBreakageItem[];
  extraHoursWaiters: {
    hours: number | null;
    waitersCount: number | null;
    hourlyRate: number | null;
    subtotal: number | null;
    checkerSignature?: string;
  };
  extraHoursDrinks: {
    hours: number | null;
    hourlyRate: number | null;
    subtotal: number | null;
    checkerSignature?: string;
  };
  leftoverDrinks: FinalConferenceDrinkLeftover[];
  extraMaterialsReturn: FinalConferenceReturnItem[];
  photoInstruction: string;
  photoSentConfirmed: boolean;
  notes?: string;
}

export interface EventOperationalSheets {
  generatedAt: string;
  production: ProductionSheetItem[];
  meats: MeatSheetItem[];
  meatDepartureForecast?: string;
  dryGoods: DryChecklistItem[];
  coldChamber: ColdChamberChecklistItem[];
  hortifruti: HortifrutiChecklistItem[];
  tableware: TablewareSheetItem[];
  waiterSetup: WaiterSetupSheet;
  finalConference: FinalConferenceSheet;
}

export interface MiseFlowEvent {
  id: string;
  code: string;
  name: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  /** Formato ISO curto YYYY-MM-DD */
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
  staffGuestsCount: number;
  status: EventStatus;
  contractPackageId: string;
  contractSnapshot: EventContractSnapshot;
  variables: EventVariables;
  operationalSheets: EventOperationalSheets;
  auditLog: EventAuditEntry[];
  version?: number;
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------------------------------
// CONSOLIDADO DO DIA (Módulo 06 / Seção 5)
// ----------------------------------------------------------------------------

export type ConsolidationCategory =
  | 'producao'
  | 'carnes'
  | 'insumos_secos'
  | 'camara_fria'
  | 'hortifruti'
  | 'bebidas'
  | 'loucas'
  | 'utensilios'
  | 'materiais_salao';

export interface ConsolidatedOriginRef {
  eventId: string;
  eventCode: string;
  eventName: string;
  totalGuests: number;
  quantity: QuantityValue;
  contextNotes: string[];
  sourceDishNames: string[];
}

export interface ConsolidatedItem {
  groupKey: string;
  canonicalId: string;
  name: string;
  category: ConsolidationCategory;
  unitId: string;
  unitLabel: string;
  totalQuantity: QuantityValue;
  hasPendingQuantities: boolean;
  origins: ConsolidatedOriginRef[];
}

export interface EventConsolidationBreakdown {
  eventId: string;
  eventCode: string;
  eventName: string;
  clientName: string;
  venueName: string;
  startTime: string;
  totalGuests: number;
  packageName: string;
  items: ConsolidatedItem[];
}

export interface DailyConsolidationReport {
  date: string;
  eventsCount: number;
  totalGuests: number;
  totalAdults: number;
  totalChildren: number;
  totalSpecialGuests: number;
  pendingQuantitiesCount: number;
  items: ConsolidatedItem[];
  byEvent: EventConsolidationBreakdown[];
}

// ----------------------------------------------------------------------------
// MOTOR DE CÁLCULO — INTERFACES PREPARADAS PARA A FASE 6 (NÃO IMPLEMENTAR AGORA)
// ----------------------------------------------------------------------------

export interface CalculationContext {
  eventId: string;
  adultsCount: number;
  childrenCount: number;
  specialGuestsCount: number;
  staffGuestsCount: number;
  publicProfileId: string;
  climateId: string;
  periodId: string;
  safetyMarginPercent: number;
  specialNotes?: string;
}

export interface CalculationRuleDefinition {
  id: string;
  targetType: 'product' | 'preparation' | 'meat' | 'drink' | 'tableware';
  targetId: string;
  formulaDescription: string;
  dependsOnVariables: Array<
    'adults' | 'children' | 'publicProfile' | 'climate' | 'period' | 'safetyMargin'
  >;
  implemented: false;
}

export interface CalculationItemOutput {
  targetType: CalculationRuleDefinition['targetType'];
  targetId: string;
  quantity: QuantityValue;
}

export interface CalculationEngineResult {
  engineVersion: string;
  status: 'pending_phase_6' | 'completed';
  eventId: string;
  calculatedAt?: string;
  outputs: CalculationItemOutput[];
  warnings: string[];
}

export interface ICalculationEngine {
  readonly isQuantificationEnabled: boolean;
  calculateForEvent(event: MiseFlowEvent): CalculationEngineResult;
  resolveQuantity(
    targetType: CalculationRuleDefinition['targetType'],
    targetId: string,
    unitId: string,
    context: CalculationContext,
    fixedOverride?: { amount: number; reason: string }
  ): QuantityValue;
}

// ----------------------------------------------------------------------------
// ESTADO GLOBAL, PERSISTÊNCIA & BACKUP JSON (Seção 9)
// ----------------------------------------------------------------------------

export interface AppSettingsCatalog {
  units: UnitOfMeasure[];
  publicProfiles: PublicProfileConfig[];
  climates: ClimateConditionConfig[];
  periods: EventPeriodConfig[];
  eventTypes: EventTypeConfig[];
  safetyMargins: SafetyMarginConfig[];
  standardNotes: StandardNoteTemplate[];
}

export interface MiseFlowDatabaseState {
  schemaVersion: number;
  lastUpdatedAt: string;
  settings: AppSettingsCatalog;
  products: Product[];
  preparations: Preparation[];
  meatCuts: MeatCutCatalogItem[];
  dishes: Dish[];
  packages: MenuPackage[];
  clients: Client[];
  events: MiseFlowEvent[];
}

export interface MiseFlowBackupEnvelope {
  appName: 'MiseFlow';
  schemaVersion: number;
  exportedAt: string;
  checksum: string;
  data: MiseFlowDatabaseState;
}
