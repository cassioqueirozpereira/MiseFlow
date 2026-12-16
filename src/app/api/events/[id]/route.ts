import { NextRequest, NextResponse } from 'next/server';
import {
  EntityNotFoundError,
  deleteEventForTenant,
  getEventByIdForTenant,
  updateEventForTenant,
} from '@/db/repositories';
import { UpdateEventRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const maxDuration = 60;

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const event = await getEventByIdForTenant(db, tenantId, id);
    if (!event) {
      throw new EntityNotFoundError('Evento', id);
    }
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'events:update');
    const body = await parseJsonBody(request, UpdateEventRequestSchema);

    if (body.event.id !== id) {
      return NextResponse.json(
        { error: 'ID do evento na URL diverge do corpo da requisição.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const event = await updateEventForTenant(db, tenantId, body.event, {
      regenerateSheets: body.regenerateSheets,
      replaceContractPackage: body.replaceContractPackage,
      auditSummary: body.auditSummary,
      expectedVersion: body.expectedVersion,
    });
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'events:delete');
    const rawVersion = request.nextUrl.searchParams.get('expectedVersion');
    const expectedVersion = rawVersion ? Number(rawVersion) : undefined;
    if (rawVersion && (!Number.isInteger(expectedVersion) || (expectedVersion ?? 0) <= 0)) {
      return NextResponse.json(
        { error: 'expectedVersion inválido.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    await deleteEventForTenant(db, tenantId, id, expectedVersion);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
