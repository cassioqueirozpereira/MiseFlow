'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EventMenuCustomizer, MENU_DRAFT_SESSION_KEY } from '@/components/EventMenuCustomizer';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import {
  Badge,
  Button,
  Card,
  FieldGroup,
  fieldInputClass,
} from '@/components/ui/primitives';
import type { CustomEventVariable, EventMenuSelectionItem } from '@/types';

const STEPS = [
  { id: 1, title: 'Informações do evento' },
  { id: 2, title: 'Consumo e pacote' },
  { id: 3, title: 'Variáveis do evento' },
  { id: 4, title: 'Personalizar cardápio' },
] as const;

export default function NewEventWizardPage() {
  const router = useRouter();
  const { db, createEvent } = useMiseFlow();
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  const [step, setStep] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdEvent, setCreatedEvent] = useState<{ id: string; name: string } | null>(null);

  // Etapa 1 — Informações do evento
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [date, setDate] = useState('2026-12-19');
  const [startTime, setStartTime] = useState('19:30');
  const [endTime, setEndTime] = useState('03:30');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [eventTypeId, setEventTypeId] = useState(
    db.settings.eventTypes.find((t) => t.active)?.id ?? 'tipo_casamento'
  );
  const [notes, setNotes] = useState('');

  // Etapa 2 — Consumo e pacote
  const [adultsCount, setAdultsCount] = useState<number>(150);
  const [childrenCount, setChildrenCount] = useState<number>(15);
  const [specialGuestsCount, setSpecialGuestsCount] = useState<number>(0);
  const [staffGuestsCount, setStaffGuestsCount] = useState<number>(10);
  const [packageId, setPackageId] = useState<string>(
    db.packages.find((p) => p.active)?.id ?? 'pkg_ouro_2027'
  );

  // Etapa 3 — Variáveis do evento
  const [publicProfileId, setPublicProfileId] = useState<string>(
    db.settings.publicProfiles.find((p) => p.active)?.id ?? 'perfil_padrao'
  );
  const [climateId, setClimateId] = useState<string>(
    db.settings.climates.find((c) => c.active)?.id ?? 'clima_ameno'
  );
  const [periodId, setPeriodId] = useState<string>(
    db.settings.periods.find((p) => p.active)?.id ?? 'periodo_jantar'
  );
  const defaultMargin = db.settings.safetyMargins.find((m) => m.isDefault) ?? db.settings.safetyMargins[0];
  const [safetyMarginId, setSafetyMarginId] = useState<string>(defaultMargin?.id ?? '');
  const [customSafetyMarginPercent, setCustomSafetyMarginPercent] = useState<string>(
    defaultMargin ? String(defaultMargin.percentage) : '10'
  );
  const [customVariables, setCustomVariables] = useState<CustomEventVariable[]>([]);
  const [newVarLabel, setNewVarLabel] = useState('');
  const [newVarValue, setNewVarValue] = useState('');

  // Etapa 4 — Cardápio
  const [selections, setSelections] = useState<EventMenuSelectionItem[]>([]);
  const [removedDishIds, setRemovedDishIds] = useState<string[]>([]);
  const [draftAppliedInfo, setDraftAppliedInfo] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawDraft = window.sessionStorage.getItem(MENU_DRAFT_SESSION_KEY);
    if (!rawDraft) return;
    window.sessionStorage.removeItem(MENU_DRAFT_SESSION_KEY);
    Promise.resolve().then(() => {
      try {
        const parsed = JSON.parse(rawDraft) as {
          packageId?: string;
          selections?: EventMenuSelectionItem[];
          removedDishIds?: string[];
        };
        if (parsed.packageId) setPackageId(parsed.packageId);
        if (Array.isArray(parsed.selections)) setSelections(parsed.selections);
        if (Array.isArray(parsed.removedDishIds)) setRemovedDishIds(parsed.removedDishIds);
        setDraftAppliedInfo(
          `Pré-seleção importada de Cardápios (${parsed.selections?.length ?? 0} prato(s)).`
        );
      } catch {
        // Ignora rascunho inválido em sessionStorage
      }
    });
  }, []);

  const selectedPackage = useMemo(
    () => db.packages.find((p) => p.id === packageId) ?? db.packages[0],
    [db.packages, packageId]
  );

  const handleClientNameChange = (val: string) => {
    setClientName(val);
    const match = db.clients.find((c) => c.name.toLowerCase() === val.trim().toLowerCase());
    if (match && !clientPhone) {
      setClientPhone(match.phone);
    }
  };

  const goToStep = (targetStep: number) => {
    setErrorMsg(null);
    if (targetStep > step) {
      if (step === 1) {
        if (!name.trim() || !clientName.trim() || !clientPhone.trim() || !date || !venueName.trim()) {
          setErrorMsg('Preencha Nome do evento, Cliente, Telefone, Data e Local antes de avançar.');
          return;
        }
      }
      if (step === 2) {
        if (adultsCount < 1) {
          setErrorMsg('Informe pelo menos 1 adulto para o evento.');
          return;
        }
      }
    }
    setStep(targetStep);
    requestAnimationFrame(() => stepHeadingRef.current?.focus());
  };

  const handlePackageSelect = (newPkgId: string) => {
    if (newPkgId !== packageId) {
      setPackageId(newPkgId);
      setSelections([]);
      setRemovedDishIds([]);
    }
  };

  const addCustomVariable = () => {
    if (!newVarLabel.trim() || !newVarValue.trim()) return;
    setCustomVariables((prev) => [
      ...prev,
      {
        key: newVarLabel
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_'),
        label: newVarLabel.trim(),
        value: newVarValue.trim(),
      },
    ]);
    setNewVarLabel('');
    setNewVarValue('');
  };

  useEffect(() => {
    if (!createdEvent || typeof window === 'undefined') return;
    const absoluteTarget = new URL(
      `/eventos/${createdEvent.id}?criado=1`,
      window.location.origin
    ).href;
    const fallbackTimer = window.setTimeout(() => {
      window.location.assign(absoluteTarget);
    }, 1800);
    return () => window.clearTimeout(fallbackTimer);
  }, [createdEvent]);

  const submitCreateEvent = async () => {
    if (step !== 4 || !selectedPackage || isSubmitting) return;
    if (createdEvent) {
      const targetUrl = `/eventos/${createdEvent.id}?criado=1`;
      router.replace(targetUrl);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const marginNum = Number(customSafetyMarginPercent);
      const created = await createEvent({
        name: name.trim(),
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        date,
        startTime,
        endTime: endTime || undefined,
        venueName: venueName.trim(),
        venueAddress: venueAddress.trim(),
        eventTypeId,
        notes: notes.trim() || undefined,
        adultsCount,
        childrenCount,
        specialGuestsCount,
        staffGuestsCount,
        status: 'confirmado',
        contractPackage: selectedPackage,
        selections,
        removedDishIds,
        variables: {
          publicProfileId,
          climateId,
          periodId,
          safetyMarginId: safetyMarginId || undefined,
          customSafetyMarginPercent: Number.isFinite(marginNum) ? marginNum : undefined,
          customVariables,
        },
      });

      const targetUrl = `/eventos/${created.id}?criado=1`;
      setCreatedEvent({ id: created.id, name: created.name });
      router.replace(targetUrl);
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      setErrorMsg(
        isTimeout
          ? 'O servidor demorou mais de 30s para responder. Confira na lista de Eventos se o cadastro foi concluído antes de tentar novamente.'
          : err instanceof Error
            ? err.message
            : 'Erro ao criar evento.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Na Etapa 1..3, Enter avança o wizard; na Etapa 4, apenas o clique explícito em "Concluir e gerar fichas" cria o evento.
    if (step < 4) {
      goToStep(step + 1);
    }
  };

  return (
    <div className="mx-auto max-w-4xl min-w-0 space-y-6">
      <div>
        <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          Cadastro Rápido de Evento
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Informe uma única vez os dados do evento. Ao concluir, todas as 7 fichas operacionais e o
          consolidado do dia serão gerados automaticamente.
        </p>
      </div>

      {/* Indicador de progresso acessível */}
      <nav aria-label="Progresso do cadastro">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((s) => {
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => (s.id <= step ? goToStep(s.id) : undefined)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? 'border-amber-600 bg-amber-50 text-amber-950'
                      : isDone
                        ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 cursor-pointer'
                        : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  <span className="block text-[11px] font-bold uppercase tracking-wide">
                    Etapa {s.id}
                  </span>
                  <span className="block text-xs font-semibold truncate">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {errorMsg}
        </div>
      )}

      {createdEvent && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950"
        >
          <span>
            Evento &ldquo;{createdEvent.name}&rdquo; gravado e 7 fichas geradas! Abrindo detalhes...
          </span>
          <Link href={`/eventos/${createdEvent.id}?criado=1`}>
            <Button size="sm" variant="secondary">
              Abrir evento criado
            </Button>
          </Link>
        </div>
      )}

      {draftAppliedInfo && (
        <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950">
          {draftAppliedInfo} Complete os dados do evento nas etapas abaixo; o cardápio selecionado já estará preenchido na Etapa 4.
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="space-y-6">
        {/* ETAPA 1 */}
        {step === 1 && (
          <Card className="p-5 sm:p-6 space-y-5">
            <h2 ref={stepHeadingRef} tabIndex={-1} className="text-lg font-bold text-slate-950">
              Etapa 1 — Informações do evento
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FieldGroup label="Nome do evento" htmlFor="evt-name" required>
                  <input
                    id="evt-name"
                    name="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Casamento Ana & Bruno"
                    className={fieldInputClass}
                  />
                </FieldGroup>
              </div>

              <FieldGroup label="Cliente / Contratante" htmlFor="evt-client" required>
                <input
                  id="evt-client"
                  name="clientName"
                  type="text"
                  list="clients-datalist"
                  required
                  value={clientName}
                  onChange={(e) => handleClientNameChange(e.target.value)}
                  placeholder="Nome completo"
                  className={fieldInputClass}
                />
                <datalist id="clients-datalist">
                  {db.clients.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </FieldGroup>

              <FieldGroup label="Telefone / WhatsApp" htmlFor="evt-phone" required>
                <input
                  id="evt-phone"
                  name="clientPhone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="(41) 99999-9999"
                  className={fieldInputClass}
                />
              </FieldGroup>

              <FieldGroup label="Data do evento" htmlFor="evt-date" required>
                <input
                  id="evt-date"
                  name="date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={fieldInputClass}
                />
              </FieldGroup>

              <div className="grid grid-cols-2 gap-3">
                <FieldGroup label="Horário convite" htmlFor="evt-start" required>
                  <input
                    id="evt-start"
                    name="startTime"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={fieldInputClass}
                  />
                </FieldGroup>
                <FieldGroup label="Encerramento (8h)" htmlFor="evt-end">
                  <input
                    id="evt-end"
                    name="endTime"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={fieldInputClass}
                  />
                </FieldGroup>
              </div>

              <FieldGroup label="Local / Espaço" htmlFor="evt-venue" required>
                <input
                  id="evt-venue"
                  name="venueName"
                  type="text"
                  required
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="Ex.: Espaço Santa Felicidade"
                  className={fieldInputClass}
                />
              </FieldGroup>

              <FieldGroup label="Tipo de evento" htmlFor="evt-type" required>
                <select
                  id="evt-type"
                  name="eventTypeId"
                  value={eventTypeId}
                  onChange={(e) => setEventTypeId(e.target.value)}
                  className={fieldInputClass}
                >
                  {db.settings.eventTypes
                    .filter((t) => t.active)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </FieldGroup>

              <div className="sm:col-span-2">
                <FieldGroup label="Endereço completo" htmlFor="evt-address">
                  <input
                    id="evt-address"
                    name="venueAddress"
                    type="text"
                    autoComplete="street-address"
                    value={venueAddress}
                    onChange={(e) => setVenueAddress(e.target.value)}
                    placeholder="Rua, número, bairro e cidade"
                    className={fieldInputClass}
                  />
                </FieldGroup>
              </div>

              <div className="sm:col-span-2">
                <FieldGroup label="Observações gerais do evento" htmlFor="evt-notes">
                  <textarea
                    id="evt-notes"
                    name="notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Restrições alimentares, detalhes do cerimonial, observações de cozinha..."
                    className={fieldInputClass}
                  />
                </FieldGroup>
              </div>
            </div>
          </Card>
        )}

        {/* ETAPA 2 */}
        {step === 2 && (
          <Card className="p-5 sm:p-6 space-y-6">
            <h2 ref={stepHeadingRef} tabIndex={-1} className="text-lg font-bold text-slate-950">
              Etapa 2 — Informações de consumo e pacote contratado
            </h2>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <FieldGroup label="Adultos" htmlFor="evt-adults" required>
                <input
                  id="evt-adults"
                  type="number"
                  min={1}
                  required
                  value={adultsCount}
                  onChange={(e) => setAdultsCount(Number(e.target.value) || 0)}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Crianças" htmlFor="evt-children">
                <input
                  id="evt-children"
                  type="number"
                  min={0}
                  value={childrenCount}
                  onChange={(e) => setChildrenCount(Number(e.target.value) || 0)}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Especiais" htmlFor="evt-special" hint="Celíacos, veganos, etc.">
                <input
                  id="evt-special"
                  type="number"
                  min={0}
                  value={specialGuestsCount}
                  onChange={(e) => setSpecialGuestsCount(Number(e.target.value) || 0)}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Staff externo" htmlFor="evt-staff" hint="Foto, banda, cerimonial">
                <input
                  id="evt-staff"
                  type="number"
                  min={0}
                  value={staffGuestsCount}
                  onChange={(e) => setStaffGuestsCount(Number(e.target.value) || 0)}
                  className={fieldInputClass}
                />
              </FieldGroup>
            </div>

            <div className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">
              Total de convidados contabilizados:{' '}
              <span className="text-amber-700 font-bold">
                {adultsCount + childrenCount + specialGuestsCount} pessoas
              </span>{' '}
              (+ {staffGuestsCount} staff)
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-bold text-slate-900">
                Selecione o pacote contratado
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {db.packages
                  .filter((p) => p.active)
                  .map((pkg) => {
                    const selected = pkg.id === packageId;
                    return (
                      <label
                        key={pkg.id}
                        className={`flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-4 transition-colors ${
                          selected
                            ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-bold text-slate-950">
                            <input
                              type="radio"
                              name="packageId"
                              value={pkg.id}
                              checked={selected}
                              onChange={() => handlePackageSelect(pkg.id)}
                              className="h-4 w-4 accent-amber-600"
                            />
                            {pkg.name}
                          </span>
                          <Badge tone={pkg.crystalGlassIncluded ? 'amber' : 'neutral'}>
                            {pkg.year}
                          </Badge>
                        </div>
                        <p className="text-xs font-medium text-slate-700">
                          {pkg.buffetDishCountLabel}
                        </p>
                        <p className="text-xs text-slate-500">{pkg.subtitle}</p>
                      </label>
                    );
                  })}
              </div>
            </fieldset>
          </Card>
        )}

        {/* ETAPA 3 */}
        {step === 3 && (
          <Card className="p-5 sm:p-6 space-y-6">
            <h2 ref={stepHeadingRef} tabIndex={-1} className="text-lg font-bold text-slate-950">
              Etapa 3 — Variáveis operacionais do evento
            </h2>

            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
              Nesta primeira versão, estas variáveis ficam gravadas no evento para controle da equipe
              (ex.: perfil evangélico já desmarca bebidas alcoólicas na montagem), mas ainda{' '}
              <strong>não alteram automaticamente as quantidades</strong> até a Fase 6.
            </div>

            <fieldset className="space-y-2.5">
              <legend className="text-sm font-bold text-slate-900">Perfil do público</legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {db.settings.publicProfiles
                  .filter((p) => p.active)
                  .map((prof) => (
                    <label
                      key={prof.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 ${
                        publicProfileId === prof.id
                          ? 'border-amber-600 bg-amber-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="publicProfileId"
                        value={prof.id}
                        checked={publicProfileId === prof.id}
                        onChange={() => setPublicProfileId(prof.id)}
                        className="mt-0.5 h-4 w-4 accent-amber-600"
                      />
                      <div>
                        <span className="block text-sm font-bold text-slate-900">{prof.name}</span>
                        <span className="block text-xs text-slate-500">{prof.description}</span>
                      </div>
                    </label>
                  ))}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-bold text-slate-900">Clima previsto</legend>
                <div className="space-y-2">
                  {db.settings.climates
                    .filter((c) => c.active)
                    .map((cli) => (
                      <label
                        key={cli.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${
                          climateId === cli.id
                            ? 'border-amber-600 bg-amber-50/70'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="climateId"
                          value={cli.id}
                          checked={climateId === cli.id}
                          onChange={() => setClimateId(cli.id)}
                          className="mt-0.5 h-4 w-4 accent-amber-600"
                        />
                        <div>
                          <span className="block text-sm font-bold text-slate-900">{cli.name}</span>
                          <span className="block text-xs text-slate-500">{cli.description}</span>
                        </div>
                      </label>
                    ))}
                </div>
              </fieldset>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-bold text-slate-900">Período</legend>
                <div className="space-y-2">
                  {db.settings.periods
                    .filter((p) => p.active)
                    .map((per) => (
                      <label
                        key={per.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${
                          periodId === per.id
                            ? 'border-amber-600 bg-amber-50/70'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="periodId"
                          value={per.id}
                          checked={periodId === per.id}
                          onChange={() => setPeriodId(per.id)}
                          className="mt-0.5 h-4 w-4 accent-amber-600"
                        />
                        <div>
                          <span className="block text-sm font-bold text-slate-900">{per.name}</span>
                          <span className="block text-xs text-slate-500">{per.description}</span>
                        </div>
                      </label>
                    ))}
                </div>
              </fieldset>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FieldGroup
                label="Margem de segurança (referência administrativa)"
                htmlFor="evt-margin-select"
              >
                <select
                  id="evt-margin-select"
                  value={safetyMarginId}
                  onChange={(e) => {
                    setSafetyMarginId(e.target.value);
                    const found = db.settings.safetyMargins.find((m) => m.id === e.target.value);
                    if (found) setCustomSafetyMarginPercent(String(found.percentage));
                  }}
                  className={fieldInputClass}
                >
                  {db.settings.safetyMargins
                    .filter((m) => m.active)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </FieldGroup>

              <FieldGroup
                label="Percentual específico do evento (%)"
                htmlFor="evt-margin-custom"
                hint="Armazenado para aplicação futura no motor de cálculo"
              >
                <input
                  id="evt-margin-custom"
                  type="number"
                  min={0}
                  max={100}
                  value={customSafetyMarginPercent}
                  onChange={(e) => setCustomSafetyMarginPercent(e.target.value)}
                  className={fieldInputClass}
                />
              </FieldGroup>
            </div>

            {/* Variáveis extras extensíveis */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-sm font-bold text-slate-900">
                Outras variáveis operacionais deste evento (opcional)
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newVarLabel}
                  onChange={(e) => setNewVarLabel(e.target.value)}
                  placeholder="Nome da variável (ex.: Estrutura de freezer)"
                  aria-label="Nome da variável extra"
                  className={fieldInputClass}
                />
                <input
                  type="text"
                  value={newVarValue}
                  onChange={(e) => setNewVarValue(e.target.value)}
                  placeholder="Valor (ex.: Sim, no local)"
                  aria-label="Valor da variável extra"
                  className={fieldInputClass}
                />
                <Button variant="outline" onClick={addCustomVariable} className="shrink-0">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Adicionar
                </Button>
              </div>
              {customVariables.length > 0 && (
                <ul className="space-y-1.5">
                  {customVariables.map((cv, idx) => (
                    <li
                      key={`${cv.key}_${idx}`}
                      className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-sm"
                    >
                      <span>
                        <strong>{cv.label}:</strong> {cv.value}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomVariables((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remover variável ${cv.label}`}
                        className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        )}

        {/* ETAPA 4 */}
        {step === 4 && selectedPackage && (
          <div className="space-y-4">
            <Card className="p-5">
              <h2 ref={stepHeadingRef} tabIndex={-1} className="text-lg font-bold text-slate-950">
                Etapa 4 — Cardápio ({selectedPackage.name})
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Selecione os pratos dentro dos limites do pacote, adicione extras ou realize trocas
                com pratos de outros pacotes.
              </p>
            </Card>

            <EventMenuCustomizer
              contractPackageId={selectedPackage.id}
              categoryRules={selectedPackage.categoryRules}
              selections={selections}
              removedDishIds={removedDishIds}
              onChange={(nextSel, nextRem) => {
                setSelections(nextSel);
                setRemovedDishIds(nextRem);
              }}
            />
          </div>
        )}

        {/* Navegação entre etapas */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div>
            {step > 1 && (
              <Button variant="outline" size="lg" onClick={() => goToStep(step - 1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Voltar
              </Button>
            )}
          </div>

          <div className="flex gap-3">
            {step < 4 ? (
              <Button
                key="btn-next-step"
                type="button"
                variant="primary"
                size="lg"
                onClick={() => goToStep(step + 1)}
              >
                Avançar
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : createdEvent ? (
              <Link key="btn-open-created" href={`/eventos/${createdEvent.id}?criado=1`}>
                <Button type="button" variant="primary" size="lg">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  Abrir evento criado
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <Button
                key="btn-submit-event"
                type="button"
                variant="primary"
                size="lg"
                disabled={isSubmitting}
                onClick={submitCreateEvent}
              >
                <Sparkles className="h-5 w-5" aria-hidden="true" />
                {isSubmitting ? 'Gerando fichas...' : 'Concluir e gerar fichas'}
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
