---
trigger: always_on
---

# Regras de Engenharia de IA e Contexto

## Prompts e Configuração como Código
- Versione prompts, parâmetros (modelo, temperatura, max tokens) e schemas em módulos dedicados (`src/ai/prompts/`, `src/ai/config/`).
- Nunca espalhe strings longas de prompt dentro de rotas (`src/app/`), componentes ou controllers.

## Structured Outputs Obrigatórios
- Toda resposta de LLM consumida pelo sistema deve usar **Structured Outputs** com validação estrita via `zod` (ou JSON Schema nativo do provedor).
- Proibido parsing manual de texto livre ou regex para extrair dados estruturados de LLMs.

## Resiliência em Chamadas de Modelo
- Toda chamada externa a LLM exige:
  1. `timeout` explícito (ex.: `AbortSignal.timeout`).
  2. Retry com backoff exponencial + jitter apenas para rate limits (`429`) e falhas transientes (`5xx`).
  3. Fallback definido (erro tratado, resposta degradada segura ou modelo secundário).

## RAG Eficiente
- Use chunking semântico ou com sobreposição (`overlap`) adequada ao domínio.
- Aplique filtragem por metadados antes da busca e **re-ranking** antes de montar o prompt.
- Injete apenas o contexto mínimo necessário para evitar ruído e desperdício de tokens.

## Observabilidade
- Registre em log estruturado por execução de pipeline/agente: `traceId`, `model`, `latencyMs`, `inputTokens`, `outputTokens` e status/erro (sem expor segredos ou PII).
