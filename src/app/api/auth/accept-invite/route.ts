import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  SESSION_COOKIE_NAME,
  acceptUserInvitation,
  getSessionCookieOptions,
} from '@/db/auth';
import { DatabaseNotConfiguredError } from '@/db/repositories';
import { AcceptInvitationRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody } from '../../_utils';

export async function POST(request: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      throw new DatabaseNotConfiguredError();
    }

    const body = await parseJsonBody(request, AcceptInvitationRequestSchema);
    const db = getDb();
    const accepted = await acceptUserInvitation(db, {
      token: body.token,
      name: body.name,
      password: body.password,
      userAgent: request.headers.get('user-agent'),
    });

    const response = NextResponse.json(
      { authenticated: true, user: accepted.session },
      { status: 201 }
    );
    response.cookies.set(
      SESSION_COOKIE_NAME,
      accepted.sessionToken,
      getSessionCookieOptions(accepted.expiresAt)
    );
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
