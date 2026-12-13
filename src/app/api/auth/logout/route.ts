import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  SESSION_COOKIE_NAME,
  getClearedSessionCookieOptions,
  logoutSessionByToken,
} from '@/db/auth';
import { handleApiError } from '../../_utils';

export async function POST(request: NextRequest) {
  try {
    const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (isDatabaseConfigured() && rawToken) {
      const db = getDb();
      await logoutSessionByToken(db, rawToken);
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, '', getClearedSessionCookieOptions());
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
