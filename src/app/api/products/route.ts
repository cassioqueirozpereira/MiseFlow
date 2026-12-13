import { NextRequest, NextResponse } from 'next/server';
import { listProductsForTenant, upsertProductForTenant } from '@/db/repositories';
import { ProductSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const products = await listProductsForTenant(db, tenantId);
    return NextResponse.json({ products });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'products:write');
    const body = await parseJsonBody(request, ProductSchema);
    const product = await upsertProductForTenant(db, tenantId, body, body.version);
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}
