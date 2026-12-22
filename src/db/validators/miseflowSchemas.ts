import { z } from 'zod';

// ----------------------------------------------------------------------------
// ENUMS E PRIMITIVOS
// ----------------------------------------------------------------------------

export const UnitGroupSchema = z.enum([
  'weight',
  'volume',
  'count',
  'container',
  'portion',
]);

export const QuantityStatusSchema = z.enum(['pending', 'fixed', 'calculated']);

export const QuantityValueSchema = z.object({
  status: QuantityStatusSchema,
  amount: z.number().finite().nullable(),
  unitId: z.string().min(1),
  reason: z.string().optional(),
  formulaId: z.string().optional(),
  calculatedAt: z.string().optional(),
});

export const ProductCategorySchema = z.enum([
  'insumos_secos',
  'insumos_refrigerados',
  'carnes',
  'bebidas',
  'hortifruti',
  'limpeza',
  'utensilios',
  'loucas',
  'acessorios',
  'outros',
]);

export const SheetOriginTagSchema = z.enum([
  'producao',
  'carnes',
  'seco',
  'acessorios',
  'esporadicos',
  'camara_fria',
  'hortifruti_strapasson',
  'loucas',
  'bebidas',
  'montagem',
  'conferencia_final',
]);

export const PreparationCategorySchema = z.enum([
  'cortes',
  'molhos',
  'pates',
  'terrines',
  'saladas',
  'acompanhamentos',
  'massas',
  'finger_food',
  'sobremesas',
  'antepastos',
  'outros',
]);

export const DishCourseCategorySchema = z.enum([
  'recepcao',
  'entradas_volantes',
  'mesa_antepastos',
  'finger_food',
  'saladas',
  'bovina',
  'aves',
  'suino',
  'aves_ou_suino',
  'peixe',
  'massas',
  'acompanhamentos',
  'sobremesa',
  'lanche_madrugada',
  'mesa_cafe',
  'bebidas_nao_alcoolicas',
  'enxoval_opcional',
]);

export const EventStatusSchema = z.enum([
  'rascunho',
  'confirmado',
  'em_preparacao',
  'finalizado',
  'cancelado',
]);

export const SheetItemStatusSchema = z.enum(['pendente', 'em_andamento', 'concluido']);
export const DrySectionSchema = z.enum(['insumos_secos', 'acessorios', 'esporadicos']);
export const ColdSectionSchema = z.enum(['insumos_umidos', 'bebidas', 'gelo']);
export const TablewareCategorySchema = z.enum([
  'mesa_posta',
  'cafe',
  'doces_bolo',
  'buffet',
  'limpeza',
  'material_salao',
  'finger_food',
  'outros',
]);

export const AuditActionSchema = z.enum([
  'evento_criado',
  'evento_atualizado',
  'cardapio_atualizado',
  'troca_entre_pacotes',
  'fichas_regeneradas',
  'status_alterado',
  'conferencia_atualizada',
]);

export const IsoDateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.');

// ----------------------------------------------------------------------------
// CONFIGURAÇÕES E CATÁLOGOS
// ----------------------------------------------------------------------------

export const UnitOfMeasureSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  label: z.string().min(1),
  pluralLabel: z.string().min(1),
  group: UnitGroupSchema,
  baseUnitCode: z.string().optional(),
  conversionFactorToBase: z.number().finite().positive().optional(),
  active: z.boolean(),
});

export const PublicProfileConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  active: z.boolean(),
  futureImpactKey: z.string().optional(),
});

export const ClimateConditionConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  active: z.boolean(),
  futureImpactKey: z.string().optional(),
});

export const EventPeriodConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  active: z.boolean(),
});

export const EventTypeConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  active: z.boolean(),
});

export const SafetyMarginConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  percentage: z.number().finite().min(0).max(500),
  isDefault: z.boolean(),
  description: z.string().optional(),
  active: z.boolean(),
});

export const StandardNoteTemplateSchema = z.object({
  id: z.string().min(1),
  module: z.enum([
    'geral',
    'producao',
    'carnes',
    'seco',
    'camara_fria',
    'loucas',
    'montagem',
    'conferencia_final',
  ]),
  title: z.string().min(1),
  content: z.string(),
  active: z.boolean(),
});

export const AppSettingsCatalogSchema = z.object({
  units: z.array(UnitOfMeasureSchema),
  publicProfiles: z.array(PublicProfileConfigSchema),
  climates: z.array(ClimateConditionConfigSchema),
  periods: z.array(EventPeriodConfigSchema),
  eventTypes: z.array(EventTypeConfigSchema),
  safetyMargins: z.array(SafetyMarginConfigSchema),
  standardNotes: z.array(StandardNoteTemplateSchema),
});

export const ProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Nome do produto é obrigatório.'),
  category: ProductCategorySchema,
  subcategory: z.string().optional(),
  defaultUnitId: z.string().min(1),
  portionSpec: z.string().optional(),
  variantOptions: z.array(z.string()).optional(),
  sheetTags: z.array(SheetOriginTagSchema),
  notes: z.string().optional(),
  active: z.boolean(),
  version: z.number().int().positive().optional(),
});

export const PreparationIngredientSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  quantity: QuantityValueSchema,
  notes: z.string().optional(),
});

export const PreparationYieldSchema = z.object({
  yieldAmount: z.number().finite().nullable(),
  yieldUnitId: z.string().min(1),
  notes: z.string().optional(),
});

export const PreparationSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Nome da preparação é obrigatório.'),
  category: PreparationCategorySchema,
  defaultUnitId: z.string().min(1),
  requiresPanType: z.string().optional(),
  contextPlaceholder: z.string().optional(),
  ingredients: z.array(PreparationIngredientSchema),
  linkedMeatIds: z.array(z.string()).optional(),
  linkedProductIds: z.array(z.string()).optional(),
  yieldSpec: PreparationYieldSchema.optional(),
  notes: z.string().optional(),
  active: z.boolean(),
  version: z.number().int().positive().optional(),
});

export const MeatCutCatalogItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  productId: z.string().min(1),
  defaultUnitId: z.string().min(1),
  unitLabel: z.string().min(1),
  defaultTemperar: z.boolean(),
  defaultLevarGrelhado: z.boolean(),
  defaultLevarReserva: z.boolean(),
  notes: z.string().optional(),
  active: z.boolean(),
  version: z.number().int().positive().optional(),
});

// ----------------------------------------------------------------------------
// PRATOS E PACOTES DE CARDÁPIO
// ----------------------------------------------------------------------------

export const DishSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Nome do prato é obrigatório.'),
  description: z.string().optional(),
  courseCategory: DishCourseCategorySchema,
  preparationIds: z.array(z.string()),
  directProductIds: z.array(z.string()),
  meatIds: z.array(z.string()),
  requiresFreezer: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  active: z.boolean(),
  version: z.number().int().positive().optional(),
});

export const PackageCategoryRuleSchema = z.object({
  id: z.string().min(1),
  courseCategory: DishCourseCategorySchema,
  label: z.string().min(1),
  selectionLimit: z.number().int().min(0),
  isIncluded: z.boolean(),
  isOptionalExtra: z.boolean(),
  extraCostNote: z.string().optional(),
  allowedDishIds: z.array(z.string()),
  fixedDishIds: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const PackageStaffRuleSchema = z.object({
  waiterPerGuests: z.number().int().positive(),
  maitrePerGuests: z.number().int().positive().optional(),
  stewardPerGuests: z.number().int().positive(),
  contractHours: z.number().int().positive(),
});

export const MenuPackageSchema = z.object({
  id: z.string().min(1),
  slug: z.string().trim().min(1),
  name: z.string().trim().min(1),
  year: z.number().int().min(2000).max(2100),
  subtitle: z.string(),
  summary: z.string(),
  buffetDishCountLabel: z.string(),
  staffRules: PackageStaffRuleSchema,
  crystalGlassIncluded: z.boolean(),
  categoryRules: z.array(PackageCategoryRuleSchema),
  generalConditions: z.array(z.string()),
  paymentConditions: z.array(z.string()),
  active: z.boolean(),
  version: z.number().int().positive().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

// ----------------------------------------------------------------------------
// CLIENTES, EVENTOS, VARIÁVEIS E FICHAS OPERACIONAIS
// ----------------------------------------------------------------------------

export const ClientSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Nome do cliente é obrigatório.'),
  phone: z.string().trim().min(1, 'Telefone do cliente é obrigatório.'),
  email: z.string().optional(),
  notes: z.string().optional(),
  version: z.number().int().positive().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CustomEventVariableSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  value: z.string(),
});

export const EventVariablesSchema = z.object({
  publicProfileId: z.string().min(1),
  climateId: z.string().min(1),
  periodId: z.string().min(1),
  safetyMarginId: z.string().optional(),
  customSafetyMarginPercent: z.number().finite().min(0).max(500).optional(),
  customVariables: z.array(CustomEventVariableSchema),
});

export const EventMenuSelectionItemSchema = z.object({
  id: z.string().min(1),
  courseCategory: DishCourseCategorySchema,
  originalDishId: z.string().optional(),
  selectedDishId: z.string().min(1),
  sourcePackageId: z.string().min(1),
  isCrossPackageSwap: z.boolean(),
  isExtraItem: z.boolean(),
  notes: z.string().optional(),
});

export const EventContractSnapshotSchema = z.object({
  packageId: z.string().min(1),
  packageSlug: z.string().min(1),
  packageName: z.string().min(1),
  snapshotAt: z.string().min(1),
  staffRules: PackageStaffRuleSchema,
  crystalGlassIncluded: z.boolean(),
  categoryRules: z.array(PackageCategoryRuleSchema),
  selections: z.array(EventMenuSelectionItemSchema),
  removedDishIds: z.array(z.string()),
});

export const EventAuditEntrySchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().min(1),
  action: AuditActionSchema,
  summary: z.string().min(1),
  details: z.string().optional(),
});

export const ProductionSheetItemSchema = z.object({
  id: z.string().min(1),
  preparationId: z.string().min(1),
  name: z.string().min(1),
  category: PreparationCategorySchema,
  contextNote: z.string().optional(),
  requiresPanType: z.string().optional(),
  sourceDishIds: z.array(z.string()),
  quantity: QuantityValueSchema,
  unitLabel: z.string().min(1),
  responsible: z.string().optional(),
  status: SheetItemStatusSchema,
  notes: z.string().optional(),
});

export const MeatSheetItemSchema = z.object({
  id: z.string().min(1),
  meatCutId: z.string().min(1),
  productId: z.string().min(1),
  name: z.string().min(1),
  unitId: z.string().min(1),
  unitLabel: z.string().min(1),
  contextNote: z.string().optional(),
  sourceDishIds: z.array(z.string()),
  quantity: QuantityValueSchema,
  temperar: z.boolean(),
  levarGrelhado: z.boolean(),
  levarReserva: z.boolean(),
  notes: z.string().optional(),
});

export const DryChecklistItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  name: z.string().min(1),
  section: DrySectionSchema,
  unitId: z.string().min(1),
  unitLabel: z.string().min(1),
  portionSpec: z.string().optional(),
  selectedVariant: z.string().optional(),
  sourceDishIds: z.array(z.string()),
  quantity: QuantityValueSchema,
  separated: z.boolean(),
  checked: z.boolean(),
  notes: z.string().optional(),
});

export const ColdChamberChecklistItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  name: z.string().min(1),
  section: ColdSectionSchema,
  unitId: z.string().min(1),
  unitLabel: z.string().min(1),
  portionSpec: z.string().optional(),
  selectedVariant: z.string().optional(),
  sourceDishIds: z.array(z.string()),
  quantity: QuantityValueSchema,
  separated: z.boolean(),
  checked: z.boolean(),
  notes: z.string().optional(),
});

export const HortifrutiChecklistItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  name: z.string().min(1),
  supplier: z.string().min(1),
  unitId: z.string().min(1),
  unitLabel: z.string().min(1),
  sourceDishIds: z.array(z.string()),
  quantity: QuantityValueSchema,
  separated: z.boolean(),
  checked: z.boolean(),
  notes: z.string().optional(),
});

export const TablewareSheetItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  name: z.string().min(1),
  category: TablewareCategorySchema,
  unitId: z.string().min(1),
  unitLabel: z.string().min(1),
  selectedVariant: z.string().optional(),
  quantityNeeded: QuantityValueSchema,
  quantitySeparated: z.number().int().nullable(),
  checked: z.boolean(),
  notes: z.string().optional(),
  isStandardItem: z.boolean().optional(),
});

export const WaiterFieldOriginSchema = z.enum(['auto', 'manual']);

export const WaiterDrinkItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().optional(),
  name: z.string().min(1),
  included: z.boolean(),
  isManualOverride: z.boolean().optional(),
  quantity: QuantityValueSchema,
  hasOperator: z.boolean().optional(),
  sparklingMode: z.enum(['so_brinde', 'brinde_e_festa']).optional(),
  sparklingToastGuests: z.number().int().nullable().optional(),
  notes: z.string().optional(),
});

export const WaiterChecklistTaskConfigSchema = z.object({
  tableSetupDeadline: z.string().optional(),
  flavoredWaterDeadline: z.string().optional(),
  drinksServiceStartTime: z.string().optional(),
  fingerFoodEnabled: z.boolean(),
  fingerFoodStartTime: z.string().optional(),
  fingerFoodQuantity: z.string().optional(),
  cakeEnabled: z.boolean(),
  cakeTriggerMode: z.enum(['time', 'event']),
  cakeStartTime: z.string().optional(),
  cakeTriggerEvent: z.string().optional(),
  fieldSources: z
    .object({
      fingerFoodEnabled: WaiterFieldOriginSchema.optional(),
    })
    .optional(),
});

export const WaiterChecklistExecutionSchema = z.object({
  checked: z.boolean(),
  checkedAt: z.string().optional(),
  checkedBy: z.string().optional(),
  delayReason: z.string().optional(),
});

export const WaiterChecklistAttachmentMetaSchema = z.object({
  id: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().min(0),
  uploadedBy: z.string().optional(),
  createdAt: z.string().min(1),
});

export const UploadWaiterAttachmentRequestSchema = z.object({
  fileName: z.string().trim().min(1, 'Nome do arquivo é obrigatório.').max(200),
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  contentBase64: z
    .string()
    .min(1, 'Conteúdo do arquivo é obrigatório.')
    .max(5_200_000, 'Arquivo excede o limite máximo permitido (aprox. 3,8 MB).'),
});

export const WaiterSetupSheetSchema = z.object({
  waitersAssigned: z.string(),
  stewardsAssigned: z.string(),
  deliveryLabel: z.string().optional(),
  tableSetup: z.object({
    platesOnTable: z.enum(['1_G_P', '2_G_P', 'nao_definido']),
    cutlerySet: z.enum(['1_G_P', '2_G_P', 'nao_definido']),
    glassesOnTableCount: z.number().int().nullable(),
    glassType: z.enum(['vidro_lirio', 'vidro_lisa', 'cristal', 'alugada', 'nao_definido']),
    glassRentedNotes: z.string().optional(),
    hasUniversalGlass: z.boolean(),
    hasSparklingGlass: z.boolean(),
    hasWaterGlass: z.boolean(),
    hasWineGlass: z.boolean(),
    sousplastSource: z.enum(['elcio', 'decoracao', 'nao_usa']),
    napkinSource: z.enum(['elcio', 'decoracao', 'nao_usa']),
    napkinFold: z.string().optional(),
    napkinOrnament: z.enum(['pata_de_vaca', 'envelope', 'ver_no_local', 'nao_definido']),
    menuDisplay: z.enum(['envelope', 'por_mesa', 'nao_definido']),
    hasBemCasado: z.boolean(),
    totalTableSeats: z.number().int().nullable(),
    brideGroomSeats: z.number().int().nullable(),
    guestSeats: z.number().int().nullable(),
    fieldSources: z
      .object({
        totalTableSeats: WaiterFieldOriginSchema.optional(),
        guestSeats: WaiterFieldOriginSchema.optional(),
        hasWineGlass: WaiterFieldOriginSchema.optional(),
        hasSparklingGlass: WaiterFieldOriginSchema.optional(),
      })
      .optional(),
  }),
  receptionSetup: z.object({
    flavoredWaterIncluded: z.boolean(),
    flavoredWaterTime: z.string().optional(),
    flavoredWaterQuantity: QuantityValueSchema,
    hasBeverageDispenser: z.boolean(),
    hasUniversalGlass: z.boolean(),
    hasBicoDeJacaGlass: z.boolean(),
    icedTeaIncluded: z.boolean(),
    specialNotes: z.string().optional(),
    fieldSources: z
      .object({
        flavoredWaterIncluded: WaiterFieldOriginSchema.optional(),
        hasBeverageDispenser: WaiterFieldOriginSchema.optional(),
        hasUniversalGlass: WaiterFieldOriginSchema.optional(),
        hasBicoDeJacaGlass: WaiterFieldOriginSchema.optional(),
      })
      .optional(),
  }),
  coffeeTableSetup: z.object({
    included: z.boolean(),
    hasSamovar: z.boolean(),
    hasCups: z.boolean(),
    hasSweetenerAndSugar: z.boolean(),
    hasPetitFour: z.boolean(),
    setupBeforeEvent: z.boolean().nullable(),
    serveAfterMeal: z.boolean(),
    fieldSources: z
      .object({
        included: WaiterFieldOriginSchema.optional(),
        hasSamovar: WaiterFieldOriginSchema.optional(),
        hasCups: WaiterFieldOriginSchema.optional(),
        hasSweetenerAndSugar: WaiterFieldOriginSchema.optional(),
        hasPetitFour: WaiterFieldOriginSchema.optional(),
      })
      .optional(),
  }),
  cakeAndDessertsSetup: z.object({
    cakePlateType: z.enum(['louca', 'plastico', 'nao_definido']),
    cakeForkType: z.enum(['inox', 'plastico', 'nao_definido']),
    platedDessertFromKitchen: z.string().optional(),
  }),
  brideGroomTableSetup: z.object({
    serveTable: z.boolean(),
    theyOpenBuffet: z.boolean(),
    peopleCount: z.number().int().nullable(),
  }),
  lateNightSnackSetup: z.object({
    included: z.boolean(),
    selectedOptionName: z.string().optional(),
    otherOption: z.string().optional(),
  }),
  maitreInstructions: z.object({
    maitreName: z.string().optional(),
    waitersTeam: z.array(z.string()).optional(),
    cerimonialName: z.string().optional(),
    standardChecklistNotes: z.array(z.string()),
    staffKit: z.object({
      plates: z.string(),
      cutlery: z.string(),
      disposableCups: z.string(),
      paperNapkins: z.string(),
      serveNonAlcoholicToStaff: z.boolean(),
    }),
    checklistConfig: WaiterChecklistTaskConfigSchema.optional(),
    checklistExecutions: z.record(z.string(), WaiterChecklistExecutionSchema).optional(),
  }),
  attachments: z.array(WaiterChecklistAttachmentMetaSchema).optional(),
  drinksServed: z.array(WaiterDrinkItemSchema),
  danceFloorBar: z.object({
    setupBar: z.boolean(),
    verifyOnSite: z.boolean(),
    hasBartender: z.boolean().nullable(),
    ruleReminder: z.string(),
    receptionBeforeCeremony: z.string().optional(),
    receptionAfterCeremony: z.string().optional(),
    attentionNotes: z.string().optional(),
    fieldSources: z
      .object({
        setupBar: WaiterFieldOriginSchema.optional(),
      })
      .optional(),
  }),
});

export const DigitalSignatureCaptureSchema = z.object({
  signerName: z.string().trim().max(120).optional(),
  dataUrl: z
    .string()
    .max(250_000, 'Assinatura digital excede o tamanho máximo permitido.')
    .refine(
      (val) => val.startsWith('data:image/png;base64,'),
      'Formato de assinatura digital inválido.'
    ),
  signedAt: z.string().min(1),
});

export const FinalConferenceSheetSchema = z.object({
  eventStartedAt: z.string().optional(),
  contractEndsAt: z.string().optional(),
  conferenceTime: z.string().optional(),
  elcioTeamResponsible: z.string().optional(),
  cerimonialCheckerName: z.string().optional(),
  maitreSignature: DigitalSignatureCaptureSchema.optional(),
  cerimonialSignature: DigitalSignatureCaptureSchema.optional(),
  breakages: z.array(
    z.object({
      id: z.string().min(1),
      itemType: z.string(),
      quantity: z.number().int().min(0).nullable(),
      replacementUnitPrice: z.number().finite().nullable(),
      checkerSignature: z.string().optional(),
    })
  ),
  extraHoursWaiters: z.object({
    hours: z.number().finite().nullable(),
    waitersCount: z.number().int().nullable(),
    hourlyRate: z.number().finite().nullable(),
    subtotal: z.number().finite().nullable(),
    checkerSignature: z.string().optional(),
  }),
  extraHoursDrinks: z.object({
    hours: z.number().finite().nullable(),
    hourlyRate: z.number().finite().nullable(),
    subtotal: z.number().finite().nullable(),
    checkerSignature: z.string().optional(),
  }),
  leftoverDrinks: z.array(
    z.object({
      id: z.string().min(1),
      drinkType: z.string(),
      quantityText: z.string(),
      leftWhereOrWithWhom: z.string(),
      checkerSignature: z.string().optional(),
    })
  ),
  extraMaterialsReturn: z.array(
    z.object({
      id: z.string().min(1),
      materialType: z.string(),
      quantityText: z.string(),
      leftWhereOrWithWhom: z.string(),
      checkerSignature: z.string().optional(),
    })
  ),
  photoInstruction: z.string(),
  photoSentConfirmed: z.boolean(),
  notes: z.string().optional(),
});

export const EventOperationalSheetsSchema = z.object({
  generatedAt: z.string().min(1),
  production: z.array(ProductionSheetItemSchema),
  meats: z.array(MeatSheetItemSchema),
  meatDepartureForecast: z.string().optional(),
  dryGoods: z.array(DryChecklistItemSchema),
  coldChamber: z.array(ColdChamberChecklistItemSchema),
  hortifruti: z.array(HortifrutiChecklistItemSchema),
  tableware: z.array(TablewareSheetItemSchema),
  waiterSetup: WaiterSetupSheetSchema,
  finalConference: FinalConferenceSheetSchema,
});

export const MiseFlowEventSchema = z.object({
  id: z.string().min(1),
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  clientId: z.string().min(1),
  clientName: z.string().trim().min(1),
  clientPhone: z.string().trim().min(1),
  date: IsoDateOnlySchema,
  startTime: z.string().min(1),
  endTime: z.string().optional(),
  venueName: z.string().trim().min(1),
  venueAddress: z.string(),
  eventTypeId: z.string().min(1),
  notes: z.string().optional(),
  adultsCount: z.number().int().min(0),
  childrenCount: z.number().int().min(0),
  specialGuestsCount: z.number().int().min(0),
  staffGuestsCount: z.number().int().min(0),
  status: EventStatusSchema,
  contractPackageId: z.string().min(1),
  contractSnapshot: EventContractSnapshotSchema,
  variables: EventVariablesSchema,
  operationalSheets: EventOperationalSheetsSchema,
  auditLog: z.array(EventAuditEntrySchema),
  version: z.number().int().positive().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

// ----------------------------------------------------------------------------
// INPUTS DE ENDPOINTS HTTP / SERVER ACTIONS
// ----------------------------------------------------------------------------

export const CreateEventRequestSchema = z.object({
  id: z.string().optional(),
  code: z.string().optional(),
  name: z.string().trim().min(1, 'Nome do evento é obrigatório.'),
  clientId: z.string().optional(),
  clientName: z.string().trim().min(1, 'Nome do cliente é obrigatório.'),
  clientPhone: z.string().trim().min(1, 'Telefone do cliente é obrigatório.'),
  date: IsoDateOnlySchema,
  startTime: z.string().min(1, 'Horário inicial é obrigatório.'),
  endTime: z.string().optional(),
  venueName: z.string().trim().min(1, 'Local é obrigatório.'),
  venueAddress: z.string().default(''),
  eventTypeId: z.string().min(1),
  notes: z.string().optional(),
  adultsCount: z.number().int().min(0),
  childrenCount: z.number().int().min(0),
  specialGuestsCount: z.number().int().min(0),
  staffGuestsCount: z.number().int().min(0).optional(),
  status: EventStatusSchema.optional(),
  contractPackageId: z.string().min(1),
  selections: z.array(EventMenuSelectionItemSchema),
  removedDishIds: z.array(z.string()).optional(),
  variables: EventVariablesSchema,
});

export const UpdateEventRequestSchema = z.object({
  event: MiseFlowEventSchema,
  regenerateSheets: z.boolean().optional().default(false),
  replaceContractPackage: z.boolean().optional().default(false),
  auditSummary: z.string().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const SwapEventDishRequestSchema = z.object({
  courseCategory: DishCourseCategorySchema,
  originalDishId: z.string().min(1),
  replacementDishId: z.string().min(1),
  replacementSourcePackageId: z.string().min(1),
  note: z.string().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const DuplicatePackageRequestSchema = z.object({
  newName: z.string().trim().min(1, 'Nome do novo pacote é obrigatório.'),
});

export const UpdateSheetRequestSchema = z.discriminatedUnion('sheetType', [
  z.object({
    sheetType: z.literal('production'),
    items: z.array(ProductionSheetItemSchema),
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('meats'),
    items: z.array(MeatSheetItemSchema),
    meatDepartureForecast: z.string().optional(),
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('dryGoods'),
    items: z.array(DryChecklistItemSchema),
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('coldChamber'),
    items: z.array(ColdChamberChecklistItemSchema),
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('hortifruti'),
    items: z.array(HortifrutiChecklistItemSchema),
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('tableware'),
    items: z.array(TablewareSheetItemSchema),
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('waiterSetup'),
    setup: WaiterSetupSheetSchema,
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
  z.object({
    sheetType: z.literal('finalConference'),
    conference: FinalConferenceSheetSchema,
    expectedVersion: z.number().int().positive().optional(),
    auditSummary: z.string().optional(),
  }),
]);

export const FullDatabaseStateSchema = z.object({
  schemaVersion: z.number().int().positive(),
  lastUpdatedAt: z.string().min(1),
  settings: AppSettingsCatalogSchema,
  products: z.array(ProductSchema),
  preparations: z.array(PreparationSchema),
  meatCuts: z.array(MeatCutCatalogItemSchema),
  dishes: z.array(DishSchema),
  packages: z.array(MenuPackageSchema),
  clients: z.array(ClientSchema),
  events: z.array(MiseFlowEventSchema),
});

export const BackupImportRequestSchema = z.object({
  rawJson: z.string().min(2),
});

// ----------------------------------------------------------------------------
// AUTENTICAÇÃO, BOOTSTRAP, CONVITES E USUÁRIOS (FASE D)
// ----------------------------------------------------------------------------

export const UserRoleSchema = z.enum(['admin', 'chef', 'operational']);

export const BootstrapAdminRequestSchema = z.object({
  bootstrapToken: z.string().min(16, 'Token de bootstrap inválido.'),
  companyName: z.string().trim().min(2, 'Nome da empresa é obrigatório.').max(120),
  adminName: z.string().trim().min(2, 'Nome do administrador é obrigatório.').max(120),
  adminEmail: z.string().trim().email('E-mail inválido.').max(160),
  password: z
    .string()
    .min(8, 'A senha deve ter pelo menos 8 caracteres.')
    .max(128, 'A senha deve ter no máximo 128 caracteres.'),
});

export const LoginRequestSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').max(160),
  password: z.string().min(1, 'Informe sua senha.').max(128),
  tenantSlug: z.string().trim().min(1).max(80).optional(),
});

export const CreateInvitationRequestSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').max(160),
  role: UserRoleSchema,
  expiresInHours: z.number().int().min(1).max(720).optional().default(72),
});

export const AcceptInvitationRequestSchema = z.object({
  token: z.string().trim().min(16, 'Token de convite inválido.'),
  name: z.string().trim().min(2, 'Nome é obrigatório.').max(120),
  password: z
    .string()
    .min(8, 'A senha deve ter pelo menos 8 caracteres.')
    .max(128, 'A senha deve ter no máximo 128 caracteres.'),
});

export const UpdateTenantUserRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    role: UserRoleSchema.optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (v) => v.name !== undefined || v.role !== undefined || v.active !== undefined,
    'Informe ao menos um campo para atualizar.'
  );

// ----------------------------------------------------------------------------
// MIGRAÇÃO SEGURA LOCALSTORAGE -> POSTGRESQL (FASE E)
// ----------------------------------------------------------------------------

export const MigrationModeSchema = z.enum(['merge_idempotent', 'replace_confirmed']);

export const MigrationRequestSchema = z.object({
  rawJson: z.string().min(2, 'JSON de migração vazio ou inválido.'),
  mode: MigrationModeSchema.optional().default('merge_idempotent'),
  dryRun: z.boolean().optional().default(false),
  confirmOverwrite: z.boolean().optional().default(false),
  includeDemoEvents: z.boolean().optional().default(false),
  allowPartialSkip: z.boolean().optional().default(false),
});
