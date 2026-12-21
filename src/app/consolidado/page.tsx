'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Copy, Download, Layers, Printer, Search, Users } from 'lucide-react';
import { DEMO_EVENT_DATE } from '@/data/seedData';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import {
  Badge,
  Button,
  Card,
  PendingQuantityBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import { formatDatePtBr, getWeekdayPtBr } from '@/lib/eventMetrics';
import {
  CONSOLIDATION_CATEGORY_LABELS,
  buildDailyConsolidation,
  formatConsolidationAsText,
} from '@/services/ConsolidationService';
import type { ConsolidationCategory } from '@/types';

const CATEGORY_ORDER: ConsolidationCategory[] = [
  'producao',
  'carnes',
  'insumos_secos',
  'camara_fria',
  'hortifruti',
  'bebidas',
  'loucas',
  'utensilios',
  'materiais_salao',
];

function ConsolidadoContent() {
  const { db } = useMiseFlow();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryDate = searchParams.get('data');

  const selectedDate = queryDate ?? DEMO_EVENT_DATE;
  const setSelectedDate = (nextDate: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('data', nextDate);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  const [viewMode, setViewMode] = useState<'consolidada' | 'por_evento'>('consolidada');
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<ConsolidationCategory | 'todos'>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  const availableDates = useMemo(() => {
    const map = new Map<string, number>();
    for (const evt of db.events) {
      if (evt.status === 'cancelado') continue;
      map.set(evt.date, (map.get(evt.date) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [db.events]);

  const report = useMemo(
    () => buildDailyConsolidation(selectedDate, db.events, db.dishes, selectedEventIds),
    [selectedDate, db.events, db.dishes, selectedEventIds]
  );

  const dayAllEvents = useMemo(
    () => db.events.filter((e) => e.date === selectedDate && e.status !== 'cancelado'),
    [db.events, selectedDate]
  );

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return report.items.filter((item) => {
      if (categoryFilter !== 'todos' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const originsText = item.origins
        .map((o) => `${o.eventName} ${o.sourceDishNames.join(' ')}`)
        .join(' ');
      return `${item.name} ${originsText}`.toLowerCase().includes(q);
    });
  }, [report.items, categoryFilter, searchTerm]);

  const groupedByCategory = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      key: cat,
      label: CONSOLIDATION_CATEGORY_LABELS[cat],
      items: filteredItems.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const handleCopyText = async () => {
    const txt = formatConsolidationAsText(report);
    await navigator.clipboard.writeText(txt);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  const handleDownloadTxt = () => {
    const txt = formatConsolidationAsText(report);
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `consolidado-${selectedDate}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Consolidado do Dia
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Agrupamento por ID único e unidade compatível de todos os eventos da data selecionada.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleCopyText}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            {copiedNotice ? 'Copiado!' : 'Copiar texto'}
          </Button>
          <Button variant="outline" onClick={handleDownloadTxt}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Exportar .txt
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Imprimir A4 / PDF
          </Button>
        </div>
      </div>

      {/* Cabeçalho A4 dedicado para impressão / PDF */}
      <header className="hidden print:block border-2 border-slate-900 p-3 text-black">
        <div className="flex items-start justify-between border-b border-slate-400 pb-2 mb-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              MiseFlow · Gestão Inteligente de Eventos
            </p>
            <h2 className="text-lg font-extrabold uppercase">
              Consolidado Operacional do Dia — {formatDatePtBr(selectedDate)} (
              <span className="capitalize">{getWeekdayPtBr(selectedDate)}</span>)
            </h2>
          </div>
          <div className="text-right text-xs">
            <p className="font-bold">{report.eventsCount} evento(s)</p>
            <p className="font-bold">{report.totalGuests} convidados totais</p>
          </div>
        </div>
        <div className="text-xs space-y-0.5">
          {report.byEvent.map((e) => (
            <p key={e.eventId}>
              • <strong>{e.eventName}</strong> ({e.startTime}) — {e.totalGuests} pax —{' '}
              {e.packageName} — {e.venueName}
            </p>
          ))}
        </div>
      </header>

      {/* Controles e filtros */}
      <Card className="no-print p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Datas com eventos:</span>
          {availableDates.map(([dateStr, count]) => (
            <button
              key={dateStr}
              type="button"
              onClick={() => {
                setSelectedDate(dateStr);
                setSelectedEventIds([]);
              }}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                selectedDate === dateStr
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {formatDatePtBr(dateStr)} ({count})
            </button>
          ))}
        </div>

        <search className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="cons-date" className="block text-xs font-semibold text-slate-700 mb-1">
              Data
            </label>
            <input
              id="cons-date"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setSelectedEventIds([]);
              }}
              className={fieldInputClass}
            />
          </div>

          <div>
            <label htmlFor="cons-cat" className="block text-xs font-semibold text-slate-700 mb-1">
              Categoria
            </label>
            <select
              id="cons-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
              className={fieldInputClass}
            >
              <option value="todos">Todas as categorias</option>
              {CATEGORY_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {CONSOLIDATION_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cons-search" className="block text-xs font-semibold text-slate-700 mb-1">
              Buscar produto, preparo ou prato
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="cons-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Ex.: Mignon, arroz, taça..."
                className={`${fieldInputClass} pl-9`}
              />
            </div>
          </div>
        </search>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-bold text-slate-950">{formatDatePtBr(selectedDate)}</span>
            <Badge tone="sky">{report.eventsCount} evento(s)</Badge>
            <Badge tone="emerald">{report.totalGuests} convidados totais</Badge>
            <Badge tone="amber">{report.pendingQuantitiesCount} itens pendentes de cálculo</Badge>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Modo de visualização">
            <Button
              variant={viewMode === 'consolidada' ? 'secondary' : 'outline'}
              onClick={() => setViewMode('consolidada')}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Visão Consolidada
            </Button>
            <Button
              variant={viewMode === 'por_evento' ? 'secondary' : 'outline'}
              onClick={() => setViewMode('por_evento')}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Visão por Evento
            </Button>
          </div>
        </div>

        {dayAllEvents.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Filtrar eventos:</span>
            {dayAllEvents.map((evt) => {
              const checked =
                selectedEventIds.length === 0 || selectedEventIds.includes(evt.id);
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => {
                    if (selectedEventIds.length === 0) {
                      setSelectedEventIds([evt.id]);
                    } else if (selectedEventIds.includes(evt.id)) {
                      setSelectedEventIds(selectedEventIds.filter((id) => id !== evt.id));
                    } else {
                      setSelectedEventIds([...selectedEventIds, evt.id]);
                    }
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                    checked
                      ? 'border-amber-600 bg-amber-50 text-amber-950'
                      : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {evt.name}
                </button>
              );
            })}
            {selectedEventIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedEventIds([])}
                className="text-xs font-semibold text-amber-700 underline cursor-pointer"
              >
                Mostrar todos
              </button>
            )}
          </div>
        )}
      </Card>

      {report.eventsCount === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700">
            Nenhum evento ativo encontrado para {formatDatePtBr(selectedDate)}.
          </p>
          <Link href="/eventos/novo">
            <Button>Cadastrar evento para esta data</Button>
          </Link>
        </Card>
      ) : viewMode === 'consolidada' ? (
        <div className="space-y-4">
          {groupedByCategory.map((group) => (
            <Card key={group.key} className="overflow-hidden print-avoid-break">
              <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                  {group.label}
                </h2>
                <span className="text-xs font-semibold text-slate-600">
                  {group.items.length} itens
                </span>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-label={`Consolidado: ${group.label}`}
                className="w-full max-w-full overflow-x-auto overscroll-x-contain"
              >
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5">Item / Produto / Preparação</th>
                      <th scope="col" className="px-3.5 py-2.5">Unidade</th>
                      <th scope="col" className="px-3.5 py-2.5">Total Consolidado</th>
                      <th scope="col" className="px-3.5 py-2.5">Origem (Eventos &amp; Pratos)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map((item) => (
                      <tr key={item.groupKey} className="hover:bg-slate-50">
                        <th scope="row" className="px-3.5 py-2.5 font-semibold text-slate-950 text-left">
                          {item.name}
                        </th>
                        <td className="px-3.5 py-2.5 text-xs font-mono text-slate-700">
                          {item.unitLabel}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <PendingQuantityBadge
                            quantity={item.totalQuantity}
                            unitLabel={item.unitLabel}
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
                          {item.origins.map((o) => (
                            <div key={`${item.groupKey}_${o.eventId}`}>
                              <span className="font-semibold text-slate-800">
                                {o.eventName} ({o.totalGuests} pax)
                              </span>
                              {o.sourceDishNames.length > 0 && (
                                <span className="text-slate-500">
                                  {' '}
                                  — {o.sourceDishNames.join(', ')}
                                </span>
                              )}
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        /* VISÃO POR EVENTO — detalhamento integral sem truncar */
        <div className="space-y-5">
          {report.byEvent.map((evt) => {
            const evtFiltered = evt.items.filter((i) => {
              if (categoryFilter !== 'todos' && i.category !== categoryFilter) return false;
              if (!searchTerm.trim()) return true;
              return i.name.toLowerCase().includes(searchTerm.trim().toLowerCase());
            });

            return (
              <Card key={evt.eventId} className="overflow-hidden print-avoid-break">
                <div className="border-b border-slate-200 bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Link
                      href={`/eventos/${evt.eventId}`}
                      className="text-base font-bold text-slate-950 hover:text-amber-700"
                    >
                      {evt.eventName}
                    </Link>
                    <p className="text-xs text-slate-600">
                      {evt.startTime} · {evt.totalGuests} convidados · {evt.packageName} ·{' '}
                      {evt.venueName}
                    </p>
                  </div>
                  <Badge tone="neutral">{evtFiltered.length} itens</Badge>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label={`Itens de ${evt.eventName}`}
                  className="w-full max-w-full overflow-x-auto overscroll-x-contain"
                >
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                      <tr>
                        <th scope="col" className="px-3.5 py-2">Item</th>
                        <th scope="col" className="px-3.5 py-2">Categoria</th>
                        <th scope="col" className="px-3.5 py-2">Unidade</th>
                        <th scope="col" className="px-3.5 py-2">Quantidade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {evtFiltered.map((item) => (
                        <tr key={`${evt.eventId}_${item.groupKey}`}>
                          <th scope="row" className="px-3.5 py-2 font-semibold text-slate-900 text-left">
                            {item.name}
                          </th>
                          <td className="px-3.5 py-2 text-xs text-slate-600">
                            {CONSOLIDATION_CATEGORY_LABELS[item.category]}
                          </td>
                          <td className="px-3.5 py-2 text-xs font-mono text-slate-700">
                            {item.unitLabel}
                          </td>
                          <td className="px-3.5 py-2">
                            <PendingQuantityBadge
                              quantity={item.totalQuantity}
                              unitLabel={item.unitLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ConsolidadoPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando consolidado...</div>}>
      <ConsolidadoContent />
    </Suspense>
  );
}
