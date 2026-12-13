import { NextRequest, NextResponse } from 'next/server';
import { createUserInvitation, listUsersAndInvitationsForTenant } from '@/db/auth';
import { CreateInvitationRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'invitations:manage');
    const data = await listUsersAndInvitationsForTenant(db, tenantId);
    return NextResponse.json({ invitations: data.invitations });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId, userId } = await requireAuthenticatedContext(
      request,
      'invitations:manage'
    );
    const body = await parseJsonBody(request, CreateInvitationRequestSchema);
    const created = await createUserInvitation(db, tenantId, userId, body);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
