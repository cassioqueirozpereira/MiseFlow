import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { shouldLoadDemoEventsInDb } from '@/db';
import {
  buildSeedDatabaseStateForTenant,
  initializeTenantDatabase,
  replaceFullTenantState,
} from '@/db/repositories';
import { FullDatabaseStateSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

const StateActionSchema = z.object({
  action: z.literal('reset_seed'),
});

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const state = await initializeTenantDatabase(db, tenantId, {
      allowDemoEvents: shouldLoadDemoEventsInDb(),
    });
    return NextResponse.json({ state });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'state:overwrite');
    const body = await parseJsonBody(request, FullDatabaseStateSchema);
    const state = await replaceFullTenantState(db, tenantId, body);
    return NextResponse.json({ state });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'state:reset');
    const body = await parseJsonBody(request, StateActionSchema);

    if (body.action === 'reset_seed') {
      const seed = buildSeedDatabaseStateForTenant(tenantId, {
        allowDemoEvents: shouldLoadDemoEventsInDb(),
      });
      const state = await replaceFullTenantState(db, tenantId, seed);
      return NextResponse.json({ state });
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
