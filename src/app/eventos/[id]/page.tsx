'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Flame,
  History,
  Layers,
  Loader2,
  Package,
  Save,
  Trash2,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { EventMenuCustomizer } from '@/components/EventMenuCustomizer';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import {
  Badge,
  Button,
  Card,
  EventStatusBadge,
  FieldGroup,
  NativeDialog,
  fieldInputClass,
} from '@/components/ui/primitives';
import { createContractSnapshotFromPackage } from '@/services/EventService';
import {
  formatDatePtBr,
  getEventOperationalProgress,
  getEventTotalGuests,
} from '@/lib/eventMetrics';
import type { EventMenuSelectionItem, EventStatus } from '@/types';

type TabKey = 'resumo' | 'cardapio' | 'variaveis' | 'historico';

function EventDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { db, updateEvent, deleteEvent, canAccessModule } = useMiseFlow();
  const canEditEvents = canAccessModule('events_write');

  const event = useMemo(
    () => db.events.find((e) => e.id === params.id),
    [db.events, params.id]
  );

  const [activeTab, setActiveTab] = useState<TabKey>('resumo');
  const [feedback, setFeedback] = useState<string | null>(
    searchParams.get('criado') === '1'
      ? 'Evento criado e todas as 7 fichas operacionais foram geradas automaticamente!'
      : null
  );
  const [isSavingVariables, setIsSavingVariables] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [packageModalOpen, setPackageModalOpen] = useState(false);
  const [selectedTargetPkgId, setSelectedTargetPkgId] = useState<string>('');
  const [isChangingPackage, setIsChangingPackage] = useState(false);
  const [packageChangeError, setPackageChangeError] = useState<string | null>(null);
  const [draftMenu, setDraftMenu] = useState<{
    baseKey: string;
    selections: EventMenuSelectionItem[];
    removedDishIds: string[];
  } | null>(null);
  const [isSavingMenu, setIsSavingMenu] = useState(false);
  const [menuSaveError, setMenuSaveError] = useState<string | null>(null);

  const eventMenuBaseKey = event
    ? `${event.id}:${event.version ?? 0}:${event.contractPackageId}`
    : '';

  const activeMenuDraft =
    draftMenu && draftMenu.baseKey === eventMenuBaseKey ? draftMenu : null;

  const draftSelections = useMemo(
    () =>
      activeMenuDraft
        ? activeMenuDraft.selections
        : (event?.contractSnapshot.selections ?? []),
    [activeMenuDraft, event?.contractSnapshot.selections]
  );

  const draftRemovedDishIds = useMemo(
    () =>
      activeMenuDraft
        ? activeMenuDraft.removedDishIds
        : (event?.contractSnapshot.removedDishIds ?? []),
    [activeMenuDraft, event?.contractSnapshot.removedDishIds]
  );

  const hasMenuChanges = useMemo(() => {
    if (!event || !activeMenuDraft) return false;
    return (
      JSON.stringify(activeMenuDraft.selections) !==
        JSON.stringify(event.contractSnapshot.selections) ||
      JSON.stringify(activeMenuDraft.removedDishIds) !==
        JSON.stringify(event.contractSnapshot.removedDishIds)
    );
  }, [activeMenuDraft, event]);

  function handleCancelMenuChanges() {
    if (!event || isSavingMenu) return;
    setDraftMenu(null);
    setMenuSaveError(null);
    setToastMessage('Alterações do cardápio descartadas.');
  }

  async function handleSaveMenuChanges() {
    if (!event || isSavingMenu || !hasMenuChanges) return;
    setIsSavingMenu(true);
    setMenuSaveError(null);
    try {
      const updated = {
        ...event,
        contractSnapshot: {
          ...event.contractSnapshot,
          selections: draftSelections,
          removedDishIds: draftRemovedDishIds,
        },
      };
      await updateEvent(
        updated,
        true,
        'Cardápio do evento atualizado com regeneração automática das fichas.'
      );
      setDraftMenu(null);
      setFeedback('Cardápio atualizado e todas as 7 fichas do evento foram sincronizadas!');
      setToastMessage('Cardápio salvo e fichas atualizadas com sucesso!');
    } catch (err) {
      setMenuSaveError(
        err instanceof Error ? err.message : 'Erro ao salvar as alterações do cardápio.'
      );
    } finally {
      setIsSavingMenu(false);
    }
  }

  const availableOtherPackages = useMemo(
    () => db.packages.filter((p) => p.id !== event?.contractPackageId),
    [db.packages, event?.contractPackageId]
  );

  const targetPkg = useMemo(
    () => availableOtherPackages.find((p) => p.id === selectedTargetPkgId) ?? null,
    [availableOtherPackages, selectedTargetPkgId]
  );

  const packageSwitchPreview = useMemo(() => {
    if (!event || !targetPkg) {
      return {
        keptSelections: [] as EventMenuSelectionItem[],
        includedAsFixedCount: 0,
        droppedSelections: [] as EventMenuSelectionItem[],
      };
    }

    const keptSelections: EventMenuSelectionItem[] = [];
    const droppedSelections: EventMenuSelectionItem[] = [];
    let includedAsFixedCount = 0;
    const categoryCounts = new Map<string, number>();

    for (const sel of event.contractSnapshot.selections) {
      const targetRule = targetPkg.categoryRules.find(
        (r) => r.courseCategory === sel.courseCategory
      );
      if (!targetRule) {
        droppedSelections.push(sel);
        continue;
      }

      if (sel.isExtraItem || sel.isCrossPackageSwap) {
        keptSelections.push(sel);
        continue;
      }

      if ((targetRule.fixedDishIds ?? []).includes(sel.selectedDishId)) {
        includedAsFixedCount += 1;
        continue;
      }

      const currentCount = categoryCounts.get(sel.courseCategory) ?? 0;
      if (
        targetRule.allowedDishIds.includes(sel.selectedDishId) &&
        currentCount < targetRule.selectionLimit
      ) {
        categoryCounts.set(sel.courseCategory, currentCount + 1);
        keptSelections.push(sel);
      } else {
        droppedSelections.push(sel);
      }
    }

    return { keptSelections, includedAsFixedCount, droppedSelections };
  }, [event, targetPkg]);

  function openPackageModal() {
    setPackageChangeError(null);
    setSelectedTargetPkgId(availableOtherPackages[0]?.id ?? '');
    setPackageModalOpen(true);
  }

  async function handleConfirmPackageChange() {
    if (!event || !targetPkg || isChangingPackage) return;
    setIsChangingPackage(true);
    setPackageChangeError(null);
    try {
      const nowIso = new Date().toISOString();
      const nextSnapshot = createContractSnapshotFromPackage(
        targetPkg,
        packageSwitchPreview.keptSelections,
        [],
        nowIso
      );
      const auditMsg = `Pacote contratado alterado de ${event.contractSnapshot.packageName} para ${targetPkg.name} (${packageSwitchPreview.keptSelections.length} seleções compatíveis mantidas).`;
      await updateEvent(
        {
          ...event,
          contractPackageId: targetPkg.id,
          contractSnapshot: nextSnapshot,
        },
        true,
        auditMsg,
        true
      );
      setPackageModalOpen(false);
      setFeedback(
        `Pacote alterado para ${targetPkg.name} e todas as 7 fichas operacionais foram sincronizadas!`
      );
      setToastMessage(`Pacote alterado para ${targetPkg.name} com sucesso!`);
    } catch (err) {
      setPackageChangeError(
        err instanceof Error ? err.message : 'Não foi possível trocar o pacote contratado.'
      );
    } finally {
      setIsChangingPackage(false);
    }
  }

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  if (!event) {
    return (
      <Card className="p-8 text-center space-y-4">
        <h1 id="main-heading" tabIndex={-1} className="text-xl font-bold text-slate-950">
          Evento não encontrado
        </h1>
        <p className="text-sm text-slate-600">
          O evento pode ter sido removido ou pertence a outro backup.
        </p>
        <Link href="/eventos">
          <Button>Voltar para Eventos</Button>
        </Link>
      </Card>
    );
  }

  const totalGuests = getEventTotalGuests(event);
  const progress = getEventOperationalProgress(event);
  const swaps = event.contractSnapshot.selections.filter((s) => s.isCrossPackageSwap);

  const profileName =
    db.settings.publicProfiles.find((p) => p.id === event.variables.publicProfileId)?.name ??
    event.variables.publicProfileId;
  const climateName =
    db.settings.climates.find((c) => c.id === event.variables.climateId)?.name ??
    event.variables.climateId;
  const periodName =
    db.settings.periods.find((p) => p.id === event.variables.periodId)?.name ??
    event.variables.periodId;

  const handleSaveVariablesForm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSavingVariables) return;
    setIsSavingVariables(true);
    setSaveError(null);

    try {
      const fd = new FormData(e.currentTarget);
      const updated = {
        ...event,
        name: String(fd.get('name') ?? event.name),
        clientName: String(fd.get('clientName') ?? event.clientName),
        clientPhone: String(fd.get('clientPhone') ?? event.clientPhone),
        eventTypeId: String(fd.get('eventTypeId') ?? event.eventTypeId),
        date: String(fd.get('date') ?? event.date),
        startTime: String(fd.get('startTime') ?? event.startTime),
        endTime: String(fd.get('endTime') ?? '').trim() || undefined,
        venueName: String(fd.get('venueName') ?? event.venueName),
        venueAddress: String(fd.get('venueAddress') ?? event.venueAddress),
        adultsCount: Number(fd.get('adultsCount') ?? event.adultsCount),
        childrenCount: Number(fd.get('childrenCount') ?? event.childrenCount),
        specialGuestsCount: Number(fd.get('specialGuestsCount') ?? event.specialGuestsCount),
        staffGuestsCount: Number(fd.get('staffGuestsCount') ?? event.staffGuestsCount),
        status: String(fd.get('status') ?? event.status) as EventStatus,
        notes: String(fd.get('notes') ?? ''),
        variables: {
          ...event.variables,
          publicProfileId: String(fd.get('publicProfileId') ?? event.variables.publicProfileId),
          climateId: String(fd.get('climateId') ?? event.variables.climateId),
          periodId: String(fd.get('periodId') ?? event.variables.periodId),
          customSafetyMarginPercent: Number(
            fd.get('customSafetyMarginPercent') ?? event.variables.customSafetyMarginPercent ?? 0
          ),
        },
      };

      await updateEvent(
        updated,
        true,
        'Dados gerais e variáveis do evento atualizados (fichas sincronizadas).'
      );
      const msg = 'Alterações salvas e fichas sincronizadas!';
      setFeedback(msg);
      setToastMessage(msg);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar alterações do evento.');
    } finally {
      setIsSavingVariables(false);
    }
  };

  const handleDelete = async () => {
    await deleteEvent(event.id);
    router.push('/eventos');
  };

  const sheetShortcuts = [
    {
      href: `/producao?evento=${event.id}`,
      label: '5.1 Ficha de Produção',
      count: `${event.operationalSheets.production.length} preparações`,
      icon: ChefHat,
    },
    {
      href: `/carnes?evento=${event.id}`,
      label: '5.2 Ficha de Carnes',
      count: `${event.operationalSheets.meats.length} cortes`,
      icon: Flame,
    },
    {
      href: `/insumos?evento=${event.id}`,
      label: '5.3 / 5.4 Secos, Câmara Fria e Strapasson',
      count: `${event.operationalSheets.dryGoods.length + event.operationalSheets.coldChamber.length + event.operationalSheets.hortifruti.length} itens`,
      icon: Package,
    },
    {
      href: `/loucas?evento=${event.id}`,
      label: '5.5 Louças e Utensílios',
      count: `${event.operationalSheets.tableware.length} itens`,
      icon: Utensils,
    },
    {
      href: `/montagem?evento=${event.id}`,
      label: '5.6 Montagem de Garçons',
      count: `${event.operationalSheets.waiterSetup.drinksServed.filter((d) => d.included).length} bebidas ativas`,
      icon: Users,
    },
    {
      href: `/conferencia-final?evento=${event.id}`,
      label: '5.7 Conferência Final',
      count: `${event.operationalSheets.finalConference.breakages.length} categorias`,
      icon: ClipboardCheck,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/eventos"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para Eventos
        </Link>

        <div className="flex flex-wrap gap-2">
          <Link href={`/consolidado?data=${event.date}`}>
            <Button variant="outline" size="sm">
              <Layers className="h-4 w-4" aria-hidden="true" />
              Consolidado de {formatDatePtBr(event.date)}
            </Button>
          </Link>
          <Button variant="danger" size="sm" onClick={handleDelete}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Excluir evento
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Cabeçalho único do evento */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold text-slate-950">
                {event.name}
              </h1>
              <EventStatusBadge status={event.status} />
              <Badge tone="neutral">{event.contractSnapshot.packageName}</Badge>
              {swaps.length > 0 && (
                <Badge tone="amber">{swaps.length} troca(s) entre pacotes</Badge>
              )}
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Calendar className="h-4 w-4 text-amber-600" aria-hidden="true" />
                {formatDatePtBr(event.date)} às {event.startTime}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                {totalGuests} convidados ({event.adultsCount} ad / {event.childrenCount} cr /{' '}
                {event.specialGuestsCount} esp)
              </span>
              <span>Local: {event.venueName}</span>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Badge tone="sky">Público: {profileName}</Badge>
              <Badge tone="amber">Clima: {climateName}</Badge>
              <Badge tone="neutral">Período: {periodName}</Badge>
              {event.variables.customSafetyMarginPercent !== undefined && (
                <Badge tone="neutral">
                  Margem ref.: {event.variables.customSafetyMarginPercent}%
                </Badge>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 min-w-52">
            <p className="text-xs font-semibold text-slate-600">Progresso operacional</p>
            <p className="mt-0.5 text-xl font-bold text-slate-950">{progress.percentage}%</p>
            <p className="text-xs text-amber-800 font-medium">
              {progress.pendingQuantitiesCount} itens pendentes de cálculo
            </p>
          </div>
        </div>

        {/* Navegação em abas do evento */}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4" role="tablist">
          {(
            [
              { id: 'resumo', label: 'Fichas Geradas (7)' },
              { id: 'cardapio', label: 'Personalizar Cardápio & Trocas' },
              { id: 'variaveis', label: 'Editar Dados & Variáveis' },
              { id: 'historico', label: `Histórico (${event.auditLog.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-10 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </Card>

      {/* ABA 1 — FICHAS OPERACIONAIS GERADAS */}
      {activeTab === 'resumo' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sheetShortcuts.map((sheet) => {
            const Icon = sheet.icon;
            return (
              <Link key={sheet.href} href={sheet.href}>
                <Card className="h-full p-5 hover:border-amber-400 transition-colors flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge tone="amber">Pendente de cálculo</Badge>
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-950">{sheet.label}</h2>
                    <p className="mt-1 text-xs text-slate-600">{sheet.count}</p>
                  </div>
                  <span className="text-xs font-semibold text-amber-700">
                    Abrir ficha completa →
                  </span>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {/* ABA 2 — PERSONALIZAR CARDÁPIO & TROCAS ENTRE PACOTES */}
      {activeTab === 'cardapio' && (
        <div className="space-y-4">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
              <UtensilsCrossed className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Pacote contratado: {event.contractSnapshot.packageName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="sky">
                {draftSelections.length} pratos selecionados
              </Badge>
              {hasMenuChanges && (
                <Badge tone="amber">Alterações não salvas</Badge>
              )}
              {canEditEvents && availableOtherPackages.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSavingMenu}
                  onClick={openPackageModal}
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  Trocar pacote
                </Button>
              )}
            </div>
          </Card>

          <EventMenuCustomizer
            contractPackageId={event.contractPackageId}
            categoryRules={event.contractSnapshot.categoryRules}
            selections={draftSelections}
            removedDishIds={draftRemovedDishIds}
            showSyncHint={false}
            onChange={(nextSelections, nextRemoved) => {
              setDraftMenu({
                baseKey: eventMenuBaseKey,
                selections: nextSelections,
                removedDishIds: nextRemoved,
              });
              setMenuSaveError(null);
            }}
          />

          <Card className="p-4 sm:p-5 space-y-3 border-slate-200 bg-white">
            {menuSaveError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {menuSaveError}
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-600">
                {hasMenuChanges
                  ? 'Você possui alterações pendentes. Clique em Salvar para gravar no banco e atualizar as 7 fichas operacionais.'
                  : 'Todas as escolhas do cardápio estão salvas e sincronizadas com as 7 fichas.'}
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!hasMenuChanges || isSavingMenu}
                  onClick={handleCancelMenuChanges}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={!hasMenuChanges || isSavingMenu}
                  onClick={handleSaveMenuChanges}
                >
                  {isSavingMenu ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Salvando cardápio...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Salvar alterações do cardápio
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ABA 3 — EDITAR DADOS E VARIÁVEIS */}
      {activeTab === 'variaveis' && (
        <Card className="p-5 sm:p-6">
          <form onSubmit={handleSaveVariablesForm} className="space-y-5">
            <h2 className="text-lg font-bold text-slate-950">
              Editar informações e variáveis do evento
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FieldGroup label="Nome do evento" htmlFor="edit-name" required>
                <input
                  id="edit-name"
                  name="name"
                  type="text"
                  required
                  defaultValue={event.name}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Status" htmlFor="edit-status">
                <select
                  id="edit-status"
                  name="status"
                  defaultValue={event.status}
                  className={fieldInputClass}
                >
                  <option value="rascunho">Rascunho</option>
                  <option value="confirmado">Confirmado</option>
                  <option value="em_preparacao">Em preparação</option>
                  <option value="finalizado">Finalizado</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </FieldGroup>

              <FieldGroup label="Data" htmlFor="edit-date" required>
                <input
                  id="edit-date"
                  name="date"
                  type="date"
                  required
                  defaultValue={event.date}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <div className="grid grid-cols-2 gap-3">
                <FieldGroup label="Horário convite" htmlFor="edit-time" required>
                  <input
                    id="edit-time"
                    name="startTime"
                    type="time"
                    required
                    defaultValue={event.startTime}
                    className={fieldInputClass}
                  />
                </FieldGroup>
                <FieldGroup label="Encerramento" htmlFor="edit-end-time">
                  <input
                    id="edit-end-time"
                    name="endTime"
                    type="time"
                    defaultValue={event.endTime ?? ''}
                    className={fieldInputClass}
                  />
                </FieldGroup>
              </div>

              <FieldGroup label="Cliente" htmlFor="edit-client-name" required>
                <input
                  id="edit-client-name"
                  name="clientName"
                  type="text"
                  required
                  defaultValue={event.clientName}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Telefone" htmlFor="edit-client-phone" required>
                <input
                  id="edit-client-phone"
                  name="clientPhone"
                  type="tel"
                  required
                  defaultValue={event.clientPhone}
                  className={fieldInputClass}
                />
              </FieldGroup>

              <FieldGroup label="Local" htmlFor="edit-venue" required>
                <input
                  id="edit-venue"
                  name="venueName"
                  type="text"
                  required
                  defaultValue={event.venueName}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Tipo de evento" htmlFor="edit-event-type">
                <select
                  id="edit-event-type"
                  name="eventTypeId"
                  defaultValue={event.eventTypeId}
                  className={fieldInputClass}
                >
                  {db.settings.eventTypes.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.name}
                    </option>
                  ))}
                </select>
              </FieldGroup>
              <div className="sm:col-span-2">
                <FieldGroup label="Endereço" htmlFor="edit-addr">
                  <input
                    id="edit-addr"
                    name="venueAddress"
                    type="text"
                    defaultValue={event.venueAddress}
                    className={fieldInputClass}
                  />
                </FieldGroup>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <FieldGroup label="Adultos" htmlFor="edit-adults">
                <input
                  id="edit-adults"
                  name="adultsCount"
                  type="number"
                  min={1}
                  defaultValue={event.adultsCount}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Crianças" htmlFor="edit-children">
                <input
                  id="edit-children"
                  name="childrenCount"
                  type="number"
                  min={0}
                  defaultValue={event.childrenCount}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Especiais" htmlFor="edit-special">
                <input
                  id="edit-special"
                  name="specialGuestsCount"
                  type="number"
                  min={0}
                  defaultValue={event.specialGuestsCount}
                  className={fieldInputClass}
                />
              </FieldGroup>
              <FieldGroup label="Staff externo" htmlFor="edit-staff">
                <input
                  id="edit-staff"
                  name="staffGuestsCount"
                  type="number"
                  min={0}
                  defaultValue={event.staffGuestsCount}
                  className={fieldInputClass}
                />
              </FieldGroup>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <FieldGroup label="Perfil do público" htmlFor="edit-profile">
                <select
                  id="edit-profile"
                  name="publicProfileId"
                  defaultValue={event.variables.publicProfileId}
                  className={fieldInputClass}
                >
                  {db.settings.publicProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FieldGroup>
              <FieldGroup label="Clima" htmlFor="edit-climate">
                <select
                  id="edit-climate"
                  name="climateId"
                  defaultValue={event.variables.climateId}
                  className={fieldInputClass}
                >
                  {db.settings.climates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </FieldGroup>
              <FieldGroup label="Período" htmlFor="edit-period">
                <select
                  id="edit-period"
                  name="periodId"
                  defaultValue={event.variables.periodId}
                  className={fieldInputClass}
                >
                  {db.settings.periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FieldGroup>
              <FieldGroup label="Margem ref. (%)" htmlFor="edit-margin">
                <input
                  id="edit-margin"
                  name="customSafetyMarginPercent"
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={event.variables.customSafetyMarginPercent ?? 10}
                  className={fieldInputClass}
                />
              </FieldGroup>
            </div>

            <FieldGroup label="Observações" htmlFor="edit-notes">
              <textarea
                id="edit-notes"
                name="notes"
                rows={3}
                defaultValue={event.notes ?? ''}
                className={fieldInputClass}
              />
            </FieldGroup>

            {saveError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                {saveError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3">
              {toastMessage && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {toastMessage}
                </span>
              )}
              <Button type="submit" size="lg" disabled={isSavingVariables}>
                {isSavingVariables ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                {isSavingVariables ? 'Salvando alterações...' : 'Salvar alterações'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <NativeDialog
        open={packageModalOpen}
        onClose={() => {
          if (!isChangingPackage) setPackageModalOpen(false);
        }}
        titleId="trocar-pacote-titulo"
        title="Trocar pacote contratado do evento"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
            Pacote atual:{' '}
            <strong className="text-slate-900">{event.contractSnapshot.packageName}</strong>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              Selecione o novo pacote para este evento:
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {availableOtherPackages.map((pkg) => {
                const isSelected = pkg.id === selectedTargetPkgId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    disabled={isChangingPackage}
                    onClick={() => {
                      setSelectedTargetPkgId(pkg.id);
                      setPackageChangeError(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-200'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{pkg.name}</span>
                      <Badge tone={isSelected ? 'amber' : 'neutral'}>
                        {pkg.categoryRules.length} categorias
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {targetPkg && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-slate-700 space-y-1.5">
              <p className="font-semibold text-slate-900">
                Prévia da migração para {targetPkg.name}:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong>{packageSwitchPreview.keptSelections.length}</strong>{' '}
                  {packageSwitchPreview.keptSelections.length === 1
                    ? 'seleção compatível será mantida'
                    : 'seleções compatíveis serão mantidas'}
                  .
                </li>
                {packageSwitchPreview.includedAsFixedCount > 0 && (
                  <li>
                    <strong>{packageSwitchPreview.includedAsFixedCount}</strong>{' '}
                    {packageSwitchPreview.includedAsFixedCount === 1
                      ? 'item já vem incluso fixo no novo pacote'
                      : 'itens já vêm inclusos fixos no novo pacote'}
                    .
                  </li>
                )}
                {packageSwitchPreview.droppedSelections.length > 0 && (
                  <li className="text-amber-800">
                    <strong>{packageSwitchPreview.droppedSelections.length}</strong>{' '}
                    {packageSwitchPreview.droppedSelections.length === 1
                      ? 'prato não faz parte do novo pacote ou excede o limite e será removido da seleção'
                      : 'pratos não fazem parte do novo pacote ou excedem o limite e serão removidos da seleção'}
                    .
                  </li>
                )}
                <li>
                  As <strong>7 fichas operacionais</strong> serão atualizadas automaticamente após a
                  troca.
                </li>
              </ul>
            </div>
          )}

          {packageChangeError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {packageChangeError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="secondary"
              disabled={isChangingPackage}
              onClick={() => setPackageModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!targetPkg || isChangingPackage}
              onClick={handleConfirmPackageChange}
            >
              {isChangingPackage ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Trocando pacote...
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  Confirmar troca de pacote
                </>
              )}
            </Button>
          </div>
        </div>
      </NativeDialog>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-950 px-4 py-3 text-sm font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Fechar aviso"
            className="rounded-lg p-1 text-emerald-200 hover:bg-emerald-900 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ABA 4 — HISTÓRICO */}
      {activeTab === 'historico' && (
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-950 inline-flex items-center gap-2">
            <History className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Histórico de alterações do evento
          </h2>
          <ul className="divide-y divide-slate-100">
            {[...event.auditLog].reverse().map((entry) => (
              <li key={entry.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{entry.summary}</span>
                  <span className="text-xs font-mono text-slate-500">
                    {new Date(entry.timestamp).toLocaleString('pt-BR')}
                  </span>
                </div>
                {entry.details && <p className="text-xs text-slate-600 mt-0.5">{entry.details}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default function EventDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando evento...</div>}>
      <EventDetailContent />
    </Suspense>
  );
}
