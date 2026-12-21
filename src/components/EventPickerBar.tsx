'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Calendar, MapPin, Printer, Users } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { Badge, Button, Card, fieldInputClass } from '@/components/ui/primitives';
import { formatDatePtBr, getEventTotalGuests } from '@/lib/eventMetrics';
import type { MiseFlowEvent } from '@/types';

export function useSelectedEvent(): {
  event: MiseFlowEvent | undefined;
  selectedEventId: string;
  setSelectedEventId: (id: string) => void;
} {
  const { db } = useMiseFlow();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryId = searchParams.get('evento');

  const event = db.events.find((e) => e.id === queryId) ?? db.events[0];
  const setSelectedEventId = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('evento', id);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return {
    event,
    selectedEventId: event?.id ?? '',
    setSelectedEventId,
  };
}

export function EventPickerBar({
  selectedEventId,
  onSelect,
  event,
}: {
  selectedEventId: string;
  onSelect: (id: string) => void;
  event?: MiseFlowEvent;
}) {
  const { db } = useMiseFlow();

  return (
    <Card className="no-print p-4 sm:p-5 space-y-3">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full min-w-0 flex-1 sm:max-w-md">
          <label htmlFor="sheet-event-picker" className="block text-xs font-semibold text-slate-700 mb-1">
            Evento selecionado
          </label>
          <select
            id="sheet-event-picker"
            value={selectedEventId}
            onChange={(e) => onSelect(e.target.value)}
            className={fieldInputClass}
          >
            {db.events.map((e) => (
              <option key={e.id} value={e.id}>
                {formatDatePtBr(e.date)} — {e.name} ({getEventTotalGuests(e)} pax)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {event && (
            <Link href={`/eventos/${event.id}`}>
              <Button variant="outline" size="sm">
                Ver evento
              </Button>
            </Link>
          )}
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Imprimir A4
          </Button>
        </div>
      </div>

      {event && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 pt-3 text-xs sm:text-sm text-slate-700">
          <span className="font-bold text-slate-950">{event.name}</span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-4 w-4 text-amber-600" aria-hidden="true" />
            {formatDatePtBr(event.date)} · {event.startTime}
            {event.endTime ? ` às ${event.endTime}` : ''}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
            {getEventTotalGuests(event)} convidados
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-4 w-4 text-slate-500" aria-hidden="true" />
            {event.venueName}
          </span>
          <Badge tone="neutral">{event.contractSnapshot.packageName}</Badge>
        </div>
      )}
    </Card>
  );
}
