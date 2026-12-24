import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { shouldLoadDemoEventsInDb } from '@/db/env';
import {
  DuplicateEntityError,
  EntityNotFoundError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthenticatedError,
} from '@/db/repositories/errors';
import { initializeTenantDatabase } from '@/db/repositories/StateAndBackupRepository';
import {
  DEFAULT_TENANT_ID,
  assertServerContext,
  ensureTenantExists,
  type DbExecutor,
} from '@/db/repositories/tenantContext';
import { authRateLimits, sessions, tenants, userInvitations, users } from '@/db/schema';
import { generateUniqueId } from '@/services/EventService';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  runDummyPasswordWork,
  timingSafeStringEqual,
  verifyPassword,
} from './password';
import type { UserRole } from './rbac';

const DEFAULT_SESSION_TTL_HOURS = 168; // 7 dias
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_LOCK_MS = 15 * 60 * 1000;

export interface PublicUserDto {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuthenticatedSession {
  sessionId: string;
  userId: string;
  tenantId: string;
  tenantName: string;
  name: string;
  email: string;
  role: UserRole;
  expiresAt: string;
}

export interface PublicInvitationDto {
  id: string;
  tenantId: string;
  email: string;
  role: UserRole;
  invitedByUserId: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

function getSessionTtlMs(): number {
  const raw = Number(process.env.MISEFLOW_SESSION_TTL_HOURS);
  if (Number.isFinite(raw) && raw >= 1 && raw <= 720) {
    return raw * 60 * 60 * 1000;
  }
  return DEFAULT_SESSION_TTL_HOURS * 60 * 60 * 1000;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function createSessionInTx(
  tx: DbExecutor,
  params: {
    tenantId: string;
    userId: string;
    userAgent?: string | null;
    ttlMs?: number;
  }
): Promise<{ sessionId: string; sessionToken: string; expiresAt: Date }> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + (params.ttlMs ?? getSessionTtlMs()));
  const sessionToken = generateOpaqueToken(32);
  const sessionId = generateUniqueId('ses');

  await tx.insert(sessions).values({
    id: sessionId,
    tenantId: params.tenantId,
    userId: params.userId,
    tokenHash: hashToken(sessionToken),
    userAgent: params.userAgent ? params.userAgent.slice(0, 300) : null,
    expiresAt,
    lastSeenAt: now,
    createdAt: now,
  });

  return { sessionId, sessionToken, expiresAt };
}

// ----------------------------------------------------------------------------
// RATE LIMITING PERSISTENTE (ANTI BRUTE-FORCE)
// ----------------------------------------------------------------------------

async function checkRateLimitKey(executor: DbExecutor, key: string): Promise<void> {
  const [row] = await executor
    .select()
    .from(authRateLimits)
    .where(eq(authRateLimits.key, key));

  if (!row || !row.blockedUntil) return;
  const nowMs = Date.now();
  const blockedMs = row.blockedUntil.getTime();
  if (blockedMs > nowMs) {
    throw new TooManyRequestsError(Math.max(1, Math.ceil((blockedMs - nowMs) / 1000)));
  }
}

async function recordFailedLoginAttempt(executor: DbExecutor, key: string): Promise<void> {
  const now = new Date();
  const [row] = await executor
    .select()
    .from(authRateLimits)
    .where(eq(authRateLimits.key, key));

  if (!row) {
    await executor.insert(authRateLimits).values({
      key,
      attempts: 1,
      windowStartedAt: now,
      blockedUntil: null,
      updatedAt: now,
    });
    return;
  }

  const windowExpired = now.getTime() - row.windowStartedAt.getTime() > RATE_LIMIT_WINDOW_MS;
  const nextAttempts = windowExpired ? 1 : row.attempts + 1;
  const nextWindowStart = windowExpired ? now : row.windowStartedAt;
  const nextBlockedUntil =
    nextAttempts >= RATE_LIMIT_MAX_ATTEMPTS
      ? new Date(now.getTime() + RATE_LIMIT_LOCK_MS)
      : null;

  await executor
    .update(authRateLimits)
    .set({
      attempts: nextAttempts,
      windowStartedAt: nextWindowStart,
      blockedUntil: nextBlockedUntil,
      updatedAt: now,
    })
    .where(eq(authRateLimits.key, key));
}

async function clearRateLimitKeys(executor: DbExecutor, keys: string[]): Promise<void> {
  for (const key of keys) {
    await executor.delete(authRateLimits).where(eq(authRateLimits.key, key));
  }
}

// ----------------------------------------------------------------------------
// BOOTSTRAP SEGURO DO PRIMEIRO ADMINISTRADOR
// ----------------------------------------------------------------------------

export async function isBootstrapRequired(executor: DbExecutor): Promise<boolean> {
  assertServerContext();
  const existing = await executor.select({ id: users.id }).from(users).limit(1);
  return existing.length === 0;
}

export async function bootstrapFirstAdmin(
  executor: DbExecutor,
  input: {
    bootstrapToken: string;
    companyName: string;
    adminName: string;
    adminEmail: string;
    password: string;
    userAgent?: string | null;
  }
): Promise<{
  user: PublicUserDto;
  sessionToken: string;
  expiresAt: Date;
}> {
  assertServerContext();
  const expectedToken = process.env.MISEFLOW_BOOTSTRAP_TOKEN?.trim();
  if (!expectedToken || expectedToken.length < 16) {
    throw new ForbiddenError(
      'Bootstrap desabilitado: configure MISEFLOW_BOOTSTRAP_TOKEN (>= 16 caracteres) no ambiente do servidor.'
    );
  }

  if (!timingSafeStringEqual(input.bootstrapToken.trim(), expectedToken)) {
    throw new UnauthenticatedError('Token de bootstrap inválido.');
  }

  const normalizedEmail = normalizeEmail(input.adminEmail);
  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  return executor.transaction(async (tx) => {
    const anyUser = await tx.select({ id: users.id }).from(users).limit(1);
    if (anyUser.length > 0) {
      throw new ForbiddenError(
        'O sistema já possui administrador cadastrado. Use o login ou um convite administrativo.'
      );
    }

    const companyName = input.companyName.trim();
    await ensureTenantExists(tx, DEFAULT_TENANT_ID, {
      name: companyName,
    });
    await tx
      .update(tenants)
      .set({ name: companyName, updatedAt: now })
      .where(eq(tenants.id, DEFAULT_TENANT_ID));

    await initializeTenantDatabase(tx, DEFAULT_TENANT_ID, {
      allowDemoEvents: shouldLoadDemoEventsInDb(),
    });

    const userId = generateUniqueId('usr');
    await tx.insert(users).values({
      id: userId,
      tenantId: DEFAULT_TENANT_ID,
      name: input.adminName.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'admin',
      active: true,
      lastLoginAt: now,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    const { sessionToken, expiresAt } = await createSessionInTx(tx, {
      tenantId: DEFAULT_TENANT_ID,
      userId,
      userAgent: input.userAgent,
    });

    return {
      user: {
        id: userId,
        tenantId: DEFAULT_TENANT_ID,
        tenantName: companyName,
        name: input.adminName.trim(),
        email: normalizedEmail,
        role: 'admin',
        active: true,
        lastLoginAt: now.toISOString(),
        createdAt: now.toISOString(),
      },
      sessionToken,
      expiresAt,
    };
  });
}

// ----------------------------------------------------------------------------
// LOGIN, LOGOUT E SESSÕES PERSISTIDAS
// ----------------------------------------------------------------------------

export async function loginWithPassword(
  executor: DbExecutor,
  input: {
    email: string;
    password: string;
    tenantSlug?: string;
    clientIpKey?: string;
    userAgent?: string | null;
    sessionTtlMs?: number;
  }
): Promise<{
  session: AuthenticatedSession;
  sessionToken: string;
  expiresAt: Date;
}> {
  assertServerContext();
  const email = normalizeEmail(input.email);
  const emailLimitKey = `login:email:${email}`;
  const ipLimitKey = `login:ip:${input.clientIpKey ?? 'unknown'}`;

  await checkRateLimitKey(executor, emailLimitKey);
  await checkRateLimitKey(executor, ipLimitKey);

  const matchingRows = await executor
    .select({
      user: users,
      tenant: tenants,
    })
    .from(users)
    .innerJoin(tenants, eq(users.tenantId, tenants.id))
    .where(
      input.tenantSlug
        ? and(eq(users.email, email), eq(tenants.slug, input.tenantSlug.trim().toLowerCase()))
        : eq(users.email, email)
    );

  if (matchingRows.length === 0) {
    await runDummyPasswordWork(input.password);
    await recordFailedLoginAttempt(executor, emailLimitKey);
    await recordFailedLoginAttempt(executor, ipLimitKey);
    throw new UnauthenticatedError('E-mail ou senha inválidos.');
  }

  if (matchingRows.length > 1) {
    await runDummyPasswordWork(input.password);
    await recordFailedLoginAttempt(executor, emailLimitKey);
    await recordFailedLoginAttempt(executor, ipLimitKey);
    throw new UnauthenticatedError(
      'E-mail associado a múltiplas empresas. Informe o identificador da empresa.'
    );
  }

  const { user, tenant } = matchingRows[0];
  const validPass = await verifyPassword(input.password, user.passwordHash);

  if (!validPass || !user.active || !tenant.active) {
    await recordFailedLoginAttempt(executor, emailLimitKey);
    await recordFailedLoginAttempt(executor, ipLimitKey);
    throw new UnauthenticatedError(
      !user.active || !tenant.active
        ? 'Conta ou empresa desativada. Contate o administrador.'
        : 'E-mail ou senha inválidos.'
    );
  }

  await clearRateLimitKeys(executor, [emailLimitKey, ipLimitKey]);

  const now = new Date();
  const createdSession = await executor.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ lastLoginAt: now, updatedAt: now })
      .where(and(eq(users.id, user.id), eq(users.tenantId, user.tenantId)));

    return createSessionInTx(tx, {
      tenantId: user.tenantId,
      userId: user.id,
      userAgent: input.userAgent,
      ttlMs: input.sessionTtlMs,
    });
  });

  return {
    session: {
      sessionId: createdSession.sessionId,
      userId: user.id,
      tenantId: user.tenantId,
      tenantName: tenant.name,
      name: user.name,
      email: user.email,
      role: user.role,
      expiresAt: createdSession.expiresAt.toISOString(),
    },
    sessionToken: createdSession.sessionToken,
    expiresAt: createdSession.expiresAt,
  };
}

export async function authenticateSessionToken(
  executor: DbExecutor,
  rawToken: string | undefined | null
): Promise<AuthenticatedSession | null> {
  assertServerContext();
  if (!rawToken || rawToken.trim().length < 16) {
    return null;
  }

  const tokenDigest = hashToken(rawToken.trim());
  const rows = await executor
    .select({
      session: sessions,
      user: users,
      tenant: tenants,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(tenants, eq(sessions.tenantId, tenants.id))
    .where(eq(sessions.tokenHash, tokenDigest))
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  const { session, user, tenant } = rows[0];
  const now = new Date();

  if (
    session.expiresAt.getTime() <= now.getTime() ||
    !user.active ||
    !tenant.active ||
    user.tenantId !== session.tenantId
  ) {
    await executor.delete(sessions).where(eq(sessions.id, session.id));
    return null;
  }

  // Atualiza lastSeenAt no máximo a cada 5 minutos
  if (now.getTime() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
    await executor
      .update(sessions)
      .set({ lastSeenAt: now })
      .where(eq(sessions.id, session.id));
  }

  return {
    sessionId: session.id,
    userId: user.id,
    tenantId: user.tenantId,
    tenantName: tenant.name,
    name: user.name,
    email: user.email,
    role: user.role,
    expiresAt: session.expiresAt.toISOString(),
  };
}

export async function logoutSessionByToken(
  executor: DbExecutor,
  rawToken: string | undefined | null
): Promise<void> {
  assertServerContext();
  if (!rawToken) return;
  await executor.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken.trim())));
}

export async function listActiveSessionsForTenant(
  executor: DbExecutor,
  tenantId: string,
  userId?: string
): Promise<
  Array<{
    id: string;
    userId: string;
    userAgent: string | null;
    expiresAt: string;
    lastSeenAt: string;
    createdAt: string;
  }>
> {
  assertServerContext();
  const now = new Date();
  const rows = await executor
    .select()
    .from(sessions)
    .where(
      userId
        ? and(
            eq(sessions.tenantId, tenantId),
            eq(sessions.userId, userId),
            gt(sessions.expiresAt, now)
          )
        : and(eq(sessions.tenantId, tenantId), gt(sessions.expiresAt, now))
    )
    .orderBy(desc(sessions.lastSeenAt));

  return rows.map((s) => ({
    id: s.id,
    userId: s.userId,
    userAgent: s.userAgent,
    expiresAt: s.expiresAt.toISOString(),
    lastSeenAt: s.lastSeenAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
  }));
}

export async function revokeSessionById(
  executor: DbExecutor,
  tenantId: string,
  actorUserId: string,
  actorRole: UserRole,
  targetSessionId: string
): Promise<void> {
  assertServerContext();
  const [target] = await executor
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, targetSessionId), eq(sessions.tenantId, tenantId)));

  if (!target) {
    throw new EntityNotFoundError('Sessão', targetSessionId);
  }

  if (actorRole !== 'admin' && target.userId !== actorUserId) {
    throw new ForbiddenError('Apenas administradores podem encerrar sessões de outros usuários.');
  }

  await executor
    .delete(sessions)
    .where(and(eq(sessions.id, targetSessionId), eq(sessions.tenantId, tenantId)));
}

export async function revokeAllUserSessions(
  executor: DbExecutor,
  tenantId: string,
  userId: string
): Promise<void> {
  assertServerContext();
  await executor
    .delete(sessions)
    .where(and(eq(sessions.tenantId, tenantId), eq(sessions.userId, userId)));
}

// ----------------------------------------------------------------------------
// CONVITES ADMINISTRATIVOS E GESTÃO DE USUÁRIOS (SEM CADASTRO PÚBLICO)
// ----------------------------------------------------------------------------

export async function createUserInvitation(
  executor: DbExecutor,
  tenantId: string,
  invitedByUserId: string,
  input: {
    email: string;
    role: UserRole;
    expiresInHours?: number;
  }
): Promise<{ invitation: PublicInvitationDto; inviteToken: string }> {
  assertServerContext();
  const email = normalizeEmail(input.email);
  const ttlHours = input.expiresInHours ?? 72;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

  return executor.transaction(async (tx) => {
    const [existingUser] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, email)));

    if (existingUser) {
      throw new DuplicateEntityError(`Já existe um usuário com o e-mail "${email}" nesta empresa.`);
    }

    // Revoga convites pendentes anteriores para o mesmo e-mail neste tenant
    await tx
      .delete(userInvitations)
      .where(
        and(
          eq(userInvitations.tenantId, tenantId),
          eq(userInvitations.email, email),
          isNull(userInvitations.acceptedAt)
        )
      );

    const inviteToken = generateOpaqueToken(24);
    const id = generateUniqueId('inv');

    await tx.insert(userInvitations).values({
      id,
      tenantId,
      email,
      role: input.role,
      tokenHash: hashToken(inviteToken),
      invitedByUserId,
      expiresAt,
      acceptedAt: null,
      createdAt: now,
    });

    return {
      invitation: {
        id,
        tenantId,
        email,
        role: input.role,
        invitedByUserId,
        expiresAt: expiresAt.toISOString(),
        acceptedAt: null,
        createdAt: now.toISOString(),
      },
      inviteToken,
    };
  });
}

export async function acceptUserInvitation(
  executor: DbExecutor,
  input: {
    token: string;
    name: string;
    password: string;
    userAgent?: string | null;
  }
): Promise<{
  session: AuthenticatedSession;
  sessionToken: string;
  expiresAt: Date;
}> {
  assertServerContext();
  const tokenDigest = hashToken(input.token.trim());
  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  return executor.transaction(async (tx) => {
    const rows = await tx
      .select({
        inv: userInvitations,
        tenant: tenants,
      })
      .from(userInvitations)
      .innerJoin(tenants, eq(userInvitations.tenantId, tenants.id))
      .where(eq(userInvitations.tokenHash, tokenDigest))
      .limit(1);

    if (rows.length === 0) {
      throw new UnauthenticatedError('Convite inválido ou revogado.');
    }

    const { inv, tenant } = rows[0];
    if (!tenant.active) {
      throw new ForbiddenError('Empresa desativada.');
    }
    if (inv.acceptedAt) {
      throw new ForbiddenError('Este convite já foi utilizado.');
    }
    if (inv.expiresAt.getTime() <= now.getTime()) {
      throw new UnauthenticatedError('Este convite expirou. Solicite um novo convite ao administrador.');
    }

    // Marca atomicamente o convite como aceito (protege contra uso simultâneo)
    const claimed = await tx
      .update(userInvitations)
      .set({ acceptedAt: now })
      .where(and(eq(userInvitations.id, inv.id), isNull(userInvitations.acceptedAt)))
      .returning({ id: userInvitations.id });

    if (claimed.length === 0) {
      throw new ForbiddenError('Este convite já foi utilizado.');
    }

    const [existingUser] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, inv.tenantId), eq(users.email, inv.email)));

    if (existingUser) {
      throw new DuplicateEntityError(`Já existe um usuário com o e-mail "${inv.email}" nesta empresa.`);
    }

    const userId = generateUniqueId('usr');
    const cleanName = input.name.trim();
    await tx.insert(users).values({
      id: userId,
      tenantId: inv.tenantId,
      name: cleanName,
      email: inv.email,
      passwordHash,
      role: inv.role,
      active: true,
      lastLoginAt: now,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    const createdSession = await createSessionInTx(tx, {
      tenantId: inv.tenantId,
      userId,
      userAgent: input.userAgent,
    });

    return {
      session: {
        sessionId: createdSession.sessionId,
        userId,
        tenantId: inv.tenantId,
        tenantName: tenant.name,
        name: cleanName,
        email: inv.email,
        role: inv.role,
        expiresAt: createdSession.expiresAt.toISOString(),
      },
      sessionToken: createdSession.sessionToken,
      expiresAt: createdSession.expiresAt,
    };
  });
}

export async function listUsersAndInvitationsForTenant(
  executor: DbExecutor,
  tenantId: string
): Promise<{
  users: PublicUserDto[];
  invitations: PublicInvitationDto[];
}> {
  assertServerContext();
  const [userRows, invRows, tenantRows] = await Promise.all([
    executor
      .select()
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(desc(users.createdAt)),
    executor
      .select()
      .from(userInvitations)
      .where(eq(userInvitations.tenantId, tenantId))
      .orderBy(desc(userInvitations.createdAt)),
    executor.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
  ]);

  const tenantName = tenantRows[0]?.name ?? 'MiseFlow';

  return {
    users: userRows.map((u) => ({
      id: u.id,
      tenantId: u.tenantId,
      tenantName,
      name: u.name,
      email: u.email,
      role: u.role,
      active: u.active,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
    })),
    invitations: invRows.map((i) => ({
      id: i.id,
      tenantId: i.tenantId,
      email: i.email,
      role: i.role,
      invitedByUserId: i.invitedByUserId,
      expiresAt: i.expiresAt.toISOString(),
      acceptedAt: i.acceptedAt ? i.acceptedAt.toISOString() : null,
      createdAt: i.createdAt.toISOString(),
    })),
  };
}

export async function updateTenantUser(
  executor: DbExecutor,
  tenantId: string,
  targetUserId: string,
  patch: {
    name?: string;
    role?: UserRole;
    active?: boolean;
  }
): Promise<PublicUserDto> {
  assertServerContext();
  return executor.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, targetUserId), eq(users.tenantId, tenantId)));

    if (!target) {
      throw new EntityNotFoundError('Usuário', targetUserId);
    }

    const nextRole = patch.role ?? target.role;
    const nextActive = patch.active ?? target.active;
    const removingAdminPrivilege = target.role === 'admin' && (nextRole !== 'admin' || !nextActive);

    if (removingAdminPrivilege) {
      const otherAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.role, 'admin'), eq(users.active, true)));

      const remainingAdmins = otherAdmins.filter((a) => a.id !== targetUserId);
      if (remainingAdmins.length === 0) {
        throw new ForbiddenError('Não é permitido remover ou desativar o último administrador ativo.');
      }
    }

    const now = new Date();
    const [updated] = await tx
      .update(users)
      .set({
        name: patch.name ? patch.name.trim() : target.name,
        role: nextRole,
        active: nextActive,
        version: target.version + 1,
        updatedAt: now,
      })
      .where(and(eq(users.id, targetUserId), eq(users.tenantId, tenantId)))
      .returning();

    // Revoga sessões se usuário foi desativado ou teve o perfil alterado
    if (!nextActive || nextRole !== target.role) {
      await revokeAllUserSessions(tx, tenantId, targetUserId);
    }

    const [tenantRow] = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);

    return {
      id: updated.id,
      tenantId: updated.tenantId,
      tenantName: tenantRow?.name ?? 'MiseFlow',
      name: updated.name,
      email: updated.email,
      role: updated.role,
      active: updated.active,
      lastLoginAt: updated.lastLoginAt ? updated.lastLoginAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  });
}

export async function revokeUserInvitation(
  executor: DbExecutor,
  tenantId: string,
  invitationId: string
): Promise<void> {
  assertServerContext();
  const deleted = await executor
    .delete(userInvitations)
    .where(and(eq(userInvitations.id, invitationId), eq(userInvitations.tenantId, tenantId)))
    .returning({ id: userInvitations.id });

  if (deleted.length === 0) {
    throw new EntityNotFoundError('Convite', invitationId);
  }
}
