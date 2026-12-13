# MiseFlow — Arquitetura e Padrões do Projeto

## Stack Atual
- **Framework:** Next.js 16 (`src/app/`, App Router) + React 19 + TypeScript 5
- **UI & Estilos:** Tailwind CSS v4, `lucide-react`, `cva`/`clsx`/`tailwind-merge`
- **Validação & Formulários:** `zod` (v4), `react-hook-form`, `@hookform/resolvers`
- **Nota Next.js:** Consulte `AGENTS.md` (gerenciado pelo Next.js) antes de alterar APIs do framework.

## Arquitetura em Camadas (Made-With-ML + Estrutura Atual)
Mantenha separação estrita entre camadas:
- `src/app/`: Rotas, páginas e futuros Route Handlers (`src/app/api/`). Apenas I/O HTTP/UI e validação de borda; **nunca** coloque regras de negócio ou prompts longos aqui.
- `src/engine/` & `src/services/`: Lógica de domínio (`CalculationEngine.ts`), consolidação e orquestração de pipelines/IA.
- `src/repositories/` & `src/data/`: Persistência (`StorageAdapter.ts`, `MiseFlowRepository.ts`), ingestão/preparação de dados e seeds.
- `src/types/` & `src/ai/` (quando houver IA): Contratos TypeScript, schemas `zod` (`schemas/`), prompts e configs de modelo versionados como código (`prompts/`, `config/`).
- `src/lib/`: Utilitários puros e observabilidade/helpers compartilhados.
- Testes e evals ficam isolados da camada de rotas e componentes.

## Padrões Gerais
- Valide entradas externas e variáveis de ambiente com `zod`.
- Segredos (API keys) apenas no servidor via `process.env` — nunca em código ou prefixo `NEXT_PUBLIC_`.
- Prefira funções pequenas, tipagem estrita e código reutilizável sem duplicação.
