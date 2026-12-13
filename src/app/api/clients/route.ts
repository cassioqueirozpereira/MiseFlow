import { NextRequest, NextResponse } from 'next/server';
import { listClientsForTenant, upsertClientForTenant } from '@/db/repositories';
import { ClientSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const clients = await listClientsForTenant(db, tenantId);
    return NextResponse.json({ clients });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'clients:write');
    const body = await parseJsonBody(request, ClientSchema);
    const client = await upsertClientForTenant(db, tenantId, body, body.version);
    return NextResponse.json({ client });
  } catch (err) {
    return handleApiError(err);
  }
}
