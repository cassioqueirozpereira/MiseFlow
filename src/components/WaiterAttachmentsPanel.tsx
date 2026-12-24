'use client';

import React, { useState } from 'react';
import {
  Eye,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';
import { MAX_WAITER_ATTACHMENTS_PER_EVENT } from '@/lib/attachmentSecurity';
import {
  prepareAttachmentForUpload,
  type SupportedAttachmentMime,
} from '@/lib/waiterAttachmentClient';
import { formatFileSizePtBr } from '@/lib/waiterChecklistUtils';
import type { WaiterChecklistAttachmentMeta } from '@/types';

interface WaiterAttachmentsPanelProps {
  eventId: string;
  attachments: WaiterChecklistAttachmentMeta[];
  persistenceMode: 'postgres-api' | 'localStorage';
  description: string;
  onUploadAttachment: (payload: {
    fileName: string;
    mimeType: SupportedAttachmentMime;
    contentBase64: string;
  }) => Promise<WaiterChecklistAttachmentMeta>;
  onDeleteAttachment: (attachmentId: string) => Promise<void>;
  onSuccessMessage?: (msg: string) => void;
  onErrorMessage?: (msg: string) => void;
}

export function WaiterAttachmentsPanel({
  eventId,
  attachments,
  persistenceMode,
  description,
  onUploadAttachment,
  onDeleteAttachment,
  onSuccessMessage,
  onErrorMessage,
}: WaiterAttachmentsPanelProps) {
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<WaiterChecklistAttachmentMeta | null>(null);

  const limitReached = attachments.length >= MAX_WAITER_ATTACHMENTS_PER_EVENT;

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (attachments.length + files.length > MAX_WAITER_ATTACHMENTS_PER_EVENT) {
      const remaining = Math.max(0, MAX_WAITER_ATTACHMENTS_PER_EVENT - attachments.length);
      const msg =
        remaining === 0
          ? `Limite máximo de ${MAX_WAITER_ATTACHMENTS_PER_EVENT} anexos por evento atingido. Remova um anexo antes de enviar outro.`
          : `Você selecionou ${files.length} arquivo(s), mas este evento comporta no máximo ${MAX_WAITER_ATTACHMENTS_PER_EVENT} anexos (restam ${remaining}).`;
      setLocalError(msg);
      onErrorMessage?.(msg);
      return;
    }
    setUploadingFiles(true);
    setLocalError(null);
    try {
      for (const file of files) {
        const prepared = await prepareAttachmentForUpload(file);
        await onUploadAttachment(prepared);
      }
      onSuccessMessage?.('Arquivo(s) anexado(s) ao evento com sucesso!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar anexo.';
      setLocalError(msg);
      onErrorMessage?.(msg);
    } finally {
      setUploadingFiles(false);
    }
  };

  return (
    <>
      <Card className="p-4 sm:p-5 space-y-4 print-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm sm:text-base font-bold uppercase tracking-wide text-slate-950">
              <Paperclip className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
              Anexos Complementares (PDF / Fotos JPEG) — {attachments.length}/
              {MAX_WAITER_ATTACHMENTS_PER_EVENT}
            </h2>
            <p className="text-xs text-slate-600">{description}</p>
          </div>

          {persistenceMode === 'postgres-api' && (
            <label
              className={`no-print inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0 ${
                limitReached || uploadingFiles
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
              }`}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploadingFiles
                ? 'Enviando...'
                : limitReached
                  ? `Limite atingido (${MAX_WAITER_ATTACHMENTS_PER_EVENT}/${MAX_WAITER_ATTACHMENTS_PER_EVENT})`
                  : 'Anexar arquivo(s)'}
              <input
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png,image/webp"
                disabled={uploadingFiles || limitReached}
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
                className="visually-hidden"
              />
            </label>
          )}
        </div>

        {localError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700"
          >
            {localError}
          </div>
        )}

        {persistenceMode !== 'postgres-api' ? (
          <p className="text-xs text-slate-500">
            O upload de arquivos PDF/JPEG é ativado quando conectado ao servidor PostgreSQL.
          </p>
        ) : attachments.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhum arquivo anexado neste evento até o momento.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {attachments.map((att) => {
              const isPdf = att.mimeType === 'application/pdf';
              const fileUrl = `/api/events/${encodeURIComponent(eventId)}/attachments/${encodeURIComponent(att.id)}`;

              return (
                <div
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-amber-700">
                      {isPdf ? (
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{att.fileName}</p>
                      <p className="text-xs text-slate-500">
                        {isPdf ? 'PDF' : 'Imagem'} · {formatFileSizePtBr(att.sizeBytes)}
                        {att.uploadedBy ? ` · por ${att.uploadedBy}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="no-print flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewAttachment(att)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Abrir
                    </Button>
                    <a
                      href={fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Guia
                    </a>
                    <button
                      type="button"
                      aria-label={`Remover anexo ${att.fileName}`}
                      onClick={() => void onDeleteAttachment(att.id)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualização de ${previewAttachment.fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6"
        >
          <div className="flex h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <p className="truncate text-sm font-bold text-slate-950">
                {previewAttachment.fileName}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/events/${encodeURIComponent(eventId)}/attachments/${encodeURIComponent(previewAttachment.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Abrir em nova aba
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  aria-label="Fechar visualização"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-3 flex items-center justify-center">
              {previewAttachment.mimeType === 'application/pdf' ? (
                <iframe
                  title={previewAttachment.fileName}
                  src={`/api/events/${encodeURIComponent(eventId)}/attachments/${encodeURIComponent(previewAttachment.id)}`}
                  className="h-full w-full rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/events/${encodeURIComponent(eventId)}/attachments/${encodeURIComponent(previewAttachment.id)}`}
                  alt={previewAttachment.fileName}
                  className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
