'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import { Check, Eraser, PenLine, RotateCcw } from 'lucide-react';
import { Button, fieldInputClass } from '@/components/ui/primitives';
import type { DigitalSignatureCapture } from '@/types';

interface SignaturePadProps {
  title: string;
  signerLabel: string;
  signerPlaceholder: string;
  signerName: string;
  onSignerNameChange: (name: string) => void;
  value?: DigitalSignatureCapture;
  onSaveSignature: (signature: DigitalSignatureCapture | undefined) => void | Promise<void>;
}

const LOGICAL_WIDTH = 520;
const LOGICAL_HEIGHT = 160;

function formatSignedTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function SignaturePad({
  title,
  signerLabel,
  signerPlaceholder,
  signerName,
  onSignerNameChange,
  value,
  onSaveSignature,
}: SignaturePadProps) {
  const signerInputId = useId();
  const canvasHintId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  const [isEditingCanvas, setIsEditingCanvas] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const showCanvas = !value || isEditingCanvas;

  useEffect(() => {
    if (!showCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [showCanvas]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / Math.max(rect.width, 1);
    const scaleY = LOGICAL_HEIGHT / Math.max(rect.height, 1);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
    isDrawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }
    isDrawingRef.current = false;
    setHasStroke(false);
  };

  const handleConfirmCanvas = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke || isSaving) return;
    setIsSaving(true);
    try {
      const dataUrl = canvas.toDataURL('image/png');
      await onSaveSignature({
        signerName: signerName.trim() || value?.signerName,
        dataUrl,
        signedAt: new Date().toISOString(),
      });
      setIsEditingCanvas(false);
      setHasStroke(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveSaved = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSaveSignature(undefined);
      setIsEditingCanvas(false);
      setHasStroke(false);
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = signerName.trim() || value?.signerName || 'Não informado';

  return (
    <div className="min-w-0 max-w-full rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3 print:border-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-900">{title}</h3>
        {value && !showCanvas && (
          <span className="text-[11px] font-medium text-emerald-700">
            Visto registrado em {formatSignedTimestamp(value.signedAt)}
          </span>
        )}
      </div>

      <div>
        <label htmlFor={signerInputId} className="block text-xs font-semibold text-slate-700 mb-1">
          {signerLabel}
        </label>
        <input
          id={signerInputId}
          type="text"
          value={signerName}
          onChange={(e) => onSignerNameChange(e.target.value)}
          placeholder={signerPlaceholder}
          className={fieldInputClass}
        />
      </div>

      {value && !showCanvas ? (
        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-300 bg-slate-50/50 p-3 flex items-center justify-center min-h-36 print:bg-white">
            <Image
              src={value.dataUrl}
              alt={`${title} - ${displayName}`}
              width={LOGICAL_WIDTH}
              height={LOGICAL_HEIGHT}
              unoptimized
              className="h-32 w-auto max-w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs text-slate-600">
            <span>
              Assinante: <strong className="text-slate-900">{displayName}</strong>
            </span>
            <div className="no-print flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setHasStroke(false);
                  setIsEditingCanvas(true);
                }}
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                Refazer assinatura
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={isSaving} onClick={handleRemoveSaved}>
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Remover
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="no-print space-y-1.5">
            <p id={canvasHintId} className="text-xs text-slate-600">
              Assine com o dedo ou mouse no quadro abaixo e clique em Confirmar assinatura.
            </p>
            <div className="min-w-0 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-2">
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Área de desenho para ${title}`}
                aria-describedby={canvasHintId}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                className="block h-36 w-full max-w-full cursor-crosshair rounded-lg bg-white touch-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={handleClearCanvas}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Limpar quadro
                </Button>
                {value && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setIsEditingCanvas(false);
                      setHasStroke(false);
                    }}
                  >
                    Cancelar
                  </Button>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                disabled={!hasStroke || isSaving}
                onClick={handleConfirmCanvas}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {isSaving ? 'Salvando...' : 'Confirmar assinatura'}
              </Button>
            </div>
          </div>

          <div className="hidden print:block pt-10 text-center">
            <div className="border-t border-slate-900 pt-1 text-xs font-semibold text-slate-900">
              {title} ({displayName})
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
