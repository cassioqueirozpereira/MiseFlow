'use client';

import React from 'react';
import { formatDatePtBr, getEventTotalGuests, getWeekdayPtBr } from '@/lib/eventMetrics';
import type { MiseFlowEvent } from '@/types';

interface PrintSheetHeaderProps {
  sheetTitle: string;
  sheetCategory?: string;
  event: MiseFlowEvent;
  extraFields?: Array<{ label: string; value: string }>;
}

/**
 * Cabeçalho padronizado para impressão A4 em todas as fichas operacionais.
 * Compartilha automaticamente o cadastro único do evento sem exigir redigitação.
 */
export function PrintSheetHeader({
  sheetTitle,
  sheetCategory,
  event,
  extraFields = [],
}: PrintSheetHeaderProps) {
  const totalGuests = getEventTotalGuests(event);

  return (
    <header className="hidden print:block border-2 border-slate-900 p-3 mb-4 text-black">
      <div className="flex items-start justify-between border-b border-slate-400 pb-2 mb-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
            MiseFlow · Gestão Inteligente de Eventos
          </p>
          <h2 className="text-lg font-extrabold uppercase leading-tight">{sheetTitle}</h2>
          {sheetCategory && (
            <p className="text-xs font-semibold text-slate-700">Categoria: {sheetCategory}</p>
          )}
        </div>
        <div className="text-right text-xs">
          <p className="font-mono font-bold">{event.code}</p>
          <p className="font-semibold">{event.contractSnapshot.packageName}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-x-4 gap-y-1 text-xs">
        <div>
          <span className="font-bold">Evento:</span> {event.name}
        </div>
        <div>
          <span className="font-bold">Data:</span> {formatDatePtBr(event.date)} (
          <span className="capitalize">{getWeekdayPtBr(event.date)}</span>)
        </div>
        <div>
          <span className="font-bold">Horário:</span> {event.startTime}
          {event.endTime ? ` às ${event.endTime}` : ''}
        </div>
        <div>
          <span className="font-bold">Convidados (Pax):</span> {totalGuests} ({event.adultsCount} ad /{' '}
          {event.childrenCount} cr / {event.specialGuestsCount} esp)
        </div>
        <div>
          <span className="font-bold">Local:</span> {event.venueName}
        </div>
        <div>
          <span className="font-bold">Cliente:</span> {event.clientName}
        </div>
        {event.venueAddress && (
          <div className="col-span-3">
            <span className="font-bold">Endereço:</span> {event.venueAddress}
          </div>
        )}
        {extraFields.map((f) => (
          <div key={f.label}>
            <span className="font-bold">{f.label}:</span> {f.value || '—'}
          </div>
        ))}
        {event.notes && (
          <div className="col-span-3 border-t border-slate-300 pt-1 mt-1">
            <span className="font-bold">Obs. Evento:</span> {event.notes}
          </div>
        )}
      </div>
    </header>
  );
}
