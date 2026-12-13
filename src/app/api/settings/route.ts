import { NextRequest, NextResponse } from 'next/server';
import { loadSettingsForTenant, updateSettingsForTenant } from '@/db/repositories';
import { AppSettingsCatalogSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const settings = await loadSettingsForTenant(db, tenantId);
    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'settings:write');
    const body = await parseJsonBody(request, AppSettingsCatalogSchema);
    const settings = await updateSettingsForTenant(db, tenantId, body);
    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}
