'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EventPickerBar, useSelectedEvent } from '@/components/EventPickerBar';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { PrintSheetHeader } from '@/components/PrintSheetHeader';
import { SheetSaveBar } from '@/components/SheetSaveBar';
import {
  Badge,
  Card,
  PendingQuantityBadge,
  fieldInputClass,
} from '@/components/ui/primitives';
import type {
  ColdChamberChecklistItem,
  DryChecklistItem,
  HortifrutiChecklistItem,
} from '@/types';

type InsumosTab = 'seco' | 'camara_fria' | 'strapasson';
type ItemScopeFilter = 'todos' | 'cardapio' | 'pendentes_separacao';

function InsumosContent() {
  const { db, updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();
  const [tab, setTab] = useState<InsumosTab>('seco');
  const [scope, setScope] = useState<ItemScopeFilter>('todos');
  const [search, setSearch] = useState('');
  const [draftState, setDraftState] = useState<{
    baseKey: string;
    dryGoods: DryChecklistItem[];
    coldChamber: ColdChamberChecklistItem[];
    hortifruti: HortifrutiChecklistItem[];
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

  const dryGoodsItems = useMemo(
    () => activeDraft?.dryGoods ?? event?.operationalSheets.dryGoods ?? [],
    [activeDraft, event?.operationalSheets]
  );
  const coldChamberItems = useMemo(
    () => activeDraft?.coldChamber ?? event?.operationalSheets.coldChamber ?? [],
    [activeDraft, event?.operationalSheets]
  );
  const hortifrutiItems = useMemo(
    () => activeDraft?.hortifruti ?? event?.operationalSheets.hortifruti ?? [],
    [activeDraft, event?.operationalSheets]
  );

  const hasChanges = useMemo(() => {
    if (!event || !activeDraft) return false;
    return (
      JSON.stringify(activeDraft.dryGoods) !== JSON.stringify(event.operationalSheets.dryGoods) ||
      JSON.stringify(activeDraft.coldChamber) !==
        JSON.stringify(event.operationalSheets.coldChamber) ||
      JSON.stringify(activeDraft.hortifruti) !== JSON.stringify(event.operationalSheets.hortifruti)
    );
  }, [activeDraft, event]);

  const productMap = useMemo(
    () => new Map(db.products.map((p) => [p.id, p])),
    [db.products]
  );

  const patchDry = (
    itemId: string,
    patch: Partial<Pick<DryChecklistItem, 'separated' | 'checked' | 'selectedVariant' | 'notes'>>
  ) => {
    if (!event) return;
    setDraftState({
      baseKey: sheetBaseKey,
      dryGoods: dryGoodsItems.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
      coldChamber: coldChamberItems,
      hortifruti: hortifrutiItems,
    });
    setSaveError(null);
  };

  const patchCold = (
    itemId: string,
    patch: Partial<Pick<ColdChamberChecklistItem, 'separated' | 'checked' | 'selectedVariant' | 'notes'>>
  ) => {
    if (!event) return;
    setDraftState({
      baseKey: sheetBaseKey,
      dryGoods: dryGoodsItems,
      coldChamber: coldChamberItems.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
      hortifruti: hortifrutiItems,
    });
    setSaveError(null);
  };

  const patchHorti = (
    itemId: string,
    patch: Partial<Pick<HortifrutiChecklistItem, 'separated' | 'checked' | 'notes'>>
  ) => {
    if (!event) return;
    setDraftState({
      baseKey: sheetBaseKey,
      dryGoods: dryGoodsItems,
      coldChamber: coldChamberItems,
      hortifruti: hortifrutiItems.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
    });
    setSaveError(null);
  };

  const handleSaveInsumos = async () => {
    if (!event || isSaving || !hasChanges) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await updateEvent(
        {
          ...event,
          operationalSheets: {
            ...event.operationalSheets,
            dryGoods: dryGoodsItems,
            coldChamber: coldChamberItems,
            hortifruti: hortifrutiItems,
          },
        },
        false,
        'Checklists de Insumos e Hortifrúti atualizados.'
      );
      setDraftState(null);
      setToastMessage('Checklists de Insumos salvos no servidor com sucesso!');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar checklists de insumos.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelInsumos = () => {
    if (isSaving) return;
    setDraftState(null);
    setSaveError(null);
    setToastMessage('Alterações pendentes descartadas.');
  };

  const sections = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    const filterFn = <T extends { name: string; sourceDishIds: string[]; separated: boolean; notes?: string }>(
      arr: T[]
    ) =>
      arr.filter((item) => {
        if (scope === 'cardapio' && item.sourceDishIds.length === 0) return false;
        if (scope === 'pendentes_separacao' && item.separated) return false;
        if (q && !`${item.name} ${item.notes ?? ''}`.toLowerCase().includes(q)) return false;
        return true;
      });

    if (tab === 'seco') {
      return [
        {
          key: 'insumos_secos',
          title: 'Check List Insumos Secos',
          items: filterFn(
            dryGoodsItems.filter((i) => i.section === 'insumos_secos')
          ),
        },
        {
          key: 'acessorios',
          title: 'Check List Acessórios',
          items: filterFn(
            dryGoodsItems.filter((i) => i.section === 'acessorios')
          ),
        },
        {
          key: 'esporadicos',
          title: 'Esporádicos',
          items: filterFn(
            dryGoodsItems.filter((i) => i.section === 'esporadicos')
          ),
        },
      ].filter((s) => s.items.length > 0);
    }

    if (tab === 'camara_fria') {
      return [
        {
          key: 'insumos_umidos',
          title: 'Check List Insumos Úmidos (Câmara Fria)',
          items: filterFn(
            coldChamberItems.filter((i) => i.section === 'insumos_umidos')
          ),
        },
        {
          key: 'bebidas',
          title: 'Bebidas (Câmara Fria)',
          items: filterFn(
            coldChamberItems.filter((i) => i.section === 'bebidas')
          ),
        },
        {
          key: 'gelo',
          title: 'Gelo',
          items: filterFn(
            coldChamberItems.filter((i) => i.section === 'gelo')
          ),
        },
      ].filter((s) => s.items.length > 0);
    }

    return [
      {
        key: 'strapasson',
        title: 'Ficha Strapasson — Saladas & Hortifrúti',
        items: filterFn(hortifrutiItems),
      },
    ].filter((s) => s.items.length > 0);
  }, [event, dryGoodsItems, coldChamberItems, hortifrutiItems, tab, scope, search]);

  const tabTitle =
    tab === 'seco'
      ? 'Check List Saída da Cozinha — Seco & Acessórios'
      : tab === 'camara_fria'
        ? 'Check List Saída da Cozinha — Câmara Fria'
        : 'Ficha Strapasson — Hortifrúti & Saladas';

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print">
        <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
          5.3 / 5.4 Checklists de Insumos e Hortifrúti
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Saída da Cozinha Seco &amp; Acessórios, Câmara Fria e Ficha Strapasson com variações
          originais preservadas.
        </p>
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      {event && (
        <PrintSheetHeader
          sheetTitle={tabTitle}
          sheetCategory={tab === 'seco' ? 'Secos / Acessórios' : tab === 'camara_fria' ? 'Câmara Fria' : 'Hortifrúti'}
          event={event}
        />
      )}

      {/* Abas & Filtros */}
      <div className="no-print space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'seco'}
            onClick={() => setTab('seco')}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              tab === 'seco' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            5.3 Secos &amp; Acessórios ({dryGoodsItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'camara_fria'}
            onClick={() => setTab('camara_fria')}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              tab === 'camara_fria'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            5.4 Câmara Fria ({coldChamberItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'strapasson'}
            onClick={() => setTab('strapasson')}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              tab === 'strapasson'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Strapasson Hortifrúti ({hortifrutiItems.length})
          </button>
        </div>

        <Card className="p-4">
          <search className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ins-search" className="block text-xs font-semibold text-slate-700 mb-1">
                Buscar produto
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="ins-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar por nome ou observação..."
                  className={`${fieldInputClass} pl-9`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="ins-scope" className="block text-xs font-semibold text-slate-700 mb-1">
                Exibição
              </label>
              <select
                id="ins-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as ItemScopeFilter)}
                className={fieldInputClass}
              >
                <option value="todos">Todos os itens da ficha</option>
                <option value="cardapio">Somente vinculados ao cardápio</option>
                <option value="pendentes_separacao">Ainda não separados</option>
              </select>
            </div>
          </search>
        </Card>
      </div>

      {sections.map((section) => (
        <Card key={section.key} className="overflow-hidden print-avoid-break">
          <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
              {section.title}
            </h2>
            <span className="text-xs font-semibold text-slate-600">
              {section.items.length} itens
            </span>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label={section.title}
            className="w-full max-w-full overflow-x-auto overscroll-x-contain"
          >
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Produto</th>
                  <th scope="col" className="px-3.5 py-2.5">Quantidade</th>
                  <th scope="col" className="px-3.5 py-2.5">Unid.</th>
                  <th scope="col" className="px-3.5 py-2.5 text-center">Separado</th>
                  <th scope="col" className="px-3.5 py-2.5 text-center">Conferido</th>
                  <th scope="col" className="px-3.5 py-2.5">Observações / Opção</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {section.items.map((item) => {
                  const prodDef = productMap.get(item.productId);
                  const variants = prodDef?.variantOptions;
                  const itemSelectedVariant =
                    'selectedVariant' in item
                      ? (item as DryChecklistItem | ColdChamberChecklistItem).selectedVariant
                      : undefined;

                  return (
                    <tr
                      key={item.id}
                      className={
                        item.sourceDishIds.length > 0 ? 'bg-amber-50/40' : 'hover:bg-slate-50'
                      }
                    >
                      <th scope="row" className="px-3.5 py-2 font-semibold text-slate-950 text-left">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{item.name}</span>
                          {item.sourceDishIds.length > 0 && (
                            <Badge tone="amber">Cardápio</Badge>
                          )}
                        </div>
                      </th>
                      <td className="px-3.5 py-2">
                        <PendingQuantityBadge
                          quantity={item.quantity}
                          unitLabel={item.unitLabel}
                        />
                      </td>
                      <td className="px-3.5 py-2 text-xs font-mono text-slate-700">
                        {item.unitLabel}
                      </td>
                      <td className="px-3.5 py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Separado ${item.name}`}
                          checked={item.separated}
                          onChange={() =>
                            tab === 'seco'
                              ? patchDry(item.id, { separated: !item.separated })
                              : tab === 'camara_fria'
                                ? patchCold(item.id, { separated: !item.separated })
                                : patchHorti(item.id, { separated: !item.separated })
                          }
                          className="h-5 w-5 accent-amber-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-3.5 py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Conferido ${item.name}`}
                          checked={item.checked}
                          onChange={() =>
                            tab === 'seco'
                              ? patchDry(item.id, { checked: !item.checked })
                              : tab === 'camara_fria'
                                ? patchCold(item.id, { checked: !item.checked })
                                : patchHorti(item.id, { checked: !item.checked })
                          }
                          className="h-5 w-5 accent-emerald-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-3.5 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {(tab === 'seco' || tab === 'camara_fria') && variants && variants.length > 0 && (
                            <select
                              aria-label={`Opção de ${item.name}`}
                              value={itemSelectedVariant ?? variants[0]}
                              onChange={(e) =>
                                tab === 'seco'
                                  ? patchDry(item.id, { selectedVariant: e.target.value })
                                  : patchCold(item.id, { selectedVariant: e.target.value })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                            >
                              {variants.map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            type="text"
                            aria-label={`Observação de ${item.name}`}
                            value={item.notes ?? ''}
                            onChange={(e) =>
                              tab === 'seco'
                                ? patchDry(item.id, { notes: e.target.value })
                                : tab === 'camara_fria'
                                  ? patchCold(item.id, { notes: e.target.value })
                                  : patchHorti(item.id, { notes: e.target.value })
                            }
                            placeholder="Obs..."
                            className="flex-1 min-w-36 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0 print:px-0"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      {event && (
        <SheetSaveBar
          hasChanges={hasChanges}
          isSaving={isSaving}
          saveError={saveError}
          toastMessage={toastMessage}
          saveLabel="Salvar checklists de insumos"
          onSave={handleSaveInsumos}
          onCancel={handleCancelInsumos}
        />
      )}
    </div>
  );
}

export default function InsumosPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando insumos...</div>}>
      <InsumosContent />
    </Suspense>
  );
}
