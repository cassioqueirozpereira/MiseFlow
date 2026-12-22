'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import { SheetSaveBar } from '@/components/SheetSaveBar';
import {
  Badge,
  Button,
  Card,
  NativeDialog,
  PendingQuantityBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import { createPendingQuantity } from '@/engine/CalculationEngine';
import { getEventTotalGuests, getWeekdayPtBr } from '@/lib/eventMetrics';
import { generateUniqueId } from '@/services/EventService';
import type { MeatSheetItem } from '@/types';

function MeatsSheetContent() {
  const { db, updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();
  const [addRowOpen, setAddRowOpen] = useState(false);
  const [draftState, setDraftState] = useState<{
    baseKey: string;
    meats: MeatSheetItem[];
    meatDepartureForecast?: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const sheetBaseKey = event ? `${event.id}:${event.version ?? 0}:${event.updatedAt}` : '';
  const activeDraft =
    draftState && draftState.baseKey === sheetBaseKey ? draftState : null;

  const meatItems = useMemo(
    () => activeDraft?.meats ?? event?.operationalSheets.meats ?? [],
    [activeDraft, event?.operationalSheets]
  );
  const meatDepartureForecast =
    activeDraft?.meatDepartureForecast ?? event?.operationalSheets.meatDepartureForecast;

  const hasChanges = useMemo(() => {
    if (!event || !activeDraft) return false;
    return (
      JSON.stringify(activeDraft.meats) !== JSON.stringify(event.operationalSheets.meats) ||
      (activeDraft.meatDepartureForecast ?? '') !==
        (event.operationalSheets.meatDepartureForecast ?? '')
    );
  }, [activeDraft, event]);

  const updateMeatItem = (
    meatId: string,
    patch: Partial<
      Pick<
        MeatSheetItem,
        'temperar' | 'levarGrelhado' | 'levarReserva' | 'contextNote' | 'notes'
      >
    >
  ) => {
    if (!event) return;
    const nextMeats = meatItems.map((m) =>
      m.id === meatId ? { ...m, ...patch } : m
    );
    setDraftState({
      baseKey: sheetBaseKey,
      meats: nextMeats,
      meatDepartureForecast,
    });
    setSaveError(null);
  };

  const updateDepartureForecast = (val: string) => {
    if (!event) return;
    setDraftState({
      baseKey: sheetBaseKey,
      meats: meatItems,
      meatDepartureForecast: val,
    });
    setSaveError(null);
  };

  const addCutLine = (cutId: string) => {
    if (!event) return;
    const cut = db.meatCuts.find((c) => c.id === cutId);
    if (!cut) return;
    const newRow: MeatSheetItem = {
      id: generateUniqueId('sheet_meat'),
      meatCutId: cut.id,
      productId: cut.productId,
      name: cut.name,
      unitId: cut.defaultUnitId,
      unitLabel: cut.unitLabel,
      contextNote: '',
      sourceDishIds: [],
      quantity: createPendingQuantity(cut.defaultUnitId),
      temperar: cut.defaultTemperar,
      levarGrelhado: cut.defaultLevarGrelhado,
      levarReserva: cut.defaultLevarReserva,
      notes: '',
    };
    setDraftState({
      baseKey: sheetBaseKey,
      meats: [...meatItems, newRow],
      meatDepartureForecast,
    });
    setSaveError(null);
    setAddRowOpen(false);
  };

  const handleSaveMeats = async () => {
    if (!event || isSaving || !hasChanges) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await updateEvent(
        {
          ...event,
          operationalSheets: {
            ...event.operationalSheets,
            meats: meatItems,
            meatDepartureForecast,
          },
        },
        false,
        'Ficha de Carnes atualizada.'
      );
      setDraftState(null);
      setToastMessage('Ficha de Carnes salva no servidor com sucesso!');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar Ficha de Carnes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelMeats = () => {
    if (isSaving) return;
    setDraftState(null);
    setSaveError(null);
    setToastMessage('Alterações pendentes descartadas.');
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
            5.2 Ficha de Carnes
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Digitalização de ficha carnes.pdf com todos os cortes, unidades originais e flags
            Temperar / Levar grelhado / Levar reserva.
          </p>
        </div>

        <Button variant="outline" onClick={() => setAddRowOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Linha adicional de corte
        </Button>
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      {event && (
        <>
          <PrintSheetHeader
            sheetTitle="Ficha de Carnes"
            sheetCategory="Proteínas e Preparo"
            event={event}
            extraFields={[
              { label: 'Dia da semana', value: getWeekdayPtBr(event.date) },
              {
                label: 'Previsão horário de saída',
                value: meatDepartureForecast ?? '—',
              },
            ]}
          />

          <Card className="no-print p-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <span className="block text-xs font-semibold text-slate-500">Dia da semana</span>
              <p className="mt-1 text-sm font-bold capitalize text-slate-900">
                {getWeekdayPtBr(event.date)}
              </p>
            </div>
            <div>
              <span className="block text-xs font-semibold text-slate-500">Pax Total</span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {getEventTotalGuests(event)} convidados
              </p>
            </div>
            <div>
              <label htmlFor="meat-exit-time" className="block text-xs font-semibold text-slate-700 mb-1">
                Previsão horário de saída
              </label>
              <input
                id="meat-exit-time"
                type="time"
                value={meatDepartureForecast ?? ''}
                onChange={(e) => updateDepartureForecast(e.target.value)}
                className={fieldInputClass}
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Tabela de carnes e preparo"
              className="w-full max-w-full overflow-x-auto overscroll-x-contain"
            >
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-700">
                  <tr>
                    <th scope="col" className="px-4 py-3">Corte</th>
                    <th scope="col" className="px-4 py-3">Quantidade</th>
                    <th scope="col" className="px-4 py-3">Unidade</th>
                    <th scope="col" className="px-4 py-3 text-center">Temperar</th>
                    <th scope="col" className="px-4 py-3 text-center">Levar grelhado</th>
                    <th scope="col" className="px-4 py-3 text-center">Levar reserva</th>
                    <th scope="col" className="px-4 py-3">Prato / Observações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {meatItems.map((meat) => (
                    <tr
                      key={meat.id}
                      className={
                        meat.sourceDishIds.length > 0 ? 'bg-amber-50/40' : 'hover:bg-slate-50'
                      }
                    >
                      <th scope="row" className="px-4 py-3 font-semibold text-slate-950 text-left">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{meat.name}</span>
                          {meat.sourceDishIds.length > 0 && (
                            <Badge tone="amber">Cardápio</Badge>
                          )}
                        </div>
                      </th>
                      <td className="px-4 py-3">
                        <PendingQuantityBadge
                          quantity={meat.quantity}
                          unitLabel={meat.unitLabel}
                        />
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-slate-700">
                        {meat.unitLabel}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Temperar ${meat.name}`}
                          checked={meat.temperar}
                          onChange={() =>
                            updateMeatItem(meat.id, { temperar: !meat.temperar })
                          }
                          className="h-5 w-5 accent-amber-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Levar grelhado ${meat.name}`}
                          checked={meat.levarGrelhado}
                          onChange={() =>
                            updateMeatItem(meat.id, { levarGrelhado: !meat.levarGrelhado })
                          }
                          className="h-5 w-5 accent-amber-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Levar reserva ${meat.name}`}
                          checked={meat.levarReserva}
                          onChange={() =>
                            updateMeatItem(meat.id, { levarReserva: !meat.levarReserva })
                          }
                          className="h-5 w-5 accent-amber-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          aria-label={`Uso ou observação de ${meat.name}`}
                          value={meat.contextNote ?? meat.notes ?? ''}
                          onChange={(e) =>
                            updateMeatItem(meat.id, { contextNote: e.target.value })
                          }
                          placeholder="Prato / obs..."
                          className="w-full min-w-44 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0 print:px-0"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <SheetSaveBar
            hasChanges={hasChanges}
            isSaving={isSaving}
            saveError={saveError}
            toastMessage={toastMessage}
            saveLabel="Salvar ficha de carnes"
            onSave={handleSaveMeats}
            onCancel={handleCancelMeats}
          />
        </>
      )}

      <NativeDialog
        open={addRowOpen}
        onClose={() => setAddRowOpen(false)}
        titleId="add-meat-row-title"
        title="Adicionar linha adicional de corte (ex.: segundo uso)"
      >
        <div className="space-y-2">
          {db.meatCuts.map((cut) => (
            <div
              key={cut.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">{cut.name}</p>
                <p className="text-xs text-slate-500">Unidade: {cut.unitLabel}</p>
              </div>
              <Button size="sm" onClick={() => addCutLine(cut.id)}>
                Adicionar linha
              </Button>
            </div>
          ))}
        </div>
      </NativeDialog>
    </div>
  );
}

export default function MeatsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando carnes...</div>}>
      <MeatsSheetContent />
    </Suspense>
  );
}
