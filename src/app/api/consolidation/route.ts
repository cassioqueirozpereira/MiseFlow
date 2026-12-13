import { NextRequest, NextResponse } from 'next/server';
import { getDailyConsolidationForTenant } from '@/db/repositories';
import { IsoDateOnlySchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, requireAuthenticatedContext } from '../_utils';

export async function GET(request: NextRequest) {
  try {
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');
    const rawDate = request.nextUrl.searchParams.get('date');
    const rawEventIds = request.nextUrl.searchParams.get('eventIds');
    const date = IsoDateOnlySchema.parse(rawDate);
    const filterEventIds = rawEventIds
      ? rawEventIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
    const report = await getDailyConsolidationForTenant(db, tenantId, date, filterEventIds);
    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err);
  }
}
