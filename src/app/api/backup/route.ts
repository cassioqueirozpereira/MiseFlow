import { NextRequest, NextResponse } from 'next/server';
import { exportTenantBackupJson, importTenantBackupJson } from '@/db/repositories';
import { BackupImportRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'backup:export');
    const rawJson = await exportTenantBackupJson(db, tenantId);
    return new NextResponse(rawJson, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'backup:import');
    const body = await parseJsonBody(request, BackupImportRequestSchema);
    const result = await importTenantBackupJson(db, tenantId, body.rawJson);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
