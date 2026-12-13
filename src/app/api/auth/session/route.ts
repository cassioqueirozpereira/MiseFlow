import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  SESSION_COOKIE_NAME,
  authenticateSessionToken,
  isBootstrapRequired,
} from '@/db/auth';
import { handleApiError } from '../../_utils';

export async function GET(request: NextRequest) {
  try {
    // Lê o cookie antes de checar isDatabaseConfigured para impedir prerender estático no Next.js 16
    const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const configured = isDatabaseConfigured();
    if (!configured) {
      return NextResponse.json({
        configured: false,
        needsBootstrap: false,
        authenticated: false,
        user: null,
      });
    }

    const db = getDb();
    const [needsBootstrap, session] = await Promise.all([
      isBootstrapRequired(db),
      authenticateSessionToken(db, rawToken),
    ]);

    return NextResponse.json({
      configured: true,
      needsBootstrap,
      authenticated: Boolean(session),
      user: session,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
