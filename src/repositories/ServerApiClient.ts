import type { CreateEventInput } from '@/services/EventService';
import type {
  AppSettingsCatalog,
  Client,
  DailyConsolidationReport,
  Dish,
  DishCourseCategory,
  MenuPackage,
  MiseFlowDatabaseState,
  MiseFlowEvent,
  Preparation,
  Product,
  WaiterChecklistAttachmentMeta,
} from '@/types';

export type {
  EntityMigrationStats,
  MigrationEntityType,
  MigrationIssue,
  MigrationMode,
  MigrationReport,
  TenantDbCounts,
  TenantIntegritySummary,
} from '@/db/repositories/MigrationRepository';

import type { MigrationMode, MigrationReport, TenantIntegritySummary } from '@/db/repositories/MigrationRepository';

const DEFAULT_TIMEOUT_MS = 15_000;
export const EVENT_CREATE_TIMEOUT_MS = 30_000;
export const EVENT_UPDATE_TIMEOUT_MS = 30_000;
const MIGRATION_TIMEOUT_MS = 45_000;
const RETRY_DELAYS_MS = [150, 450];

export interface HealthResponse {
  ok: boolean;
  configured: boolean;
  persistenceMode: 'postgres' | 'localStorage';
  demoSeedingEnabled: boolean;
  calculationEngineEnabled: boolean;
}

export class ServerApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ServerApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      const payload = (await response.json().catch(() => null)) as
        | { error?: string; code?: string }
        | null;

      // Retry apenas em erros transientes (429 / 5xx) em requisições idempotentes GET
      const method = (init?.method ?? 'GET').toUpperCase();
      const isTransient = response.status === 429 || response.status >= 500;
      if (method === 'GET' && isTransient && attempt < RETRY_DELAYS_MS.length) {
        await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
        continue;
      }

      throw new ServerApiError(
        payload?.error ?? `Falha na comunicação com o servidor (${response.status}).`,
        response.status,
        payload?.code ?? 'HTTP_ERROR'
      );
    } catch (err) {
      lastError = err;
      if (err instanceof ServerApiError) {
        throw err;
      }
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'GET' && attempt < RETRY_DELAYS_MS.length) {
        await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Erro de rede ao acessar servidor.');
}

export async function fetchServerHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health', { cache: 'no-store' });
}

export async function fetchServerState(): Promise<MiseFlowDatabaseState> {
  const res = await requestJson<{ state: MiseFlowDatabaseState }>('/api/state', {
    cache: 'no-store',
  });
  return res.state;
}

export async function saveServerState(state: MiseFlowDatabaseState): Promise<MiseFlowDatabaseState> {
  const res = await requestJson<{ state: MiseFlowDatabaseState }>('/api/state', {
    method: 'PUT',
    body: JSON.stringify(state),
  });
  return res.state;
}

export async function resetServerSeed(): Promise<MiseFlowDatabaseState> {
  const res = await requestJson<{ state: MiseFlowDatabaseState }>('/api/state', {
    method: 'POST',
    body: JSON.stringify({ action: 'reset_seed' }),
  });
  return res.state;
}

export async function createEventOnServer(
  input: Omit<CreateEventInput, 'clientId' | 'contractPackage'> & {
    clientId?: string;
    contractPackageId: string;
  }
): Promise<{ event: MiseFlowEvent; client: Client }> {
  return requestJson<{ event: MiseFlowEvent; client: Client }>(
    '/api/events',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    EVENT_CREATE_TIMEOUT_MS
  );
}

export async function updateEventOnServer(
  event: MiseFlowEvent,
  regenerateSheets = false,
  auditSummary?: string,
  replaceContractPackage = false
): Promise<MiseFlowEvent> {
  const timeoutMs =
    regenerateSheets || replaceContractPackage ? EVENT_UPDATE_TIMEOUT_MS : DEFAULT_TIMEOUT_MS;
  const res = await requestJson<{ event: MiseFlowEvent }>(
    `/api/events/${encodeURIComponent(event.id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        event,
        regenerateSheets,
        auditSummary,
        expectedVersion: event.version,
        replaceContractPackage,
      }),
    },
    timeoutMs
  );
  return res.event;
}

export async function deleteEventOnServer(
  eventId: string,
  expectedVersion?: number
): Promise<void> {
  const query = expectedVersion ? `?expectedVersion=${expectedVersion}` : '';
  await requestJson<{ ok: boolean }>(`/api/events/${encodeURIComponent(eventId)}${query}`, {
    method: 'DELETE',
  });
}

export async function swapEventDishOnServer(
  eventId: string,
  payload: {
    courseCategory: DishCourseCategory;
    originalDishId: string;
    replacementDishId: string;
    replacementSourcePackageId: string;
    note?: string;
    expectedVersion?: number;
  }
): Promise<MiseFlowEvent> {
  const res = await requestJson<{ event: MiseFlowEvent }>(
    `/api/events/${encodeURIComponent(eventId)}/swap-dish`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.event;
}

export async function upsertClientOnServer(client: Client): Promise<Client> {
  const res = await requestJson<{ client: Client }>('/api/clients', {
    method: 'POST',
    body: JSON.stringify(client),
  });
  return res.client;
}

export async function upsertPackageOnServer(pkg: MenuPackage): Promise<MenuPackage> {
  const res = await requestJson<{ pkg: MenuPackage }>('/api/packages', {
    method: 'POST',
    body: JSON.stringify(pkg),
  });
  return res.pkg;
}

export async function duplicatePackageOnServer(
  packageId: string,
  newName: string
): Promise<MenuPackage> {
  const res = await requestJson<{ pkg: MenuPackage }>(
    `/api/packages/${encodeURIComponent(packageId)}/duplicate`,
    {
      method: 'POST',
      body: JSON.stringify({ newName }),
    }
  );
  return res.pkg;
}

export async function upsertDishOnServer(dish: Dish): Promise<Dish> {
  const res = await requestJson<{ dish: Dish }>('/api/dishes', {
    method: 'POST',
    body: JSON.stringify(dish),
  });
  return res.dish;
}

export async function upsertProductOnServer(product: Product): Promise<Product> {
  const res = await requestJson<{ product: Product }>('/api/products', {
    method: 'POST',
    body: JSON.stringify(product),
  });
  return res.product;
}

export async function upsertPreparationOnServer(prep: Preparation): Promise<Preparation> {
  const res = await requestJson<{ preparation: Preparation }>('/api/preparations', {
    method: 'POST',
    body: JSON.stringify(prep),
  });
  return res.preparation;
}

export async function updateSettingsOnServer(
  settings: AppSettingsCatalog
): Promise<AppSettingsCatalog> {
  const res = await requestJson<{ settings: AppSettingsCatalog }>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  return res.settings;
}

export async function importBackupOnServer(rawJson: string): Promise<{
  state: MiseFlowDatabaseState;
  checksumVerified: boolean;
}> {
  return requestJson<{ state: MiseFlowDatabaseState; checksumVerified: boolean }>('/api/backup', {
    method: 'POST',
    body: JSON.stringify({ rawJson }),
  });
}

export async function fetchConsolidationFromServer(
  date: string,
  filterEventIds?: string[]
): Promise<DailyConsolidationReport> {
  const params = new URLSearchParams({ date });
  if (filterEventIds && filterEventIds.length > 0) {
    params.set('eventIds', filterEventIds.join(','));
  }
  const res = await requestJson<{ report: DailyConsolidationReport }>(
    `/api/consolidation?${params.toString()}`,
    { cache: 'no-store' }
  );
  return res.report;
}

export async function uploadWaiterAttachmentOnServer(
  eventId: string,
  payload: {
    fileName: string;
    mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
    contentBase64: string;
  }
): Promise<WaiterChecklistAttachmentMeta> {
  const res = await requestJson<{ attachment: WaiterChecklistAttachmentMeta }>(
    `/api/events/${encodeURIComponent(eventId)}/attachments`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    EVENT_UPDATE_TIMEOUT_MS
  );
  return res.attachment;
}

export async function deleteWaiterAttachmentOnServer(
  eventId: string,
  attachmentId: string
): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/events/${encodeURIComponent(eventId)}/attachments/${encodeURIComponent(attachmentId)}`,
    {
      method: 'DELETE',
    }
  );
}

export type ServerUserRole = 'admin' | 'chef' | 'operational';

export interface ServerSessionUser {
  sessionId: string;
  userId: string;
  tenantId: string;
  tenantName: string;
  name: string;
  email: string;
  role: ServerUserRole;
  expiresAt: string;
}

export interface AuthSessionStatus {
  configured: boolean;
  needsBootstrap: boolean;
  authenticated: boolean;
  user: ServerSessionUser | null;
}

export interface ManagedUserDto {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  email: string;
  role: ServerUserRole;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ManagedInvitationDto {
  id: string;
  tenantId: string;
  email: string;
  role: ServerUserRole;
  invitedByUserId: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface ActiveSessionDto {
  id: string;
  userId: string;
  userAgent: string | null;
  expiresAt: string;
  lastSeenAt: string;
  createdAt: string;
}

export type SheetUpdatePayload =
  | {
      sheetType: 'production';
      items: MiseFlowEvent['operationalSheets']['production'];
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'meats';
      items: MiseFlowEvent['operationalSheets']['meats'];
      meatDepartureForecast?: string;
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'dryGoods';
      items: MiseFlowEvent['operationalSheets']['dryGoods'];
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'coldChamber';
      items: MiseFlowEvent['operationalSheets']['coldChamber'];
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'hortifruti';
      items: MiseFlowEvent['operationalSheets']['hortifruti'];
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'tableware';
      items: MiseFlowEvent['operationalSheets']['tableware'];
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'waiterSetup';
      setup: MiseFlowEvent['operationalSheets']['waiterSetup'];
      expectedVersion?: number;
      auditSummary?: string;
    }
  | {
      sheetType: 'finalConference';
      conference: MiseFlowEvent['operationalSheets']['finalConference'];
      expectedVersion?: number;
      auditSummary?: string;
    };

export async function updateEventSheetOnServer(
  eventId: string,
  payload: SheetUpdatePayload
): Promise<MiseFlowEvent> {
  const res = await requestJson<{ event: MiseFlowEvent }>(
    `/api/events/${encodeURIComponent(eventId)}/sheets`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return res.event;
}

export async function fetchAuthSession(): Promise<AuthSessionStatus> {
  return requestJson<AuthSessionStatus>('/api/auth/session', { cache: 'no-store' });
}

export async function bootstrapAdminOnServer(input: {
  bootstrapToken: string;
  companyName: string;
  adminName: string;
  adminEmail: string;
  password: string;
}): Promise<{ user: ManagedUserDto }> {
  return requestJson<{ user: ManagedUserDto }>('/api/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loginOnServer(input: {
  email: string;
  password: string;
  tenantSlug?: string;
}): Promise<{ authenticated: boolean; user: ServerSessionUser }> {
  return requestJson<{ authenticated: boolean; user: ServerSessionUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function logoutOnServer(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function acceptInviteOnServer(input: {
  token: string;
  name: string;
  password: string;
}): Promise<{ authenticated: boolean; user: ServerSessionUser }> {
  return requestJson<{ authenticated: boolean; user: ServerSessionUser }>(
    '/api/auth/accept-invite',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

export async function fetchUsersDirectoryOnServer(): Promise<{
  users: ManagedUserDto[];
  invitations: ManagedInvitationDto[];
  sessions: ActiveSessionDto[];
}> {
  return requestJson('/api/auth/users', { cache: 'no-store' });
}

export async function createInvitationOnServer(input: {
  email: string;
  role: ServerUserRole;
  expiresInHours?: number;
}): Promise<{ invitation: ManagedInvitationDto; inviteToken: string }> {
  return requestJson('/api/auth/invitations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function revokeInvitationOnServer(invitationId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/auth/invitations/${encodeURIComponent(invitationId)}`,
    { method: 'DELETE' }
  );
}

export async function updateTenantUserOnServer(
  userId: string,
  patch: { name?: string; role?: ServerUserRole; active?: boolean }
): Promise<{ user: ManagedUserDto }> {
  return requestJson(`/api/auth/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function revokeSessionOnServer(
  options: { sessionId?: string; all?: boolean }
): Promise<void> {
  const query = options.all
    ? '?all=true'
    : `?sessionId=${encodeURIComponent(options.sessionId ?? '')}`;
  await requestJson<{ ok: boolean }>(`/api/auth/sessions${query}`, { method: 'DELETE' });
}

export async function inspectPostgresIntegrityOnServer(): Promise<TenantIntegritySummary> {
  const res = await requestJson<{ integrity: TenantIntegritySummary }>('/api/migration', {
    cache: 'no-store',
  });
  return res.integrity;
}

export async function runMigrationOnServer(input: {
  rawJson: string;
  mode?: MigrationMode;
  dryRun?: boolean;
  confirmOverwrite?: boolean;
  includeDemoEvents?: boolean;
  allowPartialSkip?: boolean;
}): Promise<{ report: MigrationReport; rejectedStatus?: number; errorMessage?: string }> {
  const response = await fetch('/api/migration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(MIGRATION_TIMEOUT_MS),
  });

  const payload = (await response.json().catch(() => null)) as
    | { error?: string; code?: string; report?: MigrationReport }
    | null;

  if (response.ok && payload?.report) {
    return { report: payload.report };
  }

  if (response.status === 422 && payload?.report) {
    return {
      report: payload.report,
      rejectedStatus: 422,
      errorMessage: payload.error ?? 'Migração abortada por erros de validação.',
    };
  }

  throw new ServerApiError(
    payload?.error ?? `Falha HTTP ${response.status} na migração`,
    response.status,
    payload?.code ?? 'HTTP_ERROR'
  );
}
