import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  SESSION_COOKIE_NAME,
  bootstrapFirstAdmin,
  getSessionCookieOptions,
} from '@/db/auth';
import { DatabaseNotConfiguredError } from '@/db/repositories';
import { BootstrapAdminRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody } from '../../_utils';

export async function POST(request: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      throw new DatabaseNotConfiguredError();
    }

    const body = await parseJsonBody(request, BootstrapAdminRequestSchema);
    const db = getDb();
    const created = await bootstrapFirstAdmin(db, {
      bootstrapToken: body.bootstrapToken,
      companyName: body.companyName,
      adminName: body.adminName,
      adminEmail: body.adminEmail,
      password: body.password,
      userAgent: request.headers.get('user-agent'),
    });

    const response = NextResponse.json({ user: created.user }, { status: 201 });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      created.sessionToken,
      getSessionCookieOptions(created.expiresAt)
    );
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
