import { NextRequest, NextResponse } from 'next/server';
import {
  listActiveSessionsForTenant,
  revokeAllUserSessions,
  revokeSessionById,
} from '@/db/auth';
import { handleApiError, requireAuthenticatedContext } from '../../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId, userId, role } = await requireAuthenticatedContext(request);
    const sessions = await listActiveSessionsForTenant(
      db,
      tenantId,
      role === 'admin' ? undefined : userId
    );
    return NextResponse.json({ sessions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { db, tenantId, userId, role } = await requireAuthenticatedContext(request);
    const sessionId = request.nextUrl.searchParams.get('sessionId');
    const allSelf = request.nextUrl.searchParams.get('all') === 'true';

    if (allSelf) {
      await revokeAllUserSessions(db, tenantId, userId);
      return NextResponse.json({ ok: true });
    }

    if (!sessionId) {
      return NextResponse.json(
        { error: 'Informe sessionId ou all=true.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    await revokeSessionById(db, tenantId, userId, role, sessionId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
