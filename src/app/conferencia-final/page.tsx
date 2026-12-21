'use client';

import React, { Suspense } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import { SignaturePad } from '@/components/SignaturePad';
import { Button, Card, fieldInputClass } from '@/components/ui/primitives';
import { generateUniqueId } from '@/services/EventService';
import type { FinalConferenceSheet } from '@/types';

function FinalConferenceContent() {
  const { updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();

  if (!event) {
    return <p className="text-sm text-slate-500">Nenhum evento selecionado.</p>;
  }

  const fc = event.operationalSheets.finalConference;

  const updateFc = async (nextFc: FinalConferenceSheet) => {
    await updateEvent({
      ...event,
      operationalSheets: {
        ...event.operationalSheets,
        finalConference: nextFc,
      },
    });
  };

  const addBreakageRow = () =>
    updateFc({
      ...fc,
      breakages: [
        ...fc.breakages,
        { id: generateUniqueId('brk'), itemType: '', quantity: 0, replacementUnitPrice: null },
      ],
    });

  const addLeftoverDrinkRow = () =>
    updateFc({
      ...fc,
      leftoverDrinks: [
        ...fc.leftoverDrinks,
        { id: generateUniqueId('left'), drinkType: '', quantityText: '', leftWhereOrWithWhom: '' },
      ],
    });

  const addReturnMaterialRow = () =>
    updateFc({
      ...fc,
      extraMaterialsReturn: [
        ...fc.extraMaterialsReturn,
        { id: generateUniqueId('ret'), materialType: '', quantityText: '', leftWhereOrWithWhom: '' },
      ],
    });

  const waitersSubtotal =
    fc.extraHoursWaiters.subtotal ??
    (fc.extraHoursWaiters.hours &&
    fc.extraHoursWaiters.waitersCount &&
    fc.extraHoursWaiters.hourlyRate
      ? fc.extraHoursWaiters.hours *
        fc.extraHoursWaiters.waitersCount *
        fc.extraHoursWaiters.hourlyRate
      : null);

  const drinksSubtotal =
    fc.extraHoursDrinks.subtotal ??
    (fc.extraHoursDrinks.hours && fc.extraHoursDrinks.hourlyRate
      ? fc.extraHoursDrinks.hours * fc.extraHoursDrinks.hourlyRate
      : null);

  const totalBreakagesAmount = fc.breakages.reduce(
    (sum, b) =>
      b.quantity > 0 && b.replacementUnitPrice !== null
        ? sum + b.quantity * b.replacementUnitPrice
        : sum,
    0
  );

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
            5.7 Ficha de Conferência Final de Evento
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Digitalização integral de ficha conferencia final de evento.pdf (Quebras, Horas
            extras, Sobras de bebidas e Materiais para devolução).
          </p>
        </div>

        {event.status !== 'finalizado' && (
          <Button
            variant="secondary"
            onClick={() =>
              updateEvent(
                { ...event, status: 'finalizado' },
                false,
                'Evento marcado como Finalizado após conferência final.'
              )
            }
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Marcar evento como Finalizado
          </Button>
        )}
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      <PrintSheetHeader
        sheetTitle="Conferência Final de Evento"
        sheetCategory="Fechamento e Devoluções"
        event={event}
        extraFields={[
          { label: 'Início do Evento', value: fc.eventStartedAt ?? event.startTime ?? '—' },
          { label: 'Contrato Encerra', value: fc.contractEndsAt ?? event.endTime ?? '—' },
          { label: 'Horário Conferência', value: fc.conferenceTime ?? '—' },
          { label: 'Responsável Elcio', value: fc.elcioTeamResponsible ?? '—' },
          { label: 'Cerimonial Conferente', value: fc.cerimonialCheckerName ?? '—' },
        ]}
      />

      {/* Cabeçalho do fechamento */}
      <Card className="p-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 print-avoid-break">
        <div>
          <label htmlFor="fc-starts" className="block text-xs font-semibold text-slate-700 mb-1">
            Hora de início
          </label>
          <input
            id="fc-starts"
            type="time"
            value={fc.eventStartedAt ?? event.startTime ?? ''}
            onChange={(e) => updateFc({ ...fc, eventStartedAt: e.target.value })}
            className={fieldInputClass}
          />
        </div>
        <div>
          <label htmlFor="fc-ends" className="block text-xs font-semibold text-slate-700 mb-1">
            Contrato encerra (horário)
          </label>
          <input
            id="fc-ends"
            type="time"
            value={fc.contractEndsAt ?? event.endTime ?? ''}
            onChange={(e) => updateFc({ ...fc, contractEndsAt: e.target.value })}
            className={fieldInputClass}
          />
        </div>
        <div>
          <label htmlFor="fc-time" className="block text-xs font-semibold text-slate-700 mb-1">
            Horário da conferência / encerramento
          </label>
          <input
            id="fc-time"
            type="time"
            value={fc.conferenceTime ?? ''}
            onChange={(e) => updateFc({ ...fc, conferenceTime: e.target.value })}
            className={fieldInputClass}
          />
        </div>
        <div>
          <label htmlFor="fc-elcio" className="block text-xs font-semibold text-slate-700 mb-1">
            Responsável equipe Elcio (Maître)
          </label>
          <input
            id="fc-elcio"
            type="text"
            value={fc.elcioTeamResponsible ?? ''}
            onChange={(e) => updateFc({ ...fc, elcioTeamResponsible: e.target.value })}
            className={fieldInputClass}
          />
        </div>
        <div>
          <label htmlFor="fc-cerim" className="block text-xs font-semibold text-slate-700 mb-1">
            Nome do Cerimonial conferente
          </label>
          <input
            id="fc-cerim"
            type="text"
            value={fc.cerimonialCheckerName ?? ''}
            onChange={(e) => updateFc({ ...fc, cerimonialCheckerName: e.target.value })}
            className={fieldInputClass}
          />
        </div>
      </Card>

      {/* 1 — QUEBRAS OU EXTRAVIO */}
      <Card className="overflow-hidden print-avoid-break">
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase text-slate-900">
            1 — Quebras ou Extravio
          </h2>
          <Button size="sm" variant="outline" onClick={addBreakageRow} className="no-print">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar linha
          </Button>
        </div>
        <div tabIndex={0} role="region" aria-label="Quebras ou extravio" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Tipo</th>
                <th scope="col" className="px-3.5 py-2.5">Quantidade</th>
                <th scope="col" className="px-3.5 py-2.5">Assinatura Conferente</th>
                <th scope="col" className="px-3.5 py-2.5">R$ Reposição por peça</th>
                <th scope="col" className="px-3.5 py-2.5">Subtotal R$</th>
                <th scope="col" className="no-print px-2 py-2.5"><span className="visually-hidden">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fc.breakages.map((brk) => {
                const sub =
                  brk.quantity > 0 && brk.replacementUnitPrice !== null
                    ? brk.quantity * brk.replacementUnitPrice
                    : null;

                return (
                  <tr key={brk.id}>
                    <td className="px-3.5 py-2">
                      <input
                        type="text"
                        aria-label="Tipo de item quebrado"
                        value={brk.itemType}
                        onChange={(e) =>
                          updateFc({
                            ...fc,
                            breakages: fc.breakages.map((b) =>
                              b.id === brk.id ? { ...b, itemType: e.target.value } : b
                            ),
                          })
                        }
                        placeholder="Tipo do material..."
                        className="w-full min-w-44 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold print:border-0"
                      />
                    </td>
                    <td className="px-3.5 py-2">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Quantidade ${brk.itemType}`}
                        value={brk.quantity}
                        onChange={(e) =>
                          updateFc({
                            ...fc,
                            breakages: fc.breakages.map((b) =>
                              b.id === brk.id ? { ...b, quantity: Number(e.target.value) || 0 } : b
                            ),
                          })
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs print:border-0"
                      />
                    </td>
                    <td className="px-3.5 py-2">
                      <input
                        type="text"
                        aria-label={`Assinatura conferente ${brk.itemType}`}
                        value={brk.checkerSignature ?? ''}
                        onChange={(e) =>
                          updateFc({
                            ...fc,
                            breakages: fc.breakages.map((b) =>
                              b.id === brk.id ? { ...b, checkerSignature: e.target.value } : b
                            ),
                          })
                        }
                        placeholder="Visto / Nome"
                        className="w-36 rounded-lg border border-slate-300 px-2 py-1 text-xs print:border-0"
                      />
                    </td>
                    <td className="px-3.5 py-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        aria-label={`Valor reposição ${brk.itemType}`}
                        value={brk.replacementUnitPrice ?? ''}
                        onChange={(e) =>
                          updateFc({
                            ...fc,
                            breakages: fc.breakages.map((b) =>
                              b.id === brk.id
                                ? {
                                    ...b,
                                    replacementUnitPrice:
                                      e.target.value === '' ? null : Number(e.target.value),
                                  }
                                : b
                            ),
                          })
                        }
                        placeholder="0,00"
                        className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs print:border-0"
                      />
                    </td>
                    <td className="px-3.5 py-2 text-xs font-semibold text-slate-800">
                      {sub !== null ? `R$ ${sub.toFixed(2)}` : '—'}
                    </td>
                    <td className="no-print px-2 py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Remover linha ${brk.itemType || 'quebra'}`}
                        onClick={() =>
                          updateFc({
                            ...fc,
                            breakages: fc.breakages.filter((b) => b.id !== brk.id),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-bold text-xs text-slate-900">
                <td colSpan={4} className="px-3.5 py-2 text-right">
                  Total de reposição registrado:
                </td>
                <td className="px-3.5 py-2">R$ {totalBreakagesAmount.toFixed(2)}</td>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* 2 — HORA EXTRA */}
      <Card className="p-5 space-y-4 print-avoid-break">
        <h2 className="text-sm font-bold uppercase text-slate-900 border-b border-slate-200 pb-2">
          2 — Hora Extra
        </h2>

        <div className="space-y-3">
          <p className="text-xs font-bold text-slate-700">
            Hora extra garçons — Por hora por garçom
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label htmlFor="hew-hrs" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Qtade Hora
              </label>
              <input
                id="hew-hrs"
                type="number"
                min={0}
                step="0.5"
                value={fc.extraHoursWaiters.hours ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursWaiters: {
                      ...fc.extraHoursWaiters,
                      hours: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div>
              <label htmlFor="hew-cnt" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Qtde garçons
              </label>
              <input
                id="hew-cnt"
                type="number"
                min={0}
                value={fc.extraHoursWaiters.waitersCount ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursWaiters: {
                      ...fc.extraHoursWaiters,
                      waitersCount: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div>
              <label htmlFor="hew-rate" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Valor por hora (R$)
              </label>
              <input
                id="hew-rate"
                type="number"
                min={0}
                step="0.01"
                value={fc.extraHoursWaiters.hourlyRate ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursWaiters: {
                      ...fc.extraHoursWaiters,
                      hourlyRate: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Subtotal (R$)
              </span>
              <p className="min-h-12 flex items-center text-sm font-bold text-slate-900">
                {waitersSubtotal !== null ? `R$ ${waitersSubtotal.toFixed(2)}` : '—'}
              </p>
            </div>
            <div>
              <label htmlFor="hew-sig" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Assinatura conferente
              </label>
              <input
                id="hew-sig"
                type="text"
                value={fc.extraHoursWaiters.checkerSignature ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursWaiters: {
                      ...fc.extraHoursWaiters,
                      checkerSignature: e.target.value,
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-3">
          <p className="text-xs font-bold text-slate-700">Hora extra bebidas — Por hora</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="hed-hrs" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Qtade Hora
              </label>
              <input
                id="hed-hrs"
                type="number"
                min={0}
                step="0.5"
                value={fc.extraHoursDrinks.hours ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursDrinks: {
                      ...fc.extraHoursDrinks,
                      hours: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div>
              <label htmlFor="hed-rate" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Valor por hora (R$)
              </label>
              <input
                id="hed-rate"
                type="number"
                min={0}
                step="0.01"
                value={fc.extraHoursDrinks.hourlyRate ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursDrinks: {
                      ...fc.extraHoursDrinks,
                      hourlyRate: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Subtotal (R$)
              </span>
              <p className="min-h-12 flex items-center text-sm font-bold text-slate-900">
                {drinksSubtotal !== null ? `R$ ${drinksSubtotal.toFixed(2)}` : '—'}
              </p>
            </div>
            <div>
              <label htmlFor="hed-sig" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Assinatura conferente
              </label>
              <input
                id="hed-sig"
                type="text"
                value={fc.extraHoursDrinks.checkerSignature ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursDrinks: {
                      ...fc.extraHoursDrinks,
                      checkerSignature: e.target.value,
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* 3 — CONFERÊNCIA SOBRA DE BEBIDAS */}
      <Card className="overflow-hidden print-avoid-break">
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase text-slate-900">
            3 — Conferência Sobra de Bebidas
          </h2>
          <Button size="sm" variant="outline" onClick={addLeftoverDrinkRow} className="no-print">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar linha
          </Button>
        </div>
        <div tabIndex={0} role="region" aria-label="Sobra de bebidas" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Tipo</th>
                <th scope="col" className="px-3.5 py-2.5">Qtade</th>
                <th scope="col" className="px-3.5 py-2.5">Onde deixou ou com quem</th>
                <th scope="col" className="px-3.5 py-2.5">Assinatura Conferente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fc.leftoverDrinks.map((row) => (
                <tr key={row.id}>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label="Tipo de bebida"
                      value={row.drinkType}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          leftoverDrinks: fc.leftoverDrinks.map((r) =>
                            r.id === row.id ? { ...r, drinkType: e.target.value } : r
                          ),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold print:border-0"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Quantidade sobra ${row.drinkType}`}
                      value={row.quantityText}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          leftoverDrinks: fc.leftoverDrinks.map((r) =>
                            r.id === row.id ? { ...r, quantityText: e.target.value } : r
                          ),
                        })
                      }
                      placeholder="Ex.: 2 caixas"
                      className="w-32 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Local ou responsável sobra ${row.drinkType}`}
                      value={row.leftWhereOrWithWhom}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          leftoverDrinks: fc.leftoverDrinks.map((r) =>
                            r.id === row.id ? { ...r, leftWhereOrWithWhom: e.target.value } : r
                          ),
                        })
                      }
                      placeholder="Local / com quem..."
                      className="w-full min-w-44 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Assinatura sobra ${row.drinkType}`}
                      value={row.checkerSignature ?? ''}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          leftoverDrinks: fc.leftoverDrinks.map((r) =>
                            r.id === row.id ? { ...r, checkerSignature: e.target.value } : r
                          ),
                        })
                      }
                      className="w-36 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 4 — CONFERÊNCIA DE MATERIAL EXTRA PARA DEVOLUÇÃO */}
      <Card className="overflow-hidden print-avoid-break">
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase text-slate-900">
            4 — Conferência de Material Extra para Devolução
          </h2>
          <Button size="sm" variant="outline" onClick={addReturnMaterialRow} className="no-print">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar linha
          </Button>
        </div>
        <div tabIndex={0} role="region" aria-label="Material extra para devolução" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Tipo</th>
                <th scope="col" className="px-3.5 py-2.5">Qtade</th>
                <th scope="col" className="px-3.5 py-2.5">Onde deixou ou com quem</th>
                <th scope="col" className="px-3.5 py-2.5">Assinatura Conferente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fc.extraMaterialsReturn.map((row) => (
                <tr key={row.id}>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label="Material para devolução"
                      value={row.materialType}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          extraMaterialsReturn: fc.extraMaterialsReturn.map((r) =>
                            r.id === row.id ? { ...r, materialType: e.target.value } : r
                          ),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold print:border-0"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Quantidade devolução ${row.materialType}`}
                      value={row.quantityText}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          extraMaterialsReturn: fc.extraMaterialsReturn.map((r) =>
                            r.id === row.id ? { ...r, quantityText: e.target.value } : r
                          ),
                        })
                      }
                      className="w-32 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Local devolução ${row.materialType}`}
                      value={row.leftWhereOrWithWhom}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          extraMaterialsReturn: fc.extraMaterialsReturn.map((r) =>
                            r.id === row.id ? { ...r, leftWhereOrWithWhom: e.target.value } : r
                          ),
                        })
                      }
                      className="w-full min-w-44 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Assinatura devolução ${row.materialType}`}
                      value={row.checkerSignature ?? ''}
                      onChange={(e) =>
                        updateFc({
                          ...fc,
                          extraMaterialsReturn: fc.extraMaterialsReturn.map((r) =>
                            r.id === row.id ? { ...r, checkerSignature: e.target.value } : r
                          ),
                        })
                      }
                      className="w-36 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 5 — ASSINATURAS DIGITAIS DE ENCERRAMENTO */}
      <Card className="p-5 space-y-4 print-avoid-break">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="text-sm font-bold uppercase text-slate-900">
            5 — Assinaturas Digitais de Encerramento (Maître &amp; Cerimonial)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 no-print">
            Preenchimento conjunto ao final do evento com visto digital do Maître e do Cerimonial.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SignaturePad
            key={`${event.id}_maitre`}
            title="Assinatura do Maître (Equipe Elcio)"
            signerLabel="Nome do Maître responsável"
            signerPlaceholder="Nome completo do Maître..."
            signerName={fc.elcioTeamResponsible ?? ''}
            onSignerNameChange={(name) =>
              updateFc({
                ...fc,
                elcioTeamResponsible: name,
                ...(fc.maitreSignature
                  ? {
                      maitreSignature: {
                        ...fc.maitreSignature,
                        signerName: name.trim() || undefined,
                      },
                    }
                  : {}),
              })
            }
            value={fc.maitreSignature}
            onSaveSignature={(sig) =>
              updateFc({
                ...fc,
                maitreSignature: sig,
              })
            }
          />

          <SignaturePad
            key={`${event.id}_cerimonial`}
            title="Assinatura do Cerimonial"
            signerLabel="Nome do Cerimonial conferente"
            signerPlaceholder="Nome completo do Cerimonial..."
            signerName={fc.cerimonialCheckerName ?? ''}
            onSignerNameChange={(name) =>
              updateFc({
                ...fc,
                cerimonialCheckerName: name,
                ...(fc.cerimonialSignature
                  ? {
                      cerimonialSignature: {
                        ...fc.cerimonialSignature,
                        signerName: name.trim() || undefined,
                      },
                    }
                  : {}),
              })
            }
            value={fc.cerimonialSignature}
            onSaveSignature={(sig) =>
              updateFc({
                ...fc,
                cerimonialSignature: sig,
              })
            }
          />
        </div>
      </Card>

      {/* Observações e envio de foto */}
      <Card className="p-5 space-y-3 border-amber-300 bg-amber-50/50 print-avoid-break">
        <div>
          <label htmlFor="fc-notes" className="block text-xs font-semibold text-slate-700 mb-1">
            Observações finais do evento
          </label>
          <textarea
            id="fc-notes"
            rows={2}
            value={fc.notes ?? ''}
            onChange={(e) => updateFc({ ...fc, notes: e.target.value })}
            className={fieldInputClass}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs font-bold text-amber-950">{fc.photoInstruction}</p>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={fc.photoSentConfirmed}
              onChange={() => updateFc({ ...fc, photoSentConfirmed: !fc.photoSentConfirmed })}
              className="h-5 w-5 accent-emerald-600"
            />
            Foto enviada para 41 999093385
          </label>
        </div>
      </Card>
    </div>
  );
}

export default function ConferenciaFinalPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando conferência...</div>}>
      <FinalConferenceContent />
    </Suspense>
  );
}
