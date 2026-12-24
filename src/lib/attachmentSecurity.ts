export const MAX_WAITER_ATTACHMENTS_PER_EVENT = 3;
export const MAX_WAITER_ATTACHMENT_BYTES = 3_800_000;

export type AllowedAttachmentMime =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

/**
 * Valida a assinatura binária (magic bytes) real do arquivo decodificado,
 * evitando que arquivos HTML, scripts ou binários arbitrários sejam enviados
 * fingindo um MIME type permitido.
 */
export function verifyAttachmentMagicBytes(
  bytes: Uint8Array,
  mimeType: AllowedAttachmentMime
): boolean {
  if (bytes.length < 4) return false;

  switch (mimeType) {
    case 'application/pdf':
      // "%PDF-"
      return (
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d
      );

    case 'image/jpeg':
      // SOI + marker FF D8 FF
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

    case 'image/png':
      // PNG signature: 89 50 4E 47 0D 0A 1A 0A
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );

    case 'image/webp':
      // "RIFF" <4 bytes> "WEBP"
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );

    default:
      return false;
  }
}
