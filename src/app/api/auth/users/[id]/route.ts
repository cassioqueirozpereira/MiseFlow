import { NextRequest, NextResponse } from 'next/server';
import { updateTenantUser } from '@/db/auth';
import { UpdateTenantUserRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'users:manage');
    const body = await parseJsonBody(request, UpdateTenantUserRequestSchema);
    const user = await updateTenantUser(db, tenantId, id, body);
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
