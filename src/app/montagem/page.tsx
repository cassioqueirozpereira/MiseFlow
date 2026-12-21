'use client';

import React, { Suspense } from 'react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import {
  Badge,
  Card,
  PendingQuantityBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import type { WaiterSetupSheet } from '@/types';

function WaiterSetupContent() {
  const { updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();

  if (!event) {
    return <p className="text-sm text-slate-500">Nenhum evento selecionado.</p>;
  }

  const ws = event.operationalSheets.waiterSetup;

  const updateWs = async (next: WaiterSetupSheet) => {
    await updateEvent({
      ...event,
      operationalSheets: {
        ...event.operationalSheets,
        waiterSetup: next,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
          5.6 Ficha de Montagem de Garçons
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Digitalização integral de MONTAGEM GARÇONS.pdf (Salão, Recepção, Café, Bolo, Noivos,
          Madrugada, Maître, Staff, Bebidas e Bar na Pista).
        </p>
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      <PrintSheetHeader
        sheetTitle="Ficha de Montagem de Garçons & Maître"
        sheetCategory="Frente de Salão e Bebidas"
        event={event}
        extraFields={[
          { label: 'Garçons', value: ws.waitersAssigned || '—' },
          { label: 'Copeira', value: ws.stewardsAssigned || '—' },
          { label: 'Cerimonial', value: ws.maitreInstructions.cerimonialName ?? '—' },
        ]}
      />

      {/* Equipe */}
      <Card className="p-5 space-y-4 print-avoid-break">
        <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
          Equipe Escalada e Horários
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="ws-garcons" className="block text-xs font-semibold text-slate-700 mb-1">
              Garçons
            </label>
            <input
              id="ws-garcons"
              type="text"
              value={ws.waitersAssigned}
              onChange={(e) => updateWs({ ...ws, waitersAssigned: e.target.value })}
              placeholder="Nomes / quantidade..."
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="ws-copeira" className="block text-xs font-semibold text-slate-700 mb-1">
              Copeira
            </label>
            <input
              id="ws-copeira"
              type="text"
              value={ws.stewardsAssigned}
              onChange={(e) => updateWs({ ...ws, stewardsAssigned: e.target.value })}
              placeholder="Nomes / quantidade..."
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="ws-cerim" className="block text-xs font-semibold text-slate-700 mb-1">
              Cerimonial
            </label>
            <input
              id="ws-cerim"
              type="text"
              value={ws.maitreInstructions.cerimonialName ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  maitreInstructions: {
                    ...ws.maitreInstructions,
                    cerimonialName: e.target.value,
                  },
                })
              }
              placeholder="Nome do cerimonial..."
              className={fieldInputClass}
            />
          </div>
        </div>
      </Card>

      {/* MONTAGEM DO SALÃO */}
      <Card className="p-5 space-y-4 print-avoid-break">
        <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
          Montagem do Salão
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="ts-plates" className="block text-xs font-semibold text-slate-700 mb-1">
              Pratos na mesa (SIM)
            </label>
            <select
              id="ts-plates"
              value={ws.tableSetup.platesOnTable}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    platesOnTable: e.target.value as typeof ws.tableSetup.platesOnTable,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="1_G_P">1 (G)(P)</option>
              <option value="2_G_P">2 (G)(P)</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>

          <div>
            <label htmlFor="ts-cutlery" className="block text-xs font-semibold text-slate-700 mb-1">
              Jogo de talher (Garfo e Faca)
            </label>
            <select
              id="ts-cutlery"
              value={ws.tableSetup.cutlerySet}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    cutlerySet: e.target.value as typeof ws.tableSetup.cutlerySet,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="1_G_P">1 (G)(P)</option>
              <option value="2_G_P">2 (G)(P)</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>

          <div>
            <label htmlFor="ts-glass-type" className="block text-xs font-semibold text-slate-700 mb-1">
              Tipo de taça na mesa
            </label>
            <select
              id="ts-glass-type"
              value={ws.tableSetup.glassType}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    glassType: e.target.value as typeof ws.tableSetup.glassType,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="vidro_lirio">Vidro lírio</option>
              <option value="vidro_lisa">Vidro lisa</option>
              <option value="cristal">Cristal</option>
              <option value="alugada">Taça alugada</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>

          <div>
            <label htmlFor="ts-glass-count" className="block text-xs font-semibold text-slate-700 mb-1">
              Qtde taças por lugar
            </label>
            <input
              id="ts-glass-count"
              type="number"
              min={0}
              value={ws.tableSetup.glassesOnTableCount ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    glassesOnTableCount: e.target.value === '' ? null : Number(e.target.value),
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
        </div>

        {ws.tableSetup.glassType === 'alugada' && (
          <div>
            <label htmlFor="ts-rented" className="block text-xs font-semibold text-slate-700 mb-1">
              Especificação da taça alugada
            </label>
            <input
              id="ts-rented"
              type="text"
              value={ws.tableSetup.glassRentedNotes ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: { ...ws.tableSetup, glassRentedNotes: e.target.value },
                })
              }
              className={fieldInputClass}
            />
          </div>
        )}

        <div className="flex flex-wrap gap-4 pt-1">
          {(
            [
              { key: 'hasUniversalGlass', label: 'Taça Universal' },
              { key: 'hasSparklingGlass', label: 'Taça de Espumante' },
              { key: 'hasWaterGlass', label: 'Taça de Água' },
              { key: 'hasWineGlass', label: 'Taça de Vinho' },
              { key: 'hasBemCasado', label: 'Bem Casado' },
            ] as const
          ).map((chk) => (
            <label key={chk.key} className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={ws.tableSetup[chk.key]}
                onChange={() => {
                  const isTrackedGlass =
                    chk.key === 'hasWineGlass' || chk.key === 'hasSparklingGlass';
                  updateWs({
                    ...ws,
                    tableSetup: {
                      ...ws.tableSetup,
                      [chk.key]: !ws.tableSetup[chk.key],
                      ...(isTrackedGlass
                        ? {
                            fieldSources: {
                              ...ws.tableSetup.fieldSources,
                              [chk.key]: 'manual',
                            },
                          }
                        : {}),
                    },
                  });
                }}
                className="h-4 w-4 accent-amber-600"
              />
              {chk.label}
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="ts-sousplat" className="block text-xs font-semibold text-slate-700 mb-1">
              Sousplast
            </label>
            <select
              id="ts-sousplat"
              value={ws.tableSetup.sousplastSource}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    sousplastSource: e.target.value as typeof ws.tableSetup.sousplastSource,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="elcio">Do Elcio</option>
              <option value="decoracao">Da Decoração</option>
              <option value="nao_usa">Não usa</option>
            </select>
          </div>

          <div>
            <label htmlFor="ts-napkin" className="block text-xs font-semibold text-slate-700 mb-1">
              Guardanapo
            </label>
            <select
              id="ts-napkin"
              value={ws.tableSetup.napkinSource}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    napkinSource: e.target.value as typeof ws.tableSetup.napkinSource,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="elcio">Do Elcio</option>
              <option value="decoracao">Da Decoração</option>
              <option value="nao_usa">Não usa</option>
            </select>
          </div>

          <div>
            <label htmlFor="ts-ornament" className="block text-xs font-semibold text-slate-700 mb-1">
              Enfeite do guardanapo
            </label>
            <select
              id="ts-ornament"
              value={ws.tableSetup.napkinOrnament}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    napkinOrnament: e.target.value as typeof ws.tableSetup.napkinOrnament,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="pata_de_vaca">Pata de vaca</option>
              <option value="envelope">Envelope</option>
              <option value="ver_no_local">Ver no local</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>

          <div>
            <label htmlFor="ts-menu" className="block text-xs font-semibold text-slate-700 mb-1">
              Cardápio na mesa
            </label>
            <select
              id="ts-menu"
              value={ws.tableSetup.menuDisplay}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    menuDisplay: e.target.value as typeof ws.tableSetup.menuDisplay,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="envelope">Envelope</option>
              <option value="por_mesa">Por mesa</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-slate-100 pt-3">
          <div>
            <label htmlFor="ts-total-seats" className="block text-xs font-semibold text-slate-700 mb-1">
              Montagem das mesas — Total lugares
            </label>
            <input
              id="ts-total-seats"
              type="number"
              min={0}
              value={ws.tableSetup.totalTableSeats ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    totalTableSeats: e.target.value === '' ? null : Number(e.target.value),
                    fieldSources: {
                      ...ws.tableSetup.fieldSources,
                      totalTableSeats: 'manual',
                    },
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="ts-bride-seats" className="block text-xs font-semibold text-slate-700 mb-1">
              Lugares Noivos
            </label>
            <input
              id="ts-bride-seats"
              type="number"
              min={0}
              value={ws.tableSetup.brideGroomSeats ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    brideGroomSeats: e.target.value === '' ? null : Number(e.target.value),
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="ts-guest-seats" className="block text-xs font-semibold text-slate-700 mb-1">
              Lugares Convidados
            </label>
            <input
              id="ts-guest-seats"
              type="number"
              min={0}
              value={ws.tableSetup.guestSeats ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  tableSetup: {
                    ...ws.tableSetup,
                    guestSeats: e.target.value === '' ? null : Number(e.target.value),
                    fieldSources: {
                      ...ws.tableSetup.fieldSources,
                      guestSeats: 'manual',
                    },
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
        </div>
      </Card>

      {/* RECEPÇÃO + MESA DE CAFÉ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5 space-y-3 print-avoid-break">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-950">
              Recepção dos Convidados
            </h2>
            <PendingQuantityBadge quantity={ws.receptionSetup.flavoredWaterQuantity} />
          </div>

          <div className="flex flex-wrap gap-4">
            {(
              [
                { key: 'flavoredWaterIncluded', label: 'Água saborizada' },
                { key: 'hasBeverageDispenser', label: 'Suqueira' },
                { key: 'hasUniversalGlass', label: 'Taça Universal' },
                { key: 'hasBicoDeJacaGlass', label: 'Taça Bico de Jaca' },
                { key: 'icedTeaIncluded', label: 'Chá gelado' },
              ] as const
            ).map((chk) => (
              <label key={chk.key} className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={ws.receptionSetup[chk.key]}
                  onChange={() => {
                    const isTrackedRec = chk.key !== 'icedTeaIncluded';
                    updateWs({
                      ...ws,
                      receptionSetup: {
                        ...ws.receptionSetup,
                        [chk.key]: !ws.receptionSetup[chk.key],
                        ...(isTrackedRec
                          ? {
                              fieldSources: {
                                ...ws.receptionSetup.fieldSources,
                                [chk.key]: 'manual',
                              },
                            }
                          : {}),
                      },
                    });
                  }}
                  className="h-4 w-4 accent-amber-600"
                />
                {chk.label}
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rec-time" className="block text-xs font-semibold text-slate-700 mb-1">
                Horário da recepção
              </label>
              <input
                id="rec-time"
                type="text"
                value={ws.receptionSetup.flavoredWaterTime ?? ''}
                onChange={(e) =>
                  updateWs({
                    ...ws,
                    receptionSetup: { ...ws.receptionSetup, flavoredWaterTime: e.target.value },
                  })
                }
                placeholder="Ex.: 19:00"
                className={fieldInputClass}
              />
            </div>
            <div>
              <label htmlFor="rec-obs" className="block text-xs font-semibold text-slate-700 mb-1">
                Obs. especial recepção
              </label>
              <input
                id="rec-obs"
                type="text"
                value={ws.receptionSetup.specialNotes ?? ''}
                onChange={(e) =>
                  updateWs({
                    ...ws,
                    receptionSetup: { ...ws.receptionSetup, specialNotes: e.target.value },
                  })
                }
                className={fieldInputClass}
              />
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3 print-avoid-break">
          <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
            Mesa de Café
          </h2>
          <div className="flex flex-wrap gap-4">
            {(
              [
                { key: 'included', label: 'Mesa de Café (Sim)' },
                { key: 'hasSamovar', label: 'Samovar' },
                { key: 'hasCups', label: 'Xícaras' },
                { key: 'hasSweetenerAndSugar', label: 'Adoçante / Açúcar' },
                { key: 'hasPetitFour', label: 'Petit Four' },
                { key: 'serveAfterMeal', label: 'Servir após jantar/almoço' },
              ] as const
            ).map((chk) => (
              <label key={chk.key} className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={ws.coffeeTableSetup[chk.key]}
                  onChange={() => {
                    const isTrackedCoffee = chk.key !== 'serveAfterMeal';
                    updateWs({
                      ...ws,
                      coffeeTableSetup: {
                        ...ws.coffeeTableSetup,
                        [chk.key]: !ws.coffeeTableSetup[chk.key],
                        ...(isTrackedCoffee
                          ? {
                              fieldSources: {
                                ...ws.coffeeTableSetup.fieldSources,
                                [chk.key]: 'manual',
                              },
                            }
                          : {}),
                      },
                    });
                  }}
                  className="h-4 w-4 accent-amber-600"
                />
                {chk.label}
              </label>
            ))}
          </div>
          <div>
            <label htmlFor="cof-before" className="block text-xs font-semibold text-slate-700 mb-1">
              Montar a mesa antes?
            </label>
            <select
              id="cof-before"
              value={
                ws.coffeeTableSetup.setupBeforeEvent === null
                  ? 'indefinido'
                  : ws.coffeeTableSetup.setupBeforeEvent
                    ? 'sim'
                    : 'nao'
              }
              onChange={(e) =>
                updateWs({
                  ...ws,
                  coffeeTableSetup: {
                    ...ws.coffeeTableSetup,
                    setupBeforeEvent:
                      e.target.value === 'indefinido' ? null : e.target.value === 'sim',
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="indefinido">Não definido</option>
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </div>
        </Card>
      </div>

      {/* BOLO, SOBREMESAS, NOIVOS & MADRUGADA */}
      <Card className="p-5 space-y-4 print-avoid-break">
        <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
          Bolo, Sobremesas, Mesa dos Noivos e Lanche da Madrugada
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="cake-plate" className="block text-xs font-semibold text-slate-700 mb-1">
              Bolo servir em (Prato)
            </label>
            <select
              id="cake-plate"
              value={ws.cakeAndDessertsSetup.cakePlateType}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  cakeAndDessertsSetup: {
                    ...ws.cakeAndDessertsSetup,
                    cakePlateType: e.target.value as typeof ws.cakeAndDessertsSetup.cakePlateType,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="louca">Prato Louça</option>
              <option value="plastico">Prato Plástico</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>
          <div>
            <label htmlFor="cake-fork" className="block text-xs font-semibold text-slate-700 mb-1">
              Garfo de bolo
            </label>
            <select
              id="cake-fork"
              value={ws.cakeAndDessertsSetup.cakeForkType}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  cakeAndDessertsSetup: {
                    ...ws.cakeAndDessertsSetup,
                    cakeForkType: e.target.value as typeof ws.cakeAndDessertsSetup.cakeForkType,
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="inox">Garfo Inox</option>
              <option value="plastico">Garfo Plástico</option>
              <option value="nao_definido">Não definido</option>
            </select>
          </div>
          <div>
            <label htmlFor="dessert-plated" className="block text-xs font-semibold text-slate-700 mb-1">
              Sobremesa empratada da cozinha
            </label>
            <input
              id="dessert-plated"
              type="text"
              value={ws.cakeAndDessertsSetup.platedDessertFromKitchen ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  cakeAndDessertsSetup: {
                    ...ws.cakeAndDessertsSetup,
                    platedDessertFromKitchen: e.target.value,
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 pt-3">
          <div>
            <label htmlFor="bride-serve" className="block text-xs font-semibold text-slate-700 mb-1">
              Servir mesa dos noivos
            </label>
            <select
              id="bride-serve"
              value={ws.brideGroomTableSetup.serveTable ? 'sim' : 'nao_abrem'}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  brideGroomTableSetup: {
                    ...ws.brideGroomTableSetup,
                    serveTable: e.target.value === 'sim',
                    theyOpenBuffet: e.target.value !== 'sim',
                  },
                })
              }
              className={fieldInputClass}
            >
              <option value="nao_abrem">Não (eles abrem o buffet)</option>
              <option value="sim">Sim (servir na mesa)</option>
            </select>
          </div>

          {ws.brideGroomTableSetup.serveTable && (
            <div>
              <label htmlFor="bride-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                Quantas pessoas na mesa dos noivos
              </label>
              <input
                id="bride-qty"
                type="number"
                min={1}
                value={ws.brideGroomTableSetup.peopleCount ?? ''}
                onChange={(e) =>
                  updateWs({
                    ...ws,
                    brideGroomTableSetup: {
                      ...ws.brideGroomTableSetup,
                      peopleCount: e.target.value === '' ? null : Number(e.target.value),
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="late-snack" className="block text-xs font-semibold text-slate-700 mb-1">
              Lanche da madrugada
            </label>
            <input
              id="late-snack"
              type="text"
              value={ws.lateNightSnackSetup.selectedOptionName ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  lateNightSnackSetup: {
                    ...ws.lateNightSnackSetup,
                    included:
                      Boolean(e.target.value.trim()) ||
                      Boolean(ws.lateNightSnackSetup.otherOption?.trim()),
                    selectedOptionName: e.target.value,
                  },
                })
              }
              placeholder="Opção principal..."
              className={fieldInputClass}
            />
          </div>

          <div>
            <label htmlFor="late-snack-other" className="block text-xs font-semibold text-slate-700 mb-1">
              Outra opção (madrugada)
            </label>
            <input
              id="late-snack-other"
              type="text"
              value={ws.lateNightSnackSetup.otherOption ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  lateNightSnackSetup: {
                    ...ws.lateNightSnackSetup,
                    included:
                      Boolean(e.target.value.trim()) ||
                      Boolean(ws.lateNightSnackSetup.selectedOptionName?.trim()),
                    otherOption: e.target.value,
                  },
                })
              }
              placeholder="Outra opção combinada..."
              className={fieldInputClass}
            />
          </div>
        </div>
      </Card>

      {/* ATENÇÃO METRI & KIT STAFF */}
      <Card className="p-5 space-y-3 border-amber-300 bg-amber-50/50 print-avoid-break">
        <h2 className="text-base font-bold uppercase tracking-wide text-amber-950">
          Atenção Maître &amp; Separação Antecipada para Staff
        </h2>
        <ul className="list-disc pl-5 space-y-1 text-xs font-semibold text-amber-950">
          {ws.maitreInstructions.standardChecklistNotes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
        <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-950 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={ws.maitreInstructions.staffKit.serveNonAlcoholicToStaff}
            onChange={() =>
              updateWs({
                ...ws,
                maitreInstructions: {
                  ...ws.maitreInstructions,
                  staffKit: {
                    ...ws.maitreInstructions.staffKit,
                    serveNonAlcoholicToStaff:
                      !ws.maitreInstructions.staffKit.serveNonAlcoholicToStaff,
                  },
                },
              })
            }
            className="h-4 w-4 accent-amber-600"
          />
          Não esquecer de servir bebidas não alcoólicas para staff
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-2">
          <div>
            <label htmlFor="stf-plates" className="block text-xs font-semibold text-slate-700 mb-1">
              Pratos (staff)
            </label>
            <input
              id="stf-plates"
              type="text"
              value={ws.maitreInstructions.staffKit.plates}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  maitreInstructions: {
                    ...ws.maitreInstructions,
                    staffKit: { ...ws.maitreInstructions.staffKit, plates: e.target.value },
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="stf-cut" className="block text-xs font-semibold text-slate-700 mb-1">
              Garfo e faca (staff)
            </label>
            <input
              id="stf-cut"
              type="text"
              value={ws.maitreInstructions.staffKit.cutlery}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  maitreInstructions: {
                    ...ws.maitreInstructions,
                    staffKit: { ...ws.maitreInstructions.staffKit, cutlery: e.target.value },
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="stf-cups" className="block text-xs font-semibold text-slate-700 mb-1">
              Copos descartáveis
            </label>
            <input
              id="stf-cups"
              type="text"
              value={ws.maitreInstructions.staffKit.disposableCups}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  maitreInstructions: {
                    ...ws.maitreInstructions,
                    staffKit: {
                      ...ws.maitreInstructions.staffKit,
                      disposableCups: e.target.value,
                    },
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="stf-nap" className="block text-xs font-semibold text-slate-700 mb-1">
              Guardanapo de papel
            </label>
            <input
              id="stf-nap"
              type="text"
              value={ws.maitreInstructions.staffKit.paperNapkins}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  maitreInstructions: {
                    ...ws.maitreInstructions,
                    staffKit: {
                      ...ws.maitreInstructions.staffKit,
                      paperNapkins: e.target.value,
                    },
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
        </div>
      </Card>

      {/* PÁGINA 2 — BEBIDAS SERVIDAS & BAR NA PISTA */}
      <Card className="overflow-hidden print-avoid-break">
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
            Bebidas Servidas
          </h2>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label="Bebidas servidas no evento"
          className="w-full max-w-full overflow-x-auto overscroll-x-contain"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Servir</th>
                <th scope="col" className="px-3.5 py-2.5">Bebida</th>
                <th scope="col" className="px-3.5 py-2.5">Quantidade</th>
                <th scope="col" className="px-3.5 py-2.5">Detalhe / Espumante / Operador</th>
                <th scope="col" className="px-3.5 py-2.5">OBS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ws.drinksServed.map((drink) => (
                <tr key={drink.id} className={drink.included ? 'bg-white' : 'bg-slate-50 text-slate-400'}>
                  <td className="px-3.5 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Servir ${drink.name}`}
                      checked={drink.included}
                      onChange={() =>
                        updateWs({
                          ...ws,
                          drinksServed: ws.drinksServed.map((d) =>
                            d.id === drink.id
                              ? { ...d, included: !d.included, isManualOverride: true }
                              : d
                          ),
                        })
                      }
                      className="h-5 w-5 accent-amber-600 cursor-pointer"
                    />
                  </td>
                  <th scope="row" className="px-3.5 py-2 font-semibold text-left">
                    {drink.name}
                  </th>
                  <td className="px-3.5 py-2">
                    <PendingQuantityBadge quantity={drink.quantity} />
                  </td>
                  <td className="px-3.5 py-2 text-xs">
                    {drink.name === 'CERVEJA' && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(drink.hasOperator)}
                          onChange={() =>
                            updateWs({
                              ...ws,
                              drinksServed: ws.drinksServed.map((d) =>
                                d.id === drink.id ? { ...d, hasOperator: !d.hasOperator } : d
                              ),
                            })
                          }
                          className="h-4 w-4 accent-amber-600"
                        />
                        Operador: sim
                      </label>
                    )}
                    {drink.name === 'ESPUMANTE' && (
                      <div className="flex flex-wrap items-center gap-2 text-slate-700">
                        <select
                          aria-label="Modo de serviço do espumante"
                          value={drink.sparklingMode ?? 'so_brinde'}
                          onChange={(e) =>
                            updateWs({
                              ...ws,
                              drinksServed: ws.drinksServed.map((d) =>
                                d.id === drink.id
                                  ? {
                                      ...d,
                                      sparklingMode: e.target.value as 'so_brinde' | 'brinde_e_festa',
                                    }
                                  : d
                              ),
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="so_brinde">Só brinde</option>
                          <option value="brinde_e_festa">Brinde com todos e servir durante festa</option>
                        </select>
                        {drink.sparklingMode === 'so_brinde' && (
                          <input
                            type="number"
                            min={0}
                            aria-label="Quantidade de pessoas no brinde"
                            value={drink.sparklingToastGuests ?? ''}
                            onChange={(e) =>
                              updateWs({
                                ...ws,
                                drinksServed: ws.drinksServed.map((d) =>
                                  d.id === drink.id
                                    ? {
                                        ...d,
                                        sparklingToastGuests:
                                          e.target.value === '' ? null : Number(e.target.value),
                                      }
                                    : d
                                ),
                              })
                            }
                            placeholder="Pessoas"
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          />
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      aria-label={`Observação ${drink.name}`}
                      value={drink.notes ?? ''}
                      onChange={(e) =>
                        updateWs({
                          ...ws,
                          drinksServed: ws.drinksServed.map((d) =>
                            d.id === drink.id ? { ...d, notes: e.target.value } : d
                          ),
                        })
                      }
                      placeholder="OBS..."
                      className="w-full min-w-36 rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-900 print:border-0"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* BAR NA PISTA & CERIMÔNIA */}
      <Card className="p-5 space-y-4 print-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h2 className="text-base font-bold uppercase tracking-wide text-slate-950">
            Bar na Pista &amp; Recepção de Cerimônia
          </h2>
          <Badge tone={ws.danceFloorBar.setupBar ? 'amber' : 'neutral'}>
            {ws.danceFloorBar.setupBar ? 'Montar Bar' : 'Sem Bar na Pista'}
          </Badge>
        </div>

        <p className="text-xs text-slate-600">{ws.danceFloorBar.ruleReminder}</p>

        <div className="flex flex-wrap gap-5">
          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={ws.danceFloorBar.setupBar}
              onChange={() =>
                updateWs({
                  ...ws,
                  danceFloorBar: {
                    ...ws.danceFloorBar,
                    setupBar: !ws.danceFloorBar.setupBar,
                    fieldSources: {
                      ...ws.danceFloorBar.fieldSources,
                      setupBar: 'manual',
                    },
                  },
                })
              }
              className="h-4 w-4 accent-amber-600"
            />
            Montar bar na pista
          </label>
          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={ws.danceFloorBar.verifyOnSite}
              onChange={() =>
                updateWs({
                  ...ws,
                  danceFloorBar: {
                    ...ws.danceFloorBar,
                    verifyOnSite: !ws.danceFloorBar.verifyOnSite,
                  },
                })
              }
              className="h-4 w-4 accent-amber-600"
            />
            Verificar no local
          </label>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-slate-700">Vai ter Bartender:</span>
            <select
              aria-label="Vai ter Bartender"
              value={
                ws.danceFloorBar.hasBartender === null
                  ? 'indefinido'
                  : ws.danceFloorBar.hasBartender
                    ? 'sim'
                    : 'nao'
              }
              onChange={(e) =>
                updateWs({
                  ...ws,
                  danceFloorBar: {
                    ...ws.danceFloorBar,
                    hasBartender:
                      e.target.value === 'indefinido' ? null : e.target.value === 'sim',
                  },
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold"
            >
              <option value="indefinido">Não definido</option>
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="bar-before" className="block text-xs font-semibold text-slate-700 mb-1">
              Recepção antes da cerimônia
            </label>
            <textarea
              id="bar-before"
              rows={2}
              value={ws.danceFloorBar.receptionBeforeCeremony ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  danceFloorBar: {
                    ...ws.danceFloorBar,
                    receptionBeforeCeremony: e.target.value,
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
          <div>
            <label htmlFor="bar-after" className="block text-xs font-semibold text-slate-700 mb-1">
              Recepção após cerimônia
            </label>
            <textarea
              id="bar-after"
              rows={2}
              value={ws.danceFloorBar.receptionAfterCeremony ?? ''}
              onChange={(e) =>
                updateWs({
                  ...ws,
                  danceFloorBar: {
                    ...ws.danceFloorBar,
                    receptionAfterCeremony: e.target.value,
                  },
                })
              }
              className={fieldInputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="bar-att" className="block text-xs font-semibold text-slate-700 mb-1">
            ATENÇÃO (Observações gerais de montagem)
          </label>
          <textarea
            id="bar-att"
            rows={2}
            value={ws.danceFloorBar.attentionNotes ?? ''}
            onChange={(e) =>
              updateWs({
                ...ws,
                danceFloorBar: { ...ws.danceFloorBar, attentionNotes: e.target.value },
              })
            }
            className={fieldInputClass}
          />
        </div>
      </Card>
    </div>
  );
}

export default function MontagemPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando montagem...</div>}>
      <WaiterSetupContent />
    </Suspense>
  );
}
