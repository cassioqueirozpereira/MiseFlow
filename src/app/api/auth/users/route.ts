import { NextRequest, NextResponse } from 'next/server';
import {
  listActiveSessionsForTenant,
  listUsersAndInvitationsForTenant,
} from '@/db/auth';
import { handleApiError, requireAuthenticatedContext } from '../../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'users:manage');
    const [directory, sessions] = await Promise.all([
      listUsersAndInvitationsForTenant(db, tenantId),
      listActiveSessionsForTenant(db, tenantId),
    ]);
    return NextResponse.json({
      users: directory.users,
      invitations: directory.invitations,
      sessions,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
