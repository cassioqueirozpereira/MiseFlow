import type { FinalConferenceSheet } from '@/types';

export type FinalConferenceSectionMode = 'pending' | 'none' | 'register';

export type FinalConferenceStepId =
  | 'horarios'
  | 'quebras'
  | 'hora_extra'
  | 'sobras'
  | 'devolucoes'
  | 'assinaturas';

export interface FinalConferenceStepStatus {
  id: FinalConferenceStepId;
  sectionElementId: string;
  label: string;
  complete: boolean;
  errorMessage?: string;
}

/**
 * Converte horário no formato "HH:MM" (24h) em minutos desde 00:00.
 */
export function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

/**
 * Calcula a quantidade de horas extras (em horas decimais, mínimo 0) entre
 * o horário contratual de encerramento e o horário real da conferência/encerramento,
 * considerando virada de meia-noite usando a hora de início do evento como referência.
 */
export function calculateWaiterExtraHours(params: {
  eventStartedAt?: string | null;
  contractEndsAt?: string | null;
  conferenceTime?: string | null;
}): number | null {
  const contractMin = parseTimeToMinutes(params.contractEndsAt);
  const conferenceMin = parseTimeToMinutes(params.conferenceTime);
  if (contractMin === null || conferenceMin === null) return null;

  const startMin = parseTimeToMinutes(params.eventStartedAt);

  let diffMinutes: number;
  if (startMin !== null) {
    const contractAbs = contractMin < startMin ? contractMin + 1440 : contractMin;
    const conferenceAbs = conferenceMin < startMin ? conferenceMin + 1440 : conferenceMin;
    diffMinutes = Math.max(0, conferenceAbs - contractAbs);
  } else if (conferenceMin >= contractMin) {
    diffMinutes = conferenceMin - contractMin;
  } else if (contractMin - conferenceMin > 12 * 60) {
    // Sem horário de início informado: assume virada de meia-noite se diferença passar de 12h
    diffMinutes = conferenceMin + 1440 - contractMin;
  } else {
    diffMinutes = 0;
  }

  return Math.round((diffMinutes / 60) * 100) / 100;
}

function hasTextQuantity(value: string): boolean {
  const trimmed = value.trim();
  return trimmed !== '' && trimmed !== '0';
}

function isFinalConferencePreviouslyCompleted(fc: FinalConferenceSheet): boolean {
  return Boolean(
    fc.conferenceTime?.trim() &&
      fc.maitreSignature?.dataUrl &&
      fc.cerimonialSignature?.dataUrl
  );
}

/**
 * Infere o modo persistido da Seção 1 (Quebras ou Extravio).
 */
export function deriveBreakagesMode(fc: FinalConferenceSheet): FinalConferenceSectionMode {
  if (fc.breakages.some((item) => item.quantity !== null && item.quantity > 0)) {
    return 'register';
  }
  if (
    isFinalConferencePreviouslyCompleted(fc) &&
    fc.breakages.length > 0 &&
    fc.breakages.every((item) => item.quantity === 0)
  ) {
    return 'none';
  }
  return 'pending';
}

/**
 * Infere o modo persistido da Seção 3 (Sobra de Bebidas).
 */
export function deriveLeftoverDrinksMode(fc: FinalConferenceSheet): FinalConferenceSectionMode {
  if (fc.leftoverDrinks.some((row) => hasTextQuantity(row.quantityText))) {
    return 'register';
  }
  if (
    fc.leftoverDrinks.length > 0 &&
    fc.leftoverDrinks.every(
      (row) => row.quantityText.trim() === '0' && row.leftWhereOrWithWhom.trim() === ''
    )
  ) {
    return 'none';
  }
  return 'pending';
}

/**
 * Infere o modo persistido da Seção 4 (Material Extra para Devolução).
 */
export function deriveExtraMaterialsMode(fc: FinalConferenceSheet): FinalConferenceSectionMode {
  if (fc.extraMaterialsReturn.some((row) => hasTextQuantity(row.quantityText))) {
    return 'register';
  }
  if (
    fc.extraMaterialsReturn.length > 0 &&
    fc.extraMaterialsReturn.every(
      (row) => row.quantityText.trim() === '0' && row.leftWhereOrWithWhom.trim() === ''
    )
  ) {
    return 'none';
  }
  return 'pending';
}

/**
 * Avalia todas as etapas obrigatórias da Conferência Final de Evento.
 */
export function evaluateFinalConferenceValidation(params: {
  fc: FinalConferenceSheet;
  eventStartTime?: string;
  eventEndTime?: string;
  breakagesMode: FinalConferenceSectionMode;
  leftoverDrinksMode: FinalConferenceSectionMode;
  extraMaterialsMode: FinalConferenceSectionMode;
}): FinalConferenceStepStatus[] {
  const {
    fc,
    eventStartTime,
    eventEndTime,
    breakagesMode,
    leftoverDrinksMode,
    extraMaterialsMode,
  } = params;

  const startedAt = fc.eventStartedAt ?? eventStartTime ?? '';
  const contractEndsAt = fc.contractEndsAt ?? eventEndTime ?? '';
  const conferenceTime = fc.conferenceTime ?? '';

  const horariosOk =
    parseTimeToMinutes(startedAt) !== null &&
    parseTimeToMinutes(contractEndsAt) !== null &&
    parseTimeToMinutes(conferenceTime) !== null;

  // Parte 1 — Quebras
  let quebrasOk = false;
  let quebrasError: string | undefined;
  if (breakagesMode === 'none') {
    quebrasOk = true;
  } else if (breakagesMode === 'register') {
    const filled = fc.breakages.filter((b) => b.quantity !== null && b.quantity > 0);
    const hasInvalidType = filled.some((b) => b.itemType.trim() === '');
    if (filled.length > 0 && !hasInvalidType) {
      quebrasOk = true;
    } else {
      quebrasError =
        'Informe tipo e quantidade maior que zero em pelo menos 1 item de quebra (ou selecione "Sem quebras").';
    }
  } else {
    quebrasError = 'Selecione "Sem quebras" ou "Registrar quebras".';
  }

  // Parte 2 — Hora Extra
  const computedHours =
    fc.extraHoursWaiters.hours ??
    calculateWaiterExtraHours({
      eventStartedAt: startedAt,
      contractEndsAt,
      conferenceTime,
    });
  let horaExtraOk = false;
  let horaExtraError: string | undefined;
  if (!horariosOk || computedHours === null) {
    horaExtraError = 'Preencha os 3 horários acima para definir as horas extras.';
  } else if (computedHours === 0) {
    horaExtraOk = true;
  } else {
    const waitersValid =
      fc.extraHoursWaiters.waitersCount !== null && fc.extraHoursWaiters.waitersCount > 0;
    const rateValid =
      fc.extraHoursWaiters.hourlyRate !== null && fc.extraHoursWaiters.hourlyRate >= 0;
    if (waitersValid && rateValid) {
      horaExtraOk = true;
    } else {
      horaExtraError = 'Informe a quantidade de garçons e o valor por hora para o período extra.';
    }
  }

  // Parte 3 — Sobra de bebidas
  let sobrasOk = false;
  let sobrasError: string | undefined;
  if (leftoverDrinksMode === 'none') {
    sobrasOk = true;
  } else if (leftoverDrinksMode === 'register') {
    const filled = fc.leftoverDrinks.filter((r) => hasTextQuantity(r.quantityText));
    const missingDestination = filled.some(
      (r) => r.drinkType.trim() === '' || r.leftWhereOrWithWhom.trim() === ''
    );
    const orphanDestination = fc.leftoverDrinks.some(
      (r) => !hasTextQuantity(r.quantityText) && r.leftWhereOrWithWhom.trim() !== ''
    );
    if (filled.length > 0 && !missingDestination && !orphanDestination) {
      sobrasOk = true;
    } else {
      sobrasError =
        'Preencha quantidade e "Onde deixou ou com quem" de pelo menos 1 bebida (ou selecione "Sem sobras").';
    }
  } else {
    sobrasError = 'Selecione "Sem sobras" ou "Registrar sobras".';
  }

  // Parte 4 — Material extra para devolução
  let devolucoesOk = false;
  let devolucoesError: string | undefined;
  if (extraMaterialsMode === 'none') {
    devolucoesOk = true;
  } else if (extraMaterialsMode === 'register') {
    const filled = fc.extraMaterialsReturn.filter((r) => hasTextQuantity(r.quantityText));
    const missingDestination = filled.some(
      (r) => r.materialType.trim() === '' || r.leftWhereOrWithWhom.trim() === ''
    );
    const orphanDestination = fc.extraMaterialsReturn.some(
      (r) => !hasTextQuantity(r.quantityText) && r.leftWhereOrWithWhom.trim() !== ''
    );
    if (filled.length > 0 && !missingDestination && !orphanDestination) {
      devolucoesOk = true;
    } else {
      devolucoesError =
        'Preencha quantidade e "Onde deixou ou com quem" de pelo menos 1 material (ou selecione "Sem devoluções").';
    }
  } else {
    devolucoesError = 'Selecione "Sem devoluções" ou "Registrar devoluções".';
  }

  // Parte 5 — Assinaturas digitais
  const maitreName = (fc.elcioTeamResponsible ?? fc.maitreSignature?.signerName ?? '').trim();
  const cerimonialName = (
    fc.cerimonialCheckerName ??
    fc.cerimonialSignature?.signerName ??
    ''
  ).trim();
  const maitreOk = maitreName !== '' && Boolean(fc.maitreSignature?.dataUrl);
  const cerimonialOk = cerimonialName !== '' && Boolean(fc.cerimonialSignature?.dataUrl);
  const assinaturasOk = maitreOk && cerimonialOk;

  return [
    {
      id: 'horarios',
      sectionElementId: 'sec-horarios',
      label: 'Horários',
      complete: horariosOk,
      errorMessage: horariosOk
        ? undefined
        : 'Preencha Hora de início, Contrato encerra e Horário da conferência.',
    },
    {
      id: 'quebras',
      sectionElementId: 'sec-quebras',
      label: '1. Quebras',
      complete: quebrasOk,
      errorMessage: quebrasError,
    },
    {
      id: 'hora_extra',
      sectionElementId: 'sec-hora-extra',
      label: '2. Hora Extra',
      complete: horaExtraOk,
      errorMessage: horaExtraError,
    },
    {
      id: 'sobras',
      sectionElementId: 'sec-sobras',
      label: '3. Sobras',
      complete: sobrasOk,
      errorMessage: sobrasError,
    },
    {
      id: 'devolucoes',
      sectionElementId: 'sec-devolucoes',
      label: '4. Devoluções',
      complete: devolucoesOk,
      errorMessage: devolucoesError,
    },
    {
      id: 'assinaturas',
      sectionElementId: 'sec-assinaturas',
      label: '5. Assinaturas',
      complete: assinaturasOk,
      errorMessage: assinaturasOk
        ? undefined
        : 'Preencha o nome completo e confirme as assinaturas digitais do Maître e do Cerimonial.',
    },
  ];
}

/**
 * Normaliza os dados validados antes de gravar no banco de dados.
 */
export function normalizeFinalConferenceForSave(params: {
  fc: FinalConferenceSheet;
  eventStartTime?: string;
  eventEndTime?: string;
  breakagesMode: FinalConferenceSectionMode;
  leftoverDrinksMode: FinalConferenceSectionMode;
  extraMaterialsMode: FinalConferenceSectionMode;
}): FinalConferenceSheet {
  const {
    fc,
    eventStartTime,
    eventEndTime,
    breakagesMode,
    leftoverDrinksMode,
    extraMaterialsMode,
  } = params;

  const eventStartedAt = (fc.eventStartedAt ?? eventStartTime ?? '').trim();
  const contractEndsAt = (fc.contractEndsAt ?? eventEndTime ?? '').trim();
  const conferenceTime = (fc.conferenceTime ?? '').trim();

  const hours =
    fc.extraHoursWaiters.hours ??
    calculateWaiterExtraHours({ eventStartedAt, contractEndsAt, conferenceTime });

  const waitersCount = hours === 0 ? (fc.extraHoursWaiters.waitersCount ?? 0) : fc.extraHoursWaiters.waitersCount;
  const hourlyRate = fc.extraHoursWaiters.hourlyRate;
  const subtotal =
    hours !== null && waitersCount !== null && hourlyRate !== null
      ? Math.round(hours * waitersCount * hourlyRate * 100) / 100
      : null;

  return {
    ...fc,
    eventStartedAt,
    contractEndsAt,
    conferenceTime,
    breakages: fc.breakages.map((b) => ({
      ...b,
      quantity: breakagesMode === 'none' ? 0 : b.quantity,
    })),
    extraHoursWaiters: {
      ...fc.extraHoursWaiters,
      hours,
      waitersCount,
      subtotal,
    },
    leftoverDrinks:
      leftoverDrinksMode === 'none'
        ? fc.leftoverDrinks.map((r) => ({ ...r, quantityText: '0', leftWhereOrWithWhom: '' }))
        : fc.leftoverDrinks,
    extraMaterialsReturn:
      extraMaterialsMode === 'none'
        ? fc.extraMaterialsReturn.map((r) => ({ ...r, quantityText: '0', leftWhereOrWithWhom: '' }))
        : fc.extraMaterialsReturn,
  };
}
