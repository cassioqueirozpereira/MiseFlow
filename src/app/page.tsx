'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  List,
  MapPin,
  PlusCircle,
  Search,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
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
  getWeekdayPtBr,
  hasEventPendingIssues,
} from '@/lib/eventMetrics';
import type { EventStatus } from '@/types';

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function subscribeNoop() {
  return () => {};
}

function getClientTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function DashboardPage() {
  const { db } = useMiseFlow();
  const todayIso = useSyncExternalStore(subscribeNoop, getClientTodayIso, () => '2026-12-10');

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<EventStatus | 'todos' | 'pendencias'>('todos');
  const [dateFilter, setDateFilter] = useState('');
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 11, // Dezembro (0-indexed)
  });

  const activeEvents = useMemo(
    () => db.events.filter((e) => e.status !== 'cancelado'),
    [db.events]
  );

  const weekEndIso = useMemo(() => addDaysIso(todayIso, 7), [todayIso]);

  const metrics = useMemo(() => {
    const todayEvents = activeEvents.filter((e) => e.date === todayIso);
    const weekEvents = activeEvents.filter((e) => e.date >= todayIso && e.date <= weekEndIso);
    const upcomingEvents = activeEvents.filter((e) => e.date >= todayIso);
    const confirmed = activeEvents.filter((e) => e.status === 'confirmado');
    const inPrep = activeEvents.filter((e) => e.status === 'em_preparacao');
    const finished = activeEvents.filter((e) => e.status === 'finalizado');
    const withPending = activeEvents.filter((e) => hasEventPendingIssues(e));

    return {
      todayEvents,
      weekEvents,
      upcomingEvents,
      confirmed,
      inPrep,
      finished,
      withPending,
    };
  }, [activeEvents, todayIso, weekEndIso]);

  const guestsByDate = useMemo(() => {
    const map = new Map<string, { date: string; eventsCount: number; totalGuests: number; names: string[] }>();
    for (const evt of activeEvents) {
      const pax = getEventTotalGuests(evt);
      const curr = map.get(evt.date);
      if (!curr) {
        map.set(evt.date, {
          date: evt.date,
          eventsCount: 1,
          totalGuests: pax,
          names: [evt.name],
        });
      } else {
        curr.eventsCount += 1;
        curr.totalGuests += pax;
        curr.names.push(evt.name);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [activeEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...db.events]
      .filter((evt) => {
        if (statusFilter === 'pendencias') {
          if (!hasEventPendingIssues(evt)) return false;
        } else if (statusFilter !== 'todos' && evt.status !== statusFilter) {
          return false;
        }
        if (dateFilter && evt.date !== dateFilter) return false;
        if (q) {
          const hay = `${evt.name} ${evt.clientName} ${evt.venueName} ${evt.code}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  }, [db.events, searchTerm, statusFilter, dateFilter]);

  // Calendário mensal
  const calendarDays = useMemo(() => {
    const firstDay = new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1));
    const startWeekday = firstDay.getUTCDay(); // 0 = domingo
    const daysInMonth = new Date(Date.UTC(calendarMonth.year, calendarMonth.month + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string | null; dayNumber: number | null }> = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ iso: null, dayNumber: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, dayNumber: d });
    }
    return cells;
  }, [calendarMonth]);

  const monthTitle = useMemo(() => {
    const dt = new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1));
    return dt.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }, [calendarMonth]);

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const total = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
    });
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Atalhos Rápidos */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Painel do Chef
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Visão centralizada dos eventos, convidados por data, cardápios e andamento das fichas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link href="/eventos/novo">
            <Button size="lg" variant="primary">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
              Novo evento
            </Button>
          </Link>
          <Link href="/consolidado">
            <Button size="lg" variant="secondary">
              <Layers className="h-5 w-5" aria-hidden="true" />
              Consolidado do dia
            </Button>
          </Link>
        </div>
      </div>

      {/* Atalhos secundários de operação */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href="/cardapios"
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-sm font-semibold text-slate-900 shadow-xs hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
        >
          <UtensilsCrossed className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>Cardápios &amp; Pacotes</span>
        </Link>
        <Link
          href="/producao"
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-sm font-semibold text-slate-900 shadow-xs hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
        >
          <ChefHat className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>Ficha de Produção</span>
        </Link>
        <Link
          href="/consolidado"
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-sm font-semibold text-slate-900 shadow-xs hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
        >
          <Layers className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>Consolidado do Dia</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('pendencias');
            setViewMode('list');
          }}
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-left text-sm font-semibold text-amber-950 shadow-xs hover:bg-amber-100 transition-colors cursor-pointer"
        >
          <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />
          <span>Ver Pendências ({metrics.withPending.length})</span>
        </button>
      </div>

      {/* Cards de Indicadores */}
      <section aria-label="Resumo operacional" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4">
          <p className="text-xs font-semibold text-slate-500">Hoje</p>
          <p className="mt-1 text-2xl font-bold text-slate-950">{metrics.todayEvents.length}</p>
          <p className="mt-0.5 text-xs text-slate-500">{formatDatePtBr(todayIso)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-slate-500">Esta semana</p>
          <p className="mt-1 text-2xl font-bold text-slate-950">{metrics.weekEvents.length}</p>
          <p className="mt-0.5 text-xs text-slate-500">Próximos 7 dias</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-slate-500">Confirmados</p>
          <p className="mt-1 text-2xl font-bold text-sky-700">{metrics.confirmed.length}</p>
          <p className="mt-0.5 text-xs text-slate-500">Prontos p/ operação</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-slate-500">Em preparação</p>
          <p className="mt-1 text-2xl font-bold text-violet-700">{metrics.inPrep.length}</p>
          <p className="mt-0.5 text-xs text-slate-500">Cozinha / Salão</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-slate-500">Finalizados</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{metrics.finished.length}</p>
          <p className="mt-0.5 text-xs text-slate-500">Conferência encerrada</p>
        </Card>
        <Card className="p-4 border-amber-200 bg-amber-50/50">
          <p className="text-xs font-semibold text-amber-900">Com pendências</p>
          <p className="mt-1 text-2xl font-bold text-amber-800">{metrics.withPending.length}</p>
          <p className="mt-0.5 text-xs text-amber-700">Checklists / Cálculo</p>
        </Card>
      </section>

      {/* Total de convidados por data */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-950">Total de convidados por data</h2>
            <p className="text-xs text-slate-500">
              Clique em uma data para abrir o Consolidado do Dia ou filtrar os eventos.
            </p>
          </div>
        </div>

        {guestsByDate.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum evento ativo cadastrado.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {guestsByDate.map((day) => (
              <div
                key={day.date}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-950">
                      {formatDatePtBr(day.date)}
                    </span>
                    <Badge tone={day.eventsCount > 1 ? 'amber' : 'neutral'}>
                      {day.eventsCount} {day.eventsCount === 1 ? 'evento' : 'eventos'}
                    </Badge>
                  </div>
                  <p className="text-xs capitalize text-slate-500">{getWeekdayPtBr(day.date)}</p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-lg font-bold text-slate-900">
                    <Users className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    {day.totalGuests} convidados
                  </p>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                    {day.names.join(' · ')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/consolidado?data=${day.date}`}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Consolidado do dia
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDateFilter(day.date);
                      setViewMode('list');
                    }}
                  >
                    Filtrar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Filtros + Alternância Lista / Calendário */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <search className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="dash-search" className="block text-xs font-semibold text-slate-700 mb-1">
                Buscar evento ou cliente
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="dash-search"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Nome, cliente, local ou código..."
                  className={`${fieldInputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="dash-status" className="block text-xs font-semibold text-slate-700 mb-1">
                Status operacional
              </label>
              <select
                id="dash-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className={fieldInputClass}
              >
                <option value="todos">Todos os status</option>
                <option value="pendencias">Com pendências</option>
                <option value="confirmado">Confirmado</option>
                <option value="em_preparacao">Em preparação</option>
                <option value="rascunho">Rascunho</option>
                <option value="finalizado">Finalizado</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </div>

            <div>
              <label htmlFor="dash-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Filtrar por data
              </label>
              <div className="flex gap-2">
                <input
                  id="dash-date"
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className={fieldInputClass}
                />
                {dateFilter && (
                  <Button variant="outline" onClick={() => setDateFilter('')}>
                    Limpar
                  </Button>
                )}
              </div>
            </div>
          </search>

          <div className="flex items-center gap-2 self-start lg:self-end" role="group" aria-label="Modo de visualização">
            <Button
              variant={viewMode === 'list' ? 'secondary' : 'outline'}
              onClick={() => setViewMode('list')}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              Listagem
            </Button>
            <Button
              variant={viewMode === 'calendar' ? 'secondary' : 'outline'}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarIcon className="h-4 w-4" aria-hidden="true" />
              Calendário
            </Button>
          </div>
        </div>

        {viewMode === 'list' ? (
          <div className="space-y-3">
            {filteredEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Nenhum evento encontrado para os filtros selecionados.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('todos');
                      setDateFilter('');
                    }}
                  >
                    Limpar filtros
                  </Button>
                  <Link href="/eventos/novo">
                    <Button>Cadastrar novo evento</Button>
                  </Link>
                </div>
              </div>
            ) : (
              filteredEvents.map((evt) => {
                const totalGuests = getEventTotalGuests(evt);
                const progress = getEventOperationalProgress(evt);
                const swapsCount = evt.contractSnapshot.selections.filter(
                  (s) => s.isCrossPackageSwap
                ).length;

                return (
                  <article
                    key={evt.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-amber-300 transition-colors"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/eventos/${evt.id}`}
                            className="text-lg font-bold text-slate-950 hover:text-amber-700"
                          >
                            {evt.name}
                          </Link>
                          <EventStatusBadge status={evt.status} />
                          <Badge tone="neutral">{evt.contractSnapshot.packageName}</Badge>
                          {swapsCount > 0 && (
                            <Badge tone="amber">{swapsCount} troca entre pacotes</Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                            <CalendarIcon className="h-4 w-4 text-amber-600" aria-hidden="true" />
                            {formatDatePtBr(evt.date)} ({evt.startTime})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            <strong>{totalGuests}</strong> convidados ({evt.adultsCount} ad ·{' '}
                            {evt.childrenCount} cr · {evt.specialGuestsCount} esp)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            {evt.venueName}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500">
                          Cliente: {evt.clientName} ({evt.clientPhone}) · Código: {evt.code}
                        </p>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        {/* Progresso operacional */}
                        <div className="w-full rounded-xl bg-slate-50 p-3 border border-slate-200 sm:w-auto sm:min-w-44">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                            <span>Progresso fichas</span>
                            <span>{progress.percentage}%</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-amber-600 transition-all"
                              style={{ width: `${progress.percentage}%` }}
                            />
                          </div>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-800 font-medium">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {progress.pendingQuantitiesCount} itens pendentes de cálculo
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Link href={`/eventos/${evt.id}`}>
                            <Button variant="secondary" size="sm">
                              Abrir fichas
                            </Button>
                          </Link>
                          <Link href={`/consolidado?data=${evt.date}`}>
                            <Button variant="outline" size="sm">
                              Consolidado
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          /* Visualização em Calendário */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Button variant="outline" size="sm" onClick={() => shiftMonth(-1)} aria-label="Mês anterior">
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Anterior
              </Button>
              <h3 className="text-base font-bold capitalize text-slate-950">{monthTitle}</h3>
              <Button variant="outline" size="sm" onClick={() => shiftMonth(1)} aria-label="Próximo mês">
                Próximo
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="w-full max-w-full overflow-x-auto overscroll-x-contain">
              <div className="min-w-[540px] space-y-1.5">
                <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500">
                  {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                    <div key={d} className="py-1.5">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {calendarDays.map((cell, idx) => {
                    if (!cell.iso) {
                      return <div key={`empty-${idx}`} className="min-h-24 rounded-xl bg-slate-50/50" />;
                    }
                    const dayEvents = filteredEvents.filter((e) => e.date === cell.iso);
                    const totalPax = dayEvents.reduce((s, e) => s + getEventTotalGuests(e), 0);
                    const isToday = cell.iso === todayIso;

                    return (
                      <div
                        key={cell.iso}
                        className={`min-w-0 min-h-24 rounded-xl border p-2 flex flex-col gap-1 ${
                          isToday
                            ? 'border-amber-500 bg-amber-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-800">{cell.dayNumber}</span>
                          {dayEvents.length > 0 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              {totalPax} pax
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 min-w-0">
                          {dayEvents.map((e) => (
                            <Link
                              key={e.id}
                              href={`/eventos/${e.id}`}
                              className="block truncate rounded-md bg-slate-900 px-1.5 py-1 text-[11px] font-medium text-white hover:bg-amber-700"
                              title={`${e.name} (${e.startTime})`}
                            >
                              {e.startTime} {e.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
