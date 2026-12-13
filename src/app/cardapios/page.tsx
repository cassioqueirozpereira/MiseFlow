'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Plus,
  Save,
  Search,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import {
  Badge,
  Button,
  Card,
  FieldGroup,
  NativeDialog,
  fieldInputClass,
} from '@/components/ui/primitives';
import { generateUniqueId } from '@/services/EventService';
import type { Dish, DishCourseCategory, MenuPackage } from '@/types';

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

export default function MenusAndPackagesPage() {
  const { db, upsertPackage, duplicatePackage, upsertDish } = useMiseFlow();
  const [selectedPkgId, setSelectedPkgId] = useState<string>(db.packages[0]?.id ?? '');
  const [dishSearch, setDishSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modais
  const [editPkgModal, setEditPkgModal] = useState<MenuPackage | null>(null);
  const [newPkgModalOpen, setNewPkgModalOpen] = useState(false);
  const [newDishModalOpen, setNewDishModalOpen] = useState(false);

  const selectedPkg = useMemo(
    () => db.packages.find((p) => p.id === selectedPkgId) ?? db.packages[0],
    [db.packages, selectedPkgId]
  );

  const dishMap = useMemo(() => new Map(db.dishes.map((d) => [d.id, d])), [db.dishes]);

  const handleDuplicate = async (pkg: MenuPackage) => {
    const copy = await duplicatePackage(pkg.id, `${pkg.name} (Cópia)`);
    setSelectedPkgId(copy.id);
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
    setSelectedPkgId(created.id);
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

  return (
    <div className="space-y-6">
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
              onClick={() => setSelectedPkgId(pkg.id)}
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

            <search className="pt-2">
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
                  placeholder="Filtrar pratos neste pacote..."
                  className={`${fieldInputClass} pl-9`}
                />
              </div>
            </search>
          </Card>

          <div className="space-y-3">
            {selectedPkg.categoryRules.map((rule) => {
              const q = dishSearch.trim().toLowerCase();
              const dishes = rule.allowedDishIds
                .map((id) => dishMap.get(id))
                .filter((d): d is Dish => Boolean(d))
                .filter((d) => (q ? d.name.toLowerCase().includes(q) : true));

              if (q && dishes.length === 0) return null;

              return (
                <Card key={rule.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <h3 className="text-base font-bold text-slate-950">{rule.label}</h3>
                      {rule.notes && <p className="text-xs text-slate-500">{rule.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={rule.isOptionalExtra ? 'neutral' : 'emerald'}>
                        {rule.isOptionalExtra ? 'Opcional extra' : 'Incluso no pacote'}
                      </Badge>
                      <Badge tone="sky">Limite: {rule.selectionLimit}</Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {dishes.map((dish) => {
                      const isFixed = rule.fixedDishIds?.includes(dish.id);
                      return (
                        <div
                          key={dish.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Check className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                            <span className="font-medium text-slate-900 truncate" title={dish.name}>
                              {dish.name}
                            </span>
                          </div>
                          {!isFixed && (
                            <button
                              type="button"
                              onClick={() => toggleDishInPackageRule(rule.id, dish.id)}
                              className="text-xs font-semibold text-slate-500 hover:text-red-600 cursor-pointer shrink-0"
                            >
                              Remover
                            </button>
                          )}
                        </div>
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
                Limites de seleção por categoria
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {editPkgModal.categoryRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5"
                  >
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
