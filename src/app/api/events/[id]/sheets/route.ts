import { NextRequest, NextResponse } from 'next/server';
import { updateEventSheetForTenant } from '@/db/repositories';
import { UpdateSheetRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'sheets:write');
    const body = await parseJsonBody(request, UpdateSheetRequestSchema);
    const event = await updateEventSheetForTenant(db, tenantId, id, body);
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}
