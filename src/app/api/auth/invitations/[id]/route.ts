import { NextRequest, NextResponse } from 'next/server';
import { revokeUserInvitation } from '@/db/auth';
import { handleApiError, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'invitations:manage');
    await revokeUserInvitation(db, tenantId, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
