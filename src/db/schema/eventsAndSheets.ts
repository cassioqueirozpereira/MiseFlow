import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  CustomEventVariable,
  DigitalSignatureCapture,
  FinalConferenceBreakageItem,
  FinalConferenceDrinkLeftover,
  FinalConferenceReturnItem,
  PackageCategoryRule,
  PackageStaffRule,
  WaiterSetupSheet,
} from '@/types';
import {
  climateConditions,
  eventPeriods,
  eventTypes,
  meatCuts,
  preparationCategoryEnum,
  preparations,
  products,
  publicProfiles,
  quantityStatusEnum,
  safetyMargins,
  units,
} from './catalogAndSettings';
import { dishCourseCategoryEnum, dishes, menuPackages } from './menusAndPackages';
import { tenants, users } from './tenantsAndAuth';

export const eventStatusEnum = pgEnum('event_status', [
  'rascunho',
  'confirmado',
  'em_preparacao',
  'finalizado',
  'cancelado',
]);

export const sheetItemStatusEnum = pgEnum('sheet_item_status', [
  'pendente',
  'em_andamento',
  'concluido',
]);

export const drySectionEnum = pgEnum('dry_section', [
  'insumos_secos',
  'acessorios',
  'esporadicos',
]);

export const coldSectionEnum = pgEnum('cold_section', [
  'insumos_umidos',
  'bebidas',
  'gelo',
]);

export const tablewareCategoryEnum = pgEnum('tableware_category', [
  'mesa_posta',
  'cafe',
  'doces_bolo',
  'buffet',
  'limpeza',
  'material_salao',
  'finger_food',
  'outros',
]);

export const auditActionEnum = pgEnum('audit_action', [
  'evento_criado',
  'evento_atualizado',
  'cardapio_atualizado',
  'troca_entre_pacotes',
  'fichas_regeneradas',
  'status_alterado',
  'conferencia_atualizada',
]);

// ----------------------------------------------------------------------------
// CLIENTES & EVENTOS
// ----------------------------------------------------------------------------

export const clients = pgTable(
  'clients',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('clients_tenant_name_idx').on(table.tenantId, table.name),
    index('clients_tenant_phone_idx').on(table.tenantId, table.phone),
  ]
);

export const events = pgTable(
  'events',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    clientId: text('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'restrict' }),
    clientName: text('client_name').notNull(),
    clientPhone: text('client_phone').notNull(),
    name: text('name').notNull(),
    eventDate: date('event_date', { mode: 'string' }).notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time'),
    timezone: text('timezone').notNull().default('America/Sao_Paulo'),
    venueName: text('venue_name').notNull(),
    venueAddress: text('venue_address').notNull().default(''),
    eventTypeId: text('event_type_id')
      .notNull()
      .references(() => eventTypes.id, { onDelete: 'restrict' }),
    notes: text('notes'),
    adultsCount: integer('adults_count').notNull(),
    childrenCount: integer('children_count').notNull().default(0),
    specialGuestsCount: integer('special_guests_count').notNull().default(0),
    staffGuestsCount: integer('staff_guests_count').notNull().default(0),
    status: eventStatusEnum('status').notNull().default('confirmado'),
    contractPackageId: text('contract_package_id')
      .notNull()
      .references(() => menuPackages.id, { onDelete: 'restrict' }),
    meatDepartureForecast: text('meat_departure_forecast'),
    sheetsGeneratedAt: timestamp('sheets_generated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Controle de concorrência otimista para edições simultâneas */
    version: integer('version').notNull().default(1),
    createdByUserId: text('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    updatedByUserId: text('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('events_tenant_code_uq').on(table.tenantId, table.code),
    index('events_tenant_date_idx').on(table.tenantId, table.eventDate),
    index('events_tenant_status_idx').on(table.tenantId, table.status),
    index('events_tenant_client_idx').on(table.tenantId, table.clientId),
    check('events_adults_non_neg_chk', sql`${table.adultsCount} >= 0`),
    check('events_children_non_neg_chk', sql`${table.childrenCount} >= 0`),
    check('events_special_non_neg_chk', sql`${table.specialGuestsCount} >= 0`),
    check('events_staff_non_neg_chk', sql`${table.staffGuestsCount} >= 0`),
  ]
);

/**
 * Snapshot imutável do pacote contratado para o evento.
 * Alterações futuras em `menu_packages` nunca modificam eventos já cadastrados.
 */
export const eventContractSnapshots = pgTable(
  'event_contract_snapshots',
  {
    eventId: text('event_id')
      .primaryKey()
      .references(() => events.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    packageId: text('package_id').notNull(),
    packageSlug: text('package_slug').notNull(),
    packageName: text('package_name').notNull(),
    snapshotAt: timestamp('snapshot_at', { withTimezone: true }).notNull(),
    staffRules: jsonb('staff_rules').$type<PackageStaffRule>().notNull(),
    crystalGlassIncluded: boolean('crystal_glass_included').notNull().default(false),
    categoryRules: jsonb('category_rules').$type<PackageCategoryRule[]>().notNull(),
    removedDishIds: jsonb('removed_dish_ids').$type<string[]>().notNull().default([]),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_snapshots_tenant_idx').on(table.tenantId)]
);

export const eventMenuSelections = pgTable(
  'event_menu_selections',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    courseCategory: dishCourseCategoryEnum('course_category').notNull(),
    originalDishId: text('original_dish_id').references(() => dishes.id, {
      onDelete: 'set null',
    }),
    selectedDishId: text('selected_dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'restrict' }),
    sourcePackageId: text('source_package_id').notNull(),
    isCrossPackageSwap: boolean('is_cross_package_swap').notNull().default(false),
    isExtraItem: boolean('is_extra_item').notNull().default(false),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('evt_selections_event_idx').on(table.eventId),
    index('evt_selections_tenant_event_idx').on(table.tenantId, table.eventId),
  ]
);

export const eventVariables = pgTable(
  'event_variables',
  {
    eventId: text('event_id')
      .primaryKey()
      .references(() => events.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    publicProfileId: text('public_profile_id')
      .notNull()
      .references(() => publicProfiles.id, { onDelete: 'restrict' }),
    climateId: text('climate_id')
      .notNull()
      .references(() => climateConditions.id, { onDelete: 'restrict' }),
    periodId: text('period_id')
      .notNull()
      .references(() => eventPeriods.id, { onDelete: 'restrict' }),
    safetyMarginId: text('safety_margin_id').references(() => safetyMargins.id, {
      onDelete: 'set null',
    }),
    customSafetyMarginPercent: doublePrecision('custom_safety_margin_percent'),
    customVariables: jsonb('custom_variables')
      .$type<CustomEventVariable[]>()
      .notNull()
      .default([]),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_variables_tenant_idx').on(table.tenantId)]
);

export const eventAuditLogs = pgTable(
  'event_audit_logs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
    action: auditActionEnum('action').notNull(),
    summary: text('summary').notNull(),
    details: text('details'),
  },
  (table) => [
    index('evt_audit_event_ts_idx').on(table.eventId, table.timestamp),
    index('evt_audit_tenant_idx').on(table.tenantId),
  ]
);

// ----------------------------------------------------------------------------
// AS 7 FICHAS OPERACIONAIS (PERSISTÊNCIA GRANULAR + VERSIONAMENTO)
// ----------------------------------------------------------------------------

// 5.1 Ficha de Produção
export const eventProductionItems = pgTable(
  'event_production_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    preparationId: text('preparation_id')
      .notNull()
      .references(() => preparations.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    category: preparationCategoryEnum('category').notNull(),
    contextNote: text('context_note'),
    requiresPanType: text('requires_pan_type'),
    sourceDishIds: jsonb('source_dish_ids').$type<string[]>().notNull().default([]),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityUnitId: text('quantity_unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    quantityReason: text('quantity_reason'),
    unitLabel: text('unit_label').notNull(),
    responsible: text('responsible'),
    status: sheetItemStatusEnum('status').notNull().default('pendente'),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('evt_prod_tenant_event_idx').on(table.tenantId, table.eventId),
    index('evt_prod_event_status_idx').on(table.eventId, table.status),
  ]
);

// 5.2 Ficha de Carnes
export const eventMeatItems = pgTable(
  'event_meat_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    meatCutId: text('meat_cut_id')
      .notNull()
      .references(() => meatCuts.id, { onDelete: 'restrict' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    unitLabel: text('unit_label').notNull(),
    contextNote: text('context_note'),
    sourceDishIds: jsonb('source_dish_ids').$type<string[]>().notNull().default([]),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityReason: text('quantity_reason'),
    temperar: boolean('temperar').notNull().default(false),
    levarGrelhado: boolean('levar_grelhado').notNull().default(false),
    levarReserva: boolean('levar_reserva').notNull().default(false),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_meat_tenant_event_idx').on(table.tenantId, table.eventId)]
);

// 5.3 Insumos Secos, Acessórios e Esporádicos
export const eventDryItems = pgTable(
  'event_dry_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    section: drySectionEnum('section').notNull(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    unitLabel: text('unit_label').notNull(),
    portionSpec: text('portion_spec'),
    selectedVariant: text('selected_variant'),
    sourceDishIds: jsonb('source_dish_ids').$type<string[]>().notNull().default([]),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityReason: text('quantity_reason'),
    separated: boolean('separated').notNull().default(false),
    checked: boolean('checked').notNull().default(false),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('evt_dry_tenant_event_idx').on(table.tenantId, table.eventId),
    index('evt_dry_product_idx').on(table.tenantId, table.productId),
  ]
);

// 5.4 Câmara Fria, Bebidas e Gelo
export const eventColdItems = pgTable(
  'event_cold_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    section: coldSectionEnum('section').notNull(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    unitLabel: text('unit_label').notNull(),
    portionSpec: text('portion_spec'),
    selectedVariant: text('selected_variant'),
    sourceDishIds: jsonb('source_dish_ids').$type<string[]>().notNull().default([]),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityReason: text('quantity_reason'),
    separated: boolean('separated').notNull().default(false),
    checked: boolean('checked').notNull().default(false),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('evt_cold_tenant_event_idx').on(table.tenantId, table.eventId),
    index('evt_cold_product_idx').on(table.tenantId, table.productId),
  ]
);

// Ficha Strapasson — Hortifrúti
export const eventHortifrutiItems = pgTable(
  'event_hortifruti_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    supplier: text('supplier').notNull().default('STRAPASSON'),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    unitLabel: text('unit_label').notNull(),
    sourceDishIds: jsonb('source_dish_ids').$type<string[]>().notNull().default([]),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityReason: text('quantity_reason'),
    separated: boolean('separated').notNull().default(false),
    checked: boolean('checked').notNull().default(false),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('evt_horti_tenant_event_idx').on(table.tenantId, table.eventId),
    index('evt_horti_product_idx').on(table.tenantId, table.productId),
  ]
);

// 5.5 Louças e Utensílios
export const eventTablewareItems = pgTable(
  'event_tableware_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    category: tablewareCategoryEnum('category').notNull(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    unitLabel: text('unit_label').notNull(),
    selectedVariant: text('selected_variant'),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityReason: text('quantity_reason'),
    quantitySeparated: integer('quantity_separated'),
    checked: boolean('checked').notNull().default(false),
    notes: text('notes'),
    isStandardItem: boolean('is_standard_item').notNull().default(false),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('evt_tableware_tenant_event_idx').on(table.tenantId, table.eventId),
    index('evt_tableware_product_idx').on(table.tenantId, table.productId),
  ]
);

// 5.6 Montagem de Garçons
export const eventWaiterSetups = pgTable(
  'event_waiter_setups',
  {
    eventId: text('event_id')
      .primaryKey()
      .references(() => events.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    waitersAssigned: text('waiters_assigned').notNull().default(''),
    stewardsAssigned: text('stewards_assigned').notNull().default(''),
    deliveryLabel: text('delivery_label'),
    tableSetup: jsonb('table_setup').$type<WaiterSetupSheet['tableSetup']>().notNull(),
    receptionSetup: jsonb('reception_setup')
      .$type<WaiterSetupSheet['receptionSetup']>()
      .notNull(),
    coffeeTableSetup: jsonb('coffee_table_setup')
      .$type<WaiterSetupSheet['coffeeTableSetup']>()
      .notNull(),
    cakeAndDessertsSetup: jsonb('cake_and_desserts_setup')
      .$type<WaiterSetupSheet['cakeAndDessertsSetup']>()
      .notNull(),
    brideGroomTableSetup: jsonb('bride_groom_table_setup')
      .$type<WaiterSetupSheet['brideGroomTableSetup']>()
      .notNull(),
    lateNightSnackSetup: jsonb('late_night_snack_setup')
      .$type<WaiterSetupSheet['lateNightSnackSetup']>()
      .notNull(),
    maitreInstructions: jsonb('maitre_instructions')
      .$type<WaiterSetupSheet['maitreInstructions']>()
      .notNull(),
    danceFloorBar: jsonb('dance_floor_bar')
      .$type<WaiterSetupSheet['danceFloorBar']>()
      .notNull(),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_waiter_setup_tenant_idx').on(table.tenantId)]
);

export const eventWaiterDrinks = pgTable(
  'event_waiter_drinks',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    included: boolean('included').notNull().default(false),
    isManualOverride: boolean('is_manual_override').notNull().default(false),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityUnitId: text('quantity_unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    quantityReason: text('quantity_reason'),
    hasOperator: boolean('has_operator'),
    sparklingMode: text('sparkling_mode'),
    sparklingToastGuests: integer('sparkling_toast_guests'),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_waiter_drinks_tenant_event_idx').on(table.tenantId, table.eventId)]
);

export const eventWaiterAttachments = pgTable(
  'event_waiter_attachments',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    contentBase64: text('content_base64').notNull(),
    uploadedBy: text('uploaded_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_waiter_attach_tenant_event_idx').on(table.tenantId, table.eventId)]
);

// 5.7 Conferência Final de Evento
export const eventFinalConferences = pgTable(
  'event_final_conferences',
  {
    eventId: text('event_id')
      .primaryKey()
      .references(() => events.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventStartedAt: text('event_started_at'),
    contractEndsAt: text('contract_ends_at'),
    conferenceTime: text('conference_time'),
    elcioTeamResponsible: text('elcio_team_responsible'),
    cerimonialCheckerName: text('cerimonial_checker_name'),
    maitreSignature: jsonb('maitre_signature').$type<DigitalSignatureCapture | null>(),
    cerimonialSignature: jsonb('cerimonial_signature').$type<DigitalSignatureCapture | null>(),
    breakages: jsonb('breakages').$type<FinalConferenceBreakageItem[]>().notNull().default([]),
    extraHoursWaiters: jsonb('extra_hours_waiters')
      .$type<{
        hours: number | null;
        waitersCount: number | null;
        hourlyRate: number | null;
        subtotal: number | null;
        checkerSignature?: string;
      }>()
      .notNull(),
    extraHoursDrinks: jsonb('extra_hours_drinks')
      .$type<{
        hours: number | null;
        hourlyRate: number | null;
        subtotal: number | null;
        checkerSignature?: string;
      }>()
      .notNull(),
    leftoverDrinks: jsonb('leftover_drinks')
      .$type<FinalConferenceDrinkLeftover[]>()
      .notNull()
      .default([]),
    extraMaterialsReturn: jsonb('extra_materials_return')
      .$type<FinalConferenceReturnItem[]>()
      .notNull()
      .default([]),
    photoInstruction: text('photo_instruction').notNull(),
    photoSentConfirmed: boolean('photo_sent_confirmed').notNull().default(false),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('evt_final_conf_tenant_idx').on(table.tenantId)]
);
