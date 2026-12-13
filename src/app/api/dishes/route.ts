import { NextRequest, NextResponse } from 'next/server';
import { listDishesForTenant, upsertDishForTenant } from '@/db/repositories';
import { DishSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const dishes = await listDishesForTenant(db, tenantId);
    return NextResponse.json({ dishes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'dishes:write');
    const body = await parseJsonBody(request, DishSchema);
    const dish = await upsertDishForTenant(db, tenantId, body, body.version);
    return NextResponse.json({ dish });
  } catch (err) {
    return handleApiError(err);
  }
}
