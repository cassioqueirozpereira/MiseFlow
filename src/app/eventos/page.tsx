'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar, Layers, MapPin, PlusCircle, Search, Users } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import {
  Badge,
  Button,
  Card,
  EventStatusBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import {
  formatDatePtBr,
  getEventOperationalProgress,
  getEventTotalGuests,
} from '@/lib/eventMetrics';
import type { EventStatus } from '@/types';

export default function EventsListPage() {
  const { db, updateEvent } = useMiseFlow();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<EventStatus | 'todos'>('todos');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...db.events]
      .filter((e) => {
        if (statusFilter !== 'todos' && e.status !== statusFilter) return false;
        if (!q) return true;
        return `${e.name} ${e.clientName} ${e.venueName} ${e.code}`.toLowerCase().includes(q);
      })
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  }, [db.events, query, statusFilter]);

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Eventos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cada evento mantém uma cópia isolada de seu contrato, variáveis e fichas operacionais.
          </p>
        </div>

        <Link href="/eventos/novo">
          <Button size="lg">
            <PlusCircle className="h-5 w-5" aria-hidden="true" />
            Novo evento
          </Button>
        </Link>
      </div>

      <Card className="p-4">
        <search className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="events-q" className="block text-xs font-semibold text-slate-700 mb-1">
              Pesquisar
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="events-q"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Evento, cliente, local ou código..."
                className={`${fieldInputClass} pl-9`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="events-status" className="block text-xs font-semibold text-slate-700 mb-1">
              Status
            </label>
            <select
              id="events-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className={fieldInputClass}
            >
              <option value="todos">Todos</option>
              <option value="rascunho">Rascunho</option>
              <option value="confirmado">Confirmado</option>
              <option value="em_preparacao">Em preparação</option>
              <option value="finalizado">Finalizado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </div>
        </search>
      </Card>

      <div className="space-y-3">
        {filtered.map((evt) => {
          const pax = getEventTotalGuests(evt);
          const progress = getEventOperationalProgress(evt);
          const profile = db.settings.publicProfiles.find(
            (p) => p.id === evt.variables.publicProfileId
          )?.name;
          const climate = db.settings.climates.find(
            (c) => c.id === evt.variables.climateId
          )?.name;

          return (
            <Card key={evt.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/eventos/${evt.id}`}
                      className="text-lg font-bold text-slate-950 hover:text-amber-700"
                    >
                      {evt.name}
                    </Link>
                    <EventStatusBadge status={evt.status} />
                    <Badge tone="neutral">{evt.contractSnapshot.packageName}</Badge>
                    {profile && <Badge tone="sky">Público: {profile}</Badge>}
                    {climate && <Badge tone="amber">Clima: {climate}</Badge>}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Calendar className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      {formatDatePtBr(evt.date)} · {evt.startTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      {pax} convidados
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      {evt.venueName}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500">
                    Cliente: {evt.clientName} ({evt.clientPhone}) · Produção:{' '}
                    {evt.operationalSheets.production.length} itens · Progresso:{' '}
                    {progress.percentage}%
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Alterar status de ${evt.name}`}
                    value={evt.status}
                    onChange={(e) =>
                      updateEvent(
                        { ...evt, status: e.target.value as EventStatus },
                        false,
                        `Status alterado para ${e.target.value}`
                      )
                    }
                    className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
                  >
                    <option value="rascunho">Rascunho</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="em_preparacao">Em preparação</option>
                    <option value="finalizado">Finalizado</option>
                    <option value="cancelado">Cancelado</option>
                  </select>

                  <Link href={`/eventos/${evt.id}`}>
                    <Button size="sm" variant="secondary">
                      Gerenciar evento
                    </Button>
                  </Link>
                  <Link href={`/consolidado?data=${evt.date}`}>
                    <Button size="sm" variant="outline">
                      <Layers className="h-4 w-4" aria-hidden="true" />
                      Consolidado
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
