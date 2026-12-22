'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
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
import type { TablewareCategory, TablewareSheetItem } from '@/types';

const CATEGORY_ORDER: Array<{ key: TablewareCategory; label: string }> = [
  { key: 'mesa_posta', label: 'Mesa Posta' },
  { key: 'cafe', label: 'Café' },
  { key: 'doces_bolo', label: 'Doces - Bolo' },
  { key: 'buffet', label: 'Buffet' },
  { key: 'limpeza', label: 'Limpeza' },
  { key: 'material_salao', label: 'Material Salão' },
  { key: 'finger_food', label: 'Finger Food - Antepastos' },
  { key: 'outros', label: 'Demais Itens' },
];

function TablewareContent() {
  const { db, updateEvent } = useMiseFlow();
  const { event, selectedEventId, setSelectedEventId } = useSelectedEvent();
  const [catFilter, setCatFilter] = useState<TablewareCategory | 'todos'>('todos');
  const [draftState, setDraftState] = useState<{
    baseKey: string;
    tableware: TablewareSheetItem[];
    deliveryLabel?: string;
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

  const tablewareItems = useMemo(
    () => activeDraft?.tableware ?? event?.operationalSheets.tableware ?? [],
    [activeDraft, event?.operationalSheets]
  );
  const deliveryLabel =
    activeDraft !== null
      ? activeDraft.deliveryLabel
      : event?.operationalSheets.waiterSetup.deliveryLabel;

  const hasChanges = useMemo(() => {
    if (!event || !activeDraft) return false;
    return (
      JSON.stringify(activeDraft.tableware) !==
        JSON.stringify(event.operationalSheets.tableware) ||
      (activeDraft.deliveryLabel ?? '') !==
        (event.operationalSheets.waiterSetup.deliveryLabel ?? '')
    );
  }, [activeDraft, event]);

  const productMap = useMemo(
    () => new Map(db.products.map((p) => [p.id, p])),
    [db.products]
  );

  const updateRow = (
    itemId: string,
    patch: {
      checked?: boolean;
      quantitySeparated?: number | null;
      selectedVariant?: string;
      notes?: string;
    }
  ) => {
    if (!event) return;
    setDraftState({
      baseKey: sheetBaseKey,
      tableware: tablewareItems.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
      deliveryLabel,
    });
    setSaveError(null);
  };

  const updateDelivery = (val: string) => {
    if (!event) return;
    setDraftState({
      baseKey: sheetBaseKey,
      tableware: tablewareItems,
      deliveryLabel: val,
    });
    setSaveError(null);
  };

  const handleSaveTableware = async () => {
    if (!event || isSaving || !hasChanges) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await updateEvent(
        {
          ...event,
          operationalSheets: {
            ...event.operationalSheets,
            tableware: tablewareItems,
            waiterSetup: {
              ...event.operationalSheets.waiterSetup,
              deliveryLabel,
            },
          },
        },
        false,
        'Ficha de Louças e Utensílios atualizada.'
      );
      setDraftState(null);
      setToastMessage('Ficha de Louças salva no servidor com sucesso!');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar Ficha de Louças.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelTableware = () => {
    if (isSaving) return;
    setDraftState(null);
    setSaveError(null);
    setToastMessage('Alterações pendentes descartadas.');
  };

  const grouped = useMemo(() => {
    if (!event) return [];
    const targetCats =
      catFilter === 'todos'
        ? CATEGORY_ORDER
        : CATEGORY_ORDER.filter((c) => c.key === catFilter);

    return targetCats
      .map((c) => ({
        ...c,
        items: tablewareItems.filter((i) => i.category === c.key),
      }))
      .filter((g) => g.items.length > 0);
  }, [event, tablewareItems, catFilter]);

  return (
    <div className="min-w-0 space-y-5">
      <div className="no-print">
        <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950">
          5.5 Ficha de Louças e Utensílios
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Digitalização de LISTAGEM LOUÇA SEPARAR.pdf com as 8 categorias operacionais, entrega e
          conferência.
        </p>
      </div>

      <EventPickerBar
        selectedEventId={selectedEventId}
        onSelect={setSelectedEventId}
        event={event}
      />

      {event && (
        <>
          <PrintSheetHeader
            sheetTitle="Listagem de Louças e Utensílios a Separar"
            sheetCategory={
              catFilter === 'todos'
                ? 'Todas as 8 categorias'
                : CATEGORY_ORDER.find((c) => c.key === catFilter)?.label
            }
            event={event}
            extraFields={[
              {
                label: 'Entrega',
                value: deliveryLabel ?? 'Conforme horário',
              },
            ]}
          />

          <Card className="no-print p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="louca-entrega" className="block text-xs font-semibold text-slate-700 mb-1">
                Entrega (observação logística)
              </label>
              <input
                id="louca-entrega"
                type="text"
                value={deliveryLabel ?? ''}
                onChange={(e) => updateDelivery(e.target.value)}
                placeholder="Ex.: Sexta-feira 14h / Sábado manhã"
                className={fieldInputClass}
              />
            </div>
            <div>
              <span className="block text-xs font-semibold text-slate-500 mb-1">
                Endereço (do cadastro do evento)
              </span>
              <p className="text-sm font-medium text-slate-800 pt-2">
                {event.venueAddress || event.venueName}
              </p>
            </div>
          </Card>

          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCatFilter('todos')}
              className={`min-h-10 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                catFilter === 'todos' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              Todas ({tablewareItems.length})
            </button>
            {CATEGORY_ORDER.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCatFilter(c.key)}
                className={`min-h-10 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  catFilter === c.key ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {grouped.map((group) => (
              <Card key={group.key} className="overflow-hidden print-avoid-break">
                <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                    {group.label}
                  </h2>
                  <span className="text-xs font-semibold text-slate-600">
                    {group.items.length} itens
                  </span>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label={`Louças e utensílios: ${group.label}`}
                  className="w-full max-w-full overflow-x-auto overscroll-x-contain"
                >
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-700">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5">Item</th>
                        <th scope="col" className="px-3.5 py-2.5">Qtd. Necessária</th>
                        <th scope="col" className="px-3.5 py-2.5">Qtd. Separada</th>
                        <th scope="col" className="px-3.5 py-2.5 text-center">Conferido</th>
                        <th scope="col" className="px-3.5 py-2.5">Observações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.items.map((item) => {
                        const variants = productMap.get(item.productId)?.variantOptions;
                        return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <th scope="row" className="px-3.5 py-2 font-semibold text-slate-950 text-left">
                            <span>{item.name}</span>
                            {item.isStandardItem && (
                              <Badge tone="sky" className="ml-2">
                                padrão
                              </Badge>
                            )}
                          </th>
                          <td className="px-3.5 py-2">
                            <PendingQuantityBadge
                              quantity={item.quantityNeeded}
                              unitLabel={item.unitLabel}
                            />
                          </td>
                          <td className="px-3.5 py-2">
                            <input
                              type="number"
                              min={0}
                              aria-label={`Quantidade separada de ${item.name}`}
                              value={item.quantitySeparated ?? ''}
                              onChange={(e) =>
                                updateRow(item.id, {
                                  quantitySeparated:
                                    e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              placeholder="—"
                              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 text-xs print:border-0"
                            />
                          </td>
                          <td className="px-3.5 py-2 text-center">
                            <input
                              type="checkbox"
                              aria-label={`Conferido ${item.name}`}
                              checked={item.checked}
                              onChange={() => updateRow(item.id, { checked: !item.checked })}
                              className="h-5 w-5 accent-emerald-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-3.5 py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {variants && variants.length > 0 && (
                                <select
                                  aria-label={`Opção de ${item.name}`}
                                  value={item.selectedVariant ?? variants[0]}
                                  onChange={(e) =>
                                    updateRow(item.id, { selectedVariant: e.target.value })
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
                                aria-label={`Observações de ${item.name}`}
                                value={item.notes ?? ''}
                                onChange={(e) => updateRow(item.id, { notes: e.target.value })}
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
          </div>
          <SheetSaveBar
            hasChanges={hasChanges}
            isSaving={isSaving}
            saveError={saveError}
            toastMessage={toastMessage}
            saveLabel="Salvar louças e entrega"
            onSave={handleSaveTableware}
            onCancel={handleCancelTableware}
          />
        </>
      )}
    </div>
  );
}

export default function LoucasPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando louças...</div>}>
      <TablewareContent />
    </Suspense>
  );
}
