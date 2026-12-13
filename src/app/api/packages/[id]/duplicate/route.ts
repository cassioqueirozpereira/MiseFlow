import { NextRequest, NextResponse } from 'next/server';
import { duplicatePackageForTenant } from '@/db/repositories';
import { DuplicatePackageRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'packages:write');
    const body = await parseJsonBody(request, DuplicatePackageRequestSchema);
    const pkg = await duplicatePackageForTenant(db, tenantId, id, body.newName);
    return NextResponse.json({ pkg }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
