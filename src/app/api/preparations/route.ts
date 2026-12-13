import { NextRequest, NextResponse } from 'next/server';
import { listPreparationsForTenant, upsertPreparationForTenant } from '@/db/repositories';
import { PreparationSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const preparations = await listPreparationsForTenant(db, tenantId);
    return NextResponse.json({ preparations });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'preparations:write');
    const body = await parseJsonBody(request, PreparationSchema);
    const preparation = await upsertPreparationForTenant(db, tenantId, body, body.version);
    return NextResponse.json({ preparation });
  } catch (err) {
    return handleApiError(err);
  }
}
