import { NextRequest, NextResponse } from 'next/server';
import { createWaiterAttachmentForEvent } from '@/db/repositories';
import { UploadWaiterAttachmentRequestSchema } from '@/db/validators/miseflowSchemas';
import {
  MAX_WAITER_ATTACHMENT_BYTES,
  verifyAttachmentMagicBytes,
} from '@/lib/attachmentSecurity';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const maxDuration = 30;

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { db, tenantId, session } = await requireAuthenticatedContext(request, 'sheets:write');
    const body = await parseJsonBody(request, UploadWaiterAttachmentRequestSchema);

    const normalizedBase64 = body.contentBase64.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalizedBase64)) {
      return NextResponse.json(
        { error: 'Conteúdo base64 do anexo inválido.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(normalizedBase64, 'base64');
    if (buffer.byteLength <= 0 || buffer.byteLength > MAX_WAITER_ATTACHMENT_BYTES) {
      return NextResponse.json(
        {
          error: 'Tamanho do arquivo inválido ou acima do limite permitido (3,8 MB).',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    if (!verifyAttachmentMagicBytes(buffer, body.mimeType)) {
      return NextResponse.json(
        {
          error:
            'Arquivo inválido: o conteúdo binário não corresponde a PDF, JPEG, PNG ou WebP.',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const attachment = await createWaiterAttachmentForEvent(db, tenantId, id, {
      fileName: body.fileName,
      mimeType: body.mimeType,
      contentBase64: normalizedBase64,
      uploadedBy: session.name,
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
