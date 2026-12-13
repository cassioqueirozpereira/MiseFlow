import type { MiseFlowEvent } from '@/types';

export function getEventTotalGuests(event: MiseFlowEvent): number {
  return event.adultsCount + event.childrenCount + event.specialGuestsCount;
}

export interface OperationalProgressSummary {
  completedSteps: number;
  totalSteps: number;
  percentage: number;
  pendingQuantitiesCount: number;
}

export function getEventOperationalProgress(event: MiseFlowEvent): OperationalProgressSummary {
  const s = event.operationalSheets;

  const prodDone = s.production.filter((i) => i.status === 'concluido').length;
  const dryDone = s.dryGoods.filter((i) => i.checked).length;
  const coldDone = s.coldChamber.filter((i) => i.checked).length;
  const hortiDone = s.hortifruti.filter((i) => i.checked).length;
  const tablewareDone = s.tableware.filter((i) => i.checked).length;

  const totalSteps =
    s.production.length +
    s.dryGoods.length +
    s.coldChamber.length +
    s.hortifruti.length +
    s.tableware.length;

  const completedSteps = prodDone + dryDone + coldDone + hortiDone + tablewareDone;
  const percentage = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  const pendingQuantitiesCount =
    s.production.filter((i) => i.quantity.status === 'pending').length +
    s.meats.filter((i) => i.sourceDishIds.length > 0 && i.quantity.status === 'pending').length +
    s.dryGoods.filter((i) => i.sourceDishIds.length > 0 && i.quantity.status === 'pending').length +
    s.coldChamber.filter((i) => i.sourceDishIds.length > 0 && i.quantity.status === 'pending').length;

  return {
    completedSteps,
    totalSteps,
    percentage,
    pendingQuantitiesCount,
  };
}

export function hasEventPendingIssues(event: MiseFlowEvent): boolean {
  if (event.status === 'rascunho') return true;
  if (event.contractSnapshot.selections.length === 0) return true;
  const progress = getEventOperationalProgress(event);
  return event.status !== 'finalizado' && event.status !== 'cancelado' && progress.percentage < 100;
}

export function formatDatePtBr(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function getWeekdayPtBr(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' });
}
