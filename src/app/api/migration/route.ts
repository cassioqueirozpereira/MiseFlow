import { NextRequest, NextResponse } from 'next/server';
import { getTenantIntegritySummary, runSafeMigrationToPostgres } from '@/db/repositories';
import { MigrationRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../_utils';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'backup:import');
    const integrity = await getTenantIntegritySummary(db, tenantId);
    return NextResponse.json(
      { integrity },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'backup:import');
    const body = await parseJsonBody(request, MigrationRequestSchema);

    const report = await runSafeMigrationToPostgres(db, tenantId, body.rawJson, {
      mode: body.mode,
      dryRun: body.dryRun,
      confirmOverwrite: body.confirmOverwrite,
      includeDemoEvents: body.includeDemoEvents,
      allowPartialSkip: body.allowPartialSkip,
    });

    if (!body.dryRun && report.aborted) {
      return NextResponse.json(
        {
          error: `Migração abortada sem alterações no banco: ${report.totals.rejected} registro(s) rejeitado(s) na validação.`,
          code: 'VALIDATION_ERROR',
          report,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ report }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
