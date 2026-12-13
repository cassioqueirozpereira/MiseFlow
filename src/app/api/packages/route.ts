import { NextRequest, NextResponse } from 'next/server';
import { listPackagesForTenant, upsertPackageForTenant } from '@/db/repositories';
import { MenuPackageSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const packages = await listPackagesForTenant(db, tenantId);
    return NextResponse.json({ packages });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'packages:write');
    const body = await parseJsonBody(request, MenuPackageSchema);
    const pkg = await upsertPackageForTenant(db, tenantId, body, body.version);
    return NextResponse.json({ pkg });
  } catch (err) {
    return handleApiError(err);
  }
}
