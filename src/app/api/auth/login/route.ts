import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  loginWithPassword,
} from '@/db/auth';
import { DatabaseNotConfiguredError } from '@/db/repositories';
import { LoginRequestSchema } from '@/db/validators/miseflowSchemas';
import { extractClientIpKey, handleApiError, parseJsonBody } from '../../_utils';

export async function POST(request: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      throw new DatabaseNotConfiguredError();
    }

    const body = await parseJsonBody(request, LoginRequestSchema);
    const db = getDb();
    const result = await loginWithPassword(db, {
      email: body.email,
      password: body.password,
      tenantSlug: body.tenantSlug,
      clientIpKey: extractClientIpKey(request),
      userAgent: request.headers.get('user-agent'),
    });

    const response = NextResponse.json({
      authenticated: true,
      user: result.session,
    });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      result.sessionToken,
      getSessionCookieOptions(result.expiresAt)
    );
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
