'use client';

import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Clock, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { EventStatus, QuantityValue } from '@/types';

// ----------------------------------------------------------------------------
// BUTTON
// ----------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-amber-600 text-white hover:bg-amber-700 active:bg-amber-800 shadow-sm border border-amber-700',
  secondary:
    'bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950 shadow-sm border border-slate-900',
  outline:
    'bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 active:bg-slate-100',
  ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 border border-transparent',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 border border-red-700',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3 py-1.5 text-sm rounded-lg',
  md: 'min-h-11 px-4 py-2 text-sm rounded-xl',
  lg: 'min-h-12 px-5 py-3 text-base rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    />
  );
}

// ----------------------------------------------------------------------------
// CARD
// ----------------------------------------------------------------------------

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'min-w-0 max-w-full rounded-2xl border border-slate-200 bg-white shadow-xs',
        className
      )}
      {...props}
    />
  );
}

// ----------------------------------------------------------------------------
// BADGE & STATUS HELPERS
// ----------------------------------------------------------------------------

type BadgeTone = 'neutral' | 'amber' | 'emerald' | 'sky' | 'red' | 'violet';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-800 border-slate-200',
  amber: 'bg-amber-100 text-amber-900 border-amber-300',
  emerald: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  sky: 'bg-sky-100 text-sky-900 border-sky-300',
  red: 'bg-red-100 text-red-900 border-red-300',
  violet: 'bg-violet-100 text-violet-900 border-violet-300',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold truncate',
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export const EVENT_STATUS_META: Record<
  EventStatus,
  { label: string; tone: BadgeTone }
> = {
  rascunho: { label: 'Rascunho / Pendência', tone: 'amber' },
  confirmado: { label: 'Confirmado', tone: 'sky' },
  em_preparacao: { label: 'Em preparação', tone: 'violet' },
  finalizado: { label: 'Finalizado', tone: 'emerald' },
  cancelado: { label: 'Cancelado', tone: 'red' },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const meta = EVENT_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function PendingQuantityBadge({
  quantity,
  unitLabel,
}: {
  quantity: QuantityValue;
  unitLabel?: string;
}) {
  if (quantity.status === 'pending' || quantity.amount === null) {
    return (
      <Badge tone="amber">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Pendente de cálculo
      </Badge>
    );
  }
  return (
    <Badge tone="emerald">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {quantity.amount} {unitLabel ?? ''}
    </Badge>
  );
}

// ----------------------------------------------------------------------------
// FORM INPUTS (Mobile-safe >=16px, min-height 48px)
// ----------------------------------------------------------------------------

export const fieldInputClass =
  'w-full min-w-0 max-w-full box-border min-h-12 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-950 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-600';

export function FieldGroup({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-800">
        {label}
        {required && (
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p className="inline-flex items-center gap-1 text-xs font-medium text-red-600" role="alert">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// NATIVE MODAL <dialog> (modern-web-guidance: dialog)
// ----------------------------------------------------------------------------

export function NativeDialog({
  open,
  onClose,
  titleId,
  title,
  maxWidthClass = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Click outside dialog box (on backdrop)
        const dialog = ref.current;
        if (!dialog) return;
        const rect = dialog.getBoundingClientRect();
        const clickedOutside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (clickedOutside) onClose();
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-950 shadow-2xl',
        maxWidthClass
      )}
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h1 id={titleId} className="text-lg font-bold text-slate-950">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[80dvh] overflow-y-auto p-5">{children}</div>
    </dialog>
  );
}
