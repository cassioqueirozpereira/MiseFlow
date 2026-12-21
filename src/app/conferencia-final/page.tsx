'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import { SignaturePad } from '@/components/SignaturePad';
import { Button, Card, fieldInputClass } from '@/components/ui/primitives';
import {
  calculateWaiterExtraHours,
  deriveBreakagesMode,
  deriveExtraMaterialsMode,
  deriveLeftoverDrinksMode,
  evaluateFinalConferenceValidation,
  normalizeFinalConferenceForSave,
  type FinalConferenceSectionMode,
} from '@/lib/finalConferenceUtils';
import { generateUniqueId } from '@/services/EventService';
import type { FinalConferenceSheet } from '@/types';

const QUICK_LOCATIONS = ['Cerimonial', 'Cozinha', 'Bar', 'Noivos'] as const;

interface ModeOverridesState {
  baseKey: string;
  breakages?: FinalConferenceSectionMode;
  leftoverDrinks?: FinalConferenceSectionMode;
  extraMaterialsReturn?: FinalConferenceSectionMode;
}

function FinalConferenceContent() {
  const { updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();

  const [draftState, setDraftState] = useState<{
    baseKey: string;
    conference: FinalConferenceSheet;
  } | null>(null);
  const [modeOverrides, setModeOverrides] = useState<ModeOverridesState | null>(null);
  const [validationAttempted, setValidationAttempted] = useState(false);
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

  const confBaseKey = event ? `${event.id}:${event.version ?? 0}:${event.updatedAt}` : '';
  const activeDraft =
    draftState && draftState.baseKey === confBaseKey ? draftState : null;
  const activeModes =
    modeOverrides && modeOverrides.baseKey === confBaseKey ? modeOverrides : null;

  const fc = useMemo(
    () => activeDraft?.conference ?? event?.operationalSheets.finalConference,
    [activeDraft, event?.operationalSheets.finalConference]
  );

  const hasDraftChanges = useMemo(() => {
    if (!event || !activeDraft) return false;
    return (
      JSON.stringify(activeDraft.conference) !==
      JSON.stringify(event.operationalSheets.finalConference)
    );
  }, [activeDraft, event]);

  const hasModeOverrides = Boolean(
    activeModes &&
      (activeModes.breakages ||
        activeModes.leftoverDrinks ||
        activeModes.extraMaterialsReturn)
  );
  const hasChanges = hasDraftChanges || hasModeOverrides;

  if (!event || !fc) {
    return <p className="text-sm text-slate-500">Nenhum evento selecionado.</p>;
  }

  const breakagesMode: FinalConferenceSectionMode =
    activeModes?.breakages ?? deriveBreakagesMode(fc);
  const leftoverDrinksMode: FinalConferenceSectionMode =
    activeModes?.leftoverDrinks ?? deriveLeftoverDrinksMode(fc);
  const extraMaterialsMode: FinalConferenceSectionMode =
    activeModes?.extraMaterialsReturn ?? deriveExtraMaterialsMode(fc);

  const steps = evaluateFinalConferenceValidation({
    fc,
    eventStartTime: event.startTime,
    eventEndTime: event.endTime,
    breakagesMode,
    leftoverDrinksMode,
    extraMaterialsMode,
  });

  const pendingSteps = steps.filter((step) => !step.complete);
  const allStepsComplete = pendingSteps.length === 0;
  const stepMap = Object.fromEntries(steps.map((s) => [s.id, s])) as Record<
    (typeof steps)[number]['id'],
    (typeof steps)[number]
  >;

  const scrollToSection = (sectionElementId: string) => {
    const el = document.getElementById(sectionElementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const updateFc = (nextFc: FinalConferenceSheet) => {
    setDraftState({ baseKey: confBaseKey, conference: nextFc });
    setSaveError(null);
  };

  const setSectionMode = (
    section: 'breakages' | 'leftoverDrinks' | 'extraMaterialsReturn',
    mode: FinalConferenceSectionMode,
    nextFc: FinalConferenceSheet
  ) => {
    setModeOverrides((prev) => ({
      baseKey: confBaseKey,
      ...(prev && prev.baseKey === confBaseKey ? prev : {}),
      [section]: mode,
    }));
    updateFc(nextFc);
  };

  const selectBreakagesMode = (mode: 'none' | 'register') => {
    if (mode === 'none') {
      setSectionMode('breakages', 'none', {
        ...fc,
        breakages: fc.breakages.map((b) => ({ ...b, quantity: 0 })),
      });
      return;
    }
    const allZeroOrNull = fc.breakages.every((b) => b.quantity === null || b.quantity === 0);
    setSectionMode('breakages', 'register', {
      ...fc,
      breakages: allZeroOrNull
        ? fc.breakages.map((b) => ({ ...b, quantity: null }))
        : fc.breakages,
    });
  };

  const selectLeftoverDrinksMode = (mode: 'none' | 'register') => {
    if (mode === 'none') {
      setSectionMode('leftoverDrinks', 'none', {
        ...fc,
        leftoverDrinks: fc.leftoverDrinks.map((r) => ({
          ...r,
          quantityText: '0',
          leftWhereOrWithWhom: '',
        })),
      });
      return;
    }
    const allZero = fc.leftoverDrinks.every((r) => r.quantityText.trim() === '0');
    setSectionMode('leftoverDrinks', 'register', {
      ...fc,
      leftoverDrinks: allZero
        ? fc.leftoverDrinks.map((r) => ({ ...r, quantityText: '' }))
        : fc.leftoverDrinks,
    });
  };

  const selectExtraMaterialsMode = (mode: 'none' | 'register') => {
    if (mode === 'none') {
      setSectionMode('extraMaterialsReturn', 'none', {
        ...fc,
        extraMaterialsReturn: fc.extraMaterialsReturn.map((r) => ({
          ...r,
          quantityText: '0',
          leftWhereOrWithWhom: '',
        })),
      });
      return;
    }
    const allZero = fc.extraMaterialsReturn.every((r) => r.quantityText.trim() === '0');
    setSectionMode('extraMaterialsReturn', 'register', {
      ...fc,
      extraMaterialsReturn: allZero
        ? fc.extraMaterialsReturn.map((r) => ({ ...r, quantityText: '' }))
        : fc.extraMaterialsReturn,
    });
  };

  const updateConferenceTimes = (
    patch: Partial<
      Pick<FinalConferenceSheet, 'eventStartedAt' | 'contractEndsAt' | 'conferenceTime'>
    >
  ) => {
    const nextStartedAt =
      patch.eventStartedAt !== undefined
        ? patch.eventStartedAt
        : (fc.eventStartedAt ?? event.startTime);
    const nextContractEndsAt =
      patch.contractEndsAt !== undefined
        ? patch.contractEndsAt
        : (fc.contractEndsAt ?? event.endTime);
    const nextConferenceTime =
      patch.conferenceTime !== undefined ? patch.conferenceTime : fc.conferenceTime;

    const hasConferenceTime = Boolean(nextConferenceTime && nextConferenceTime.trim() !== '');
    const autoHours = calculateWaiterExtraHours({
      eventStartedAt: nextStartedAt,
      contractEndsAt: nextContractEndsAt,
      conferenceTime: nextConferenceTime,
    });

    updateFc({
      ...fc,
      ...patch,
      extraHoursWaiters: {
        ...fc.extraHoursWaiters,
        hours: hasConferenceTime ? autoHours : null,
        subtotal: null,
      },
    });
  };

  const handleCancelChanges = () => {
    if (isSaving) return;
    setDraftState(null);
    setModeOverrides(null);
    setValidationAttempted(false);
    setSaveError(null);
    setToastMessage('Alterações pendentes descartadas.');
  };

  const validateBeforePersist = (): boolean => {
    if (allStepsComplete) return true;
    setValidationAttempted(true);
    const firstPending = pendingSteps[0];
    setSaveError(
      `Preencha todas as etapas obrigatórias antes de salvar: ${pendingSteps
        .map((s) => s.label)
        .join(', ')}.`
    );
    if (firstPending) {
      scrollToSection(firstPending.sectionElementId);
    }
    return false;
  };

  const handleSaveConference = async () => {
    if (isSaving) return;
    if (!validateBeforePersist()) return;
    if (!hasChanges) return;

    const normalizedConference = normalizeFinalConferenceForSave({
      fc,
      eventStartTime: event.startTime,
      eventEndTime: event.endTime,
      breakagesMode,
      leftoverDrinksMode,
      extraMaterialsMode,
    });

    setIsSaving(true);
    setSaveError(null);
    try {
      await updateEvent(
        {
          ...event,
          operationalSheets: {
            ...event.operationalSheets,
            finalConference: normalizedConference,
          },
        },
        false,
        'Conferência final de evento salva.'
      );
      setDraftState(null);
      setModeOverrides(null);
      setValidationAttempted(false);
      setToastMessage('Conferência final salva no servidor com sucesso!');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Erro ao salvar a conferência final.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinalizeEvent = async () => {
    if (isSaving) return;
    if (!validateBeforePersist()) return;

    const normalizedConference = normalizeFinalConferenceForSave({
      fc,
      eventStartTime: event.startTime,
      eventEndTime: event.endTime,
      breakagesMode,
      leftoverDrinksMode,
      extraMaterialsMode,
    });

    setIsSaving(true);
    setSaveError(null);
    try {
      await updateEvent(
        {
          ...event,
          status: 'finalizado',
          operationalSheets: {
            ...event.operationalSheets,
            finalConference: normalizedConference,
          },
        },
        false,
        'Evento marcado como Finalizado após conferência final.'
      );
      setDraftState(null);
      setModeOverrides(null);
      setValidationAttempted(false);
      setToastMessage('Evento marcado como Finalizado e conferência salva!');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Erro ao finalizar o evento.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const addBreakageRow = () => {
    setSectionMode('breakages', 'register', {
      ...fc,
      breakages: [
        ...fc.breakages,
        { id: generateUniqueId('brk'), itemType: '', quantity: null, replacementUnitPrice: null },
      ],
    });
  };

  const addLeftoverDrinkRow = () => {
    setSectionMode('leftoverDrinks', 'register', {
      ...fc,
      leftoverDrinks: [
        ...fc.leftoverDrinks,
        { id: generateUniqueId('left'), drinkType: '', quantityText: '', leftWhereOrWithWhom: '' },
      ],
    });
  };

  const addReturnMaterialRow = () => {
    setSectionMode('extraMaterialsReturn', 'register', {
      ...fc,
      extraMaterialsReturn: [
        ...fc.extraMaterialsReturn,
        { id: generateUniqueId('ret'), materialType: '', quantityText: '', leftWhereOrWithWhom: '' },
      ],
    });
  };

  const waitersSubtotal =
    fc.extraHoursWaiters.subtotal ??
    (fc.extraHoursWaiters.hours !== null &&
    fc.extraHoursWaiters.waitersCount !== null &&
    fc.extraHoursWaiters.hourlyRate !== null
      ? fc.extraHoursWaiters.hours *
        fc.extraHoursWaiters.waitersCount *
        fc.extraHoursWaiters.hourlyRate
      : null);

  const renderSectionBadge = (stepId: (typeof steps)[number]['id']) => {
    const step = stepMap[stepId];
    if (step.complete) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Preenchido
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
          validationAttempted
            ? 'bg-red-100 text-red-800'
            : 'bg-amber-100 text-amber-800'
        }`}
      >
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Obrigatório
      </span>
    );
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
            5.7 Ficha de Conferência Final de Evento
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Quebras, hora extra de garçons, sobras de bebidas, devoluções e assinaturas digitais de encerramento.
          </p>
        </div>

        {event.status !== 'finalizado' && (
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={handleFinalizeEvent}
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

      {/* Barra de progresso das etapas */}
      <Card className="no-print p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Etapas obrigatórias para salvar ({steps.length - pendingSteps.length}/{steps.length})
          </span>
          {allStepsComplete ? (
            <span className="text-xs font-semibold text-emerald-700">
              Todas as etapas preenchidas
            </span>
          ) : (
            <span className="text-xs font-medium text-amber-700">
              Toque em uma etapa pendente para ir direto ao bloco
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {steps.map((step) => (
            <button
              key={step.id}
              type="button"
              onClick={() => scrollToSection(step.sectionElementId)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                step.complete
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : validationAttempted
                    ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                    : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              {step.complete ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              {step.label}
            </button>
          ))}
        </div>
      </Card>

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
      <Card
        id="sec-horarios"
        className={`p-4 sm:p-5 space-y-3 print-avoid-break ${
          validationAttempted && !stepMap.horarios.complete ? 'border-red-300 ring-1 ring-red-200' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Horários do evento e encerramento
          </h2>
          <div className="no-print">{renderSectionBadge('horarios')}</div>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="min-w-0">
            <label htmlFor="fc-starts" className="block text-xs font-semibold text-slate-700 mb-1">
              Hora de início <span className="text-red-600">*</span>
            </label>
            <input
              id="fc-starts"
              type="time"
              required
              value={fc.eventStartedAt ?? event.startTime ?? ''}
              onChange={(e) => updateConferenceTimes({ eventStartedAt: e.target.value })}
              className={fieldInputClass}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="fc-ends" className="block text-xs font-semibold text-slate-700 mb-1">
              Contrato encerra (horário) <span className="text-red-600">*</span>
            </label>
            <input
              id="fc-ends"
              type="time"
              required
              value={fc.contractEndsAt ?? event.endTime ?? ''}
              onChange={(e) => updateConferenceTimes({ contractEndsAt: e.target.value })}
              className={fieldInputClass}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="fc-time" className="block text-xs font-semibold text-slate-700 mb-1">
              Horário da conferência / encerramento <span className="text-red-600">*</span>
            </label>
            <input
              id="fc-time"
              type="time"
              required
              value={fc.conferenceTime ?? ''}
              onChange={(e) => updateConferenceTimes({ conferenceTime: e.target.value })}
              className={fieldInputClass}
            />
          </div>
        </div>
        {validationAttempted && stepMap.horarios.errorMessage && (
          <p className="no-print text-xs font-medium text-red-700">
            {stepMap.horarios.errorMessage}
          </p>
        )}
      </Card>

      {/* 1 — QUEBRAS OU EXTRAVIO */}
      <Card
        id="sec-quebras"
        className={`overflow-hidden print-avoid-break ${
          validationAttempted && !stepMap.quebras.complete ? 'border-red-300 ring-1 ring-red-200' : ''
        }`}
      >
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold uppercase text-slate-900">
              1 — Quebras ou Extravio
            </h2>
            <div className="no-print">{renderSectionBadge('quebras')}</div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Ocorrência de quebras ou extravio"
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
            >
              <button
                type="button"
                aria-pressed={breakagesMode === 'none'}
                onClick={() => selectBreakagesMode('none')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  breakagesMode === 'none'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Sem quebras
              </button>
              <button
                type="button"
                aria-pressed={breakagesMode === 'register'}
                onClick={() => selectBreakagesMode('register')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  breakagesMode === 'register'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Registrar quebras
              </button>
            </div>
            {breakagesMode === 'register' && (
              <Button size="sm" variant="outline" onClick={addBreakageRow}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar linha
              </Button>
            )}
          </div>
        </div>

        {breakagesMode === 'pending' && (
          <div className="p-4 text-xs sm:text-sm text-slate-600">
            Selecione <strong>Sem quebras</strong> caso nenhuma peça tenha quebrado, ou{' '}
            <strong>Registrar quebras</strong> para informar os itens quebrados.
          </div>
        )}

        {breakagesMode === 'none' && (
          <div className="p-4 flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-800 bg-emerald-50/60">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Conferido: sem quebras ou extravios registrados neste evento.
          </div>
        )}

        {breakagesMode === 'register' && (
          <div tabIndex={0} role="region" aria-label="Quebras ou extravio" className="w-full max-w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Tipo</th>
                  <th scope="col" className="px-3.5 py-2.5">Quantidade</th>
                  <th scope="col" className="no-print px-2 py-2.5"><span className="visually-hidden">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fc.breakages.map((brk) => (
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
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        aria-label={`Quantidade ${brk.itemType}`}
                        value={brk.quantity === null ? '' : String(brk.quantity)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw !== '' && !/^\d+$/.test(raw)) return;
                          updateFc({
                            ...fc,
                            breakages: fc.breakages.map((b) =>
                              b.id === brk.id
                                ? { ...b, quantity: raw === '' ? null : Number(raw) }
                                : b
                            ),
                          });
                        }}
                        className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                      />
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
                ))}
              </tbody>
            </table>
          </div>
        )}

        {validationAttempted && stepMap.quebras.errorMessage && (
          <p className="no-print border-t border-red-200 bg-red-50/70 px-4 py-2 text-xs font-medium text-red-700">
            {stepMap.quebras.errorMessage}
          </p>
        )}
      </Card>

      {/* 2 — HORA EXTRA */}
      <Card
        id="sec-hora-extra"
        className={`p-4 sm:p-5 space-y-4 print-avoid-break ${
          validationAttempted && !stepMap.hora_extra.complete ? 'border-red-300 ring-1 ring-red-200' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h2 className="text-sm font-bold uppercase text-slate-900">
            2 — Hora Extra
          </h2>
          <div className="no-print">{renderSectionBadge('hora_extra')}</div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-700">
              Hora extra garçons — Por hora por garçom
            </p>
            {fc.extraHoursWaiters.hours === 0 && stepMap.horarios.complete && (
              <span className="text-xs font-semibold text-emerald-700">
                Encerramento dentro do contrato (sem horas extras)
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <label htmlFor="hew-hrs" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Qtade Hora
              </label>
              <input
                id="hew-hrs"
                type="number"
                min={0}
                step="0.01"
                placeholder="Auto pelos horários"
                value={fc.extraHoursWaiters.hours ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursWaiters: {
                      ...fc.extraHoursWaiters,
                      hours: e.target.value === '' ? null : Number(e.target.value),
                      subtotal: null,
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="hew-cnt" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Qtde garçons
                {fc.extraHoursWaiters.hours !== null && fc.extraHoursWaiters.hours > 0 && (
                  <span className="text-red-600"> *</span>
                )}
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
                      subtotal: null,
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="hew-rate" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Valor por hora (R$)
              </label>
              <input
                id="hew-rate"
                type="number"
                min={0}
                step="0.01"
                placeholder="50"
                value={fc.extraHoursWaiters.hourlyRate ?? ''}
                onChange={(e) =>
                  updateFc({
                    ...fc,
                    extraHoursWaiters: {
                      ...fc.extraHoursWaiters,
                      hourlyRate: e.target.value === '' ? null : Number(e.target.value),
                      subtotal: null,
                    },
                  })
                }
                className={fieldInputClass}
              />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Subtotal (R$)
              </span>
              <p className="min-h-12 flex items-center text-sm font-bold text-slate-900">
                {waitersSubtotal !== null ? `R$ ${waitersSubtotal.toFixed(2)}` : '—'}
              </p>
            </div>
          </div>
          {validationAttempted && stepMap.hora_extra.errorMessage && (
            <p className="no-print text-xs font-medium text-red-700">
              {stepMap.hora_extra.errorMessage}
            </p>
          )}
        </div>
      </Card>

      {/* 3 — CONFERÊNCIA SOBRA DE BEBIDAS */}
      <Card
        id="sec-sobras"
        className={`overflow-hidden print-avoid-break ${
          validationAttempted && !stepMap.sobras.complete ? 'border-red-300 ring-1 ring-red-200' : ''
        }`}
      >
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold uppercase text-slate-900">
              3 — Conferência Sobra de Bebidas
            </h2>
            <div className="no-print">{renderSectionBadge('sobras')}</div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Ocorrência de sobra de bebidas"
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
            >
              <button
                type="button"
                aria-pressed={leftoverDrinksMode === 'none'}
                onClick={() => selectLeftoverDrinksMode('none')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  leftoverDrinksMode === 'none'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Sem sobras
              </button>
              <button
                type="button"
                aria-pressed={leftoverDrinksMode === 'register'}
                onClick={() => selectLeftoverDrinksMode('register')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  leftoverDrinksMode === 'register'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Registrar sobras
              </button>
            </div>
            {leftoverDrinksMode === 'register' && (
              <Button size="sm" variant="outline" onClick={addLeftoverDrinkRow}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar linha
              </Button>
            )}
          </div>
        </div>

        {leftoverDrinksMode === 'pending' && (
          <div className="p-4 text-xs sm:text-sm text-slate-600">
            Selecione <strong>Sem sobras</strong> caso não haja sobra de bebidas, ou{' '}
            <strong>Registrar sobras</strong> para informar quantidade e destino.
          </div>
        )}

        {leftoverDrinksMode === 'none' && (
          <div className="p-4 flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-800 bg-emerald-50/60">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Conferido: sem sobras de bebidas registradas neste evento.
          </div>
        )}

        {leftoverDrinksMode === 'register' && (
          <div tabIndex={0} role="region" aria-label="Sobra de bebidas" className="w-full max-w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Tipo</th>
                  <th scope="col" className="px-3.5 py-2.5">Qtade</th>
                  <th scope="col" className="px-3.5 py-2.5">Onde deixou ou com quem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fc.leftoverDrinks.map((row) => {
                  const hasQty =
                    row.quantityText.trim() !== '' && row.quantityText.trim() !== '0';
                  return (
                    <tr key={row.id}>
                      <td className="px-3.5 py-2 align-top">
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
                      <td className="px-3.5 py-2 align-top">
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
                      <td className="px-3.5 py-2 align-top space-y-1.5">
                        <input
                          type="text"
                          aria-label={`Local ou responsável sobra ${row.drinkType}`}
                          value={row.leftWhereOrWithWhom}
                          onChange={(e) =>
                            updateFc({
                              ...fc,
                              leftoverDrinks: fc.leftoverDrinks.map((r) =>
                                r.id === row.id
                                  ? { ...r, leftWhereOrWithWhom: e.target.value }
                                  : r
                              ),
                            })
                          }
                          placeholder={
                            hasQty ? 'Obrigatório: local / com quem...' : 'Local / com quem...'
                          }
                          className={`w-full min-w-44 rounded-lg border px-2.5 py-1 text-xs print:border-0 ${
                            hasQty && row.leftWhereOrWithWhom.trim() === '' && validationAttempted
                              ? 'border-red-400 bg-red-50/40'
                              : 'border-slate-300'
                          }`}
                        />
                        {hasQty && (
                          <div className="no-print flex flex-wrap gap-1">
                            {QUICK_LOCATIONS.map((loc) => (
                              <button
                                key={loc}
                                type="button"
                                onClick={() =>
                                  updateFc({
                                    ...fc,
                                    leftoverDrinks: fc.leftoverDrinks.map((r) =>
                                      r.id === row.id ? { ...r, leftWhereOrWithWhom: loc } : r
                                    ),
                                  })
                                }
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                              >
                                {loc}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {validationAttempted && stepMap.sobras.errorMessage && (
          <p className="no-print border-t border-red-200 bg-red-50/70 px-4 py-2 text-xs font-medium text-red-700">
            {stepMap.sobras.errorMessage}
          </p>
        )}
      </Card>

      {/* 4 — CONFERÊNCIA DE MATERIAL EXTRA PARA DEVOLUÇÃO */}
      <Card
        id="sec-devolucoes"
        className={`overflow-hidden print-avoid-break ${
          validationAttempted && !stepMap.devolucoes.complete ? 'border-red-300 ring-1 ring-red-200' : ''
        }`}
      >
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold uppercase text-slate-900">
              4 — Conferência de Material Extra para Devolução
            </h2>
            <div className="no-print">{renderSectionBadge('devolucoes')}</div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Ocorrência de material extra para devolução"
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
            >
              <button
                type="button"
                aria-pressed={extraMaterialsMode === 'none'}
                onClick={() => selectExtraMaterialsMode('none')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  extraMaterialsMode === 'none'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Sem devoluções
              </button>
              <button
                type="button"
                aria-pressed={extraMaterialsMode === 'register'}
                onClick={() => selectExtraMaterialsMode('register')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  extraMaterialsMode === 'register'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Registrar devoluções
              </button>
            </div>
            {extraMaterialsMode === 'register' && (
              <Button size="sm" variant="outline" onClick={addReturnMaterialRow}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar linha
              </Button>
            )}
          </div>
        </div>

        {extraMaterialsMode === 'pending' && (
          <div className="p-4 text-xs sm:text-sm text-slate-600">
            Selecione <strong>Sem devoluções</strong> caso não haja materiais extras, ou{' '}
            <strong>Registrar devoluções</strong> para informar quantidade e destino.
          </div>
        )}

        {extraMaterialsMode === 'none' && (
          <div className="p-4 flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-800 bg-emerald-50/60">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Conferido: sem itens extras para devolução registrados neste evento.
          </div>
        )}

        {extraMaterialsMode === 'register' && (
          <div tabIndex={0} role="region" aria-label="Material extra para devolução" className="w-full max-w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Tipo</th>
                  <th scope="col" className="px-3.5 py-2.5">Qtade</th>
                  <th scope="col" className="px-3.5 py-2.5">Onde deixou ou com quem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fc.extraMaterialsReturn.map((row) => {
                  const hasQty =
                    row.quantityText.trim() !== '' && row.quantityText.trim() !== '0';
                  return (
                    <tr key={row.id}>
                      <td className="px-3.5 py-2 align-top">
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
                      <td className="px-3.5 py-2 align-top">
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
                      <td className="px-3.5 py-2 align-top space-y-1.5">
                        <input
                          type="text"
                          aria-label={`Local devolução ${row.materialType}`}
                          value={row.leftWhereOrWithWhom}
                          onChange={(e) =>
                            updateFc({
                              ...fc,
                              extraMaterialsReturn: fc.extraMaterialsReturn.map((r) =>
                                r.id === row.id
                                  ? { ...r, leftWhereOrWithWhom: e.target.value }
                                  : r
                              ),
                            })
                          }
                          placeholder={
                            hasQty ? 'Obrigatório: local / com quem...' : 'Local / com quem...'
                          }
                          className={`w-full min-w-44 rounded-lg border px-2.5 py-1 text-xs print:border-0 ${
                            hasQty && row.leftWhereOrWithWhom.trim() === '' && validationAttempted
                              ? 'border-red-400 bg-red-50/40'
                              : 'border-slate-300'
                          }`}
                        />
                        {hasQty && (
                          <div className="no-print flex flex-wrap gap-1">
                            {QUICK_LOCATIONS.map((loc) => (
                              <button
                                key={loc}
                                type="button"
                                onClick={() =>
                                  updateFc({
                                    ...fc,
                                    extraMaterialsReturn: fc.extraMaterialsReturn.map((r) =>
                                      r.id === row.id ? { ...r, leftWhereOrWithWhom: loc } : r
                                    ),
                                  })
                                }
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                              >
                                {loc}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {validationAttempted && stepMap.devolucoes.errorMessage && (
          <p className="no-print border-t border-red-200 bg-red-50/70 px-4 py-2 text-xs font-medium text-red-700">
            {stepMap.devolucoes.errorMessage}
          </p>
        )}
      </Card>

      {/* 5 — ASSINATURAS DIGITAIS DE ENCERRAMENTO */}
      <Card
        id="sec-assinaturas"
        className={`p-4 sm:p-5 space-y-4 print-avoid-break ${
          validationAttempted && !stepMap.assinaturas.complete ? 'border-red-300 ring-1 ring-red-200' : ''
        }`}
      >
        <div className="border-b border-slate-200 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase text-slate-900">
              5 — Assinaturas Digitais de Encerramento (Maître &amp; Cerimonial)
            </h2>
            <div className="no-print">{renderSectionBadge('assinaturas')}</div>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 no-print">
            Preenchimento conjunto ao final do evento com nome completo e visto digital do Maître e do Cerimonial.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SignaturePad
            key={`${event.id}_maitre`}
            title="Assinatura do Maître (Equipe Elcio)"
            signerLabel="Nome do Maître responsável *"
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
            signerLabel="Nome do Cerimonial conferente *"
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

        {validationAttempted && stepMap.assinaturas.errorMessage && (
          <p className="no-print text-xs font-medium text-red-700">
            {stepMap.assinaturas.errorMessage}
          </p>
        )}
      </Card>

      {/* Observações finais e salvamento explícito */}
      <Card className="p-4 sm:p-5 space-y-4 border-amber-300 bg-amber-50/50 print-avoid-break">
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

        <div className="no-print space-y-3 border-t border-amber-200/80 pt-3">
          {saveError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {saveError}
            </div>
          )}

          {toastMessage && (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {toastMessage}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-700">
              {!allStepsComplete
                ? `Faltam ${pendingSteps.length} etapa(s) obrigatória(s) para liberar o salvamento: ${pendingSteps
                    .map((s) => s.label)
                    .join(', ')}.`
                : hasChanges
                  ? 'Todas as etapas preenchidas. Clique em Salvar para gravar no banco.'
                  : 'Todas as informações e assinaturas desta conferência estão salvas.'}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={!hasChanges || isSaving}
                onClick={handleCancelChanges}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={isSaving || (!hasChanges && allStepsComplete)}
                onClick={handleSaveConference}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Salvando conferência...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Salvar conferência final
                  </>
                )}
              </Button>
            </div>
          </div>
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
