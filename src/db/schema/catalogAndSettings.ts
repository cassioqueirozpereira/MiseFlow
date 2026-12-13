import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tenants } from './tenantsAndAuth';

export const unitGroupEnum = pgEnum('unit_group', [
  'weight',
  'volume',
  'count',
  'container',
  'portion',
]);

export const quantityStatusEnum = pgEnum('quantity_status', [
  'pending',
  'fixed',
  'calculated',
]);

export const productCategoryEnum = pgEnum('product_category', [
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

export const preparationCategoryEnum = pgEnum('preparation_category', [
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

export const noteModuleEnum = pgEnum('note_module', [
  'geral',
  'producao',
  'carnes',
  'seco',
  'camara_fria',
  'loucas',
  'montagem',
  'conferencia_final',
]);

export const units = pgTable(
  'units',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    label: text('label').notNull(),
    pluralLabel: text('plural_label').notNull(),
    group: unitGroupEnum('group').notNull(),
    baseUnitCode: text('base_unit_code'),
    conversionFactorToBase: doublePrecision('conversion_factor_to_base'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('units_tenant_code_uq').on(table.tenantId, table.code),
    index('units_tenant_idx').on(table.tenantId),
  ]
);

export const publicProfiles = pgTable(
  'public_profiles',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull(),
    futureImpactKey: text('future_impact_key'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('public_profiles_tenant_name_uq').on(table.tenantId, table.name),
  ]
);

export const climateConditions = pgTable(
  'climate_conditions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull(),
    futureImpactKey: text('future_impact_key'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('climate_conditions_tenant_name_uq').on(table.tenantId, table.name),
  ]
);

export const eventPeriods = pgTable(
  'event_periods',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull(),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('event_periods_tenant_name_uq').on(table.tenantId, table.name)]
);

export const eventTypes = pgTable(
  'event_types',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('event_types_tenant_name_uq').on(table.tenantId, table.name)]
);

export const safetyMargins = pgTable(
  'safety_margins',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    percentage: doublePrecision('percentage').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    description: text('description'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('safety_margins_tenant_idx').on(table.tenantId)]
);

export const standardNotes = pgTable(
  'standard_notes',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    module: noteModuleEnum('module').notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('standard_notes_tenant_module_idx').on(table.tenantId, table.module)]
);

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: productCategoryEnum('category').notNull(),
    subcategory: text('subcategory'),
    defaultUnitId: text('default_unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    portionSpec: text('portion_spec'),
    variantOptions: jsonb('variant_options').$type<string[]>(),
    sheetTags: jsonb('sheet_tags').$type<string[]>().notNull().default([]),
    notes: text('notes'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('products_tenant_name_uq').on(table.tenantId, table.name),
    index('products_tenant_category_idx').on(table.tenantId, table.category),
    index('products_tenant_active_idx').on(table.tenantId, table.active),
  ]
);

export const meatCuts = pgTable(
  'meat_cuts',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    defaultUnitId: text('default_unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    unitLabel: text('unit_label').notNull(),
    defaultTemperar: boolean('default_temperar').notNull().default(false),
    defaultLevarGrelhado: boolean('default_levar_grelhado').notNull().default(false),
    defaultLevarReserva: boolean('default_levar_reserva').notNull().default(false),
    notes: text('notes'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('meat_cuts_tenant_idx').on(table.tenantId)]
);

export const preparations = pgTable(
  'preparations',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: preparationCategoryEnum('category').notNull(),
    defaultUnitId: text('default_unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    requiresPanType: text('requires_pan_type'),
    contextPlaceholder: text('context_placeholder'),
    yieldAmount: doublePrecision('yield_amount'),
    yieldUnitId: text('yield_unit_id').references(() => units.id, { onDelete: 'set null' }),
    yieldNotes: text('yield_notes'),
    notes: text('notes'),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('preparations_tenant_category_idx').on(table.tenantId, table.category),
    index('preparations_tenant_name_idx').on(table.tenantId, table.name),
  ]
);

export const preparationIngredients = pgTable(
  'preparation_ingredients',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    preparationId: text('preparation_id')
      .notNull()
      .references(() => preparations.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    quantityStatus: quantityStatusEnum('quantity_status').notNull().default('pending'),
    quantityAmount: doublePrecision('quantity_amount'),
    quantityReason: text('quantity_reason'),
    notes: text('notes'),
  },
  (table) => [index('prep_ingredients_prep_idx').on(table.preparationId)]
);

export const preparationProductLinks = pgTable(
  'preparation_product_links',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    preparationId: text('preparation_id')
      .notNull()
      .references(() => preparations.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.preparationId, table.productId] }),
    index('prep_prod_links_tenant_idx').on(table.tenantId),
  ]
);

export const preparationMeatLinks = pgTable(
  'preparation_meat_links',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    preparationId: text('preparation_id')
      .notNull()
      .references(() => preparations.id, { onDelete: 'cascade' }),
    meatCutId: text('meat_cut_id')
      .notNull()
      .references(() => meatCuts.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.preparationId, table.meatCutId] }),
    index('prep_meat_links_tenant_idx').on(table.tenantId),
  ]
);
