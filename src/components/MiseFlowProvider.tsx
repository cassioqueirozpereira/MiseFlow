'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildInitialDatabaseState } from '@/data/seedData';
import { MiseFlowRepository } from '@/repositories/MiseFlowRepository';
import {
  createEventOnServer,
  deleteEventOnServer,
  deleteWaiterAttachmentOnServer,
  duplicatePackageOnServer,
  fetchAuthSession,
  fetchServerState,
  importBackupOnServer,
  logoutOnServer,
  resetServerSeed,
  swapEventDishOnServer,
  updateEventOnServer,
  updateEventSheetOnServer,
  updateSettingsOnServer,
  uploadWaiterAttachmentOnServer,
  upsertClientOnServer,
  upsertDishOnServer,
  upsertPackageOnServer,
  upsertPreparationOnServer,
  upsertProductOnServer,
  type AuthSessionStatus,
  type SheetUpdatePayload,
} from '@/repositories/ServerApiClient';
import { LocalStorageAdapter } from '@/repositories/StorageAdapter';
import {
  createEventWithSheets,
  generateUniqueId,
  regenerateEventSheets,
  swapEventMenuDish,
  type CreateEventInput,
} from '@/services/EventService';
import type { SheetCatalogContext } from '@/services/SheetGeneratorService';
import type {
  AppSettingsCatalog,
  Client,
  Dish,
  DishCourseCategory,
  MenuPackage,
  MiseFlowDatabaseState,
  MiseFlowEvent,
  Preparation,
  Product,
  WaiterChecklistAttachmentMeta,
  WaiterSetupSheet,
} from '@/types';

export type ModulePermissionKey =
  | 'events_write'
  | 'catalog_write'
  | 'settings'
  | 'users'
  | 'backup_import';

interface MiseFlowContextValue {
  db: MiseFlowDatabaseState;
  isHydrated: boolean;
  isSaving: boolean;
  lastSavedAt: string | null;
  persistenceMode: 'postgres-api' | 'localStorage';
  lastSyncError: string | null;
  auth: AuthSessionStatus;
  refreshSessionAndState: () => Promise<void>;
  logout: () => Promise<void>;
  canAccessModule: (key: ModulePermissionKey) => boolean;
  catalogContext: SheetCatalogContext;
  // Eventos & Clientes
  createEvent: (input: Omit<CreateEventInput, 'clientId'> & { clientId?: string }) => Promise<MiseFlowEvent>;
  updateEvent: (
    event: MiseFlowEvent,
    regenerateSheets?: boolean,
    auditSummary?: string,
    replaceContractPackage?: boolean
  ) => Promise<MiseFlowEvent>;
  deleteEvent: (eventId: string) => Promise<void>;
  updateWaiterSetupSheet: (
    eventId: string,
    setup: WaiterSetupSheet,
    auditSummary?: string
  ) => Promise<MiseFlowEvent>;
  uploadWaiterAttachment: (
    eventId: string,
    payload: {
      fileName: string;
      mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
      contentBase64: string;
    }
  ) => Promise<WaiterChecklistAttachmentMeta>;
  deleteWaiterAttachment: (eventId: string, attachmentId: string) => Promise<void>;
  swapEventDish: (
    eventId: string,
    courseCategory: DishCourseCategory,
    originalDishId: string,
    replacementDishId: string,
    replacementSourcePackageId: string,
    note?: string
  ) => Promise<MiseFlowEvent>;
  upsertClient: (client: Client) => Promise<void>;
  // Pacotes & Cardápios
  upsertPackage: (pkg: MenuPackage) => Promise<void>;
  duplicatePackage: (packageId: string, newName: string) => Promise<MenuPackage>;
  upsertDish: (dish: Dish) => Promise<void>;
  // Produtos, Preparações & Configurações
  upsertProduct: (product: Product) => Promise<void>;
  upsertPreparation: (prep: Preparation) => Promise<void>;
  updateSettings: (settings: AppSettingsCatalog) => Promise<void>;
  // Backup & Recuperação
  exportBackup: () => string;
  importBackup: (rawJson: string) => Promise<{ checksumVerified: boolean }>;
  resetDemoData: () => Promise<void>;
}

const MiseFlowContext = createContext<MiseFlowContextValue | null>(null);

const repository = new MiseFlowRepository(
  buildInitialDatabaseState,
  new LocalStorageAdapter()
);

export function MiseFlowProvider({ children }: { children: React.ReactNode }) {
  // Inicializa com estado determinístico para SSR e hidrata do localStorage no cliente
  const [db, setDb] = useState<MiseFlowDatabaseState>(() => buildInitialDatabaseState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [persistenceMode, setPersistenceMode] = useState<'postgres-api' | 'localStorage'>(
    'localStorage'
  );
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthSessionStatus>({
    configured: false,
    needsBootstrap: false,
    authenticated: false,
    user: null,
  });

  const resolveHydrationSnapshot = useCallback(async (): Promise<{
    mode: 'postgres-api' | 'localStorage';
    auth: AuthSessionStatus;
    state: MiseFlowDatabaseState | null;
  }> => {
    try {
      const sessionStatus = await fetchAuthSession();
      if (sessionStatus.configured) {
        const serverState = sessionStatus.authenticated ? await fetchServerState() : null;
        return { mode: 'postgres-api', auth: sessionStatus, state: serverState };
      }
    } catch {
      // Fallback seguro para localStorage sem apagar nem sobrescrever dados locais
    }

    const loaded = await repository.initialize();
    return {
      mode: 'localStorage',
      auth: { configured: false, needsBootstrap: false, authenticated: false, user: null },
      state: loaded,
    };
  }, []);

  useEffect(() => {
    let active = true;
    resolveHydrationSnapshot().then((snapshot) => {
      if (!active) return;
      setAuth(snapshot.auth);
      setPersistenceMode(snapshot.mode);
      if (snapshot.state) {
        setDb(snapshot.state);
        setLastSavedAt(snapshot.state.lastUpdatedAt);
      }
      setLastSyncError(null);
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [resolveHydrationSnapshot]);

  const refreshSessionAndState = useCallback(async () => {
    const snapshot = await resolveHydrationSnapshot();
    setAuth(snapshot.auth);
    setPersistenceMode(snapshot.mode);
    if (snapshot.state) {
      setDb(snapshot.state);
      setLastSavedAt(snapshot.state.lastUpdatedAt);
    }
    setLastSyncError(null);
    setIsHydrated(true);
  }, [resolveHydrationSnapshot]);

  const logout = useCallback(async () => {
    if (persistenceMode === 'postgres-api') {
      await logoutOnServer();
      setAuth((prev) => ({ ...prev, authenticated: false, user: null }));
    }
  }, [persistenceMode]);

  const canAccessModule = useCallback(
    (key: ModulePermissionKey) => {
      if (persistenceMode !== 'postgres-api') {
        return key !== 'users';
      }
      const role = auth.user?.role;
      if (!role) return false;
      if (role === 'admin') return true;
      if (role === 'chef') {
        return key === 'events_write' || key === 'catalog_write';
      }
      return false;
    },
    [persistenceMode, auth.user?.role]
  );

  const persistState = useCallback(async (nextState: MiseFlowDatabaseState) => {
    setIsSaving(true);
    setLastSyncError(null);
    try {
      const saved = await repository.saveDatabase(nextState);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar dados.';
      setLastSyncError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  }, []);

  const runServerMutation = useCallback(async <T,>(task: () => Promise<T>): Promise<T> => {
    setIsSaving(true);
    setLastSyncError(null);
    try {
      return await task();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro de sincronização com o servidor.';
      setLastSyncError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  }, []);

  const catalogContext = useMemo<SheetCatalogContext>(
    () => ({
      settings: db.settings,
      products: db.products,
      preparations: db.preparations,
      meatCuts: db.meatCuts,
      dishes: db.dishes,
    }),
    [db.settings, db.products, db.preparations, db.meatCuts, db.dishes]
  );

  const createEvent = useCallback(
    async (input: Omit<CreateEventInput, 'clientId'> & { clientId?: string }) => {
      if (persistenceMode === 'postgres-api') {
        return runServerMutation(async () => {
          const { event, client } = await createEventOnServer({
            id: input.id,
            code: input.code,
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
            staffGuestsCount: input.staffGuestsCount,
            status: input.status,
            contractPackageId: input.contractPackage.id,
            selections: input.selections,
            removedDishIds: input.removedDishIds,
            variables: input.variables,
          });
          setDb((prev) => {
            const clientExists = prev.clients.some((c) => c.id === client.id);
            return {
              ...prev,
              lastUpdatedAt: event.updatedAt,
              clients: clientExists
                ? prev.clients.map((c) => (c.id === client.id ? client : c))
                : [...prev.clients, client],
              events: [...prev.events, event],
            };
          });
          setLastSavedAt(event.updatedAt);
          return event;
        });
      }

      const nowIso = new Date().toISOString();
      let clientId = input.clientId;
      let nextClients = db.clients;

      if (!clientId) {
        const existingClient = db.clients.find(
          (c) =>
            c.name.trim().toLowerCase() === input.clientName.trim().toLowerCase() &&
            c.phone.trim() === input.clientPhone.trim()
        );
        if (existingClient) {
          clientId = existingClient.id;
        } else {
          clientId = generateUniqueId('cli');
          const newClient: Client = {
            id: clientId,
            name: input.clientName.trim(),
            phone: input.clientPhone.trim(),
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          nextClients = [...db.clients, newClient];
        }
      }

      const newEvent = createEventWithSheets(
        {
          ...input,
          clientId,
          timestamp: nowIso,
        },
        catalogContext
      );

      const nextState: MiseFlowDatabaseState = {
        ...db,
        clients: nextClients,
        events: [...db.events, newEvent],
      };
      await persistState(nextState);
      return newEvent;
    },
    [db, catalogContext, persistState, persistenceMode, runServerMutation]
  );

  const updateEvent = useCallback(
    async (
      event: MiseFlowEvent,
      shouldRegenerateSheets = false,
      auditSummary?: string,
      replaceContractPackage = false
    ) => {
      if (persistenceMode === 'postgres-api') {
        return runServerMutation(async () => {
          let saved: MiseFlowEvent;

          const current = db.events.find((e) => e.id === event.id);
          const hasOnlySheetChanges = Boolean(
            current &&
              current.status === event.status &&
              current.name === event.name &&
              current.code === event.code &&
              current.clientId === event.clientId &&
              current.date === event.date &&
              current.startTime === event.startTime &&
              current.endTime === event.endTime &&
              current.venueName === event.venueName &&
              current.venueAddress === event.venueAddress &&
              current.eventTypeId === event.eventTypeId &&
              current.notes === event.notes &&
              current.adultsCount === event.adultsCount &&
              current.childrenCount === event.childrenCount &&
              current.specialGuestsCount === event.specialGuestsCount &&
              current.staffGuestsCount === event.staffGuestsCount &&
              current.contractPackageId === event.contractPackageId &&
              JSON.stringify(current.variables) === JSON.stringify(event.variables) &&
              JSON.stringify(current.contractSnapshot) === JSON.stringify(event.contractSnapshot)
          );

          // Usa endpoint granular por ficha (/sheets) para perfil operacional ou edições exclusivas de ficha
          if (
            !shouldRegenerateSheets &&
            !replaceContractPackage &&
            (auth.user?.role === 'operational' || hasOnlySheetChanges)
          ) {
            const expectedVersion = current?.version ?? event.version;
            const sheetPayloads: SheetUpdatePayload[] = [];
            const prevSheets = current?.operationalSheets;
            const nextSheets = event.operationalSheets;

            if (!prevSheets || JSON.stringify(prevSheets.production) !== JSON.stringify(nextSheets.production)) {
              sheetPayloads.push({ sheetType: 'production', items: nextSheets.production, expectedVersion, auditSummary });
            }
            if (
              !prevSheets ||
              JSON.stringify(prevSheets.meats) !== JSON.stringify(nextSheets.meats) ||
              prevSheets.meatDepartureForecast !== nextSheets.meatDepartureForecast
            ) {
              sheetPayloads.push({
                sheetType: 'meats',
                items: nextSheets.meats,
                meatDepartureForecast: nextSheets.meatDepartureForecast,
                expectedVersion,
                auditSummary,
              });
            }
            if (!prevSheets || JSON.stringify(prevSheets.dryGoods) !== JSON.stringify(nextSheets.dryGoods)) {
              sheetPayloads.push({ sheetType: 'dryGoods', items: nextSheets.dryGoods, expectedVersion, auditSummary });
            }
            if (!prevSheets || JSON.stringify(prevSheets.coldChamber) !== JSON.stringify(nextSheets.coldChamber)) {
              sheetPayloads.push({ sheetType: 'coldChamber', items: nextSheets.coldChamber, expectedVersion, auditSummary });
            }
            if (!prevSheets || JSON.stringify(prevSheets.hortifruti) !== JSON.stringify(nextSheets.hortifruti)) {
              sheetPayloads.push({ sheetType: 'hortifruti', items: nextSheets.hortifruti, expectedVersion, auditSummary });
            }
            if (!prevSheets || JSON.stringify(prevSheets.tableware) !== JSON.stringify(nextSheets.tableware)) {
              sheetPayloads.push({ sheetType: 'tableware', items: nextSheets.tableware, expectedVersion, auditSummary });
            }
            if (!prevSheets || JSON.stringify(prevSheets.waiterSetup) !== JSON.stringify(nextSheets.waiterSetup)) {
              sheetPayloads.push({ sheetType: 'waiterSetup', setup: nextSheets.waiterSetup, expectedVersion, auditSummary });
            }
            if (!prevSheets || JSON.stringify(prevSheets.finalConference) !== JSON.stringify(nextSheets.finalConference)) {
              sheetPayloads.push({ sheetType: 'finalConference', conference: nextSheets.finalConference, expectedVersion, auditSummary });
            }

            if (sheetPayloads.length > 0) {
              let latest = event;
              let nextVer = expectedVersion;
              for (const payload of sheetPayloads) {
                latest = await updateEventSheetOnServer(event.id, {
                  ...payload,
                  expectedVersion: nextVer,
                });
                nextVer = latest.version;
              }
              saved = latest;
            } else {
              saved = await updateEventOnServer(
                event,
                shouldRegenerateSheets,
                auditSummary,
                replaceContractPackage
              );
            }
          } else {
            saved = await updateEventOnServer(
              event,
              shouldRegenerateSheets,
              auditSummary,
              replaceContractPackage
            );
          }

          setDb((prev) => ({
            ...prev,
            lastUpdatedAt: saved.updatedAt,
            events: prev.events.map((e) => (e.id === saved.id ? saved : e)),
          }));
          setLastSavedAt(saved.updatedAt);
          return saved;
        });
      }

      const nowIso = new Date().toISOString();
      let finalEvent = structuredClone(event);
      if (shouldRegenerateSheets) {
        finalEvent = regenerateEventSheets(
          finalEvent,
          catalogContext,
          auditSummary ?? 'Evento atualizado e fichas operacionais sincronizadas.',
          { replaceContractPackage }
        );
      } else if (auditSummary) {
        finalEvent.auditLog.push({
          id: generateUniqueId('aud'),
          timestamp: nowIso,
          action: 'evento_atualizado',
          summary: auditSummary,
        });
        finalEvent.updatedAt = nowIso;
      } else {
        finalEvent.updatedAt = nowIso;
      }

      const nextEvents = db.events.map((e) => (e.id === finalEvent.id ? finalEvent : e));
      await persistState({ ...db, events: nextEvents });
      return finalEvent;
    },
    [db, catalogContext, persistState, persistenceMode, runServerMutation, auth.user?.role]
  );

  const deleteEvent = useCallback(
    async (eventId: string) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const current = db.events.find((e) => e.id === eventId);
          await deleteEventOnServer(eventId, current?.version);
          const nowIso = new Date().toISOString();
          setDb((prev) => ({
            ...prev,
            lastUpdatedAt: nowIso,
            events: prev.events.filter((e) => e.id !== eventId),
          }));
          setLastSavedAt(nowIso);
        });
        return;
      }

      const nextEvents = db.events.filter((e) => e.id !== eventId);
      await persistState({ ...db, events: nextEvents });
    },
    [db, persistState, persistenceMode, runServerMutation]
  );

  const updateWaiterSetupSheet = useCallback(
    async (eventId: string, setup: WaiterSetupSheet, auditSummary?: string) => {
      if (persistenceMode === 'postgres-api') {
        return runServerMutation(async () => {
          const current = db.events.find((e) => e.id === eventId);
          const saved = await updateEventSheetOnServer(eventId, {
            sheetType: 'waiterSetup',
            setup,
            expectedVersion: current?.version,
            auditSummary,
          });
          setDb((prev) => ({
            ...prev,
            lastUpdatedAt: saved.updatedAt,
            events: prev.events.map((e) => (e.id === saved.id ? saved : e)),
          }));
          setLastSavedAt(saved.updatedAt);
          return saved;
        });
      }

      const target = db.events.find((e) => e.id === eventId);
      if (!target) {
        throw new Error('Evento não encontrado.');
      }
      const nowIso = new Date().toISOString();
      const updatedEvent: MiseFlowEvent = {
        ...target,
        updatedAt: nowIso,
        operationalSheets: {
          ...target.operationalSheets,
          waiterSetup: setup,
        },
        ...(auditSummary
          ? {
              auditLog: [
                ...target.auditLog,
                {
                  id: generateUniqueId('aud'),
                  timestamp: nowIso,
                  action: 'evento_atualizado' as const,
                  summary: auditSummary,
                },
              ],
            }
          : {}),
      };
      await persistState({
        ...db,
        events: db.events.map((e) => (e.id === eventId ? updatedEvent : e)),
      });
      return updatedEvent;
    },
    [db, persistState, persistenceMode, runServerMutation]
  );

  const uploadWaiterAttachment = useCallback(
    async (
      eventId: string,
      payload: {
        fileName: string;
        mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
        contentBase64: string;
      }
    ) => {
      if (persistenceMode !== 'postgres-api') {
        throw new Error('Upload de anexos requer conexão ativa com o servidor PostgreSQL.');
      }
      return runServerMutation(async () => {
        const attachment = await uploadWaiterAttachmentOnServer(eventId, payload);
        const nowIso = new Date().toISOString();
        setDb((prev) => ({
          ...prev,
          lastUpdatedAt: nowIso,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  operationalSheets: {
                    ...e.operationalSheets,
                    waiterSetup: {
                      ...e.operationalSheets.waiterSetup,
                      attachments: [
                        ...(e.operationalSheets.waiterSetup.attachments ?? []),
                        attachment,
                      ],
                    },
                  },
                }
              : e
          ),
        }));
        return attachment;
      });
    },
    [persistenceMode, runServerMutation]
  );

  const deleteWaiterAttachment = useCallback(
    async (eventId: string, attachmentId: string) => {
      if (persistenceMode !== 'postgres-api') {
        throw new Error('Exclusão de anexos requer conexão ativa com o servidor PostgreSQL.');
      }
      await runServerMutation(async () => {
        await deleteWaiterAttachmentOnServer(eventId, attachmentId);
        const nowIso = new Date().toISOString();
        setDb((prev) => ({
          ...prev,
          lastUpdatedAt: nowIso,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  operationalSheets: {
                    ...e.operationalSheets,
                    waiterSetup: {
                      ...e.operationalSheets.waiterSetup,
                      attachments: (e.operationalSheets.waiterSetup.attachments ?? []).filter(
                        (a) => a.id !== attachmentId
                      ),
                    },
                  },
                }
              : e
          ),
        }));
      });
    },
    [persistenceMode, runServerMutation]
  );

  const swapEventDish = useCallback(
    async (
      eventId: string,
      courseCategory: DishCourseCategory,
      originalDishId: string,
      replacementDishId: string,
      replacementSourcePackageId: string,
      note?: string
    ) => {
      const target = db.events.find((e) => e.id === eventId);
      if (!target) {
        throw new Error('Evento não encontrado.');
      }

      if (persistenceMode === 'postgres-api') {
        return runServerMutation(async () => {
          const updated = await swapEventDishOnServer(eventId, {
            courseCategory,
            originalDishId,
            replacementDishId,
            replacementSourcePackageId,
            note,
            expectedVersion: target.version,
          });
          setDb((prev) => ({
            ...prev,
            lastUpdatedAt: updated.updatedAt,
            events: prev.events.map((e) => (e.id === eventId ? updated : e)),
          }));
          setLastSavedAt(updated.updatedAt);
          return updated;
        });
      }

      const updated = swapEventMenuDish(
        target,
        courseCategory,
        originalDishId,
        replacementDishId,
        replacementSourcePackageId,
        catalogContext,
        note
      );
      const nextEvents = db.events.map((e) => (e.id === eventId ? updated : e));
      await persistState({ ...db, events: nextEvents });
      return updated;
    },
    [db, catalogContext, persistState, persistenceMode, runServerMutation]
  );

  const upsertClient = useCallback(
    async (client: Client) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const saved = await upsertClientOnServer(client);
          setDb((prev) => {
            const exists = prev.clients.some((c) => c.id === saved.id);
            return {
              ...prev,
              lastUpdatedAt: saved.updatedAt,
              clients: exists
                ? prev.clients.map((c) => (c.id === saved.id ? saved : c))
                : [...prev.clients, saved],
            };
          });
          setLastSavedAt(saved.updatedAt);
        });
        return;
      }

      const saved = await repository.upsertClient(db, client);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
    },
    [db, persistenceMode, runServerMutation]
  );

  const upsertPackage = useCallback(
    async (pkg: MenuPackage) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const saved = await upsertPackageOnServer(pkg);
          setDb((prev) => {
            const exists = prev.packages.some((p) => p.id === saved.id);
            return {
              ...prev,
              lastUpdatedAt: saved.updatedAt,
              packages: exists
                ? prev.packages.map((p) => (p.id === saved.id ? saved : p))
                : [...prev.packages, saved],
            };
          });
          setLastSavedAt(saved.updatedAt);
        });
        return;
      }

      const saved = await repository.upsertPackage(db, pkg);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
    },
    [db, persistenceMode, runServerMutation]
  );

  const duplicatePackage = useCallback(
    async (packageId: string, newName: string) => {
      if (persistenceMode === 'postgres-api') {
        return runServerMutation(async () => {
          const copy = await duplicatePackageOnServer(packageId, newName);
          setDb((prev) => ({
            ...prev,
            lastUpdatedAt: copy.updatedAt,
            packages: [...prev.packages, copy],
          }));
          setLastSavedAt(copy.updatedAt);
          return copy;
        });
      }

      const source = db.packages.find((p) => p.id === packageId);
      if (!source) throw new Error('Pacote de origem não encontrado.');
      const nowIso = new Date().toISOString();
      const copy: MenuPackage = {
        ...structuredClone(source),
        id: generateUniqueId('pkg'),
        slug: `${source.slug}_copy_${Date.now().toString(36)}`,
        name: newName.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const saved = await repository.upsertPackage(db, copy);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
      return copy;
    },
    [db, persistenceMode, runServerMutation]
  );

  const upsertDish = useCallback(
    async (dish: Dish) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const saved = await upsertDishOnServer(dish);
          const nowIso = new Date().toISOString();
          setDb((prev) => {
            const exists = prev.dishes.some((d) => d.id === saved.id);
            return {
              ...prev,
              lastUpdatedAt: nowIso,
              dishes: exists
                ? prev.dishes.map((d) => (d.id === saved.id ? saved : d))
                : [...prev.dishes, saved],
            };
          });
          setLastSavedAt(nowIso);
        });
        return;
      }

      const saved = await repository.upsertDish(db, dish);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
    },
    [db, persistenceMode, runServerMutation]
  );

  const upsertProduct = useCallback(
    async (product: Product) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const saved = await upsertProductOnServer(product);
          const nowIso = new Date().toISOString();
          setDb((prev) => {
            const exists = prev.products.some((p) => p.id === saved.id);
            return {
              ...prev,
              lastUpdatedAt: nowIso,
              products: exists
                ? prev.products.map((p) => (p.id === saved.id ? saved : p))
                : [...prev.products, saved],
            };
          });
          setLastSavedAt(nowIso);
        });
        return;
      }

      const saved = await repository.upsertProduct(db, product);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
    },
    [db, persistenceMode, runServerMutation]
  );

  const upsertPreparation = useCallback(
    async (prep: Preparation) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const saved = await upsertPreparationOnServer(prep);
          const nowIso = new Date().toISOString();
          setDb((prev) => {
            const exists = prev.preparations.some((p) => p.id === saved.id);
            return {
              ...prev,
              lastUpdatedAt: nowIso,
              preparations: exists
                ? prev.preparations.map((p) => (p.id === saved.id ? saved : p))
                : [...prev.preparations, saved],
            };
          });
          setLastSavedAt(nowIso);
        });
        return;
      }

      const saved = await repository.upsertPreparation(db, prep);
      setDb(saved);
      setLastSavedAt(saved.lastUpdatedAt);
    },
    [db, persistenceMode, runServerMutation]
  );

  const updateSettings = useCallback(
    async (settings: AppSettingsCatalog) => {
      if (persistenceMode === 'postgres-api') {
        await runServerMutation(async () => {
          const saved = await updateSettingsOnServer(settings);
          const nowIso = new Date().toISOString();
          setDb((prev) => ({
            ...prev,
            lastUpdatedAt: nowIso,
            settings: saved,
          }));
          setLastSavedAt(nowIso);
        });
        return;
      }

      await persistState({ ...db, settings: structuredClone(settings) });
    },
    [db, persistState, persistenceMode, runServerMutation]
  );

  const exportBackup = useCallback(() => repository.exportJson(db), [db]);

  const importBackup = useCallback(
    async (rawJson: string) => {
      if (persistenceMode === 'postgres-api') {
        return runServerMutation(async () => {
          const result = await importBackupOnServer(rawJson);
          setDb(result.state);
          setLastSavedAt(result.state.lastUpdatedAt);
          return { checksumVerified: result.checksumVerified };
        });
      }

      const result = await repository.importJson(rawJson);
      setDb(result.state);
      setLastSavedAt(result.state.lastUpdatedAt);
      return { checksumVerified: result.checksumVerified };
    },
    [persistenceMode, runServerMutation]
  );

  const resetDemoData = useCallback(async () => {
    if (persistenceMode === 'postgres-api') {
      await runServerMutation(async () => {
        const seeded = await resetServerSeed();
        setDb(seeded);
        setLastSavedAt(seeded.lastUpdatedAt);
      });
      return;
    }

    const seeded = await repository.resetToSeed();
    setDb(seeded);
    setLastSavedAt(seeded.lastUpdatedAt);
  }, [persistenceMode, runServerMutation]);

  const value: MiseFlowContextValue = {
    db,
    isHydrated,
    isSaving,
    lastSavedAt,
    persistenceMode,
    lastSyncError,
    auth,
    refreshSessionAndState,
    logout,
    canAccessModule,
    catalogContext,
    createEvent,
    updateEvent,
    deleteEvent,
    updateWaiterSetupSheet,
    uploadWaiterAttachment,
    deleteWaiterAttachment,
    swapEventDish,
    upsertClient,
    upsertPackage,
    duplicatePackage,
    upsertDish,
    upsertProduct,
    upsertPreparation,
    updateSettings,
    exportBackup,
    importBackup,
    resetDemoData,
  };

  return <MiseFlowContext.Provider value={value}>{children}</MiseFlowContext.Provider>;
}

export function useMiseFlow(): MiseFlowContextValue {
  const ctx = useContext(MiseFlowContext);
  if (!ctx) {
    throw new Error('useMiseFlow deve ser usado dentro de MiseFlowProvider.');
  }
  return ctx;
}
