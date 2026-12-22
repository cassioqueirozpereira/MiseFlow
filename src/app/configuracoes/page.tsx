'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Database,
  Download,
  FileSearch,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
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
import {
  inspectLocalStorageForMigration,
  type LocalStorageSnapshotSummary,
} from '@/repositories/LocalMigrationExporter';
import {
  inspectPostgresIntegrityOnServer,
  runMigrationOnServer,
  type MigrationEntityType,
  type MigrationMode,
  type MigrationReport,
  type TenantIntegritySummary,
} from '@/repositories/ServerApiClient';
import { generateUniqueId } from '@/services/EventService';
import type {
  Client,
  Preparation,
  PreparationCategory,
  Product,
  ProductCategory,
} from '@/types';

type ConfigTab = 'variaveis' | 'produtos' | 'preparacoes' | 'clientes' | 'backup';

const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  insumos_secos: 'Insumos secos',
  insumos_refrigerados: 'Insumos refrigerados',
  carnes: 'Carnes',
  bebidas: 'Bebidas',
  hortifruti: 'Hortifrúti',
  limpeza: 'Produtos de limpeza',
  utensilios: 'Utensílios',
  loucas: 'Louças',
  acessorios: 'Acessórios',
  outros: 'Outros',
};

const PREP_CATEGORY_LABELS: Record<PreparationCategory, string> = {
  cortes: 'Cortes',
  molhos: 'Molhos',
  pates: 'Patês',
  terrines: 'Terrines',
  saladas: 'Saladas',
  acompanhamentos: 'Acompanhamentos',
  massas: 'Massas',
  finger_food: 'Finger food',
  sobremesas: 'Sobremesas',
  antepastos: 'Antepastos',
  outros: 'Outros',
};

const MIGRATION_ENTITY_LABELS: Record<MigrationEntityType, string> = {
  units: 'Unidades',
  publicProfiles: 'Perfis de público',
  climates: 'Climas',
  periods: 'Períodos',
  eventTypes: 'Tipos de evento',
  safetyMargins: 'Margens de segurança',
  standardNotes: 'Observações padrão',
  products: 'Produtos',
  meatCuts: 'Cortes de carne',
  preparations: 'Preparações',
  dishes: 'Pratos',
  packages: 'Pacotes',
  clients: 'Clientes',
  events: 'Eventos',
};

export default function SettingsPage() {
  const {
    db,
    persistenceMode,
    canAccessModule,
    refreshSessionAndState,
    updateSettings,
    upsertProduct,
    upsertPreparation,
    upsertClient,
    exportBackup,
    importBackup,
    resetDemoData,
  } = useMiseFlow();

  const [activeTab, setActiveTab] = useState<ConfigTab>('variaveis');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState('');

  // Produtos
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<ProductCategory | 'todos'>('todos');
  const [newProdModal, setNewProdModal] = useState(false);

  // Preparações
  const [prepSearch, setPrepSearch] = useState('');
  const [prepCatFilter, setPrepCatFilter] = useState<PreparationCategory | 'todos'>('todos');
  const [newPrepModal, setNewPrepModal] = useState(false);

  // Migração localStorage -> PostgreSQL (somente-leitura no localStorage)
  const [localSnapshot, setLocalSnapshot] = useState<LocalStorageSnapshotSummary | null>(null);
  const [pgIntegrity, setPgIntegrity] = useState<TenantIntegritySummary | null>(null);
  const [migrationSourceLabel, setMigrationSourceLabel] = useState<string>('localStorage do navegador');
  const [migrationCustomJson, setMigrationCustomJson] = useState<string | null>(null);
  const [migrationMode, setMigrationMode] = useState<MigrationMode>('merge_idempotent');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [includeDemoEvents, setIncludeDemoEvents] = useState(false);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);

  const canImportBackup = canAccessModule('backup_import');

  useEffect(() => {
    if (activeTab !== 'backup') return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setLocalSnapshot(inspectLocalStorageForMigration());
      }
    });
    if (persistenceMode === 'postgres-api' && canImportBackup) {
      inspectPostgresIntegrityOnServer()
        .then((res) => {
          if (active) setPgIntegrity(res);
        })
        .catch(() => {
          // Erro silencioso se sessão expirada
        });
    }
    return () => {
      active = false;
    };
  }, [activeTab, persistenceMode, canImportBackup]);

  // Inputs rápidos para variáveis
  const [newProfileName, setNewProfileName] = useState('');
  const [newClimateName, setNewClimateName] = useState('');
  const [newEventTypeName, setNewEventTypeName] = useState('');
  const [newMarginName, setNewMarginName] = useState('');
  const [newMarginPct, setNewMarginPct] = useState('10');

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return db.products.filter((p) => {
      if (prodCatFilter !== 'todos' && p.category !== prodCatFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.id} ${p.notes ?? ''}`.toLowerCase().includes(q);
    });
  }, [db.products, prodSearch, prodCatFilter]);

  const filteredPreps = useMemo(() => {
    const q = prepSearch.trim().toLowerCase();
    return db.preparations.filter((p) => {
      if (prepCatFilter !== 'todos' && p.category !== prepCatFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.id}`.toLowerCase().includes(q);
    });
  }, [db.preparations, prepSearch, prepCatFilter]);

  const unitLabel = (unitId: string) =>
    db.settings.units.find((u) => u.id === unitId)?.code ?? unitId;

  const handleAddProfile = async () => {
    if (!newProfileName.trim()) return;
    await updateSettings({
      ...db.settings,
      publicProfiles: [
        ...db.settings.publicProfiles,
        {
          id: generateUniqueId('perfil'),
          name: newProfileName.trim(),
          description: 'Perfil configurado administrativamente.',
          active: true,
        },
      ],
    });
    setNewProfileName('');
    setFeedback({ type: 'ok', text: 'Novo perfil de público adicionado.' });
  };

  const handleAddClimate = async () => {
    if (!newClimateName.trim()) return;
    await updateSettings({
      ...db.settings,
      climates: [
        ...db.settings.climates,
        {
          id: generateUniqueId('clima'),
          name: newClimateName.trim(),
          description: 'Condição climática configurável.',
          active: true,
        },
      ],
    });
    setNewClimateName('');
    setFeedback({ type: 'ok', text: 'Nova condição climática adicionada.' });
  };

  const handleAddEventType = async () => {
    if (!newEventTypeName.trim()) return;
    await updateSettings({
      ...db.settings,
      eventTypes: [
        ...db.settings.eventTypes,
        { id: generateUniqueId('tipo'), name: newEventTypeName.trim(), active: true },
      ],
    });
    setNewEventTypeName('');
    setFeedback({ type: 'ok', text: 'Novo tipo de evento adicionado.' });
  };

  const handleAddSafetyMargin = async () => {
    if (!newMarginName.trim()) return;
    const pct = Number(newMarginPct) || 0;
    await updateSettings({
      ...db.settings,
      safetyMargins: [
        ...db.settings.safetyMargins,
        {
          id: generateUniqueId('margem'),
          name: newMarginName.trim(),
          percentage: pct,
          isDefault: false,
          active: true,
        },
      ],
    });
    setNewMarginName('');
    setFeedback({ type: 'ok', text: 'Nova margem de segurança cadastrada.' });
  };

  const handleCreateProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const prodName = String(fd.get('name') ?? '').trim();
    if (!prodName) return;

    const category = String(fd.get('category') ?? 'insumos_secos') as ProductCategory;
    const defaultTag =
      category === 'insumos_refrigerados'
        ? 'camara_fria'
        : category === 'hortifruti'
          ? 'hortifruti_strapasson'
          : category === 'loucas' || category === 'utensilios' || category === 'limpeza'
            ? 'loucas'
            : category === 'carnes'
              ? 'carnes'
              : 'seco';

    const product: Product = {
      id: generateUniqueId('prod'),
      name: prodName,
      category,
      defaultUnitId: String(fd.get('unitId') ?? 'unid'),
      notes: String(fd.get('notes') ?? '').trim() || undefined,
      sheetTags: [defaultTag],
      active: true,
    };

    try {
      await upsertProduct(product);
      setNewProdModal(false);
      setFeedback({ type: 'ok', text: `Produto "${product.name}" cadastrado.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar produto.',
      });
    }
  };

  const handleCreatePreparation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const prepName = String(fd.get('name') ?? '').trim();
    if (!prepName) return;

    const prep: Preparation = {
      id: generateUniqueId('prep'),
      name: prepName,
      category: String(fd.get('category') ?? 'outros') as PreparationCategory,
      defaultUnitId: String(fd.get('unitId') ?? 'kg'),
      requiresPanType: String(fd.get('panType') ?? '').trim() || undefined,
      ingredients: [],
      notes: String(fd.get('notes') ?? '').trim() || undefined,
      active: true,
    };

    await upsertPreparation(prep);
    setNewPrepModal(false);
    setFeedback({ type: 'ok', text: `Preparação "${prep.name}" cadastrada.` });
  };

  const handleDownloadBackup = () => {
    const json = exportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `miseflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: 'ok', text: 'Backup JSON exportado com sucesso.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackup(text);
      setFeedback({
        type: 'ok',
        text: `Backup restaurado com sucesso! Integridade (checksum): ${
          res.checksumVerified ? 'Verificada' : 'Importado com aviso de edição manual'
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao importar backup JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadLocalOnlyBackup = () => {
    const snap = inspectLocalStorageForMigration();
    setLocalSnapshot(snap);
    if (!snap.rawBackupJson) {
      setFeedback({
        type: 'err',
        text: snap.parseError ?? 'Nenhum dado salvo encontrado no localStorage deste navegador.',
      });
      return;
    }
    const blob = new Blob([snap.rawBackupJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `miseflow-localstorage-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({
      type: 'ok',
      text: 'Snapshot do localStorage exportado sem alterar os dados locais.',
    });
  };

  const handleSelectMigrationJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setMigrationCustomJson(text);
      setMigrationSourceLabel(`Arquivo selecionado: ${file.name}`);
      setMigrationReport(null);
      setFeedback({ type: 'ok', text: `Arquivo "${file.name}" carregado para pré-validação.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao ler arquivo JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteMigration = async (dryRun: boolean) => {
    const jsonToSend = migrationCustomJson ?? localSnapshot?.rawBackupJson;
    if (!jsonToSend) {
      setFeedback({
        type: 'err',
        text: 'Nenhuma base de origem selecionada (localStorage vazio ou arquivo não selecionado).',
      });
      return;
    }
    if (!dryRun && migrationMode === 'replace_confirmed' && !confirmOverwrite) {
      setFeedback({
        type: 'err',
        text: 'Marque a confirmação explícita antes de substituir a base existente no PostgreSQL.',
      });
      return;
    }

    setMigrationBusy(true);
    try {
      const result = await runMigrationOnServer({
        rawJson: jsonToSend,
        mode: migrationMode,
        dryRun,
        confirmOverwrite,
        includeDemoEvents,
        allowPartialSkip: false,
      });
      setMigrationReport(result.report);
      setPgIntegrity(result.report.integrityAfter);

      if (result.rejectedStatus === 422 || result.report.aborted) {
        if (!dryRun) {
          setFeedback({
            type: 'err',
            text: result.errorMessage ?? 'Migração abortada sem gravação por erros de integridade.',
          });
        } else {
          setFeedback({
            type: result.report.totals.rejected > 0 ? 'err' : 'ok',
            text:
              result.report.totals.rejected > 0
                ? `Simulação concluída com ${result.report.totals.rejected} rejeição(ões). Nenhuma alteração foi gravada.`
                : 'Simulação (dry-run) aprovada! Nenhum erro encontrado e o localStorage permaneceu intacto.',
          });
        }
        return;
      }

      if (!dryRun) {
        await refreshSessionAndState();
        setConfirmOverwrite(false);
        setFeedback({
          type: 'ok',
          text: `Migração concluída (${result.report.totals.imported} importado(s), ${result.report.totals.ignored} ignorado(s)). localStorage original preservado intacto.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao executar migração para PostgreSQL.',
      });
    } finally {
      setMigrationBusy(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 id="main-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          Configurações e Cadastros Base
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Gerencie variáveis operacionais, base de produtos ({db.products.length}), preparações (
          {db.preparations.length}) e backup JSON versionado.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold ${
            feedback.type === 'err'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-950'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Abas */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {(
          [
            { id: 'variaveis', label: 'Variáveis & Parâmetros' },
            { id: 'produtos', label: `Produtos (${db.products.length})` },
            { id: 'preparacoes', label: `Preparações (${db.preparations.length})` },
            { id: 'clientes', label: `Clientes (${db.clients.length})` },
            { id: 'backup', label: 'Backup & Recuperação JSON' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1 — VARIÁVEIS */}
      {activeTab === 'variaveis' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-950">Perfis de Público</h2>
            <ul className="space-y-2">
              {db.settings.publicProfiles.map((prof) => (
                <li
                  key={prof.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{prof.name}</span>
                    <p className="text-xs text-slate-500">{prof.description}</p>
                  </div>
                  <Badge tone={prof.active ? 'emerald' : 'neutral'}>
                    {prof.active ? 'Ativo' : 'Inativo'}
                  </Badge>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Novo perfil (ex.: Corporativo VIP)"
                aria-label="Novo perfil de público"
                className={fieldInputClass}
              />
              <Button onClick={handleAddProfile} className="shrink-0">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-950">Condições Climáticas</h2>
            <ul className="space-y-2">
              {db.settings.climates.map((cli) => (
                <li
                  key={cli.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{cli.name}</span>
                    <p className="text-xs text-slate-500">{cli.description}</p>
                  </div>
                  <Badge tone={cli.active ? 'emerald' : 'neutral'}>
                    {cli.active ? 'Ativo' : 'Inativo'}
                  </Badge>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newClimateName}
                onChange={(e) => setNewClimateName(e.target.value)}
                placeholder="Nova condição (ex.: Chuva intensa)"
                aria-label="Nova condição climática"
                className={fieldInputClass}
              />
              <Button onClick={handleAddClimate} className="shrink-0">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-950">Tipos de Evento</h2>
            <div className="flex flex-wrap gap-2">
              {db.settings.eventTypes.map((et) => (
                <Badge key={et.id} tone="neutral">
                  {et.name}
                </Badge>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newEventTypeName}
                onChange={(e) => setNewEventTypeName(e.target.value)}
                placeholder="Novo tipo (ex.: Bodas)"
                aria-label="Novo tipo de evento"
                className={fieldInputClass}
              />
              <Button onClick={handleAddEventType} className="shrink-0">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-950">
              Margens de Segurança (Reserva Fase 6)
            </h2>
            <ul className="space-y-2">
              {db.settings.safetyMargins.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <span className="font-semibold text-slate-900">{m.name}</span>
                  <Badge tone={m.isDefault ? 'amber' : 'neutral'}>{m.percentage}%</Badge>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                value={newMarginName}
                onChange={(e) => setNewMarginName(e.target.value)}
                placeholder="Descrição (ex.: Casamento +300)"
                aria-label="Descrição da margem"
                className={`${fieldInputClass} min-w-0 flex-1`}
              />
              <input
                type="number"
                value={newMarginPct}
                onChange={(e) => setNewMarginPct(e.target.value)}
                aria-label="Percentual da margem"
                className="w-24 rounded-xl border border-slate-300 px-3 text-sm"
              />
              <Button onClick={handleAddSafetyMargin} className="shrink-0">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2 — PRODUTOS */}
      {activeTab === 'produtos' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <search className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="cfg-prod-q" className="block text-xs font-semibold text-slate-700 mb-1">
                  Buscar produto
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="cfg-prod-q"
                    type="search"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="Nome ou ID..."
                    className={`${fieldInputClass} pl-9`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="cfg-prod-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Categoria
                </label>
                <select
                  id="cfg-prod-cat"
                  value={prodCatFilter}
                  onChange={(e) => setProdCatFilter(e.target.value as typeof prodCatFilter)}
                  className={fieldInputClass}
                >
                  <option value="todos">Todas</option>
                  {Object.entries(PRODUCT_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </search>
            <Button onClick={() => setNewProdModal(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo produto
            </Button>
          </div>

          <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Produto</th>
                  <th scope="col" className="px-3.5 py-2.5">Categoria</th>
                  <th scope="col" className="px-3.5 py-2.5">Unidade</th>
                  <th scope="col" className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.slice(0, 80).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] font-mono text-slate-400">{p.id}</p>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-700">
                      {PRODUCT_CATEGORY_LABELS[p.category]}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-mono text-slate-700">
                      {unitLabel(p.defaultUnitId)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => upsertProduct({ ...p, active: !p.active })}
                        className="cursor-pointer"
                      >
                        <Badge tone={p.active ? 'emerald' : 'neutral'}>
                          {p.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredProducts.length > 80 && (
              <p className="border-t border-slate-100 bg-slate-50 px-3.5 py-2 text-xs text-slate-500">
                Exibindo 80 de {filteredProducts.length} produtos. Use a busca para filtrar.
              </p>
            )}
          </div>
        </Card>
      )}

      {/* TAB 3 — PREPARAÇÕES */}
      {activeTab === 'preparacoes' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <search className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="cfg-prep-q" className="block text-xs font-semibold text-slate-700 mb-1">
                  Buscar preparação
                </label>
                <input
                  id="cfg-prep-q"
                  type="search"
                  value={prepSearch}
                  onChange={(e) => setPrepSearch(e.target.value)}
                  placeholder="Ex.: Molho sugo, terrine, cebola..."
                  className={fieldInputClass}
                />
              </div>
              <div>
                <label htmlFor="cfg-prep-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Categoria
                </label>
                <select
                  id="cfg-prep-cat"
                  value={prepCatFilter}
                  onChange={(e) => setPrepCatFilter(e.target.value as typeof prepCatFilter)}
                  className={fieldInputClass}
                >
                  <option value="todos">Todas</option>
                  {Object.entries(PREP_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </search>
            <Button onClick={() => setNewPrepModal(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova preparação
            </Button>
          </div>

          <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Preparação</th>
                  <th scope="col" className="px-3.5 py-2.5">Categoria</th>
                  <th scope="col" className="px-3.5 py-2.5">Unidade</th>
                  <th scope="col" className="px-3.5 py-2.5">Observação / Cuba</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPreps.map((prep) => (
                  <tr key={prep.id} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">{prep.name}</td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-700">
                      {PREP_CATEGORY_LABELS[prep.category]}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-mono text-slate-700">
                      {unitLabel(prep.defaultUnitId)}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-600">
                      {prep.requiresPanType && <Badge tone="amber">{prep.requiresPanType}</Badge>}{' '}
                      {prep.notes ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 4 — CLIENTES */}
      {activeTab === 'clientes' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1 max-w-md">
              <label htmlFor="cfg-cli-q" className="block text-xs font-semibold text-slate-700 mb-1">
                Buscar cliente
              </label>
              <input
                id="cfg-cli-q"
                type="search"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Nome, telefone ou e-mail..."
                className={fieldInputClass}
              />
            </div>
            <Button onClick={() => setClientModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo cliente
            </Button>
          </div>

          <div tabIndex={0} role="region" aria-label="Lista de clientes" className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-700">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">Nome</th>
                  <th scope="col" className="px-3.5 py-2.5">Telefone</th>
                  <th scope="col" className="px-3.5 py-2.5">E-mail</th>
                  <th scope="col" className="px-3.5 py-2.5">Observações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.clients
                  .filter((c) =>
                    clientSearch.trim()
                      ? `${c.name} ${c.phone} ${c.email ?? ''}`
                          .toLowerCase()
                          .includes(clientSearch.trim().toLowerCase())
                      : true
                  )
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <th scope="row" className="px-3.5 py-2.5 font-semibold text-slate-950 text-left">
                        {c.name}
                      </th>
                      <td className="px-3.5 py-2.5 text-xs text-slate-700">{c.phone}</td>
                      <td className="px-3.5 py-2.5 text-xs text-slate-600">{c.email ?? '—'}</td>
                      <td className="px-3.5 py-2.5 text-xs text-slate-600">{c.notes ?? '—'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 5 — BACKUP JSON */}
      {activeTab === 'backup' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-5 space-y-3">
              <Database className="h-6 w-6 text-amber-600" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-950">Exportar Backup JSON</h2>
              <p className="text-xs text-slate-600">
                Baixe uma cópia completa e versionada (schema v{db.schemaVersion}) de todos os eventos,
                fichas, pacotes e cadastros atuais.
              </p>
              <Button onClick={handleDownloadBackup} className="w-full">
                <Download className="h-4 w-4" aria-hidden="true" />
                Exportar JSON
              </Button>
            </Card>

            <Card className="p-5 space-y-3">
              <Upload className="h-6 w-6 text-sky-600" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-950">Importar Backup JSON</h2>
              <p className="text-xs text-slate-600">
                Restaure dados a partir de um arquivo JSON exportado pelo MiseFlow (com validação Zod e
                verificação de checksum).
              </p>
              <label className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Selecionar arquivo .json</span>
                <input type="file" accept="application/json" onChange={handleImportFile} className="visually-hidden" />
              </label>
            </Card>

            <Card className="p-5 space-y-3 border-amber-200 bg-amber-50/40">
              <RotateCcw className="h-6 w-6 text-amber-700" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-950">Restaurar Base Demonstrativa</h2>
              <p className="text-xs text-slate-600">
                Reinicia os dados de demonstração com os 4 pacotes 2027, todos os itens dos 12 documentos e
                os 3 eventos de demonstração.
              </p>
              <Button
                variant="outline"
                onClick={async () => {
                  await resetDemoData();
                  setFeedback({ type: 'ok', text: 'Dados demonstrativos restaurados com sucesso.' });
                }}
                className="w-full"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Restaurar padrão inicial
              </Button>
            </Card>
          </div>

          <Card className="p-5 space-y-4 border-slate-200">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-950">
                    Migração Segura localStorage → PostgreSQL
                  </h2>
                  <Badge tone={persistenceMode === 'postgres-api' ? 'emerald' : 'neutral'}>
                    {persistenceMode === 'postgres-api' ? 'PostgreSQL ativo' : 'Modo localStorage'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600">
                  Transfere os dados existentes do <code>localStorage</code> ou de um arquivo JSON validado para o
                  PostgreSQL de forma transacional e idempotente, sem apagar nem sobrescrever o backup local original.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLocalSnapshot(inspectLocalStorageForMigration());
                    setMigrationCustomJson(null);
                    setMigrationSourceLabel('localStorage do navegador');
                  }}
                >
                  <FileSearch className="h-4 w-4" aria-hidden="true" />
                  Atualizar leitura local
                </Button>
                <Button variant="outline" size="sm" onClick={handleDownloadLocalOnlyBackup}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Baixar snapshot localStorage
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Origem local detectada ({migrationSourceLabel})
                </p>
                {localSnapshot?.present && !localSnapshot.parseError ? (
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 sm:grid-cols-4">
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.packagesCount}</span> pacotes
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.dishesCount}</span> pratos
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.productsCount}</span> produtos
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.preparationsCount}</span> preparações
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.meatCutsCount}</span> cortes
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.clientsCount}</span> clientes
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.productionEventsCount}</span> eventos reais
                    </div>
                    <div>
                      <span className="font-semibold text-slate-950">{localSnapshot.demoEventsCount}</span> eventos demo
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    {localSnapshot?.parseError
                      ? `Erro ao ler localStorage: ${localSnapshot.parseError}`
                      : 'Nenhuma base salva encontrada em localStorage neste navegador.'}
                  </p>
                )}
                <div className="pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-amber-700 hover:underline">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ou selecionar outro arquivo JSON exportado...</span>
                    <input
                      type="file"
                      accept="application/json"
                      onChange={handleSelectMigrationJsonFile}
                      className="visually-hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Estado atual no PostgreSQL (tenant autenticado)
                </p>
                {persistenceMode !== 'postgres-api' ? (
                  <p className="text-xs text-slate-600">
                    Conecte o banco PostgreSQL no servidor e faça login como administrador para executar
                    simulações e importações diretamente no servidor.
                  </p>
                ) : !canImportBackup ? (
                  <p className="text-xs text-slate-600">
                    Apenas usuários com perfil Administrador podem executar a migração para PostgreSQL.
                  </p>
                ) : pgIntegrity ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 sm:grid-cols-4">
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.packages}</span> pacotes
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.dishes}</span> pratos
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.products}</span> produtos
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.preparations}</span> preparações
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.meatCuts}</span> cortes
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.clients}</span> clientes
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.counts.events}</span> eventos
                      </div>
                      <div>
                        <span className="font-semibold text-slate-950">{pgIntegrity.pendingQuantitiesCount}</span> pend. cálculo
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone={pgIntegrity.allChecksPassed ? 'emerald' : 'amber'}>
                        <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                        {pgIntegrity.allChecksPassed ? 'Integridade referencial OK' : 'Verificar vínculos'}
                      </Badge>
                      <Badge tone="neutral">
                        Motor de cálculo desabilitado (Pendente de cálculo)
                      </Badge>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">Carregando diagnóstico do PostgreSQL...</p>
                )}
              </div>
            </div>

            {persistenceMode === 'postgres-api' && canImportBackup && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FieldGroup label="Modo de importação" htmlFor="migration-mode-select">
                    <select
                      id="migration-mode-select"
                      value={migrationMode}
                      onChange={(e) => {
                        setMigrationMode(e.target.value as MigrationMode);
                        setConfirmOverwrite(false);
                      }}
                      className={fieldInputClass}
                    >
                      <option value="merge_idempotent">
                        Mesclar de forma idempotente (não duplica nem apaga dados)
                      </option>
                      <option value="replace_confirmed">
                        Substituir base inteira do tenant (exige confirmação)
                      </option>
                    </select>
                  </FieldGroup>

                  <div className="flex flex-col justify-end gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeDemoEvents}
                        onChange={(e) => setIncludeDemoEvents(e.target.checked)}
                      />
                      <span>Incluir eventos demonstrativos (ignorado automaticamente em produção)</span>
                    </label>
                    {migrationMode === 'replace_confirmed' && (
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-red-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmOverwrite}
                          onChange={(e) => setConfirmOverwrite(e.target.checked)}
                        />
                        <span>Confirmo substituir todos os dados atuais deste tenant</span>
                      </label>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={migrationBusy}
                    onClick={() => handleExecuteMigration(true)}
                  >
                    <FileSearch className="h-4 w-4" aria-hidden="true" />
                    {migrationBusy ? 'Processando...' : 'Simular Migração (Dry-Run)'}
                  </Button>
                  <Button
                    disabled={migrationBusy || (migrationMode === 'replace_confirmed' && !confirmOverwrite)}
                    onClick={() => handleExecuteMigration(false)}
                  >
                    <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                    {migrationBusy ? 'Migrando...' : 'Executar Migração no PostgreSQL'}
                  </Button>
                </div>
              </div>
            )}

            {migrationReport && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {migrationReport.aborted && migrationReport.totals.rejected > 0 ? (
                      <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                    )}
                    <h3 className="text-sm font-bold text-slate-950">
                      Relatório de Integridade ({migrationReport.dryRun ? 'Simulação Dry-Run' : 'Execução Real'})
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="emerald">Importados: {migrationReport.totals.imported}</Badge>
                    <Badge tone="neutral">Ignorados: {migrationReport.totals.ignored}</Badge>
                    <Badge tone={migrationReport.totals.rejected > 0 ? 'red' : 'neutral'}>
                      Rejeitados: {migrationReport.totals.rejected}
                    </Badge>
                    {migrationReport.remappedIdsCount > 0 && (
                      <Badge tone="sky">
                        IDs isolados p/ tenant: {migrationReport.remappedIdsCount}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Entidade</th>
                        <th className="px-3 py-2 font-semibold">Origem</th>
                        <th className="px-3 py-2 font-semibold">Antes DB</th>
                        <th className="px-3 py-2 font-semibold">Importados</th>
                        <th className="px-3 py-2 font-semibold">Ignorados</th>
                        <th className="px-3 py-2 font-semibold">Rejeitados</th>
                        <th className="px-3 py-2 font-semibold">Depois DB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(Object.keys(migrationReport.byEntity) as MigrationEntityType[]).map((key) => {
                        const row = migrationReport.byEntity[key];
                        return (
                          <tr key={key}>
                            <td className="px-3 py-1.5 font-semibold text-slate-900">
                              {MIGRATION_ENTITY_LABELS[key]}
                            </td>
                            <td className="px-3 py-1.5">{row.sourceCount}</td>
                            <td className="px-3 py-1.5">{row.beforeDbCount}</td>
                            <td className="px-3 py-1.5 font-semibold text-emerald-700">{row.imported}</td>
                            <td className="px-3 py-1.5 text-slate-600">{row.ignored}</td>
                            <td className="px-3 py-1.5 font-semibold text-red-700">{row.rejected}</td>
                            <td className="px-3 py-1.5 font-semibold text-slate-950">{row.afterDbCount}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {migrationReport.issues.length > 0 && (
                  <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <summary className="cursor-pointer font-semibold text-slate-800">
                      Ver ocorrências detalhadas ({migrationReport.issues.length})
                    </summary>
                    <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-slate-700">
                      {migrationReport.issues.slice(0, 100).map((issue, idx) => (
                        <li key={`${issue.entityType}-${issue.entityId}-${idx}`}>
                          <span className="font-semibold uppercase">[{issue.status}]</span>{' '}
                          {MIGRATION_ENTITY_LABELS[issue.entityType]} ({issue.entityLabel ?? issue.entityId}):{' '}
                          {issue.reason}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal Novo Cliente */}
      <NativeDialog
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        titleId="new-client-title"
        title="Cadastrar novo cliente"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const cliName = String(fd.get('name') ?? '').trim();
            const cliPhone = String(fd.get('phone') ?? '').trim();
            if (!cliName || !cliPhone) return;
            const nowIso = new Date().toISOString();
            const client: Client = {
              id: generateUniqueId('cli'),
              name: cliName,
              phone: cliPhone,
              email: String(fd.get('email') ?? '').trim() || undefined,
              notes: String(fd.get('notes') ?? '').trim() || undefined,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            await upsertClient(client);
            setClientModalOpen(false);
            setFeedback({ type: 'ok', text: `Cliente "${client.name}" cadastrado.` });
          }}
          className="space-y-4"
        >
          <FieldGroup label="Nome completo" htmlFor="ncl-name" required>
            <input id="ncl-name" name="name" type="text" required className={fieldInputClass} />
          </FieldGroup>
          <FieldGroup label="Telefone / WhatsApp" htmlFor="ncl-phone" required>
            <input id="ncl-phone" name="phone" type="tel" required className={fieldInputClass} />
          </FieldGroup>
          <FieldGroup label="E-mail" htmlFor="ncl-email">
            <input id="ncl-email" name="email" type="email" className={fieldInputClass} />
          </FieldGroup>
          <FieldGroup label="Observações" htmlFor="ncl-notes">
            <textarea id="ncl-notes" name="notes" rows={2} className={fieldInputClass} />
          </FieldGroup>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setClientModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar cliente</Button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal Novo Produto */}
      <NativeDialog
        open={newProdModal}
        onClose={() => setNewProdModal(false)}
        titleId="new-prod-title"
        title="Cadastrar novo produto"
      >
        <form onSubmit={handleCreateProduct} className="space-y-4">
          <FieldGroup label="Nome do produto" htmlFor="npd-name" required>
            <input id="npd-name" name="name" type="text" required className={fieldInputClass} />
          </FieldGroup>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldGroup label="Categoria" htmlFor="npd-cat">
              <select id="npd-cat" name="category" className={fieldInputClass}>
                {Object.entries(PRODUCT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </FieldGroup>
            <FieldGroup label="Unidade" htmlFor="npd-unit">
              <select id="npd-unit" name="unitId" className={fieldInputClass}>
                {db.settings.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.label}
                  </option>
                ))}
              </select>
            </FieldGroup>
          </div>
          <FieldGroup label="Observações" htmlFor="npd-notes">
            <input id="npd-notes" name="notes" type="text" className={fieldInputClass} />
          </FieldGroup>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewProdModal(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar produto</Button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal Nova Preparação */}
      <NativeDialog
        open={newPrepModal}
        onClose={() => setNewPrepModal(false)}
        titleId="new-prep-title"
        title="Cadastrar nova preparação"
      >
        <form onSubmit={handleCreatePreparation} className="space-y-4">
          <FieldGroup label="Nome da preparação" htmlFor="npp-name" required>
            <input id="npp-name" name="name" type="text" required className={fieldInputClass} />
          </FieldGroup>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldGroup label="Categoria" htmlFor="npp-cat">
              <select id="npp-cat" name="category" className={fieldInputClass}>
                {Object.entries(PREP_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </FieldGroup>
            <FieldGroup label="Unidade" htmlFor="npp-unit">
              <select id="npp-unit" name="unitId" className={fieldInputClass}>
                {db.settings.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.label}
                  </option>
                ))}
              </select>
            </FieldGroup>
          </div>
          <FieldGroup label="Tipo de cuba / observação" htmlFor="npp-pan">
            <input
              id="npp-pan"
              name="panType"
              type="text"
              placeholder="Ex.: FUNDA"
              className={fieldInputClass}
            />
          </FieldGroup>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewPrepModal(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar preparação</Button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
