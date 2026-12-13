import {
  boolean,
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
import { meatCuts, preparations, products } from './catalogAndSettings';
import { tenants } from './tenantsAndAuth';

export const dishCourseCategoryEnum = pgEnum('dish_course_category', [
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

export const dishes = pgTable(
  'dishes',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    courseCategory: dishCourseCategoryEnum('course_category').notNull(),
    requiresFreezer: boolean('requires_freezer').notNull().default(false),
    tags: jsonb('tags').$type<string[]>(),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('dishes_tenant_category_idx').on(table.tenantId, table.courseCategory),
    index('dishes_tenant_name_idx').on(table.tenantId, table.name),
  ]
);

export const dishPreparations = pgTable(
  'dish_preparations',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    preparationId: text('preparation_id')
      .notNull()
      .references(() => preparations.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.dishId, table.preparationId] }),
    index('dish_preps_tenant_idx').on(table.tenantId),
  ]
);

export const dishProducts = pgTable(
  'dish_products',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.dishId, table.productId] }),
    index('dish_products_tenant_idx').on(table.tenantId),
  ]
);

export const dishMeats = pgTable(
  'dish_meats',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    meatCutId: text('meat_cut_id')
      .notNull()
      .references(() => meatCuts.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.dishId, table.meatCutId] }),
    index('dish_meats_tenant_idx').on(table.tenantId),
  ]
);

export const menuPackages = pgTable(
  'menu_packages',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    year: integer('year').notNull(),
    subtitle: text('subtitle').notNull(),
    summary: text('summary').notNull(),
    buffetDishCountLabel: text('buffet_dish_count_label').notNull(),
    waiterPerGuests: integer('waiter_per_guests').notNull().default(20),
    maitrePerGuests: integer('maitre_per_guests'),
    stewardPerGuests: integer('steward_per_guests').notNull().default(100),
    contractHours: integer('contract_hours').notNull().default(8),
    crystalGlassIncluded: boolean('crystal_glass_included').notNull().default(false),
    generalConditions: jsonb('general_conditions').$type<string[]>().notNull().default([]),
    paymentConditions: jsonb('payment_conditions').$type<string[]>().notNull().default([]),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('menu_packages_tenant_slug_uq').on(table.tenantId, table.slug),
    index('menu_packages_tenant_active_idx').on(table.tenantId, table.active),
  ]
);

export const packageCategoryRules = pgTable(
  'package_category_rules',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    packageId: text('package_id')
      .notNull()
      .references(() => menuPackages.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    courseCategory: dishCourseCategoryEnum('course_category').notNull(),
    label: text('label').notNull(),
    selectionLimit: integer('selection_limit').notNull().default(0),
    isIncluded: boolean('is_included').notNull().default(true),
    isOptionalExtra: boolean('is_optional_extra').notNull().default(false),
    extraCostNote: text('extra_cost_note'),
    notes: text('notes'),
  },
  (table) => [
    index('pkg_rules_package_idx').on(table.packageId, table.sortOrder),
    index('pkg_rules_tenant_idx').on(table.tenantId),
  ]
);

export const packageRuleDishes = pgTable(
  'package_rule_dishes',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ruleId: text('rule_id')
      .notNull()
      .references(() => packageCategoryRules.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    isFixed: boolean('is_fixed').notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.ruleId, table.dishId] }),
    index('pkg_rule_dishes_tenant_idx').on(table.tenantId),
  ]
);
