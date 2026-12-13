import { buildDailyConsolidation } from '@/services/ConsolidationService';
import type { DailyConsolidationReport } from '@/types';
import { listDishesForTenant } from './CatalogRepository';
import { listEventsForTenant } from './ClientAndEventRepository';
import { assertServerContext, type DbExecutor } from './tenantContext';

/**
 * Consulta o Consolidado do Dia diretamente do PostgreSQL usando o índice (tenant_id, event_date),
 * preservando regras de não somar unidades incompatíveis e mantendo quantidades pendentes
 * identificadas como "Pendente de cálculo" (CalculationEngine desabilitado na Fase C).
 */
export async function getDailyConsolidationForTenant(
  executor: DbExecutor,
  tenantId: string,
  date: string,
  filterEventIds?: string[]
): Promise<DailyConsolidationReport> {
  assertServerContext();

  const [eventsForDate, dishes] = await Promise.all([
    listEventsForTenant(executor, tenantId, { date }),
    listDishesForTenant(executor, tenantId),
  ]);

  return buildDailyConsolidation(date, eventsForDate, dishes, filterEventIds);
}
