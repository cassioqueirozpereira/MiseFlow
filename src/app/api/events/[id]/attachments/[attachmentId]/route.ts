import { NextRequest, NextResponse } from 'next/server';
import {
  EntityNotFoundError,
  deleteWaiterAttachmentForEvent,
  getWaiterAttachmentForEvent,
} from '@/db/repositories';
import { handleApiError, requireAuthenticatedContext } from '../../../../_utils';

interface RouteContext {
  params: Promise<{ id: string; attachmentId: string }>;
}

const ALLOWED_INLINE_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function toSafeHeaderFileName(fileName: string): string {
  const cleaned = fileName.replace(/[\r\n"\\]/g, '_').replace(/[^\x20-\x7E]/g, '_');
  return cleaned || 'anexo';
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id, attachmentId } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'operational:read');

    const attachment = await getWaiterAttachmentForEvent(db, tenantId, id, attachmentId);
    if (!attachment) {
      throw new EntityNotFoundError('Anexo', attachmentId);
    }

    const safeMime = ALLOWED_INLINE_MIMES.has(attachment.mimeType)
      ? attachment.mimeType
      : 'application/octet-stream';
    const buffer = Buffer.from(attachment.contentBase64, 'base64');

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': safeMime,
        'Content-Length': String(buffer.byteLength),
        'Content-Disposition': `inline; filename="${toSafeHeaderFileName(attachment.fileName)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id, attachmentId } = await context.params;
    const { db, tenantId } = await requireAuthenticatedContext(request, 'sheets:write');

    await deleteWaiterAttachmentForEvent(db, tenantId, id, attachmentId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
