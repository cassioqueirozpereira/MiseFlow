import {
  SEED_MEAT_CUTS,
  SEED_PREPARATIONS,
  SEED_PRODUCTS,
  SEED_SETTINGS,
} from '@/data/catalogSeed';
import { SEED_DISHES, SEED_PACKAGES } from '@/data/menusSeed';
import { createEventWithSheets, swapEventMenuDish } from '@/services/EventService';
import type { SheetCatalogContext } from '@/services/SheetGeneratorService';
import type { Client, EventMenuSelectionItem, MiseFlowEvent } from '@/types';

export const DEMO_EVENT_DATE = '2026-12-12';
const SEED_TIMESTAMP = '2026-12-10T20:00:00.000Z';

export const SEED_CLIENTS: Client[] = [
  {
    id: 'cli_mariana_lucas',
    name: 'Mariana Almeida & Lucas Ferreira',
    phone: '(41) 99912-3401',
    email: 'mariana.lucas@exemplo.com',
    notes: 'Preferência por mesa de doces próxima ao jardim.',
    createdAt: '2026-12-01T14:00:00.000Z',
    updatedAt: '2026-12-01T14:00:00.000Z',
  },
  {
    id: 'cli_fernanda_rafael',
    name: 'Fernanda Costa & Rafael Souza',
    phone: '(41) 99844-1120',
    email: 'fernanda.rafael@exemplo.com',
    notes: 'Solicitou upgrade de proteína bovina para Mignon mantendo pacote Bronze.',
    createdAt: '2026-12-02T10:30:00.000Z',
    updatedAt: '2026-12-02T10:30:00.000Z',
  },
  {
    id: 'cli_camila_thiago',
    name: 'Camila Mendes & Thiago Oliveira',
    phone: '(41) 99755-8890',
    email: 'camila.thiago@exemplo.com',
    notes: 'Casamento evangélico sem bebidas alcoólicas.',
    createdAt: '2026-12-03T16:15:00.000Z',
    updatedAt: '2026-12-03T16:15:00.000Z',
  },
];

function sel(
  id: string,
  courseCategory: EventMenuSelectionItem['courseCategory'],
  selectedDishId: string,
  sourcePackageId: string
): EventMenuSelectionItem {
  return {
    id,
    courseCategory,
    selectedDishId,
    sourcePackageId,
    isCrossPackageSwap: false,
    isExtraItem: false,
  };
}

export function buildDemoEvents(): MiseFlowEvent[] {
  const catalog: SheetCatalogContext = {
    settings: SEED_SETTINGS,
    products: SEED_PRODUCTS,
    preparations: SEED_PREPARATIONS,
    meatCuts: SEED_MEAT_CUTS,
    dishes: SEED_DISHES,
  };

  const bronze = SEED_PACKAGES.find((p) => p.id === 'pkg_bronze_2027')!;
  const prata = SEED_PACKAGES.find((p) => p.id === 'pkg_prata_2027')!;
  const ouro = SEED_PACKAGES.find((p) => p.id === 'pkg_ouro_2027')!;

  // Evento A: Casamento, público padrão, Pacote Prata
  const eventoA = createEventWithSheets(
    {
      id: 'evt_demo_a',
      code: 'EVT-20261212-A',
      name: 'Casamento Mariana & Lucas',
      clientId: 'cli_mariana_lucas',
      clientName: 'Mariana Almeida & Lucas Ferreira',
      clientPhone: '(41) 99912-3401',
      date: DEMO_EVENT_DATE,
      startTime: '19:30',
      endTime: '03:30',
      venueName: 'Espaço Jardim Botânico',
      venueAddress: 'Av. Prefeito Lothário Meissner, 1200 — Curitiba/PR',
      eventTypeId: 'tipo_casamento',
      notes: 'Cerimônia no local às 19:30. Atenção especial à intolerância a amendoim em 2 convidados.',
      adultsCount: 180,
      childrenCount: 15,
      specialGuestsCount: 4,
      staffGuestsCount: 12,
      status: 'em_preparacao',
      contractPackage: prata,
      selections: [
        sel('s_a1', 'entradas_volantes', 'dish_ent_vol_brie_damasco', prata.id),
        sel('s_a2', 'entradas_volantes', 'dish_ent_escondidinho_carne_seca', prata.id),
        sel('s_a3', 'entradas_volantes', 'dish_ent_mini_quiche_bacon', prata.id),
        sel('s_a4', 'entradas_volantes', 'dish_ent_dadinho_tapioca', prata.id),
        sel('s_a5', 'saladas', 'dish_sal_caprese_especial', prata.id),
        sel('s_a6', 'saladas', 'dish_sal_caesar', prata.id),
        sel('s_a7', 'saladas', 'dish_sal_waldorf', prata.id),
        sel('s_a8', 'saladas', 'dish_sal_grega', prata.id),
        sel('s_a9', 'bovina', 'dish_bov_mignon_dijon', prata.id),
        sel('s_a10', 'aves_ou_suino', 'dish_aves_fricasse_brie_damasco', prata.id),
        sel('s_a11', 'peixe', 'dish_peixe_salmao_maracuja', prata.id),
        sel('s_a12', 'massas', 'dish_mas_conchilione_4q_figo', prata.id),
        sel('s_a13', 'massas', 'dish_mas_rondeli_verde_sugo', prata.id),
        sel('s_a14', 'acompanhamentos', 'dish_acomp_arroz_amendoas', prata.id),
        sel('s_a15', 'acompanhamentos', 'dish_acomp_batata_gratinada', prata.id),
        sel('s_a16', 'acompanhamentos', 'dish_acomp_risoto_funghi', prata.id),
        sel('s_a17', 'acompanhamentos', 'dish_acomp_panache_legumes', prata.id),
      ],
      variables: {
        publicProfileId: 'perfil_padrao',
        climateId: 'clima_ameno',
        periodId: 'periodo_jantar',
        safetyMarginId: 'margem_padrao',
        customSafetyMarginPercent: 10,
        customVariables: [],
      },
      timestamp: SEED_TIMESTAMP,
    },
    catalog
  );

  // Evento B: Casamento, Pacote Bronze COM substituição de proteína (Alcatra -> Mignon do Ouro)
  const eventoBBase = createEventWithSheets(
    {
      id: 'evt_demo_b',
      code: 'EVT-20261212-B',
      name: 'Casamento Fernanda & Rafael',
      clientId: 'cli_fernanda_rafael',
      clientName: 'Fernanda Costa & Rafael Souza',
      clientPhone: '(41) 99844-1120',
      date: DEMO_EVENT_DATE,
      startTime: '20:00',
      endTime: '04:00',
      venueName: 'Chácara Santa Felicidade',
      venueAddress: 'Rua Manoel Ribas, 4850 — Curitiba/PR',
      eventTypeId: 'tipo_casamento',
      notes: 'Pacote Bronze contratado com troca negociada da proteína bovina para Mignon.',
      adultsCount: 220,
      childrenCount: 20,
      specialGuestsCount: 2,
      staffGuestsCount: 14,
      status: 'confirmado',
      contractPackage: bronze,
      selections: [
        sel('s_b1', 'entradas_volantes', 'dish_ent_canape_azeitona_preta', bronze.id),
        sel('s_b2', 'entradas_volantes', 'dish_ent_vol_bacon_alho_poro', bronze.id),
        sel('s_b3', 'entradas_volantes', 'dish_ent_canape_tomate_seco', bronze.id),
        sel('s_b4', 'entradas_volantes', 'dish_ent_batata_baby_cream_cheese_bacon', bronze.id),
        sel('s_b5', 'saladas', 'dish_sal_caprese', bronze.id),
        sel('s_b6', 'saladas', 'dish_sal_maionese_tradicional', bronze.id),
        sel('s_b7', 'saladas', 'dish_sal_caesar', bronze.id),
        sel('s_b8', 'bovina', 'dish_bov_alcatra_madeira', bronze.id),
        sel('s_b9', 'aves', 'dish_aves_frango_parmegiana', bronze.id),
        sel('s_b10', 'suino', 'dish_suino_costelinha_bbq', bronze.id),
        sel('s_b11', 'massas', 'dish_mas_rondeli_presunto_queijos', bronze.id),
        sel('s_b12', 'acompanhamentos', 'dish_acomp_arroz_branco', bronze.id),
        sel('s_b13', 'acompanhamentos', 'dish_acomp_batata_gratinada', bronze.id),
        sel('s_b14', 'acompanhamentos', 'dish_acomp_risoto_alho_poro_bacon', bronze.id),
      ],
      variables: {
        publicProfileId: 'perfil_familiar',
        climateId: 'clima_ameno',
        periodId: 'periodo_jantar',
        safetyMarginId: 'margem_padrao',
        customSafetyMarginPercent: 10,
        customVariables: [],
      },
      timestamp: SEED_TIMESTAMP,
    },
    catalog
  );

  const eventoB = swapEventMenuDish(
    eventoBBase,
    'bovina',
    'dish_bov_alcatra_madeira',
    'dish_bov_mignon_madeira',
    ouro.id,
    catalog,
    'Substituição de proteína entre pacotes: Alcatra (Bronze) → Mignon ao molho madeira (Ouro).',
    SEED_TIMESTAMP
  );

  // Evento C: Evento Evangélico, Clima Quente, Pacote Ouro
  const eventoC = createEventWithSheets(
    {
      id: 'evt_demo_c',
      code: 'EVT-20261212-C',
      name: 'Casamento Camila & Thiago',
      clientId: 'cli_camila_thiago',
      clientName: 'Camila Mendes & Thiago Oliveira',
      clientPhone: '(41) 99755-8890',
      date: DEMO_EVENT_DATE,
      startTime: '12:00',
      endTime: '20:00',
      venueName: 'Villa Araucária Eventos',
      venueAddress: 'Estrada da Graciosa, Km 8 — Quatro Barras/PR',
      eventTypeId: 'tipo_casamento',
      notes: 'Público evangélico (sem álcool). Previsão de calor forte no almoço — reforçar gelo e água saborizada.',
      adultsCount: 250,
      childrenCount: 30,
      specialGuestsCount: 5,
      staffGuestsCount: 16,
      status: 'confirmado',
      contractPackage: ouro,
      selections: [
        sel('s_c1', 'saladas', 'dish_sal_caprese_especial', ouro.id),
        sel('s_c2', 'saladas', 'dish_sal_rucula_tomate_seco_bufala', ouro.id),
        sel('s_c3', 'saladas', 'dish_sal_salpicao_frango', ouro.id),
        sel('s_c4', 'saladas', 'dish_sal_grega', ouro.id),
        sel('s_c5', 'saladas', 'dish_sal_ratatouille', ouro.id),
        sel('s_c6', 'bovina', 'dish_bov_mignon_funghi', ouro.id),
        sel('s_c7', 'aves_ou_suino', 'dish_aves_fricasse_gorgonzola_nozes', ouro.id),
        sel('s_c8', 'peixe', 'dish_peixe_tilapia_ervas_alcaparras', ouro.id),
        sel('s_c9', 'massas', 'dish_mas_conchilione_4q_tomate_seco', ouro.id),
        sel('s_c10', 'massas', 'dish_mas_nhoque_alfredo', ouro.id),
        sel('s_c11', 'acompanhamentos', 'dish_acomp_arroz_amendoas', ouro.id),
        sel('s_c12', 'acompanhamentos', 'dish_acomp_risoto_margarita', ouro.id),
        sel('s_c13', 'acompanhamentos', 'dish_acomp_couscous_marroquino', ouro.id),
        sel('s_c14', 'acompanhamentos', 'dish_acomp_batatas_baby_murro', ouro.id),
        sel('s_c15', 'lanche_madrugada', 'dish_mad_mini_hamb_fraldinha', ouro.id),
      ],
      variables: {
        publicProfileId: 'perfil_evangelico',
        climateId: 'clima_calor',
        periodId: 'periodo_almoco',
        safetyMarginId: 'margem_conservadora',
        customSafetyMarginPercent: 15,
        customVariables: [{ key: 'bebida_alcoolica', label: 'Bebida alcoólica', value: 'Não servida (perfil evangélico)' }],
      },
      timestamp: SEED_TIMESTAMP,
    },
    catalog
  );

  return [eventoA, eventoB, eventoC];
}
