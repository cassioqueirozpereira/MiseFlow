import { parseTimeToMinutes } from '@/lib/finalConferenceUtils';
import type {
  WaiterChecklistExecution,
  WaiterChecklistTaskConfig,
  WaiterSetupSheet,
} from '@/types';

export type WaiterChecklistTaskId =
  | 'tables'
  | 'flavored_water'
  | 'drinks_start'
  | 'finger_food'
  | 'cake';

export type WaiterChecklistUrgency =
  | 'completed'
  | 'event_trigger'
  | 'unscheduled'
  | 'upcoming'
  | 'warning'
  | 'critical'
  | 'overdue';

export interface WaiterChecklistTaskItem {
  id: WaiterChecklistTaskId;
  orderNumber: number;
  title: string;
  subtitle: string;
  mode: 'time' | 'event';
  scheduledTime?: string;
  triggerEventLabel?: string;
  quantityLabel?: string;
  dueTimestampMs: number | null;
  urgency: WaiterChecklistUrgency;
  minutesDelta: number | null;
  execution: WaiterChecklistExecution;
}

export const CAKE_TRIGGER_EVENT_PRESETS = [
  'Depois dos Parabéns',
  'Depois do jantar',
  'Depois da noiva fazer o sapato e a gravata',
  'Depois de vídeo / homenagem do casamento',
] as const;

export const NAPKIN_FOLD_PRESETS = [
  'Tradicional',
  'Envelope',
  'Bolso',
  'Triângulo',
  'Rolo / Argola',
] as const;

export function resolveWaitersTeamList(ws: WaiterSetupSheet): string[] {
  const fromArray = ws.maitreInstructions.waitersTeam;
  if (fromArray && fromArray.length > 0) {
    return fromArray;
  }
  const legacy = ws.waitersAssigned
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return legacy.length > 0 ? legacy : [''];
}

export function formatWaitersTeamSummary(team: string[]): string {
  return team
    .map((name) => name.trim())
    .filter(Boolean)
    .join(', ');
}

export function resolveChecklistConfig(ws: WaiterSetupSheet): WaiterChecklistTaskConfig {
  const cfg = ws.maitreInstructions.checklistConfig;
  return {
    tableSetupDeadline: cfg?.tableSetupDeadline ?? '',
    flavoredWaterDeadline:
      cfg?.flavoredWaterDeadline ?? ws.receptionSetup.flavoredWaterTime ?? '',
    drinksServiceStartTime: cfg?.drinksServiceStartTime ?? '',
    fingerFoodEnabled: cfg?.fingerFoodEnabled ?? false,
    fingerFoodStartTime: cfg?.fingerFoodStartTime ?? '',
    fingerFoodQuantity: cfg?.fingerFoodQuantity ?? '',
    cakeEnabled: cfg?.cakeEnabled ?? true,
    cakeTriggerMode: cfg?.cakeTriggerMode ?? 'event',
    cakeStartTime: cfg?.cakeStartTime ?? '',
    cakeTriggerEvent: cfg?.cakeTriggerEvent ?? 'Depois dos Parabéns',
    fieldSources: cfg?.fieldSources,
  };
}

/**
 * Resolve o timestamp local esperado para uma tarefa do evento a partir da data (YYYY-MM-DD),
 * hora de início do evento e horário da tarefa ("HH:MM").
 */
export function resolveChecklistTaskDueTimestamp(params: {
  eventDate: string;
  eventStartTime?: string;
  taskTime?: string;
  allowMidnightRollover?: boolean;
}): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.eventDate.trim());
  if (!dateMatch) return null;

  const taskMinutes = parseTimeToMinutes(params.taskTime);
  if (taskMinutes === null) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]) - 1;
  const day = Number(dateMatch[3]);
  const taskHour = Math.floor(taskMinutes / 60);
  const taskMin = taskMinutes % 60;

  let dayOffset = 0;
  if (params.allowMidnightRollover) {
    const startMinutes = parseTimeToMinutes(params.eventStartTime);
    if (startMinutes !== null && taskMinutes < startMinutes && startMinutes - taskMinutes >= 6 * 60) {
      dayOffset = 1;
    }
  }

  const dt = new Date(year, month, day + dayOffset, taskHour, taskMin, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

export function evaluateChecklistTaskUrgency(params: {
  mode: 'time' | 'event';
  dueTimestampMs: number | null;
  checked: boolean;
  nowMs: number;
}): { urgency: WaiterChecklistUrgency; minutesDelta: number | null } {
  if (params.checked) {
    return { urgency: 'completed', minutesDelta: null };
  }
  if (params.mode === 'event') {
    return { urgency: 'event_trigger', minutesDelta: null };
  }
  if (params.dueTimestampMs === null) {
    return { urgency: 'unscheduled', minutesDelta: null };
  }

  const diffMs = params.dueTimestampMs - params.nowMs;
  if (diffMs < 0) {
    const overdueMin = Math.max(1, Math.floor(Math.abs(diffMs) / 60_000));
    return { urgency: 'overdue', minutesDelta: -overdueMin };
  }

  const remainingMin = Math.ceil(diffMs / 60_000);
  if (diffMs <= 10 * 60 * 1000) {
    return { urgency: 'critical', minutesDelta: remainingMin };
  }
  if (diffMs <= 30 * 60 * 1000) {
    return { urgency: 'warning', minutesDelta: remainingMin };
  }
  return { urgency: 'upcoming', minutesDelta: remainingMin };
}

export function buildWaiterChecklistTasks(params: {
  ws: WaiterSetupSheet;
  eventDate: string;
  eventStartTime?: string;
  nowMs: number;
}): WaiterChecklistTaskItem[] {
  const { ws, eventDate, eventStartTime, nowMs } = params;
  const cfg = resolveChecklistConfig(ws);
  const executions = ws.maitreInstructions.checklistExecutions ?? {};
  const tasks: WaiterChecklistTaskItem[] = [];

  const pushTimedTask = (item: {
    id: WaiterChecklistTaskId;
    title: string;
    subtitle: string;
    scheduledTime?: string;
    quantityLabel?: string;
    allowMidnightRollover?: boolean;
  }) => {
    const execution = executions[item.id] ?? { checked: false };
    const dueTimestampMs = resolveChecklistTaskDueTimestamp({
      eventDate,
      eventStartTime,
      taskTime: item.scheduledTime,
      allowMidnightRollover: item.allowMidnightRollover,
    });
    const { urgency, minutesDelta } = evaluateChecklistTaskUrgency({
      mode: 'time',
      dueTimestampMs,
      checked: execution.checked,
      nowMs,
    });
    tasks.push({
      id: item.id,
      orderNumber: tasks.length + 1,
      title: item.title,
      subtitle: item.subtitle,
      mode: 'time',
      scheduledTime: item.scheduledTime?.trim() || undefined,
      quantityLabel: item.quantityLabel,
      dueTimestampMs,
      urgency,
      minutesDelta,
      execution,
    });
  };

  pushTimedTask({
    id: 'tables',
    title: 'Mesas montadas no salão',
    subtitle: 'Conferir guardanapos, sousplat, pratos, talheres e taças nas mesas.',
    scheduledTime: cfg.tableSetupDeadline,
    allowMidnightRollover: false,
  });

  pushTimedTask({
    id: 'flavored_water',
    title: 'Água saborizada montada',
    subtitle: ws.receptionSetup.flavoredWaterIncluded
      ? 'Montar suqueira e taças na recepção dos convidados.'
      : 'Verificar necessidade de água saborizada / recepção conforme contrato.',
    scheduledTime: cfg.flavoredWaterDeadline,
    allowMidnightRollover: false,
  });

  pushTimedTask({
    id: 'drinks_start',
    title: 'Início do serviço de bebidas',
    subtitle: 'Liberar rodagem de bebidas conforme lista marcada no evento.',
    scheduledTime: cfg.drinksServiceStartTime,
    allowMidnightRollover: true,
  });

  if (cfg.fingerFoodEnabled) {
    pushTimedTask({
      id: 'finger_food',
      title: 'Início do Finger Food',
      subtitle: 'Coordenar saída com a cozinha e equipe de salão.',
      scheduledTime: cfg.fingerFoodStartTime,
      quantityLabel: cfg.fingerFoodQuantity?.trim() || undefined,
      allowMidnightRollover: true,
    });
  }

  if (cfg.cakeEnabled) {
    const cakeExec = executions.cake ?? { checked: false };
    if (cfg.cakeTriggerMode === 'time') {
      pushTimedTask({
        id: 'cake',
        title: 'Servir o Bolo',
        subtitle: `Prato: ${formatCakePlateLabel(ws.cakeAndDessertsSetup.cakePlateType)} · Garfo: ${formatCakeForkLabel(ws.cakeAndDessertsSetup.cakeForkType)}`,
        scheduledTime: cfg.cakeStartTime,
        allowMidnightRollover: true,
      });
    } else {
      const triggerLabel = cfg.cakeTriggerEvent?.trim() || 'Momento combinado com o cerimonial';
      const { urgency, minutesDelta } = evaluateChecklistTaskUrgency({
        mode: 'event',
        dueTimestampMs: null,
        checked: cakeExec.checked,
        nowMs,
      });
      tasks.push({
        id: 'cake',
        orderNumber: tasks.length + 1,
        title: 'Servir o Bolo',
        subtitle: `Prato: ${formatCakePlateLabel(ws.cakeAndDessertsSetup.cakePlateType)} · Garfo: ${formatCakeForkLabel(ws.cakeAndDessertsSetup.cakeForkType)}`,
        mode: 'event',
        triggerEventLabel: triggerLabel,
        dueTimestampMs: null,
        urgency,
        minutesDelta,
        execution: cakeExec,
      });
    }
  }

  return tasks;
}

export function formatTablePlatesLabel(
  value: WaiterSetupSheet['tableSetup']['platesOnTable']
): string {
  if (value === '1_G_P') return 'Só prato grande (1 prato G)';
  if (value === '2_G_P') return 'Prato grande + pequeno (2 pratos: G + P)';
  return 'Não definido';
}

export function formatTableCutleryLabel(
  value: WaiterSetupSheet['tableSetup']['cutlerySet']
): string {
  if (value === '1_G_P') return '2 talheres (1 garfo + 1 faca grandes)';
  if (value === '2_G_P') return '4 talheres (2 grandes + 2 pequenos)';
  return 'Não definido';
}

export function formatGlassTypeLabel(
  value: WaiterSetupSheet['tableSetup']['glassType'],
  rentedNotes?: string
): string {
  switch (value) {
    case 'vidro_lirio':
      return 'Vidro lírio';
    case 'vidro_lisa':
      return 'Vidro lisa';
    case 'cristal':
      return 'Cristal';
    case 'alugada':
      return rentedNotes?.trim() ? `Taça alugada (${rentedNotes.trim()})` : 'Taça alugada';
    default:
      return 'Não definido';
  }
}

export function formatSourceLabel(value: 'elcio' | 'decoracao' | 'nao_usa'): string {
  if (value === 'elcio') return 'Do Elcio';
  if (value === 'decoracao') return 'Da Decoração';
  return 'Não usa';
}

export function formatNapkinOrnamentLabel(
  value: WaiterSetupSheet['tableSetup']['napkinOrnament']
): string {
  switch (value) {
    case 'pata_de_vaca':
      return 'Pata de vaca';
    case 'envelope':
      return 'Envelope';
    case 'ver_no_local':
      return 'Ver no local';
    default:
      return 'Não definido';
  }
}

export function formatCakePlateLabel(
  value: WaiterSetupSheet['cakeAndDessertsSetup']['cakePlateType']
): string {
  if (value === 'louca') return 'Louça';
  if (value === 'plastico') return 'Plástico';
  return 'Não definido';
}

export function formatCakeForkLabel(
  value: WaiterSetupSheet['cakeAndDessertsSetup']['cakeForkType']
): string {
  if (value === 'inox') return 'Inox';
  if (value === 'plastico') return 'Plástico';
  return 'Não definido';
}

export function formatFileSizePtBr(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
