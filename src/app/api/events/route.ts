import { NextRequest, NextResponse } from 'next/server';
import { createEventForTenant, listEventsForTenant } from '@/db/repositories';
import {
  CreateEventRequestSchema,
  EventStatusSchema,
  IsoDateOnlySchema,
} from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const search = request.nextUrl.searchParams;

    const rawDate = search.get('date');
    const rawStatus = search.get('status');
    const rawClientId = search.get('clientId');

    const date = rawDate ? IsoDateOnlySchema.parse(rawDate) : undefined;
    const status = rawStatus ? EventStatusSchema.parse(rawStatus) : undefined;
    const clientId = rawClientId && rawClientId.trim().length > 0 ? rawClientId.trim() : undefined;

    const events = await listEventsForTenant(db, tenantId, { date, status, clientId });
    return NextResponse.json({ events });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'events:create');
    const body = await parseJsonBody(request, CreateEventRequestSchema);
    const result = await createEventForTenant(db, tenantId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
