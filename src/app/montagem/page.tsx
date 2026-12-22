'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Clock,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import { SheetSaveBar } from '@/components/SheetSaveBar';
import { WaiterAttachmentsPanel } from '@/components/WaiterAttachmentsPanel';
import { WaiterLiveChecklist } from '@/components/WaiterLiveChecklist';
import {
  Badge,
  Button,
  Card,
  PendingQuantityBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import {
  CAKE_TRIGGER_EVENT_PRESETS,
  NAPKIN_FOLD_PRESETS,
  formatWaitersTeamSummary,
  resolveChecklistConfig,
  resolveWaitersTeamList,
  type WaiterChecklistTaskId,
} from '@/lib/waiterChecklistUtils';
import type { WaiterChecklistExecution, WaiterSetupSheet } from '@/types';

type MontagemTab = 'config' | 'checklist';

function WaiterSetupContent() {
  const {
    auth,
    persistenceMode,
    updateWaiterSetupSheet,
    uploadWaiterAttachment,
    deleteWaiterAttachment,
  } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();

  const [tabOverride, setTabOverride] = useState<MontagemTab | null>(null);
  const [draftState, setDraftState] = useState<{
    baseKey: string;
    setup: WaiterSetupSheet;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const activeTab: MontagemTab =
    tabOverride ?? (auth.user?.role === 'operational' ? 'checklist' : 'config');

  const wsBaseKey = event ? `${event.id}:${event.version ?? 0}:${event.updatedAt}` : '';
  const activeDraft =
    draftState && draftState.baseKey === wsBaseKey ? draftState : null;

  const serverWs = event?.operationalSheets.waiterSetup;
  const ws = useMemo(
    () => activeDraft?.setup ?? serverWs,
    [activeDraft, serverWs]
  );

  const hasChanges = useMemo(() => {
    if (!serverWs || !activeDraft) return false;
    const cleanServer = { ...serverWs, attachments: undefined };
    const cleanDraft = { ...activeDraft.setup, attachments: undefined };
    return JSON.stringify(cleanDraft) !== JSON.stringify(cleanServer);
  }, [activeDraft, serverWs]);

  if (!event || !ws || !serverWs) {
    return <p className="text-sm text-slate-500">Nenhum evento selecionado.</p>;
  }

  const updateWs = (next: WaiterSetupSheet) => {
    setDraftState({ baseKey: wsBaseKey, setup: next });
    setSaveError(null);
  };

  const waitersTeam = resolveWaitersTeamList(ws);
  const checklistCfg = resolveChecklistConfig(ws);

  const updateWaiterTeam = (nextTeam: string[]) => {
    const normalizedList = nextTeam.length > 0 ? nextTeam : [''];
    updateWs({
      ...ws,
      waitersAssigned: formatWaitersTeamSummary(normalizedList),
      maitreInstructions: {
        ...ws.maitreInstructions,
        waitersTeam: normalizedList,
      },
    });
  };

  const updateChecklistCfg = (patch: Partial<typeof checklistCfg>) => {
    updateWs({
      ...ws,
      ...(patch.flavoredWaterDeadline !== undefined
        ? {
            receptionSetup: {
              ...ws.receptionSetup,
              flavoredWaterTime: patch.flavoredWaterDeadline,
            },
          }
        : {}),
      maitreInstructions: {
        ...ws.maitreInstructions,
        checklistConfig: {
          ...checklistCfg,
          ...patch,
        },
      },
    });
  };

  const handleCancelChanges = () => {
    if (isSaving) return;
    setDraftState(null);
    setSaveError(null);
    setToastMessage('Alterações pendentes descartadas.');
  };

  const handleSaveConfig = async () => {
    if (isSaving || !hasChanges) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const cleanedTeam = resolveWaitersTeamList(ws)
        .map((n) => n.trim())
        .filter(Boolean);
      const setupToPersist: WaiterSetupSheet = {
        ...ws,
        waitersAssigned: cleanedTeam.join(', '),
        maitreInstructions: {
          ...ws.maitreInstructions,
          waitersTeam: cleanedTeam.length > 0 ? cleanedTeam : [],
          checklistExecutions: serverWs.maitreInstructions.checklistExecutions,
        },
        attachments: serverWs.attachments,
      };
      await updateWaiterSetupSheet(
        event.id,
        setupToPersist,
        'Ficha de montagem e checklist do maître atualizados.'
      );
      setDraftState(null);
      setToastMessage('Montagem e checklist salvos no banco com sucesso!');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Erro ao salvar a ficha de montagem.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveLiveExecution = async (
    taskId: WaiterChecklistTaskId,
    execution: WaiterChecklistExecution,
    auditSummary: string
  ) => {
    const nextSetup: WaiterSetupSheet = {
      ...serverWs,
      maitreInstructions: {
        ...serverWs.maitreInstructions,
        checklistExecutions: {
          ...(serverWs.maitreInstructions.checklistExecutions ?? {}),
          [taskId]: execution,
        },
      },
    };
    await updateWaiterSetupSheet(event.id, nextSetup, auditSummary);
  };

  const attachments = serverWs.attachments ?? [];

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
            5.6 Montagem de Garçons &amp; Checklist do Maître
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configuração da montagem do salão, horários operacionais, anexos complementares e checklist ao vivo com alertas.
          </p>
        </div>

        {/* Alternância entre Configuração e Checklist ao Vivo */}
        <div
          role="tablist"
          aria-label="Modo da ficha de montagem"
          className="flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'config'}
            onClick={() => setTabOverride('config')}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'config'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Configurar montagem
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'checklist'}
            onClick={() => setTabOverride('checklist')}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'checklist'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Checklist ao vivo (Maître)
          </button>
        </div>
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      <PrintSheetHeader
        sheetTitle="Ficha de Montagem de Garçons & Checklist do Maître"
        sheetCategory="Frente de Salão e Bebidas"
        event={event}
        extraFields={[
          { label: 'Maître', value: ws.maitreInstructions.maitreName?.trim() || '—' },
          { label: 'Garçons', value: ws.waitersAssigned || '—' },
          { label: 'Cerimonial', value: ws.maitreInstructions.cerimonialName ?? '—' },
        ]}
      />

      {activeTab === 'checklist' ? (
        <>
          {hasChanges && (
            <div
              role="status"
              className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950"
            >
              <span>
                Você tem alterações não salvas na aba &quot;Configurar montagem&quot;. Salve lá para refletir aqui.
              </span>
              <Button size="sm" variant="outline" onClick={() => setTabOverride('config')}>
                Voltar e salvar
              </Button>
            </div>
          )}

          <WaiterLiveChecklist
            event={event}
            ws={serverWs}
            currentUserName={auth.user?.name || serverWs.maitreInstructions.maitreName || 'Maître'}
            persistenceMode={persistenceMode}
            onSaveChecklistExecution={handleSaveLiveExecution}
            onUploadAttachment={(payload) => uploadWaiterAttachment(event.id, payload)}
            onDeleteAttachment={(attId) => deleteWaiterAttachment(event.id, attId)}
            onOpenConfigTab={() => setTabOverride('config')}
          />
        </>
      ) : (
        <div className="space-y-5">
          {/* Equipe Escalada (Maître + Garçons linha a linha + Cerimonial; sem Copeira) */}
          <Card className="p-4 sm:p-5 space-y-4 print-avoid-break">
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
              Equipe Escalada
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="ws-maitre" className="block text-xs font-semibold text-slate-700 mb-1">
                  Maître responsável
                </label>
                <input
                  id="ws-maitre"
                  type="text"
                  value={ws.maitreInstructions.maitreName ?? ''}
                  onChange={(e) =>
                    updateWs({
                      ...ws,
                      maitreInstructions: {
                        ...ws.maitreInstructions,
                        maitreName: e.target.value,
                      },
                    })
                  }
                  placeholder="Nome do Maître responsável..."
                  className={fieldInputClass}
                />
              </div>

              <div className="min-w-0">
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

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Garçons escalados ({waitersTeam.filter((n) => n.trim()).length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => updateWaiterTeam([...waitersTeam, ''])}
                  className="no-print"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar garçom
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {waitersTeam.map((waiterName, idx) => (
                  <div key={idx} className="flex items-center gap-2 min-w-0">
                    <input
                      type="text"
                      aria-label={`Garçom ${idx + 1}`}
                      value={waiterName}
                      onChange={(e) => {
                        const next = [...waitersTeam];
                        next[idx] = e.target.value;
                        updateWaiterTeam(next);
                      }}
                      placeholder={`Nome do garçom ${idx + 1}...`}
                      className={fieldInputClass}
                    />
                    {waitersTeam.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remover garçom ${idx + 1}`}
                        onClick={() =>
                          updateWaiterTeam(waitersTeam.filter((_, i) => i !== idx))
                        }
                        className="no-print inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* 1 — COMO A MESA VAI FICAR MONTADA */}
          <Card className="p-4 sm:p-5 space-y-4 print-avoid-break">
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
              1 — Montagem das Mesas (Guardanapo, Sousplat, Pratos, Talheres e Taças)
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0 sm:col-span-2">
                <label htmlFor="ts-napkin-fold" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tipo de dobra do guardanapo
                </label>
                <input
                  id="ts-napkin-fold"
                  type="text"
                  value={ws.tableSetup.napkinFold ?? ''}
                  onChange={(e) =>
                    updateWs({
                      ...ws,
                      tableSetup: { ...ws.tableSetup, napkinFold: e.target.value },
                    })
                  }
                  placeholder="Ex.: Envelope, Bolso, Tradicional..."
                  className={fieldInputClass}
                />
                <div className="no-print mt-1.5 flex flex-wrap gap-1.5">
                  {NAPKIN_FOLD_PRESETS.map((fold) => (
                    <button
                      key={fold}
                      type="button"
                      onClick={() =>
                        updateWs({
                          ...ws,
                          tableSetup: { ...ws.tableSetup, napkinFold: fold },
                        })
                      }
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                        ws.tableSetup.napkinFold === fold
                          ? 'border-amber-600 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {fold}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-0">
                <label htmlFor="ts-sousplat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sousplat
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

              <div className="min-w-0">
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

              <div className="min-w-0">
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

              <div className="min-w-0">
                <label htmlFor="ts-plates" className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantos pratos vai na mesa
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
                  <option value="1_G_P">Só prato grande (1 prato G)</option>
                  <option value="2_G_P">Prato grande + pequeno (2: G e P)</option>
                  <option value="nao_definido">Não definido</option>
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="ts-cutlery" className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantos talheres vai na mesa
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
                  <option value="1_G_P">2 talheres (1G + 1P / garfo e faca)</option>
                  <option value="2_G_P">4 talheres (2 grandes + 2 pequenos)</option>
                  <option value="nao_definido">Não definido</option>
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="ts-glass-count" className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantas taças vai na mesa (por lugar)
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
                        glassesOnTableCount:
                          e.target.value === '' ? null : Number(e.target.value),
                      },
                    })
                  }
                  className={fieldInputClass}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="ts-glass-type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Modelo das taças na mesa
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

              <div className="min-w-0">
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-slate-100 pt-3">
              <div className="min-w-0">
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
              <div className="min-w-0">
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
              <div className="min-w-0">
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

          {/* 2 a 6 — HORÁRIOS DO CHECKLIST DO MAÎTRE (NA ORDEM SOLICITADA) */}
          <Card className="p-4 sm:p-5 space-y-4 border-amber-300 bg-amber-50/30 print-avoid-break">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-2">
              <h2 className="flex items-center gap-2 text-base font-bold uppercase tracking-wide text-slate-950">
                <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                2 — Horários e Marcos do Checklist do Maître
              </h2>
              <Badge tone="amber">Alerta vermelho e sonoro 10 min antes</Badge>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="min-w-0">
                <label htmlFor="chk-table-time" className="block text-xs font-semibold text-slate-700 mb-1">
                  1. Horário limite para mesas montadas
                </label>
                <input
                  id="chk-table-time"
                  type="time"
                  value={checklistCfg.tableSetupDeadline ?? ''}
                  onChange={(e) => updateChecklistCfg({ tableSetupDeadline: e.target.value })}
                  className={fieldInputClass}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="chk-water-time" className="block text-xs font-semibold text-slate-700 mb-1">
                  2. Horário limite para água saborizada
                </label>
                <input
                  id="chk-water-time"
                  type="time"
                  value={checklistCfg.flavoredWaterDeadline ?? ''}
                  onChange={(e) => updateChecklistCfg({ flavoredWaterDeadline: e.target.value })}
                  className={fieldInputClass}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="chk-drinks-time" className="block text-xs font-semibold text-slate-700 mb-1">
                  3. Horário de início para servir bebidas
                </label>
                <input
                  id="chk-drinks-time"
                  type="time"
                  value={checklistCfg.drinksServiceStartTime ?? ''}
                  onChange={(e) => updateChecklistCfg({ drinksServiceStartTime: e.target.value })}
                  className={fieldInputClass}
                />
              </div>
            </div>

            {/* Finger Food */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
              <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checklistCfg.fingerFoodEnabled}
                  onChange={() =>
                    updateChecklistCfg({
                      fingerFoodEnabled: !checklistCfg.fingerFoodEnabled,
                      fieldSources: {
                        ...checklistCfg.fieldSources,
                        fingerFoodEnabled: 'manual',
                      },
                    })
                  }
                  className="h-4 w-4 accent-amber-600"
                />
                4. Evento possui Finger Food
              </label>

              {checklistCfg.fingerFoodEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="chk-finger-time" className="block text-xs font-semibold text-slate-700 mb-1">
                      Horário de início do Finger Food
                    </label>
                    <input
                      id="chk-finger-time"
                      type="time"
                      value={checklistCfg.fingerFoodStartTime ?? ''}
                      onChange={(e) => updateChecklistCfg({ fingerFoodStartTime: e.target.value })}
                      className={fieldInputClass}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="chk-finger-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                      Quantos finger serão servidos
                    </label>
                    <input
                      id="chk-finger-qty"
                      type="text"
                      value={checklistCfg.fingerFoodQuantity ?? ''}
                      onChange={(e) => updateChecklistCfg({ fingerFoodQuantity: e.target.value })}
                      placeholder="Ex.: 4 tipos / 6 por pessoa / 1.000 unid..."
                      className={fieldInputClass}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bolo */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistCfg.cakeEnabled}
                    onChange={() => updateChecklistCfg({ cakeEnabled: !checklistCfg.cakeEnabled })}
                    className="h-4 w-4 accent-amber-600"
                  />
                  5. Servir Bolo neste evento
                </label>

                {checklistCfg.cakeEnabled && (
                  <div
                    role="group"
                    aria-label="Tipo de gatilho para servir o bolo"
                    className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-slate-50 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => updateChecklistCfg({ cakeTriggerMode: 'event' })}
                      className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                        checklistCfg.cakeTriggerMode === 'event'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Por momento do evento
                    </button>
                    <button
                      type="button"
                      onClick={() => updateChecklistCfg({ cakeTriggerMode: 'time' })}
                      className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                        checklistCfg.cakeTriggerMode === 'time'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Por horário fixo
                    </button>
                  </div>
                )}
              </div>

              {checklistCfg.cakeEnabled &&
                (checklistCfg.cakeTriggerMode === 'time' ? (
                  <div className="max-w-xs">
                    <label htmlFor="chk-cake-time" className="block text-xs font-semibold text-slate-700 mb-1">
                      Horário previsto para servir o bolo
                    </label>
                    <input
                      id="chk-cake-time"
                      type="time"
                      value={checklistCfg.cakeStartTime ?? ''}
                      onChange={(e) => updateChecklistCfg({ cakeStartTime: e.target.value })}
                      className={fieldInputClass}
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label htmlFor="chk-cake-event" className="block text-xs font-semibold text-slate-700">
                      Qual momento/evento ativa o servir do bolo (sem alertas de horário)
                    </label>
                    <input
                      id="chk-cake-event"
                      type="text"
                      value={checklistCfg.cakeTriggerEvent ?? ''}
                      onChange={(e) => updateChecklistCfg({ cakeTriggerEvent: e.target.value })}
                      placeholder="Ex.: Depois dos Parabéns, depois da gravata..."
                      className={fieldInputClass}
                    />
                    <div className="no-print flex flex-wrap gap-1.5">
                      {CAKE_TRIGGER_EVENT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateChecklistCfg({ cakeTriggerEvent: preset })}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            checklistCfg.cakeTriggerEvent === preset
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </Card>

          {/* RECEPÇÃO + MESA DE CAFÉ */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-4 sm:p-5 space-y-3 print-avoid-break">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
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
            </Card>

            <Card className="p-4 sm:p-5 space-y-3 print-avoid-break">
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

          {/* BOLO (MATERIAIS), SOBREMESAS, NOIVOS & MADRUGADA */}
          <Card className="p-4 sm:p-5 space-y-4 print-avoid-break">
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-950 border-b border-slate-200 pb-2">
              Bolo, Sobremesas, Mesa dos Noivos e Lanche da Madrugada
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="min-w-0">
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
              <div className="min-w-0">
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
              <div className="min-w-0">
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
              <div className="min-w-0">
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
                <div className="min-w-0">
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

              <div className="min-w-0">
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

              <div className="min-w-0">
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

          {/* ATENÇÃO MAÎTRE & KIT STAFF */}
          <Card className="p-4 sm:p-5 space-y-3 border-amber-300 bg-amber-50/50 print-avoid-break">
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-2">
              <div className="min-w-0">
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
              <div className="min-w-0">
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
              <div className="min-w-0">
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
              <div className="min-w-0">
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

          {/* BEBIDAS SERVIDAS */}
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

          {/* CAMPO FINAL: ANEXOS COMPLEMENTARES (PDF / FOTOS) */}
          <WaiterAttachmentsPanel
            eventId={event.id}
            attachments={attachments}
            persistenceMode={persistenceMode}
            description="Anexe cronogramas do cerimonial, mapas de mesas ou fotos de folhas impressas para o Maître visualizar direto no checklist."
            onUploadAttachment={(payload) => uploadWaiterAttachment(event.id, payload)}
            onDeleteAttachment={(attId) => deleteWaiterAttachment(event.id, attId)}
            onSuccessMessage={(msg) => setToastMessage(msg)}
          />

          {/* Salvamento explícito no final da tela */}
          <SheetSaveBar
            hasChanges={hasChanges}
            isSaving={isSaving}
            saveError={saveError}
            toastMessage={toastMessage}
            saveLabel="Salvar montagem e checklist"
            pendingMessage="Você possui alterações pendentes na montagem/checklist. Clique em Salvar para gravar no banco."
            savedMessage="Montagem e checklist do maître sincronizados no servidor."
            onSave={handleSaveConfig}
            onCancel={handleCancelChanges}
          />
        </div>
      )}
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
