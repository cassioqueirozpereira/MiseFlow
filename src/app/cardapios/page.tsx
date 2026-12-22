'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  Copy,
  Edit3,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { MENU_DRAFT_SESSION_KEY } from '@/components/EventMenuCustomizer';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import {
  Badge,
  Button,
  Card,
  FieldGroup,
  NativeDialog,
  fieldInputClass,
} from '@/components/ui/primitives';
import { SEED_PACKAGES } from '@/data/menusSeed';
import { generateUniqueId } from '@/services/EventService';
import type { Dish, DishCourseCategory, EventMenuSelectionItem, MenuPackage, PackageCategoryRule } from '@/types';

const COURSE_CATEGORY_OPTIONS: Array<{ value: DishCourseCategory; label: string }> = [
  { value: 'recepcao', label: 'Recepção' },
  { value: 'entradas_volantes', label: 'Entradas Volantes' },
  { value: 'mesa_antepastos', label: 'Mesa de Antepastos' },
  { value: 'finger_food', label: 'Finger Food' },
  { value: 'saladas', label: 'Saladas' },
  { value: 'bovina', label: 'Bovina' },
  { value: 'aves', label: 'Aves' },
  { value: 'suino', label: 'Suíno' },
  { value: 'aves_ou_suino', label: 'Aves ou Suíno' },
  { value: 'peixe', label: 'Peixe / Frutos do Mar' },
  { value: 'massas', label: 'Massas' },
  { value: 'acompanhamentos', label: 'Acompanhamentos' },
  { value: 'sobremesa', label: 'Sobremesa' },
  { value: 'lanche_madrugada', label: 'Lanche da Madrugada' },
  { value: 'mesa_cafe', label: 'Mesa de Café' },
];

type PackageViewMode = 'selecionar' | 'editar_catalogo';

function matchesRuleCategory(dish: Dish, ruleCategory: DishCourseCategory): boolean {
  if (ruleCategory === 'aves_ou_suino') {
    return (
      dish.courseCategory === 'aves' ||
      dish.courseCategory === 'suino' ||
      dish.courseCategory === 'aves_ou_suino'
    );
  }
  return dish.courseCategory === ruleCategory;
}

function formatRemainingText(selectedCount: number, limit: number): string {
  const remaining = Math.max(0, limit - selectedCount);
  if (remaining === 0) {
    return `Seleção completa (${selectedCount}/${limit})`;
  }
  if (remaining === 1) {
    return `Falta 1 opção (${selectedCount}/${limit})`;
  }
  return `Faltam ${remaining} opções (${selectedCount}/${limit})`;
}

export default function MenusAndPackagesPage() {
  const router = useRouter();
  const { db, upsertPackage, duplicatePackage, upsertDish } = useMiseFlow();
  const [selectedPkgId, setSelectedPkgId] = useState<string>(db.packages[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<PackageViewMode>('selecionar');
  const [dishSearch, setDishSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Seleção interativa de pratos (por pacote e regra), iniciando tudo desmarcado (sem check)
  const [selectedByRule, setSelectedByRule] = useState<Record<string, string[]>>({});
  const [removedFixedIds, setRemovedFixedIds] = useState<string[]>([]);
  const [expandedRuleIds, setExpandedRuleIds] = useState<Record<string, boolean>>({});

  // Modais
  const [editPkgModal, setEditPkgModal] = useState<MenuPackage | null>(null);
  const [newPkgModalOpen, setNewPkgModalOpen] = useState(false);
  const [newDishModalOpen, setNewDishModalOpen] = useState(false);

  const selectedPkg = useMemo(
    () => db.packages.find((p) => p.id === selectedPkgId) ?? db.packages[0],
    [db.packages, selectedPkgId]
  );

  const dishMap = useMemo(() => new Map(db.dishes.map((d) => [d.id, d])), [db.dishes]);

  const handleSelectPackage = (pkgId: string) => {
    setSelectedPkgId(pkgId);
    setSelectedByRule({});
    setRemovedFixedIds([]);
    setExpandedRuleIds({});
  };

  const getEffectiveLimit = (rule: PackageCategoryRule) => {
    const supportsPlusTwo =
      rule.courseCategory === 'entradas_volantes' && rule.selectionLimit === 4;
    return supportsPlusTwo && expandedRuleIds[rule.id]
      ? rule.selectionLimit + 2
      : rule.selectionLimit;
  };

  const toggleDraftSelection = (rule: PackageCategoryRule, dishId: string) => {
    const current = selectedByRule[rule.id] ?? [];
    const exists = current.includes(dishId);
    if (exists) {
      setSelectedByRule((prev) => ({
        ...prev,
        [rule.id]: current.filter((id) => id !== dishId),
      }));
      return;
    }

    const effectiveLimit = getEffectiveLimit(rule);
    if (effectiveLimit > 0 && current.length >= effectiveLimit) {
      return;
    }

    setSelectedByRule((prev) => ({
      ...prev,
      [rule.id]: [...current, dishId],
    }));
  };

  const toggleDraftFixedDish = (dishId: string) => {
    setRemovedFixedIds((prev) =>
      prev.includes(dishId) ? prev.filter((id) => id !== dishId) : [...prev, dishId]
    );
  };

  const totalDraftSelected = useMemo(
    () => Object.values(selectedByRule).reduce((sum, list) => sum + list.length, 0),
    [selectedByRule]
  );

  const handleCreateEventFromSelection = () => {
    if (!selectedPkg || typeof window === 'undefined') return;
    const selections: EventMenuSelectionItem[] = [];
    for (const rule of selectedPkg.categoryRules) {
      const pickedIds = selectedByRule[rule.id] ?? [];
      pickedIds.forEach((dishId, idx) => {
        const isExpandedExtraSlot =
          rule.courseCategory === 'entradas_volantes' &&
          rule.selectionLimit === 4 &&
          idx >= rule.selectionLimit;
        selections.push({
          id: generateUniqueId(`sel_${rule.courseCategory}_${dishId}`),
          courseCategory: rule.courseCategory,
          selectedDishId: dishId,
          sourcePackageId: selectedPkg.id,
          isCrossPackageSwap: false,
          isExtraItem: false,
          notes: isExpandedExtraSlot ? 'Entrada extra adicional (+2 opções)' : undefined,
        });
      });
    }

    window.sessionStorage.setItem(
      MENU_DRAFT_SESSION_KEY,
      JSON.stringify({
        packageId: selectedPkg.id,
        selections,
        removedDishIds: removedFixedIds,
      })
    );
    router.push('/eventos/novo');
  };

  const handleDuplicate = async (pkg: MenuPackage) => {
    const copy = await duplicatePackage(pkg.id, `${pkg.name} (Cópia)`);
    handleSelectPackage(copy.id);
    setFeedback(`Pacote "${copy.name}" duplicado com sucesso!`);
  };

  const handleSaveEditedPackage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editPkgModal) return;
    await upsertPackage({
      ...editPkgModal,
      updatedAt: new Date().toISOString(),
    });
    setEditPkgModal(null);
    setFeedback(
      `Pacote "${editPkgModal.name}" atualizado. Eventos anteriores preservam o contrato original.`
    );
  };

  const handleCreatePackage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const pkgName = String(fd.get('name') ?? '').trim();
    if (!pkgName) return;
    const nowIso = new Date().toISOString();
    const base = selectedPkg ?? db.packages[0];
    const created: MenuPackage = {
      ...structuredClone(base),
      id: generateUniqueId('pkg'),
      slug: pkgName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      name: pkgName,
      year: Number(fd.get('year') ?? 2027),
      subtitle: String(fd.get('subtitle') ?? ''),
      summary: String(fd.get('summary') ?? ''),
      crystalGlassIncluded: fd.get('crystal') === 'on',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertPackage(created);
    handleSelectPackage(created.id);
    setNewPkgModalOpen(false);
    setFeedback(`Novo pacote "${created.name}" criado com sucesso!`);
  };

  const handleCreateDish = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const dishName = String(fd.get('name') ?? '').trim();
    const courseCategory = String(fd.get('courseCategory') ?? 'saladas') as DishCourseCategory;
    if (!dishName) return;

    const dish: Dish = {
      id: generateUniqueId('dish'),
      name: dishName,
      courseCategory,
      preparationIds: [],
      directProductIds: [],
      meatIds: [],
      requiresFreezer: fd.get('requiresFreezer') === 'on',
      active: true,
    };

    await upsertDish(dish);

    // Opcionalmente adicionar ao pacote selecionado na categoria correspondente
    if (selectedPkg && fd.get('addToCurrentPackage') === 'on') {
      const nextRules = selectedPkg.categoryRules.map((rule) =>
        rule.courseCategory === courseCategory
          ? { ...rule, allowedDishIds: [...rule.allowedDishIds, dish.id] }
          : rule
      );
      await upsertPackage({
        ...selectedPkg,
        categoryRules: nextRules,
        updatedAt: new Date().toISOString(),
      });
    }

    setNewDishModalOpen(false);
    setFeedback(`Prato "${dish.name}" cadastrado no catálogo!`);
  };

  const toggleDishInPackageRule = async (ruleId: string, dishId: string) => {
    if (!selectedPkg) return;
    const nextRules = selectedPkg.categoryRules.map((rule) => {
      if (rule.id !== ruleId) return rule;
      const exists = rule.allowedDishIds.includes(dishId);
      return {
        ...rule,
        allowedDishIds: exists
          ? rule.allowedDishIds.filter((id) => id !== dishId)
          : [...rule.allowedDishIds, dishId],
      };
    });
    await upsertPackage({
      ...selectedPkg,
      categoryRules: nextRules,
      updatedAt: new Date().toISOString(),
    });
  };

  const seedMatchForSelectedPkg = useMemo(() => {
    if (!selectedPkg) return undefined;
    return SEED_PACKAGES.find(
      (sp) => sp.id === selectedPkg.id || sp.slug === selectedPkg.slug
    );
  }, [selectedPkg]);

  const handleRestoreOfficialPackageDishes = async () => {
    if (!selectedPkg || !seedMatchForSelectedPkg) return;
    const seedRulesByCategory = new Map(
      seedMatchForSelectedPkg.categoryRules.map((r) => [r.courseCategory, r])
    );
    const nextRules = selectedPkg.categoryRules.map((rule) => {
      const seedRule = seedRulesByCategory.get(rule.courseCategory);
      if (!seedRule) return rule;
      return {
        ...rule,
        allowedDishIds: [...seedRule.allowedDishIds],
        fixedDishIds: seedRule.fixedDishIds ? [...seedRule.fixedDishIds] : undefined,
      };
    });
    await upsertPackage({
      ...selectedPkg,
      categoryRules: nextRules,
      updatedAt: new Date().toISOString(),
    });
    setFeedback(
      `Pratos originais do pacote "${selectedPkg.name}" restaurados com sucesso.`
    );
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Cardápios e Pacotes
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pacotes oficiais Bronze, Prata, Ouro e Diamante importados dos cardápios 2027. Alterar
            um pacote não modifica eventos já contratados.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setNewDishModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo prato
          </Button>
          <Button onClick={() => setNewPkgModalOpen(true)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Novo pacote
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950"
        >
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Seletor dos pacotes */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {db.packages.map((pkg) => {
          const active = pkg.id === selectedPkg?.id;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => handleSelectPackage(pkg.id)}
              className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-amber-600 bg-amber-50/80 ring-1 ring-amber-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-950">{pkg.name}</span>
                <Badge tone={pkg.crystalGlassIncluded ? 'amber' : 'neutral'}>
                  {pkg.year}
                </Badge>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-700">{pkg.buffetDishCountLabel}</p>
              <p className="mt-1 text-xs text-slate-500 line-clamp-2">{pkg.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Detalhes do pacote selecionado */}
      {selectedPkg && (
        <div className="space-y-4">
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <UtensilsCrossed className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  <h2 className="text-xl font-bold text-slate-950">{selectedPkg.name}</h2>
                  {selectedPkg.crystalGlassIncluded && (
                    <Badge tone="amber">Taça de cristal inclusa</Badge>
                  )}
                  <Badge tone="sky">Contrato {selectedPkg.staffRules.contractHours}h</Badge>
                </div>
                <p className="text-sm text-slate-700">{selectedPkg.summary}</p>
                <p className="text-xs text-slate-500">
                  Staff obrigatório: 1 garçom / {selectedPkg.staffRules.waiterPerGuests} pax · 1
                  copeira / {selectedPkg.staffRules.stewardPerGuests} pax
                  {selectedPkg.staffRules.maitrePerGuests
                    ? ` · 1 maître / ${selectedPkg.staffRules.maitrePerGuests} pax`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditPkgModal(structuredClone(selectedPkg))}
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  Editar pacote
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleDuplicate(selectedPkg)}
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Duplicar
                </Button>
              </div>
            </div>

            {/* Alternância entre Seleção de Opções e Edição do Catálogo do Pacote */}
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap sm:inline-flex rounded-xl bg-slate-100 p-1 gap-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'selecionar'}
                  onClick={() => setViewMode('selecionar')}
                  className={`min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'selecionar'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  Selecionar opções do cardápio
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'editar_catalogo'}
                  onClick={() => setViewMode('editar_catalogo')}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'editar_catalogo'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Editar pratos disponíveis no pacote
                </button>
              </div>

              {viewMode === 'selecionar' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {(totalDraftSelected > 0 || removedFixedIds.length > 0) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedByRule({});
                        setRemovedFixedIds([]);
                        setExpandedRuleIds({});
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Limpar seleção
                    </Button>
                  )}
                  <Button size="sm" onClick={handleCreateEventFromSelection}>
                    Criar evento com este cardápio
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                seedMatchForSelectedPkg && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleRestoreOfficialPackageDishes}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Restaurar pratos originais deste pacote
                  </Button>
                )
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
              {viewMode === 'selecionar' ? (
                <span>
                  Todas as opções começam desmarcadas. Clique para selecionar até o limite de cada
                  categoria; ao atingir o limite, novas opções ficam bloqueadas até que você desmarque
                  alguma.
                </span>
              ) : (
                <span>
                  Modo de manutenção do pacote comercial: marque ou desmarque quais pratos do catálogo
                  fazem parte deste pacote. Itens removidos continuam visíveis abaixo como não inclusos
                  para que possam ser restaurados a qualquer momento.
                </span>
              )}
            </div>

            <search className="pt-1">
              <label htmlFor="pkg-dish-search" className="visually-hidden">
                Filtrar pratos do pacote
              </label>
              <div className="relative max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="pkg-dish-search"
                  type="search"
                  value={dishSearch}
                  onChange={(e) => setDishSearch(e.target.value)}
                  placeholder="Filtrar pratos nesta categoria..."
                  className={`${fieldInputClass} pl-9`}
                />
              </div>
            </search>
          </Card>

          <div className="space-y-3">
            {selectedPkg.categoryRules.map((rule) => {
              const q = dishSearch.trim().toLowerCase();
              const fixedIds = rule.fixedDishIds ?? [];
              const selectableIds = rule.allowedDishIds.filter((id) => !fixedIds.includes(id));

              if (viewMode === 'selecionar') {
                const pickedIds = selectedByRule[rule.id] ?? [];
                const effectiveLimit = getEffectiveLimit(rule);
                const supportsPlusTwo =
                  rule.courseCategory === 'entradas_volantes' && rule.selectionLimit === 4;
                const isPlusTwoActive = supportsPlusTwo && Boolean(expandedRuleIds[rule.id]);
                const activeFixedCount = fixedIds.filter((id) => !removedFixedIds.includes(id)).length;
                const hasSelectableChoices = selectableIds.length > 0 && effectiveLimit > 0;
                const isLimitReached =
                  hasSelectableChoices && pickedIds.length >= effectiveLimit;
                const isOptionalChoice = rule.isOptionalExtra || fixedIds.length > 0;

                const visibleFixed = fixedIds
                  .map((id) => dishMap.get(id))
                  .filter((d): d is Dish => Boolean(d))
                  .filter((d) => (q ? d.name.toLowerCase().includes(q) : true));

                const visibleSelectable = selectableIds
                  .map((id) => dishMap.get(id))
                  .filter((d): d is Dish => Boolean(d))
                  .filter((d) => (q ? d.name.toLowerCase().includes(q) : true));

                if (q && visibleFixed.length === 0 && visibleSelectable.length === 0) return null;

                return (
                  <Card key={rule.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div>
                        <h3 className="text-base font-bold text-slate-950">{rule.label}</h3>
                        {(rule.extraCostNote || rule.notes) && (
                          <p className="text-xs text-slate-600">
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
                            disabled={isPlusTwoActive && pickedIds.length > rule.selectionLimit}
                            title={
                              isPlusTwoActive && pickedIds.length > rule.selectionLimit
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
                            {isPlusTwoActive
                              ? '+2 extras ativos (total 6)'
                              : 'Adicionar +2 entradas extras'}
                          </Button>
                        )}
                        <Badge tone={rule.isOptionalExtra ? 'neutral' : 'sky'}>
                          {rule.isOptionalExtra ? 'Opcional extra' : 'Incluso no pacote'}
                        </Badge>
                        {fixedIds.length > 0 && (
                          <Badge tone="emerald">
                            {activeFixedCount} / {fixedIds.length} itens inclusos
                          </Badge>
                        )}
                        {hasSelectableChoices && (
                          <Badge
                            tone={
                              isOptionalChoice
                                ? pickedIds.length > 0
                                  ? 'sky'
                                  : 'neutral'
                                : isLimitReached
                                  ? 'emerald'
                                  : 'amber'
                            }
                          >
                            {isOptionalChoice
                              ? pickedIds.length === 0
                                ? `Opcional · até ${effectiveLimit} escolha(s)`
                                : `Adicional selecionado (${pickedIds.length}/${effectiveLimit})`
                              : formatRemainingText(pickedIds.length, effectiveLimit)}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {visibleFixed.length > 0 && (
                      <div
                        className={`grid grid-cols-1 gap-2 ${
                          visibleFixed.length === 1 ? '' : 'sm:grid-cols-2 lg:grid-cols-3'
                        }`}
                      >
                        {visibleFixed.map((dish) => {
                          const isRemoved = removedFixedIds.includes(dish.id);
                          return (
                            <div
                              key={dish.id}
                              className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                                isRemoved
                                  ? 'border-amber-300 bg-amber-50/50 text-slate-500'
                                  : 'border-sky-200 bg-sky-50/50 text-slate-900'
                              }`}
                            >
                              <span
                                className={`font-medium whitespace-normal leading-snug ${isRemoved ? 'line-through' : ''}`}
                              >
                                {dish.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleDraftFixedDish(dish.id)}
                                className={`shrink-0 rounded-lg px-2 py-1 text-xs font-semibold cursor-pointer ${
                                  isRemoved
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                    : 'text-slate-700 hover:bg-white'
                                }`}
                              >
                                {isRemoved ? 'Restaurar item' : 'Retirar'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {visibleSelectable.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleSelectable.map((dish) => {
                          const isSelected = pickedIds.includes(dish.id);
                          const isLockedOption = !isSelected && isLimitReached;

                          return (
                            <button
                              key={dish.id}
                              type="button"
                              disabled={isLockedOption}
                              aria-pressed={isSelected}
                              onClick={() => toggleDraftSelection(rule, dish.id)}
                              title={
                                isLockedOption
                                  ? `Limite de ${effectiveLimit} opções já atingido`
                                  : isSelected
                                    ? 'Clique para desmarcar'
                                    : 'Clique para selecionar'
                              }
                              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors min-h-11 ${
                                isSelected
                                  ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600 cursor-pointer'
                                  : isLockedOption
                                    ? 'border-slate-200 bg-slate-100/70 opacity-60 cursor-not-allowed'
                                    : 'border-slate-200 bg-white hover:border-slate-400 cursor-pointer'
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
                                className={`flex-1 whitespace-normal leading-snug ${
                                  isSelected
                                    ? 'font-semibold text-emerald-950'
                                    : isLockedOption
                                      ? 'font-medium text-slate-500'
                                      : 'font-medium text-slate-900'
                                }`}
                              >
                                {dish.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                );
              }

              // Modo editar_catalogo: exibe TODOS os pratos do catálogo desta categoria (inclusos + removidos/fora do pacote)
              const allowedSet = new Set(rule.allowedDishIds);
              const allCategoryDishes = db.dishes
                .filter((d) => d.active && (allowedSet.has(d.id) || matchesRuleCategory(d, rule.courseCategory)))
                .filter((d) => (q ? d.name.toLowerCase().includes(q) : true))
                .sort((a, b) => {
                  const aIn = allowedSet.has(a.id) ? 0 : 1;
                  const bIn = allowedSet.has(b.id) ? 0 : 1;
                  if (aIn !== bIn) return aIn - bIn;
                  return a.name.localeCompare(b.name, 'pt-BR');
                });

              if (q && allCategoryDishes.length === 0) return null;

              return (
                <Card key={rule.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <h3 className="text-base font-bold text-slate-950">{rule.label}</h3>
                      {rule.notes && <p className="text-xs text-slate-500">{rule.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">
                        {rule.allowedDishIds.length} no pacote · {allCategoryDishes.length} no catálogo
                      </Badge>
                      <Badge tone="sky">Limite por evento: {rule.selectionLimit}</Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {allCategoryDishes.map((dish) => {
                      const isIncluded = allowedSet.has(dish.id);
                      const isFixed = fixedIds.includes(dish.id);

                      return (
                        <button
                          key={dish.id}
                          type="button"
                          disabled={isFixed}
                          onClick={() => toggleDishInPackageRule(rule.id, dish.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                            isFixed
                              ? 'border-sky-200 bg-sky-50/50 text-slate-900 cursor-default'
                              : isIncluded
                                ? 'border-emerald-300 bg-emerald-50/50 text-slate-950 hover:border-emerald-500 cursor-pointer'
                                : 'border-dashed border-slate-300 bg-slate-50 text-slate-500 hover:border-slate-400 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border ${
                                isIncluded || isFixed
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {(isIncluded || isFixed) && (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              )}
                            </span>
                            <span className="font-medium whitespace-normal leading-snug">
                              {dish.name}
                            </span>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold">
                            {isFixed ? 'Fixo' : isIncluded ? 'No pacote' : 'Não incluso'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Editar Pacote */}
      <NativeDialog
        open={Boolean(editPkgModal)}
        onClose={() => setEditPkgModal(null)}
        titleId="edit-pkg-title"
        title="Editar regras e dados do pacote"
      >
        {editPkgModal && (
          <form onSubmit={handleSaveEditedPackage} className="space-y-4">
            <FieldGroup label="Nome do pacote" htmlFor="ep-name" required>
              <input
                id="ep-name"
                type="text"
                required
                value={editPkgModal.name}
                onChange={(e) => setEditPkgModal({ ...editPkgModal, name: e.target.value })}
                className={fieldInputClass}
              />
            </FieldGroup>
            <FieldGroup label="Subtítulo" htmlFor="ep-sub">
              <input
                id="ep-sub"
                type="text"
                value={editPkgModal.subtitle}
                onChange={(e) => setEditPkgModal({ ...editPkgModal, subtitle: e.target.value })}
                className={fieldInputClass}
              />
            </FieldGroup>
            <FieldGroup label="Resumo comercial" htmlFor="ep-sum">
              <textarea
                id="ep-sum"
                rows={3}
                value={editPkgModal.summary}
                onChange={(e) => setEditPkgModal({ ...editPkgModal, summary: e.target.value })}
                className={fieldInputClass}
              />
            </FieldGroup>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-slate-600">
                Limites de seleção e valores adicionais por categoria
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {editPkgModal.categoryRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="space-y-2 rounded-xl border border-slate-200 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">{rule.label}</span>
                      <input
                        type="number"
                        min={0}
                        aria-label={`Limite para ${rule.label}`}
                        value={rule.selectionLimit}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setEditPkgModal({
                            ...editPkgModal,
                            categoryRules: editPkgModal.categoryRules.map((r) =>
                              r.id === rule.id ? { ...r, selectionLimit: val } : r
                            ),
                          });
                        }}
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm text-right"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label={`Valor ou observação de custo extra para ${rule.label}`}
                      value={rule.extraCostNote ?? ''}
                      placeholder="Valor adicional (ex.: R$ 18,00/pessoa ou Sob consulta)"
                      onChange={(e) => {
                        const txt = e.target.value;
                        setEditPkgModal({
                          ...editPkgModal,
                          categoryRules: editPkgModal.categoryRules.map((r) =>
                            r.id === rule.id
                              ? { ...r, extraCostNote: txt.trim() ? txt : undefined }
                              : r
                          ),
                        });
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditPkgModal(null)}>
                Cancelar
              </Button>
              <Button type="submit">
                <Save className="h-4 w-4" aria-hidden="true" />
                Salvar pacote
              </Button>
            </div>
          </form>
        )}
      </NativeDialog>

      {/* Modal Novo Pacote */}
      <NativeDialog
        open={newPkgModalOpen}
        onClose={() => setNewPkgModalOpen(false)}
        titleId="new-pkg-title"
        title="Criar novo pacote comercial"
      >
        <form onSubmit={handleCreatePackage} className="space-y-4">
          <FieldGroup label="Nome do pacote" htmlFor="np-name" required>
            <input
              id="np-name"
              name="name"
              type="text"
              required
              placeholder="Ex.: Cardápio Corporativo Executivo"
              className={fieldInputClass}
            />
          </FieldGroup>
          <div className="grid grid-cols-2 gap-3">
            <FieldGroup label="Ano de referência" htmlFor="np-year">
              <input id="np-year" name="year" type="number" defaultValue={2027} className={fieldInputClass} />
            </FieldGroup>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                <input type="checkbox" name="crystal" className="h-4 w-4 accent-amber-600" />
                Taça de cristal inclusa
              </label>
            </div>
          </div>
          <FieldGroup label="Subtítulo" htmlFor="np-sub">
            <input id="np-sub" name="subtitle" type="text" className={fieldInputClass} />
          </FieldGroup>
          <FieldGroup label="Resumo" htmlFor="np-sum">
            <textarea id="np-sum" name="summary" rows={3} className={fieldInputClass} />
          </FieldGroup>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewPkgModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Criar pacote</Button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal Novo Prato */}
      <NativeDialog
        open={newDishModalOpen}
        onClose={() => setNewDishModalOpen(false)}
        titleId="new-dish-title"
        title="Cadastrar novo prato no catálogo"
      >
        <form onSubmit={handleCreateDish} className="space-y-4">
          <FieldGroup label="Nome do prato" htmlFor="nd-name" required>
            <input
              id="nd-name"
              name="name"
              type="text"
              required
              placeholder="Ex.: Medalhão de mignon ao molho rôti"
              className={fieldInputClass}
            />
          </FieldGroup>
          <FieldGroup label="Categoria" htmlFor="nd-cat" required>
            <select id="nd-cat" name="courseCategory" className={fieldInputClass}>
              {COURSE_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </FieldGroup>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                name="addToCurrentPackage"
                defaultChecked
                className="h-4 w-4 accent-amber-600"
              />
              Disponibilizar automaticamente no pacote atual ({selectedPkg?.name})
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input type="checkbox" name="requiresFreezer" className="h-4 w-4 accent-amber-600" />
              Requer freezer no local (ex.: sobremesa com sorvete)
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewDishModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar prato</Button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
