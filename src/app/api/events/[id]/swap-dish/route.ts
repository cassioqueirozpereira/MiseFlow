import { NextRequest, NextResponse } from 'next/server';
import { swapEventDishForTenant } from '@/db/repositories';
import { SwapEventDishRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'events:swap_dish');
    const body = await parseJsonBody(request, SwapEventDishRequestSchema);
    const event = await swapEventDishForTenant(db, tenantId, id, body);
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}
