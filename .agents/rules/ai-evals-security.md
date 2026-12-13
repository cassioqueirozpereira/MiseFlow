---
trigger: model_decision
description: Regras de segurança para IA (segredos, prompt injection, menor privilégio em tool use) e qualidade/testes (testes unitários determinísticos e evals com golden dataset). Ativar ao criar ou editar integrações com LLM, RAG, prompts, tools/agentes, guardrails, testes unitários de IA ou pipelines de eval.
---

# Segurança, Guardrails e Avaliação de IA

## Segurança e Guardrails (NeMo-Guardrails)
- **Zero segredos no código:** Chaves de API e credenciais apenas via variáveis de ambiente (`process.env`, server-side), validadas com `zod` na inicialização da aplicação.
- **Proteção contra Prompt Injection:** Separe estritamente instruções de sistema (`system`) de dados não confiáveis (input do usuário, documentos RAG, retornos de APIs/tools) usando delimitadores explícitos (ex.: `<user_input>...</user_input>`, `<context>...</context>`), instruindo o modelo a tratar o conteúdo delimitado apenas como dados.
- **Menor privilégio em Tool Use / Agentes:** Ferramentas com efeitos colaterais (escrita/deleção em banco, envio de e-mail, pagamentos, alterações irreversíveis) exigem:
  - Validação rigorosa de parâmetros via `zod` antes da execução.
  - Escopo mínimo de permissões por ferramenta.
  - Confirmação humana (*human-in-the-loop*) antes de executar ações críticas.

## Avaliação e Testes (Promptfoo & Ragas)
- **Testes determinísticos:** Teste unitariamente schemas `zod`, parsers, chunkers, formatadores de prompt e handlers de tools usando **mocks determinísticos** de resposta do LLM (sem chamadas reais de API nos testes unitários).
- **Evals automatizados:** Nenhuma alteração crítica em prompt, modelo ou pipeline de RAG deve ser finalizada sem executar um *golden dataset* mínimo avaliando:
  - **Fidelidade ao contexto (*faithfulness*):** respostas ancoradas nos dados recuperados, sem alucinação.
  - **Relevância:** aderência à pergunta e qualidade do contexto recuperado.
  - **Não regressão:** comparação contra o baseline anterior.
