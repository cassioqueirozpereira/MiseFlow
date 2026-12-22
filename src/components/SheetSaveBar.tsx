'use client';

import React from 'react';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';

interface SheetSaveBarProps {
  hasChanges: boolean;
  isSaving: boolean;
  saveError: string | null;
  toastMessage: string | null;
  saveLabel: string;
  pendingMessage?: string;
  savedMessage?: string;
  onSave: () => void | Promise<void>;
  onCancel: () => void;
}

export function SheetSaveBar({
  hasChanges,
  isSaving,
  saveError,
  toastMessage,
  saveLabel,
  pendingMessage = 'Você possui alterações pendentes nesta ficha. Clique em Salvar para gravar no banco.',
  savedMessage = 'Todas as alterações desta ficha estão salvas.',
  onSave,
  onCancel,
}: SheetSaveBarProps) {
  return (
    <Card className="no-print p-4 sm:p-5 space-y-3 border-amber-300 bg-amber-50/50">
      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {saveError}
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {toastMessage}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-700">
          {hasChanges ? pendingMessage : savedMessage}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={!hasChanges || isSaving}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!hasChanges || isSaving}
            onClick={() => void onSave()}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                {saveLabel}
              </>
            )}
          </Button>
        </div>
      </div>
    </Card>
  );
}
