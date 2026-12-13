import type {
  CalculationContext,
  CalculationEngineResult,
  CalculationRuleDefinition,
  ICalculationEngine,
  MiseFlowEvent,
  QuantityValue,
} from '@/types';

/**
 * Camada independente preparada para o Motor de Cálculo Quantitativo (Fase 6).
 *
 * REGRAS DA FASE 1-5:
 * - NÃO implementar fórmulas de consumo, multiplicadores ou cálculos por pessoa.
 * - NÃO inventar quantidades fictícias.
 * - Retornar explicitamente `status: 'pending'` ("Pendente de cálculo") para
 *   qualquer quantidade dependente de cálculo futuro.
 */
export class PendingCalculationEngine implements ICalculationEngine {
  public readonly isQuantificationEnabled = false;

  public calculateForEvent(event: MiseFlowEvent): CalculationEngineResult {
    return {
      engineVersion: '0.1.0-phase1-stub',
      status: 'pending_phase_6',
      eventId: event.id,
      outputs: [],
      warnings: [
        'Motor de cálculo quantitativo reservado para a Fase 6. Nenhuma quantidade fictícia foi aplicada.',
      ],
    };
  }

  public resolveQuantity(
    _targetType: CalculationRuleDefinition['targetType'],
    _targetId: string,
    unitId: string,
    _context: CalculationContext,
    fixedOverride?: { amount: number; reason: string }
  ): QuantityValue {
    if (fixedOverride) {
      return {
        status: 'fixed',
        amount: fixedOverride.amount,
        unitId,
        reason: fixedOverride.reason,
      };
    }

    return {
      status: 'pending',
      amount: null,
      unitId,
      reason: 'Pendente de cálculo',
    };
  }
}

export const calculationEngine: ICalculationEngine = new PendingCalculationEngine();

export function createPendingQuantity(unitId: string, reason = 'Pendente de cálculo'): QuantityValue {
  return {
    status: 'pending',
    amount: null,
    unitId,
    reason,
  };
}

export function formatQuantityDisplay(quantity: QuantityValue, unitLabel?: string): string {
  if (quantity.status === 'pending' || quantity.amount === null) {
    return quantity.reason || 'Pendente de cálculo';
  }
  return unitLabel ? `${quantity.amount} ${unitLabel}` : `${quantity.amount}`;
}

export function buildCalculationContextFromEvent(event: MiseFlowEvent): CalculationContext {
  const safetyMarginPercent = event.variables.customSafetyMarginPercent ?? 0;
  return {
    eventId: event.id,
    adultsCount: event.adultsCount,
    childrenCount: event.childrenCount,
    specialGuestsCount: event.specialGuestsCount,
    staffGuestsCount: event.staffGuestsCount,
    publicProfileId: event.variables.publicProfileId,
    climateId: event.variables.climateId,
    periodId: event.variables.periodId,
    safetyMarginPercent,
    specialNotes: event.notes,
  };
}
