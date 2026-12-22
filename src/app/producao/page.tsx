'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import { SheetSaveBar } from '@/components/SheetSaveBar';
import {
  Badge,
  Button,
  Card,
  NativeDialog,
  PendingQuantityBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import { createPendingQuantity } from '@/engine/CalculationEngine';
import { generateUniqueId } from '@/services/EventService';
import type { PreparationCategory, ProductionSheetItem, SheetItemStatus } from '@/types';

const PREP_CATEGORY_ORDER: Array<{ key: PreparationCategory; label: string }> = [
  { key: 'cortes', label: 'Cortes' },
  { key: 'molhos', label: 'Molhos' },
  { key: 'pates', label: 'Patês' },
  { key: 'terrines', label: 'Terrines' },
  { key: 'saladas', label: 'Saladas' },
  { key: 'acompanhamentos', label: 'Acompanhamentos' },
  { key: 'massas', label: 'Massas' },
  { key: 'finger_food', label: 'Finger food' },
  { key: 'antepastos', label: 'Antepastos' },
  { key: 'sobremesas', label: 'Sobremesas' },
  { key: 'outros', label: 'Outros' },
];

function ProductionSheetContent() {
  const { db, updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();

  const [categoryFilter, setCategoryFilter] = useState<PreparationCategory | 'todos'>('todos');
  const [search, setSearch] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [draftState, setDraftState] = useState<{
    baseKey: string;
    production: ProductionSheetItem[];
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const sheetBaseKey = event ? `${event.id}:${event.version ?? 0}:${event.updatedAt}` : '';
  const activeDraft =
    draftState && draftState.baseKey === sheetBaseKey ? draftState : null;

  const productionItems = useMemo(
    () => activeDraft?.production ?? event?.operationalSheets.production ?? [],
    [activeDraft, event?.operationalSheets]
  );

  const hasChanges = useMemo(() => {
    if (!event || !activeDraft) return false;
    return (
      JSON.stringify(activeDraft.production) !==
      JSON.stringify(event.operationalSheets.production)
    );
  }, [activeDraft, event]);

  const updateItem = (
    itemId: string,
    patch: Partial<Pick<ProductionSheetItem, 'status' | 'responsible' | 'notes' | 'contextNote'>>
  ) => {
    if (!event) return;
    const nextProduction = productionItems.map((item) =>
      item.id === itemId ? { ...item, ...patch } : item
    );
    setDraftState({ baseKey: sheetBaseKey, production: nextProduction });
    setSaveError(null);
  };

  const addPreparationToEvent = (prepId: string) => {
    if (!event) return;
    const prep = db.preparations.find((p) => p.id === prepId);
    if (!prep) return;
    const unitLabel =
      db.settings.units.find((u) => u.id === prep.defaultUnitId)?.code ?? prep.defaultUnitId;

    const newItem: ProductionSheetItem = {
      id: generateUniqueId('sheet_prod'),
      preparationId: prep.id,
      name: prep.name,
      category: prep.category,
      contextNote: prep.contextPlaceholder ? `${prep.contextPlaceholder} ` : undefined,
      requiresPanType: prep.requiresPanType,
      sourceDishIds: [],
      quantity: createPendingQuantity(prep.defaultUnitId),
      unitLabel,
      responsible: '',
      status: 'pendente',
      notes: prep.notes,
    };

    setDraftState({
      baseKey: sheetBaseKey,
      production: [...productionItems, newItem],
    });
    setSaveError(null);
    setAddModalOpen(false);
    setCatalogSearch('');
  };

  const handleSaveProduction = async () => {
    if (!event || isSaving || !hasChanges) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await updateEvent(
        {
          ...event,
          operationalSheets: {
            ...event.operationalSheets,
            production: productionItems,
          },
        },
        false,
        'Ficha de Produção Cozinha atualizada.'
      );
      setDraftState(null);
      setToastMessage('Ficha de Produção salva no servidor com sucesso!');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar Ficha de Produção.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelProduction = () => {
    if (isSaving) return;
    setDraftState(null);
    setSaveError(null);
    setToastMessage('Alterações pendentes descartadas.');
  };

  const filteredItems = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    return productionItems.filter((item) => {
      if (categoryFilter !== 'todos' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.contextNote ?? ''} ${item.responsible ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [event, productionItems, categoryFilter, search]);

  const groupedSections = useMemo(() => {
    return PREP_CATEGORY_ORDER.map((cat) => ({
      ...cat,
      items: filteredItems.filter((i) => i.category === cat.key),
    })).filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const summary = useMemo(() => {
    const all = productionItems;
    return {
      total: all.length,
      done: all.filter((i) => i.status === 'concluido').length,
      inProgress: all.filter((i) => i.status === 'em_andamento').length,
    };
  }, [productionItems]);

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
            5.1 Ficha de Produção Cozinha
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Digitalização de LISTAGEM PRODUÇÃO COZINHA.pdf com preenchimento automático pelo
            cardápio do evento.
          </p>
        </div>

        <Button onClick={() => setAddModalOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Adicionar preparação
        </Button>
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      {event && (
        <PrintSheetHeader
          sheetTitle="Listagem de Produção Cozinha"
          sheetCategory={
            categoryFilter === 'todos'
              ? 'Todas as categorias'
              : PREP_CATEGORY_ORDER.find((c) => c.key === categoryFilter)?.label
          }
          event={event}
          extraFields={[
            { label: 'Total de Preparações', value: `${summary.total} itens` },
            { label: 'Concluídos', value: `${summary.done} / ${summary.total}` },
          ]}
        />
      )}

      {/* Filtros e Resumo */}
      <Card className="no-print p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">Total: {summary.total}</Badge>
            <Badge tone="sky">Em andamento: {summary.inProgress}</Badge>
            <Badge tone="emerald">Concluídos: {summary.done}</Badge>
          </div>
        </div>

        <search className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-search" className="block text-xs font-semibold text-slate-700 mb-1">
              Buscar preparação ou vínculo
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="prod-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ex.: Molho sugo, terrine, cebola..."
                className={`${fieldInputClass} pl-9`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-700 mb-1">
              Filtrar categoria
            </label>
            <select
              id="prod-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
              className={fieldInputClass}
            >
              <option value="todos">Todas as categorias</option>
              {PREP_CATEGORY_ORDER.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </search>
      </Card>

      {/* Tabelas agrupadas por categoria */}
      {groupedSections.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Nenhuma preparação encontrada para este filtro.
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedSections.map((group) => (
            <Card key={group.key} className="overflow-hidden print-avoid-break">
              <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                  {group.label}
                </h2>
                <span className="text-xs font-semibold text-slate-600">
                  {group.items.length} item(ns)
                </span>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-label={`Tabela de produção: ${group.label}`}
                className="w-full max-w-full overflow-x-auto overscroll-x-contain"
              >
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5">Preparação</th>
                      <th scope="col" className="px-3.5 py-2.5">Destino / Prato (p/)</th>
                      <th scope="col" className="px-3.5 py-2.5">Qtd. Necessária</th>
                      <th scope="col" className="px-3.5 py-2.5">Unid.</th>
                      <th scope="col" className="px-3.5 py-2.5">Responsável</th>
                      <th scope="col" className="px-3.5 py-2.5">Status</th>
                      <th scope="col" className="px-3.5 py-2.5">Observações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <th scope="row" className="px-3.5 py-2.5 font-semibold text-slate-950 text-left">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{item.name}</span>
                            {item.requiresPanType && (
                              <Badge tone="amber">{item.requiresPanType}</Badge>
                            )}
                          </div>
                        </th>
                        <td className="px-3.5 py-2.5">
                          <input
                            type="text"
                            aria-label={`Destino ou prato de ${item.name}`}
                            value={item.contextNote ?? ''}
                            onChange={(e) => updateItem(item.id, { contextNote: e.target.value })}
                            placeholder="p/ ..."
                            className="w-full min-w-40 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0 print:px-0"
                          />
                        </td>
                        <td className="px-3.5 py-2.5">
                          <PendingQuantityBadge
                            quantity={item.quantity}
                            unitLabel={item.unitLabel}
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-xs font-mono text-slate-700">
                          {item.unitLabel}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <input
                            type="text"
                            aria-label={`Responsável por ${item.name}`}
                            value={item.responsible ?? ''}
                            onChange={(e) => updateItem(item.id, { responsible: e.target.value })}
                            placeholder="Cozinheiro"
                            className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-xs print:border-0 print:px-0"
                          />
                        </td>
                        <td className="px-3.5 py-2.5">
                          <select
                            aria-label={`Status de ${item.name}`}
                            value={item.status}
                            onChange={(e) =>
                              updateItem(item.id, { status: e.target.value as SheetItemStatus })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold print:border-0"
                          >
                            <option value="pendente">Pendente</option>
                            <option value="em_andamento">Em andamento</option>
                            <option value="concluido">Concluído</option>
                          </select>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <input
                            type="text"
                            aria-label={`Observações de ${item.name}`}
                            value={item.notes ?? ''}
                            onChange={(e) => updateItem(item.id, { notes: e.target.value })}
                            placeholder="Obs..."
                            className="w-full min-w-28 rounded-lg border border-slate-300 px-2 py-1 text-xs print:border-0 print:px-0"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal para adicionar preparação da listagem original */}
      {event && (
        <SheetSaveBar
          hasChanges={hasChanges}
          isSaving={isSaving}
          saveError={saveError}
          toastMessage={toastMessage}
          saveLabel="Salvar ficha de produção"
          onSave={handleSaveProduction}
          onCancel={handleCancelProduction}
        />
      )}

      <NativeDialog
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        titleId="add-prep-dialog"
        title="Adicionar preparação da cozinha ao evento"
      >
        <div className="space-y-3">
          <input
            type="search"
            autoFocus
            value={catalogSearch}
            onChange={(e) => setCatalogSearch(e.target.value)}
            placeholder="Buscar entre as 94 preparações da cozinha..."
            aria-label="Buscar preparação no catálogo"
            className={fieldInputClass}
          />
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
            {db.preparations
              .filter((p) => p.active)
              .filter((p) =>
                catalogSearch.trim()
                  ? p.name.toLowerCase().includes(catalogSearch.trim().toLowerCase())
                  : true
              )
              .map((prep) => (
                <div key={prep.id} className="flex items-center justify-between gap-2 p-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{prep.name}</p>
                    <p className="text-xs text-slate-500">
                      {prep.category.replace('_', ' ')}
                      {prep.requiresPanType ? ` · ${prep.requiresPanType}` : ''}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => addPreparationToEvent(prep.id)}>
                    Adicionar
                  </Button>
                </div>
              ))}
          </div>
        </div>
      </NativeDialog>
    </div>
  );
}

export default function ProductionPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando produção...</div>}>
      <ProductionSheetContent />
    </Suspense>
  );
}
