'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Lock, Plus, Search, Trash2 } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { Badge, Button, Card, NativeDialog, fieldInputClass } from '@/components/ui/primitives';
import { generateUniqueId } from '@/services/EventService';
import type { Dish, DishCourseCategory, EventMenuSelectionItem, PackageCategoryRule } from '@/types';

export const MENU_DRAFT_SESSION_KEY = 'miseflow:draft-menu:v1';

interface EventMenuCustomizerProps {
  contractPackageId: string;
  categoryRules: PackageCategoryRule[];
  selections: EventMenuSelectionItem[];
  removedDishIds: string[];
  onChange: (nextSelections: EventMenuSelectionItem[], nextRemovedDishIds: string[]) => void;
  /** Quando definido, mostra aviso de que trocas/edições atualizam automaticamente as fichas */
  showSyncHint?: boolean;
}

export function EventMenuCustomizer({
  contractPackageId,
  categoryRules,
  selections,
  removedDishIds,
  onChange,
  showSyncHint = false,
}: EventMenuCustomizerProps) {
  const { db } = useMiseFlow();
  const [swapModal, setSwapModal] = useState<{
    courseCategory: DishCourseCategory;
    originalDish: Dish;
  } | null>(null);
  const [extraModalCategory, setExtraModalCategory] = useState<DishCourseCategory | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [expandedRuleIds, setExpandedRuleIds] = useState<Record<string, boolean>>({});

  const dishMap = useMemo(() => new Map(db.dishes.map((d) => [d.id, d])), [db.dishes]);
  const pkgMap = useMemo(() => new Map(db.packages.map((p) => [p.id, p])), [db.packages]);

  const getEffectiveLimit = (rule: PackageCategoryRule, currentSelectionsCount: number) => {
    const supportsPlusTwo =
      rule.courseCategory === 'entradas_volantes' && rule.selectionLimit === 4;
    const isExpanded = Boolean(expandedRuleIds[rule.id]) || currentSelectionsCount > rule.selectionLimit;
    return supportsPlusTwo && isExpanded ? rule.selectionLimit + 2 : rule.selectionLimit;
  };

  const isOutOfQuotaExtra = (
    sel: EventMenuSelectionItem,
    rule: PackageCategoryRule
  ): boolean => {
    if (sel.notes === 'Item extra adicionado ao cardápio do evento') {
      return true;
    }
    if (
      rule.isOptionalExtra &&
      !rule.isIncluded &&
      rule.allowedDishIds.includes(sel.selectedDishId)
    ) {
      return false;
    }
    return sel.isExtraItem;
  };

  const toggleDishInRule = (rule: PackageCategoryRule, dishId: string) => {
    const existing = selections.find(
      (s) => s.selectedDishId === dishId && s.courseCategory === rule.courseCategory
    );

    if (existing) {
      onChange(
        selections.filter((s) => s.id !== existing.id),
        removedDishIds
      );
      return;
    }

    const regularCount = selections.filter(
      (s) => s.courseCategory === rule.courseCategory && !isOutOfQuotaExtra(s, rule)
    ).length;
    const effectiveLimit = getEffectiveLimit(rule, regularCount);

    // Quando o limite da categoria foi atingido, bloqueia novas seleções regulares
    if (effectiveLimit > 0 && regularCount >= effectiveLimit) {
      return;
    }

    const isExpandedExtraSlot =
      rule.courseCategory === 'entradas_volantes' &&
      rule.selectionLimit === 4 &&
      regularCount >= rule.selectionLimit;

    const newItem: EventMenuSelectionItem = {
      id: generateUniqueId(`sel_${rule.courseCategory}_${dishId}`),
      courseCategory: rule.courseCategory,
      selectedDishId: dishId,
      sourcePackageId: contractPackageId,
      isCrossPackageSwap: false,
      isExtraItem: Boolean(rule.isOptionalExtra && !rule.isIncluded),
      notes: isExpandedExtraSlot ? 'Entrada extra adicional (+2 opções)' : undefined,
    };

    onChange([...selections, newItem], removedDishIds);
  };

  const toggleFixedDish = (dishId: string) => {
    if (removedDishIds.includes(dishId)) {
      onChange(
        selections,
        removedDishIds.filter((id) => id !== dishId)
      );
    } else {
      onChange(selections, [...removedDishIds, dishId]);
    }
  };

  const handleConfirmSwap = (replacementDish: Dish, sourcePkgId: string) => {
    if (!swapModal) return;
    const { courseCategory, originalDish } = swapModal;
    const isCrossPackage = sourcePkgId !== contractPackageId;

    const existingIdx = selections.findIndex(
      (s) => s.selectedDishId === originalDish.id && s.courseCategory === courseCategory
    );

    const updatedItem: EventMenuSelectionItem = {
      id:
        existingIdx >= 0
          ? selections[existingIdx].id
          : generateUniqueId(`sel_${courseCategory}_${replacementDish.id}`),
      courseCategory,
      originalDishId: selections[existingIdx]?.originalDishId ?? originalDish.id,
      selectedDishId: replacementDish.id,
      sourcePackageId: sourcePkgId,
      isCrossPackageSwap: isCrossPackage,
      isExtraItem: existingIdx >= 0 ? selections[existingIdx].isExtraItem : false,
      notes: isCrossPackage
        ? `Troca entre pacotes: ${originalDish.name} → ${replacementDish.name}`
        : undefined,
    };

    const nextSelections =
      existingIdx >= 0
        ? selections.map((s, idx) => (idx === existingIdx ? updatedItem : s))
        : [...selections, updatedItem];

    // Se era item fixo removido/substituído, marca o original como removido
    const isFixed = categoryRules.some((r) => r.fixedDishIds?.includes(originalDish.id));
    const nextRemoved =
      isFixed && !removedDishIds.includes(originalDish.id)
        ? [...removedDishIds, originalDish.id]
        : removedDishIds;

    onChange(nextSelections, nextRemoved);
    setSwapModal(null);
    setModalSearch('');
  };

  const handleAddExtraDish = (dish: Dish, sourcePkgId: string) => {
    if (!extraModalCategory) return;
    const alreadySelected = selections.some(
      (s) => s.selectedDishId === dish.id && s.courseCategory === extraModalCategory
    );
    if (alreadySelected) {
      setExtraModalCategory(null);
      setModalSearch('');
      return;
    }

    const newItem: EventMenuSelectionItem = {
      id: generateUniqueId(`sel_extra_${dish.id}`),
      courseCategory: extraModalCategory,
      selectedDishId: dish.id,
      sourcePackageId: sourcePkgId,
      isCrossPackageSwap: sourcePkgId !== contractPackageId,
      isExtraItem: true,
      notes: 'Item extra adicionado ao cardápio do evento',
    };

    onChange([...selections, newItem], removedDishIds);
    setExtraModalCategory(null);
    setModalSearch('');
  };

  // Descobrir pacote de origem de um prato para exibir na troca entre pacotes
  const findDishSourcePackage = (dishId: string): string => {
    for (const pkg of db.packages) {
      if (
        pkg.categoryRules.some(
          (r) => r.allowedDishIds.includes(dishId) || r.fixedDishIds?.includes(dishId)
        )
      ) {
        return pkg.id;
      }
    }
    return contractPackageId;
  };

  const modalDishes = useMemo(() => {
    const category = swapModal?.courseCategory ?? extraModalCategory;
    if (!category) return [];
    const q = modalSearch.trim().toLowerCase();
    return db.dishes
      .filter((d) => d.active)
      .filter((d) => {
        if (category === 'aves' || category === 'suino' || category === 'aves_ou_suino') {
          return (
            d.courseCategory === 'aves' ||
            d.courseCategory === 'suino' ||
            d.courseCategory === 'aves_ou_suino'
          );
        }
        return d.courseCategory === category;
      })
      .filter((d) => (q ? d.name.toLowerCase().includes(q) : true));
  }, [db.dishes, swapModal, extraModalCategory, modalSearch]);

  return (
    <div className="space-y-4">
      {showSyncHint && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Qualquer seleção, remoção, item extra ou troca entre pacotes atualiza automaticamente as
          fichas operacionais deste evento, preservando o pacote contratado original.
        </div>
      )}

      {categoryRules.map((rule) => {
        const fixedIds = rule.fixedDishIds ?? [];
        const selectableIds = rule.allowedDishIds.filter((id) => !fixedIds.includes(id));
        const activeFixedCount = fixedIds.filter((id) => !removedDishIds.includes(id)).length;
        const categorySelections = selections.filter(
          (s) => s.courseCategory === rule.courseCategory
        );
        const regularSelectedCount = categorySelections.filter(
          (s) => !isOutOfQuotaExtra(s, rule)
        ).length;
        const effectiveLimit = getEffectiveLimit(rule, regularSelectedCount);
        const supportsPlusTwo =
          rule.courseCategory === 'entradas_volantes' && rule.selectionLimit === 4;
        const isPlusTwoActive = supportsPlusTwo && effectiveLimit > rule.selectionLimit;

        const remainingCount =
          effectiveLimit > 0 ? Math.max(0, effectiveLimit - regularSelectedCount) : 0;
        const isLimitReached =
          effectiveLimit > 0 && regularSelectedCount >= effectiveLimit;

        const isOptionalChoice = rule.isOptionalExtra || fixedIds.length > 0;
        const remainingLabel = isOptionalChoice
          ? regularSelectedCount === 0
            ? `Opcional · até ${effectiveLimit} escolha(s)`
            : `Adicional selecionado (${regularSelectedCount}/${effectiveLimit})`
          : remainingCount === 0
            ? `Seleção completa (${regularSelectedCount}/${effectiveLimit})`
            : remainingCount === 1
              ? `Falta 1 opção (${regularSelectedCount}/${effectiveLimit})`
              : `Faltam ${remainingCount} opções (${regularSelectedCount}/${effectiveLimit})`;

        return (
          <Card key={rule.id} className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-950">{rule.label}</h3>
                  {rule.isOptionalExtra && <Badge tone="neutral">Opcional extra</Badge>}
                  {effectiveLimit > 0 && selectableIds.length > 0 && (
                    <Badge
                      tone={
                        isOptionalChoice
                          ? regularSelectedCount > 0
                            ? 'sky'
                            : 'neutral'
                          : isLimitReached
                            ? 'emerald'
                            : 'amber'
                      }
                    >
                      {remainingLabel}
                    </Badge>
                  )}
                  {isPlusTwoActive && (
                    <Badge tone="amber">+2 entradas extras ativas</Badge>
                  )}
                  {fixedIds.length > 0 && (
                    <Badge tone="sky">
                      {activeFixedCount} / {fixedIds.length} itens inclusos
                    </Badge>
                  )}
                </div>
                {(rule.extraCostNote || rule.notes) && (
                  <p className="mt-1 text-xs text-slate-600">
                    {rule.extraCostNote ? (
                      <strong className="text-amber-800">{rule.extraCostNote}</strong>
                    ) : null}
                    {rule.extraCostNote && rule.notes ? ' · ' : ''}
                    {rule.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {supportsPlusTwo && (
                  <Button
                    size="sm"
                    variant={isPlusTwoActive ? 'secondary' : 'outline'}
                    disabled={isPlusTwoActive && regularSelectedCount > rule.selectionLimit}
                    title={
                      isPlusTwoActive && regularSelectedCount > rule.selectionLimit
                        ? 'Desmarque as entradas excedentes para voltar ao limite de 4'
                        : undefined
                    }
                    onClick={() =>
                      setExpandedRuleIds((prev) => ({
                        ...prev,
                        [rule.id]: !isPlusTwoActive,
                      }))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {isPlusTwoActive ? '+2 extras ativos (total 6)' : 'Adicionar +2 entradas extras'}
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setExtraModalCategory(rule.courseCategory);
                    setModalSearch('');
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Extra / Outro pacote
                </Button>
              </div>
            </div>

            {/* Itens fixos inclusos (ex: Mesa de Antepastos, Recepção, Café) */}
            {fixedIds.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {fixedIds.map((dishId) => {
                  const dish = dishMap.get(dishId);
                  if (!dish) return null;
                  const isRemoved = removedDishIds.includes(dishId);
                  return (
                    <div
                      key={dishId}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                        isRemoved
                          ? 'border-slate-200 bg-slate-50 text-slate-400 line-through'
                          : 'border-emerald-200 bg-emerald-50/50 text-slate-900'
                      }`}
                    >
                      <span className="font-medium">{dish.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleFixedDish(dishId)}
                        className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white cursor-pointer"
                      >
                        {isRemoved ? 'Restaurar' : 'Remover'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Itens selecionáveis do pacote */}
            {fixedIds.length < rule.allowedDishIds.length && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {rule.allowedDishIds
                  .filter((id) => !fixedIds.includes(id))
                  .map((dishId) => {
                    const dish = dishMap.get(dishId);
                    if (!dish) return null;
                    const selItem = categorySelections.find((s) => s.selectedDishId === dishId);
                    const isSelected = Boolean(selItem);
                    const isLockedOption = !isSelected && isLimitReached;

                    return (
                      <div
                        key={dishId}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                            : isLockedOption
                              ? 'border-slate-200 bg-slate-100/70 opacity-60'
                              : 'border-slate-200 bg-white hover:border-slate-400'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isLockedOption}
                          aria-pressed={isSelected}
                          onClick={() => toggleDishInRule(rule, dishId)}
                          title={
                            isLockedOption
                              ? `Limite de ${rule.selectionLimit} opções já selecionado`
                              : isSelected
                                ? 'Clique para desmarcar'
                                : 'Clique para selecionar'
                          }
                          className={`flex flex-1 items-center gap-2.5 text-left text-sm min-h-9 ${
                            isLockedOption ? 'cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : isLockedOption
                                  ? 'border-slate-300 bg-slate-200 text-slate-400'
                                  : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : isLockedOption ? (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            ) : null}
                          </span>
                          <span
                            className={`font-medium text-left whitespace-normal ${
                              isSelected
                                ? 'text-emerald-950 font-semibold'
                                : isLockedOption
                                  ? 'text-slate-500'
                                  : 'text-slate-900'
                            }`}
                          >
                            {dish.name}
                          </span>
                        </button>

                        {isSelected && (
                          <button
                            type="button"
                            onClick={() => {
                              setSwapModal({
                                courseCategory: rule.courseCategory,
                                originalDish: dish,
                              });
                              setModalSearch('');
                            }}
                            title="Substituir por item de outro pacote"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                            Trocar
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Itens trocados entre pacotes ou adicionados como extras */}
            {categorySelections.some(
              (s) =>
                s.isCrossPackageSwap ||
                isOutOfQuotaExtra(s, rule) ||
                !rule.allowedDishIds.includes(s.selectedDishId)
            ) && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                  Trocas entre pacotes e itens extras desta categoria
                </p>
                {categorySelections
                  .filter(
                    (s) =>
                      s.isCrossPackageSwap ||
                      isOutOfQuotaExtra(s, rule) ||
                      !rule.allowedDishIds.includes(s.selectedDishId)
                  )
                  .map((sel) => {
                    const selectedDish = dishMap.get(sel.selectedDishId);
                    const originalDish = sel.originalDishId
                      ? dishMap.get(sel.originalDishId)
                      : undefined;
                    const srcPkg = pkgMap.get(sel.sourcePackageId);

                    return (
                      <div
                        key={sel.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-950">
                              {selectedDish?.name ?? sel.selectedDishId}
                            </span>
                            {sel.isCrossPackageSwap && (
                              <Badge tone="amber">
                                Origem: {srcPkg?.name ?? sel.sourcePackageId}
                              </Badge>
                            )}
                            {sel.isExtraItem && <Badge tone="sky">Extra</Badge>}
                          </div>
                          {originalDish && (
                            <p className="text-xs text-slate-600">
                              Substituiu item original: <strong>{originalDish.name}</strong>
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onChange(
                              selections.filter((s) => s.id !== sel.id),
                              removedDishIds
                            )
                          }
                          aria-label={`Remover ${selectedDish?.name ?? 'item'}`}
                          className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remover
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </Card>
        );
      })}

      {/* Modal nativo para Troca entre Pacotes ou Adição Extra */}
      <NativeDialog
        open={Boolean(swapModal || extraModalCategory)}
        onClose={() => {
          setSwapModal(null);
          setExtraModalCategory(null);
          setModalSearch('');
        }}
        titleId="menu-swap-dialog-title"
        title={
          swapModal
            ? `Trocar "${swapModal.originalDish.name}"`
            : 'Adicionar item extra ou de outro pacote'
        }
      >
        <div className="space-y-4">
          {swapModal && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
              O item original será registrado no histórico do evento e o pacote contratado original
              será preservado.
            </div>
          )}

          <div>
            <label htmlFor="modal-dish-search" className="block text-xs font-semibold text-slate-700 mb-1">
              Buscar prato disponível no catálogo (todos os pacotes)
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="modal-dish-search"
                type="search"
                autoFocus
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                  }
                }}
                placeholder="Digite o nome do prato ou molho..."
                className={`${fieldInputClass} pl-9`}
              />
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
            {modalDishes.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">Nenhum prato encontrado nesta categoria.</p>
            ) : (
              modalDishes.map((dish) => {
                const srcPkgId = findDishSourcePackage(dish.id);
                const srcPkg = pkgMap.get(srcPkgId);
                const isOtherPkg = srcPkgId !== contractPackageId;

                return (
                  <div
                    key={dish.id}
                    className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{dish.name}</p>
                      <div className="mt-0.5 flex flex-wrap gap-1.5">
                        <Badge tone={isOtherPkg ? 'amber' : 'neutral'}>
                          {srcPkg?.name ?? 'Catálogo'}
                        </Badge>
                        {dish.requiresFreezer && (
                          <Badge tone="sky">Requer freezer no local</Badge>
                        )}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() =>
                        swapModal
                          ? handleConfirmSwap(dish, srcPkgId)
                          : handleAddExtraDish(dish, srcPkgId)
                      }
                    >
                      Selecionar
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </NativeDialog>
    </div>
  );
}
