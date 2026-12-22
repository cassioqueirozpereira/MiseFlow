'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  RotateCcw,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { WaiterAttachmentsPanel } from '@/components/WaiterAttachmentsPanel';
import { Badge, Button, Card, fieldInputClass } from '@/components/ui/primitives';
import { playChecklistUrgentBeep } from '@/lib/waiterAttachmentClient';
import {
  buildWaiterChecklistTasks,
  formatGlassTypeLabel,
  formatNapkinOrnamentLabel,
  formatSourceLabel,
  formatTableCutleryLabel,
  formatTablePlatesLabel,
  resolveWaitersTeamList,
  type WaiterChecklistTaskId,
  type WaiterChecklistTaskItem,
} from '@/lib/waiterChecklistUtils';
import type {
  MiseFlowEvent,
  WaiterChecklistAttachmentMeta,
  WaiterSetupSheet,
} from '@/types';

interface WaiterLiveChecklistProps {
  event: MiseFlowEvent;
  ws: WaiterSetupSheet;
  currentUserName: string;
  persistenceMode: 'postgres-api' | 'localStorage';
  onSaveChecklistExecution: (
    taskId: WaiterChecklistTaskId,
    patch: {
      checked: boolean;
      checkedAt?: string;
      checkedBy?: string;
      delayReason?: string;
    },
    auditSummary: string
  ) => Promise<void>;
  onUploadAttachment: (payload: {
    fileName: string;
    mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
    contentBase64: string;
  }) => Promise<WaiterChecklistAttachmentMeta>;
  onDeleteAttachment: (attachmentId: string) => Promise<void>;
  onOpenConfigTab: () => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export function WaiterLiveChecklist({
  event,
  ws,
  currentUserName,
  persistenceMode,
  onSaveChecklistExecution,
  onUploadAttachment,
  onDeleteAttachment,
  onOpenConfigTab,
}: WaiterLiveChecklistProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [silencedUntilMs, setSilencedUntilMs] = useState<number>(0);
  const [keepScreenAwake, setKeepScreenAwake] = useState(false);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [delayDrafts, setDelayDrafts] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const notifiedTasksRef = useRef<Set<string>>(new Set());

  // Atualiza relógio local a cada 5s para manter contagens regressivas precisas
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5_000);
    return () => window.clearInterval(interval);
  }, []);

  // Wake Lock opcional para manter tablet/celular do maître ligado durante montagem
  useEffect(() => {
    let active = true;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };

    if (keepScreenAwake && nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (!active) {
            void sentinel.release();
            return;
          }
          wakeLockRef.current = sentinel;
        })
        .catch(() => {
          setKeepScreenAwake(false);
        });
    } else if (wakeLockRef.current) {
      void wakeLockRef.current.release();
      wakeLockRef.current = null;
    }

    return () => {
      active = false;
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    };
  }, [keepScreenAwake]);

  const tasks = useMemo(
    () =>
      buildWaiterChecklistTasks({
        ws,
        eventDate: event.date,
        eventStartTime: event.startTime,
        nowMs,
      }),
    [ws, event.date, event.startTime, nowMs]
  );

  const urgentTasks = useMemo(
    () => tasks.filter((t) => t.urgency === 'critical' || t.urgency === 'overdue'),
    [tasks]
  );

  const isSilenced = silencedUntilMs > nowMs;
  const urgentTaskKey = urgentTasks.map((t) => `${t.id}:${t.urgency}`).join('|');

  // Título da aba piscante quando há tarefa crítica (<= 10 min ou atrasada)
  useEffect(() => {
    const originalTitle = 'MiseFlow — Gestão Operacional de Eventos Gastronômicos';
    if (urgentTasks.length === 0) {
      document.title = originalTitle;
      return;
    }

    const first = urgentTasks[0];
    let toggle = false;
    const label =
      first.urgency === 'overdue'
        ? `⚠️ ATRASADO (${Math.abs(first.minutesDelta ?? 0)} min): ${first.title}`
        : `🔴 FALTAM ${first.minutesDelta ?? 0} MIN: ${first.title}`;

    document.title = label;
    const timer = window.setInterval(() => {
      toggle = !toggle;
      document.title = toggle ? label : `MiseFlow — ${event.name}`;
    }, 1_500);

    return () => {
      window.clearInterval(timer);
      document.title = originalTitle;
    };
  }, [urgentTasks, event.name]);

  // Alarme sonoro, vibração e notificação de sistema para tarefas urgentes (<= 10 min ou atrasadas)
  useEffect(() => {
    if (urgentTasks.length === 0 || !alertsEnabled || isSilenced) {
      return;
    }

    const triggerAlertSignals = (allowBrowserNotification: boolean) => {
      playChecklistUrgentBeep(audioCtxRef.current);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([250, 120, 250]);
      }
      if (
        allowBrowserNotification &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        for (const task of urgentTasks) {
          const notifKey = `${event.id}:${task.id}:${task.urgency}`;
          if (!notifiedTasksRef.current.has(notifKey)) {
            notifiedTasksRef.current.add(notifKey);
            const body =
              task.urgency === 'overdue'
                ? `${task.title} está atrasada há ${Math.abs(task.minutesDelta ?? 0)} min (${task.scheduledTime}).`
                : `Faltam ${task.minutesDelta ?? 0} min para: ${task.title} (${task.scheduledTime}).`;
            new Notification(`Checklist Maître — ${event.name}`, {
              body,
              tag: notifKey,
            });
          }
        }
      }
    };

    triggerAlertSignals(true);
    const repeatTimer = window.setInterval(() => {
      triggerAlertSignals(false);
    }, 20_000);

    return () => window.clearInterval(repeatTimer);
  }, [alertsEnabled, isSilenced, urgentTaskKey, urgentTasks, event.id, event.name]);

  const handleEnableAlerts = async () => {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtor();
        }
        if (audioCtxRef.current.state === 'suspended') {
          await audioCtxRef.current.resume();
        }
        playChecklistUrgentBeep(audioCtxRef.current);
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(120);
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => undefined);
      }
      setSilencedUntilMs(0);
      setAlertsEnabled(true);
    } catch {
      setAlertsEnabled(true);
    }
  };

  const handleToggleTask = async (task: WaiterChecklistTaskItem) => {
    if (savingTaskId) return;
    setSavingTaskId(task.id);
    setActionError(null);
    const nextChecked = !task.execution.checked;
    const delayReason = (delayDrafts[task.id] ?? task.execution.delayReason ?? '').trim();

    try {
      await onSaveChecklistExecution(
        task.id,
        {
          checked: nextChecked,
          checkedAt: nextChecked ? new Date().toISOString() : undefined,
          checkedBy: nextChecked ? currentUserName : undefined,
          delayReason: delayReason || undefined,
        },
        nextChecked
          ? `Checklist Maître: "${task.title}" concluída por ${currentUserName}.`
          : `Checklist Maître: check de "${task.title}" desfeito.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar tarefa.');
    } finally {
      setSavingTaskId(null);
    }
  };

  const handleSaveDelayReason = async (task: WaiterChecklistTaskItem) => {
    if (savingTaskId) return;
    const reason = (delayDrafts[task.id] ?? task.execution.delayReason ?? '').trim();
    setSavingTaskId(task.id);
    setActionError(null);
    try {
      await onSaveChecklistExecution(
        task.id,
        {
          checked: task.execution.checked,
          checkedAt: task.execution.checkedAt,
          checkedBy: task.execution.checkedBy,
          delayReason: reason || undefined,
        },
        `Checklist Maître: motivo de atraso atualizado em "${task.title}".`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao salvar motivo do atraso.');
    } finally {
      setSavingTaskId(null);
    }
  };

  const waitersList = resolveWaitersTeamList(ws)
    .map((n) => n.trim())
    .filter(Boolean);
  const maitreName = ws.maitreInstructions.maitreName?.trim();
  const includedDrinks = ws.drinksServed.filter((d) => d.included);
  const glassModels = [
    ws.tableSetup.hasUniversalGlass ? 'Universal' : null,
    ws.tableSetup.hasSparklingGlass ? 'Espumante' : null,
    ws.tableSetup.hasWaterGlass ? 'Água' : null,
    ws.tableSetup.hasWineGlass ? 'Vinho' : null,
  ].filter((x): x is string => Boolean(x));

  const completedCount = tasks.filter((t) => t.urgency === 'completed').length;
  const attachments = ws.attachments ?? [];

  const formatCheckedTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Barra de controles de alerta e progresso */}
      <Card className="no-print p-4 space-y-3 border-slate-300 bg-white">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Progresso do Maître ({completedCount}/{tasks.length} concluídas)
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {urgentTasks.length > 0
                ? `${urgentTasks.length} tarefa(s) em alerta crítico (<= 10 min ou atrasada)`
                : completedCount === tasks.length
                  ? 'Todas as entregas do checklist foram concluídas!'
                  : 'Alertas configurados para avisar 10 minutos antes de cada horário.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!alertsEnabled ? (
              <Button
                type="button"
                size="sm"
                onClick={handleEnableAlerts}
                className="bg-amber-600 hover:bg-amber-700 text-white"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Ativar som e alertas
              </Button>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                  <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                  Som e vibração ativos
                </span>
                {urgentTasks.length > 0 && !isSilenced && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSilencedUntilMs(Date.now() + 5 * 60_000)}
                  >
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                    Silenciar 5 min
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAlertsEnabled(false)}
                >
                  <BellOff className="h-4 w-4" aria-hidden="true" />
                  Desligar som
                </Button>
              </>
            )}

            <button
              type="button"
              onClick={() => setKeepScreenAwake((prev) => !prev)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                keepScreenAwake
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {keepScreenAwake ? 'Tela ativa ligada' : 'Manter tela ligada'}
            </button>
          </div>
        </div>
      </Card>

      {/* Banner fixo/visível de urgência máxima */}
      {urgentTasks.length > 0 && (
        <div
          role="alert"
          aria-live="assertive"
          className="no-print sticky top-16 z-20 rounded-2xl border-2 border-red-600 bg-red-600 p-4 text-white shadow-lg animate-pulse"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-100">
                  Atenção imediata do Maître
                </p>
                {urgentTasks.map((t) => (
                  <p key={t.id} className="text-sm sm:text-base font-extrabold">
                    {t.title} —{' '}
                    {t.urgency === 'overdue'
                      ? `ATRASADO HÁ ${Math.abs(t.minutesDelta ?? 0)} MIN (previsto ${t.scheduledTime})`
                      : `FALTAM ${t.minutesDelta ?? 0} MIN (${t.scheduledTime})`}
                  </p>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!alertsEnabled && (
                <button
                  type="button"
                  onClick={handleEnableAlerts}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Tocar som agora
                </button>
              )}
              <a
                href={`#checklist-task-${urgentTasks[0].id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-900/60 border border-white/40 px-3 py-2 text-xs font-bold text-white hover:bg-red-900"
              >
                Ir para tarefa
              </a>
            </div>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {actionError}
        </div>
      )}

      {/* Equipe escalada */}
      <Card className="p-4 sm:p-5 space-y-3 print-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h2 className="flex items-center gap-2 text-sm sm:text-base font-bold uppercase tracking-wide text-slate-950">
            <Users className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Equipe Escalada
          </h2>
          {ws.maitreInstructions.cerimonialName?.trim() && (
            <Badge tone="neutral">
              Cerimonial: {ws.maitreInstructions.cerimonialName.trim()}
            </Badge>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3">
            <p className="text-[11px] font-bold uppercase text-amber-900">Maître Responsável</p>
            <p className="mt-0.5 text-sm font-bold text-slate-950">
              {maitreName || 'Não definido'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-600">
              Garçons Escalados ({waitersList.length})
            </p>
            {waitersList.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {waitersList.map((member, idx) => (
                  <span
                    key={`${member}-${idx}`}
                    className="inline-flex items-center rounded-lg bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800"
                  >
                    {member}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-0.5 text-sm text-slate-500">Nenhum garçom listado</p>
            )}
          </div>
        </div>
      </Card>

      {/* 1. Como a mesa vai ficar montada */}
      <Card className="p-4 sm:p-5 space-y-4 print-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-950">
            Montagem das Mesas (Padrão do Evento)
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenConfigTab}
            className="no-print"
          >
            Editar montagem
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">Guardanapo e dobra</p>
            <p className="mt-1 font-bold text-slate-950">
              Dobra: {ws.tableSetup.napkinFold?.trim() || 'Não definida'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Guardanapo: {formatSourceLabel(ws.tableSetup.napkinSource)} · Enfeite:{' '}
              {formatNapkinOrnamentLabel(ws.tableSetup.napkinOrnament)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">Sousplat</p>
            <p className="mt-1 font-bold text-slate-950">
              {formatSourceLabel(ws.tableSetup.sousplastSource)}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {ws.tableSetup.sousplastSource === 'nao_usa'
                ? 'Sem sousplat nas mesas'
                : 'Usar sousplat em todos os lugares'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">Pratos na mesa</p>
            <p className="mt-1 font-bold text-slate-950">
              {formatTablePlatesLabel(ws.tableSetup.platesOnTable)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">Talheres na mesa</p>
            <p className="mt-1 font-bold text-slate-950">
              {formatTableCutleryLabel(ws.tableSetup.cutlerySet)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:col-span-2">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Taças na mesa e modelos
            </p>
            <p className="mt-1 font-bold text-slate-950">
              {ws.tableSetup.glassesOnTableCount !== null
                ? `${ws.tableSetup.glassesOnTableCount} taça(s) por lugar`
                : 'Quantidade por lugar não definida'}{' '}
              · Modelo:{' '}
              {formatGlassTypeLabel(ws.tableSetup.glassType, ws.tableSetup.glassRentedNotes)}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Tipos na mesa: {glassModels.length > 0 ? glassModels.join(', ') : 'Nenhum marcado'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-700">
          <span>Total de lugares: {ws.tableSetup.totalTableSeats ?? '—'}</span>
          <span>· Noivos: {ws.tableSetup.brideGroomSeats ?? '—'}</span>
          <span>· Convidados: {ws.tableSetup.guestSeats ?? '—'}</span>
          {ws.tableSetup.hasBemCasado && <span>· Com Bem Casado</span>}
        </div>
      </Card>

      {/* 2 a 5. Etapas cronológicas de execução do Maître */}
      <div className="space-y-3">
        <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-950">
          Checklist Operacional de Horários e Serviço
        </h2>

        {tasks.map((task) => {
          const isTimed = task.mode === 'time';
          const isCriticalOrOverdue =
            task.urgency === 'critical' || task.urgency === 'overdue';
          const isWarning = task.urgency === 'warning';
          const isCompleted = task.urgency === 'completed';
          const isEventTrigger = task.urgency === 'event_trigger';

          const cardToneClass = isCompleted
            ? 'border-emerald-300 bg-emerald-50/70'
            : isCriticalOrOverdue
              ? 'border-2 border-red-600 bg-red-50 shadow-md ring-2 ring-red-300'
              : isWarning
                ? 'border-2 border-amber-400 bg-amber-50/80'
                : isEventTrigger
                  ? 'border-indigo-300 bg-indigo-50/60'
                  : 'border-slate-200 bg-white';

          const currentDelayDraft =
            delayDrafts[task.id] ?? task.execution.delayReason ?? '';

          return (
            <Card
              key={task.id}
              id={`checklist-task-${task.id}`}
              className={`p-4 sm:p-5 space-y-3 transition-colors print-avoid-break ${cardToneClass}`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {task.orderNumber}
                    </span>
                    <h3 className="text-base font-bold text-slate-950">{task.title}</h3>

                    {isCompleted && (
                      <Badge tone="emerald">
                        ✓ Concluído{' '}
                        {formatCheckedTime(task.execution.checkedAt)
                          ? `às ${formatCheckedTime(task.execution.checkedAt)}`
                          : ''}
                      </Badge>
                    )}
                    {task.urgency === 'overdue' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-0.5 text-xs font-extrabold text-white animate-pulse">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        ATRASADO HÁ {Math.abs(task.minutesDelta ?? 0)} MIN
                      </span>
                    )}
                    {task.urgency === 'critical' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-0.5 text-xs font-extrabold text-white animate-pulse">
                        <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                        FALTAM {task.minutesDelta ?? 0} MIN
                      </span>
                    )}
                    {task.urgency === 'warning' && (
                      <Badge tone="amber">Faltam {task.minutesDelta ?? 0} min</Badge>
                    )}
                    {task.urgency === 'upcoming' && (
                      <Badge tone="neutral">Previsto para {task.scheduledTime}</Badge>
                    )}
                    {task.urgency === 'unscheduled' && (
                      <Badge tone="neutral">Horário não definido</Badge>
                    )}
                    {isEventTrigger && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-bold text-white">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Ativado por momento do evento
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700">{task.subtitle}</p>

                  {isTimed && task.scheduledTime && (
                    <p
                      className={`text-sm font-extrabold ${
                        isCriticalOrOverdue ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      Horário previsto: {task.scheduledTime}
                    </p>
                  )}

                  {task.quantityLabel && (
                    <p className="text-sm font-bold text-amber-900 bg-amber-100/80 inline-block rounded-lg px-2.5 py-1">
                      Quantidade prevista: {task.quantityLabel}
                    </p>
                  )}

                  {task.mode === 'event' && task.triggerEventLabel && (
                    <div className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                        Quando servir o bolo (gatilho do cerimonial)
                      </p>
                      <p className="text-sm sm:text-base font-extrabold text-indigo-950">
                        {task.triggerEventLabel}
                      </p>
                    </div>
                  )}

                  {task.id === 'drinks_start' && includedDrinks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {includedDrinks.map((d) => (
                        <span
                          key={d.id}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                        >
                          {d.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {isCompleted && task.execution.checkedBy && (
                    <p className="text-xs font-medium text-emerald-800">
                      Confirmado por {task.execution.checkedBy}
                    </p>
                  )}
                </div>

                <div className="no-print flex shrink-0 flex-col sm:items-end gap-2">
                  <Button
                    type="button"
                    disabled={savingTaskId === task.id}
                    onClick={() => handleToggleTask(task)}
                    className={
                      isCompleted
                        ? 'bg-white border border-emerald-400 text-emerald-800 hover:bg-emerald-100'
                        : isCriticalOrOverdue
                          ? 'bg-red-600 hover:bg-red-700 text-white min-h-12 px-5 text-sm font-extrabold'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white min-h-12 px-5 text-sm font-bold'
                    }
                  >
                    {isCompleted ? (
                      <>
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Desfazer check
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        {savingTaskId === task.id ? 'Salvando...' : 'Marcar como concluído'}
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Motivo de atraso: somente para tarefas com horário */}
              {isTimed && (task.urgency === 'overdue' || Boolean(task.execution.delayReason)) && (
                <div className="border-t border-slate-200/80 pt-3 space-y-2">
                  <label
                    htmlFor={`delay-${task.id}`}
                    className="block text-xs font-bold uppercase tracking-wide text-red-800"
                  >
                    Motivo do atraso
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id={`delay-${task.id}`}
                      type="text"
                      value={currentDelayDraft}
                      onChange={(e) =>
                        setDelayDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                      placeholder="Ex.: Cerimonial atrasou entrada / mesas não liberadas pela decoração..."
                      className={fieldInputClass}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={savingTaskId === task.id}
                      onClick={() => handleSaveDelayReason(task)}
                      className="no-print shrink-0"
                    >
                      Salvar motivo
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* 6. Anexos complementares (PDF e fotos JPEG) */}
      <WaiterAttachmentsPanel
        eventId={event.id}
        attachments={attachments}
        persistenceMode={persistenceMode}
        description="Cronograma do cerimonial, planta de mesas ou foto de folha anotada."
        onUploadAttachment={onUploadAttachment}
        onDeleteAttachment={onDeleteAttachment}
      />
    </div>
  );
}
