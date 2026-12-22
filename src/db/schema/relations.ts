import { relations } from 'drizzle-orm';
import {
  meatCuts,
  preparationIngredients,
  preparations,
  products,
  units,
} from './catalogAndSettings';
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
  events,
  eventTablewareItems,
  eventVariables,
  eventWaiterDrinks,
  eventWaiterAttachments,
  eventWaiterSetups,
} from './eventsAndSheets';
import {
  dishMeats,
  dishPreparations,
  dishProducts,
  dishes,
  menuPackages,
  packageCategoryRules,
  packageRuleDishes,
} from './menusAndPackages';
import { sessions, tenants, userInvitations, users } from './tenantsAndAuth';

export const tenantsRelations = relations(tenants, ({ many }) => ({
  users: many(users),
  clients: many(clients),
  events: many(events),
  packages: many(menuPackages),
  products: many(products),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  tenant: one(tenants, { fields: [users.tenantId], references: [tenants.id] }),
  sessions: many(sessions),
  invitationsSent: many(userInvitations),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  tenant: one(tenants, { fields: [sessions.tenantId], references: [tenants.id] }),
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const productsRelations = relations(products, ({ one }) => ({
  tenant: one(tenants, { fields: [products.tenantId], references: [tenants.id] }),
  defaultUnit: one(units, { fields: [products.defaultUnitId], references: [units.id] }),
}));

export const preparationsRelations = relations(preparations, ({ one, many }) => ({
  tenant: one(tenants, { fields: [preparations.tenantId], references: [tenants.id] }),
  defaultUnit: one(units, { fields: [preparations.defaultUnitId], references: [units.id] }),
  ingredients: many(preparationIngredients),
}));

export const dishesRelations = relations(dishes, ({ many }) => ({
  preparations: many(dishPreparations),
  products: many(dishProducts),
  meats: many(dishMeats),
}));

export const menuPackagesRelations = relations(menuPackages, ({ one, many }) => ({
  tenant: one(tenants, { fields: [menuPackages.tenantId], references: [tenants.id] }),
  categoryRules: many(packageCategoryRules),
}));

export const packageCategoryRulesRelations = relations(packageCategoryRules, ({ one, many }) => ({
  menuPackage: one(menuPackages, {
    fields: [packageCategoryRules.packageId],
    references: [menuPackages.id],
  }),
  ruleDishes: many(packageRuleDishes),
}));

export const clientsRelations = relations(clients, ({ one, many }) => ({
  tenant: one(tenants, { fields: [clients.tenantId], references: [tenants.id] }),
  events: many(events),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  tenant: one(tenants, { fields: [events.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [events.clientId], references: [clients.id] }),
  contractPackage: one(menuPackages, {
    fields: [events.contractPackageId],
    references: [menuPackages.id],
  }),
  contractSnapshot: one(eventContractSnapshots, {
    fields: [events.id],
    references: [eventContractSnapshots.eventId],
  }),
  variables: one(eventVariables, {
    fields: [events.id],
    references: [eventVariables.eventId],
  }),
  menuSelections: many(eventMenuSelections),
  productionItems: many(eventProductionItems),
  meatItems: many(eventMeatItems),
  dryItems: many(eventDryItems),
  coldItems: many(eventColdItems),
  hortifrutiItems: many(eventHortifrutiItems),
  tablewareItems: many(eventTablewareItems),
  waiterSetup: one(eventWaiterSetups, {
    fields: [events.id],
    references: [eventWaiterSetups.eventId],
  }),
  waiterDrinks: many(eventWaiterDrinks),
  waiterAttachments: many(eventWaiterAttachments),
  finalConference: one(eventFinalConferences, {
    fields: [events.id],
    references: [eventFinalConferences.eventId],
  }),
  auditLogs: many(eventAuditLogs),
}));

export const meatCutsRelations = relations(meatCuts, ({ one }) => ({
  product: one(products, { fields: [meatCuts.productId], references: [products.id] }),
  defaultUnit: one(units, { fields: [meatCuts.defaultUnitId], references: [units.id] }),
}));
