import { sql } from 'drizzle-orm';
import { NextRequest, NextResponse, connection } from 'next/server';
import { getDb, isDatabaseConfigured, shouldLoadDemoEventsInDb } from '@/db';

export async function GET(request: NextRequest) {
  await connection();
  const configured = isDatabaseConfigured();
  const checkDb = request.nextUrl.searchParams.get('db') === '1';

  let dbStatus: 'not_checked' | 'unconfigured' | 'ok' | 'error' = 'not_checked';
  if (checkDb) {
    if (!configured) {
      dbStatus = 'unconfigured';
    } else {
      try {
        await getDb().execute(sql`SELECT 1`);
        dbStatus = 'ok';
      } catch {
        dbStatus = 'error';
      }
    }
  }

  const httpStatus = checkDb && dbStatus === 'error' ? 503 : 200;

  return NextResponse.json(
    {
      ok: dbStatus !== 'error',
      configured,
      persistenceMode: configured ? 'postgres' : 'localStorage',
      demoSeedingEnabled: shouldLoadDemoEventsInDb(),
      calculationEngineEnabled: false,
      ...(checkDb ? { dbStatus } : {}),
    },
    {
      status: httpStatus,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
