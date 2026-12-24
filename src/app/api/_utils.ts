import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  SESSION_COOKIE_NAME,
  assertRolePermission,
  authenticateSessionToken,
  type AuthenticatedSession,
  type Permission,
  type UserRole,
} from '@/db/auth';
import {
  DatabaseNotConfiguredError,
  UnauthenticatedError,
  toSafeHttpError,
  type DbExecutor,
} from '@/db/repositories';

export interface AuthenticatedRequestContext {
  db: DbExecutor;
  tenantId: string;
  userId: string;
  role: UserRole;
  session: AuthenticatedSession;
}

/**
 * Exige sessão válida no PostgreSQL (cookie HttpOnly) e permissão RBAC no servidor.
 * Remove qualquer confiança em headers controlados pelo cliente ou tenant padrão.
 */
export async function requireAuthenticatedContext(
  request: NextRequest,
  requiredPermission?: Permission
): Promise<AuthenticatedRequestContext> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConfiguredError();
  }

  const db = getDb();
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await authenticateSessionToken(db, rawToken);

  if (!session) {
    throw new UnauthenticatedError();
  }

  if (requiredPermission) {
    assertRolePermission(session.role, requiredPermission);
  }

  return {
    db,
    tenantId: session.tenantId,
    userId: session.userId,
    role: session.role,
    session,
  };
}

export function extractClientIpKey(request: NextRequest): string {
  const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    return vercelForwarded.split(',')[0].trim().slice(0, 64) || 'unknown';
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) {
    return cfIp.slice(0, 64);
  }
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) {
      return rightmost.slice(0, 64);
    }
  }
  return 'unknown';
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  request: NextRequest,
  schema: T
): Promise<z.infer<T>> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new Error('INVALID_JSON_BODY');
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new z.ZodError(parsed.error.issues);
  }
  return parsed.data;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof Error && err.message === 'INVALID_JSON_BODY') {
    return NextResponse.json(
      { error: 'Corpo da requisição JSON inválido.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  if (err instanceof z.ZodError) {
    const firstIssue = err.issues[0];
    const pathLabel = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
    return NextResponse.json(
      {
        error: `Dados inválidos: ${pathLabel}${firstIssue?.message ?? 'verifique os campos enviados.'}`,
        code: 'VALIDATION_ERROR',
      },
      { status: 400 }
    );
  }

  const mapped = toSafeHttpError(err);
  return NextResponse.json(mapped.body, { status: mapped.status });
}
