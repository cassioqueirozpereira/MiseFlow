import { NextRequest, NextResponse } from 'next/server';
import { createWaiterAttachmentForEvent } from '@/db/repositories';
import { UploadWaiterAttachmentRequestSchema } from '@/db/validators/miseflowSchemas';
import { handleApiError, parseJsonBody, requireAuthenticatedContext } from '../../../_utils';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const maxDuration = 30;

const MAX_DECODED_BYTES = 3_800_000;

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

    const sizeBytes = Buffer.from(normalizedBase64, 'base64').byteLength;
    if (sizeBytes <= 0 || sizeBytes > MAX_DECODED_BYTES) {
      return NextResponse.json(
        {
          error: 'Tamanho do arquivo inválido ou acima do limite permitido (3,8 MB).',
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
