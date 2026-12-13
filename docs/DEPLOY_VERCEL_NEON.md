# MiseFlow — Guia de Implantação na Vercel + Neon PostgreSQL

Este guia descreve a configuração recomendada para colocar o **MiseFlow** em produção usando **Next.js 16 (Vercel)** e **PostgreSQL puro (Neon)** com **Drizzle ORM**.

> **Importante:** O build do projeto (`npm run build`) funciona mesmo sem variáveis de banco configuradas e **não executa migrations automaticamente**. A criação de tabelas e o bootstrap do primeiro administrador são feitos de forma controlada.

---

## 1. Variáveis de Ambiente Necessárias (Somente Servidor)

Nenhuma dessas variáveis deve usar prefixo `NEXT_PUBLIC_`. Use o arquivo [`.env.example`](../.env.example) como referência.

| Variável | Obrigatória | Ambientes | Finalidade |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Sim (em produção) | Production / Preview / Dev local | Connection string **agrupada (`-pooler`)** do Neon usada pelas rotas Next.js em runtime (`?sslmode=require`). |
| `DATABASE_URL_UNPOOLED` | Sim (p/ migrations) | Production / Preview / Dev local | Connection string **direta (sem `-pooler`)** do Neon usada por `npm run db:migrate` (`drizzle-kit migrate`). |
| `MISEFLOW_BOOTSTRAP_TOKEN` | Sim (no 1º acesso) | Production / Preview | Segredo aleatório (>= 16 caracteres; recomendado >= 32) exigido em `/setup` para criar o 1º Administrador. |
| `MISEFLOW_SESSION_TTL_HOURS` | Não (padrão `168`) | Production / Preview | Tempo de validade da sessão persistida no PostgreSQL (`1` a `720` horas). |
| `MISEFLOW_DEFAULT_TIMEZONE` | Não (padrão `America/Sao_Paulo`) | Production / Preview | Fuso horário operacional padrão aplicado ao criar tenants. |
| `MISEFLOW_LOAD_DEMO_DATA` | Não (padrão `false`) | Apenas Dev local | Eventos demonstrativos são bloqueados automaticamente quando `NODE_ENV=production`. |

---

## 2. Pré-requisitos no Git e Segurança

1. Confirme que `.env`, `.env.local` e backups com dados reais **não** estão no Git (`.gitignore` já bloqueia `.env*` preservando apenas `.env.example`).
2. Antes de qualquer mudança em produção, faça um backup JSON em **Configurações → Backup & Migração → Baixar snapshot localStorage** e guarde o arquivo em local seguro.
3. Rode localmente a checagem estática antes do deploy:
   ```bash
   npm run verify:prod-ready
   npm run typecheck
   npm run lint
   npm run build
   ```

---

## 3. Passo a Passo: Banco Neon + Projeto Vercel

### Etapa A — Criar o projeto na Vercel e integrar o Neon (Marketplace)

1. Conecte o repositório Git do MiseFlow no painel da **Vercel** (`Add New... → Project`).
2. Na aba **Integrations / Storage (Marketplace)** do projeto na Vercel, adicione a integração oficial **Neon (Serverless Postgres)**.
   - Recomenda-se escolher a região mais próxima da operação (ex.: `sa-east-1` / São Paulo ou `us-east-1`, mantendo a região das Vercel Functions alinhada quando possível).
   - A integração Neon Marketplace preenche automaticamente `DATABASE_URL` (pooled) e `DATABASE_URL_UNPOOLED` (direta) para **Production** e **Preview** (com branches isolados no Neon para Preview, se desejado).
   - **Nunca reutilize** o banco de Produção em Preview.

### Etapa B — Configurar variáveis complementares na Vercel

Em **Project Settings → Environment Variables**, adicione (sem marcar exposição no cliente):

- `MISEFLOW_BOOTSTRAP_TOKEN`: gere um valor aleatório forte (ex.: `openssl rand -hex 32` ou equivalente com >= 32 caracteres).
- `MISEFLOW_SESSION_TTL_HOURS`: `168` (opcional).
- `MISEFLOW_DEFAULT_TIMEZONE`: `America/Sao_Paulo` (opcional).
- `MISEFLOW_LOAD_DEMO_DATA`: `false` (deixe `false`; em produção `NODE_ENV=production` também impede carga automática de eventos demo).

### Etapa C — Executar as migrations versionadas no Neon (Conexão Direta)

Com `DATABASE_URL_UNPOOLED` apontando para o banco Neon de produção (por exemplo via `vercel env pull .env.local` temporário ou shell seguro com a URL direta — nunca commitar `.env.local`):

```bash
npm run db:migrate
```

Esse comando aplica em ordem as migrations de [`drizzle/`](../drizzle):
1. `0000_0001_initial_miseflow_schema.sql` (estrutura completa: multi-tenant, usuários/sessões/convites, catálogo, pacotes, snapshots imutáveis, eventos, 7 fichas e histórico).
2. `0001_0002_auth_rate_limits.sql` (proteção anti brute-force persistida no PostgreSQL).

*(Após rodar, apague ou mantenha `.env.local` exclusivamente local fora do Git.)*

### Etapa D — Deploy e Verificação de Saúde

1. Faça o deploy na Vercel (via push na branch principal ou botão **Deploy**).
2. Verifique os endpoints de saúde:
   - `GET https://SEU_DOMINIO/api/health` → deve responder `configured: true`, `persistenceMode: "postgres"`, `calculationEngineEnabled: false`.
   - `GET https://SEU_DOMINIO/api/health?db=1` → deve responder `dbStatus: "ok"` (HTTP `200`).
   - `GET https://SEU_DOMINIO/api/auth/session` → antes do setup deve retornar `needsBootstrap: true`.

---

## 4. Criação do Primeiro Administrador e Migração dos Dados

1. Acesse `https://SEU_DOMINIO/setup`.
2. Informe o `MISEFLOW_BOOTSTRAP_TOKEN`, o nome da empresa/buffet, nome, e-mail e senha forte do Administrador inicial.
   - Após criar o 1º usuário, a rota `/api/auth/bootstrap` se auto-bloqueia permanentemente (`403`). Mesmo assim, é recomendável remover ou rotacionar `MISEFLOW_BOOTSTRAP_TOKEN` na Vercel após concluir o setup.
3. Faça login (se necessário) e acesse **Configurações → Backup JSON & Migração**:
   - Se os dados estiverem no navegador atual, o painel lê o `localStorage` em modo **somente-leitura** (ou carregue o arquivo `.json` exportado previamente).
   - Clique primeiro em **Simular Migração (Dry-Run)** para validar Zod, checksum, chaves estrangeiras e confirmar que os 3 eventos demonstrativos foram ignorados automaticamente em produção.
   - Estando tudo `0 rejeições`, clique em **Executar Migração no PostgreSQL** (modo *Mesclar de forma idempotente*).
   - O `localStorage` original **não** será apagado automaticamente; só considere limpeza local depois de validar eventos, clientes, cardápios e as 7 fichas em produção.

---

## 5. Observações Serverless e Limites dos Planos Gratuitos

- **Pool de conexões:** [src/db/index.ts](../src/db/index.ts) detecta `process.env.VERCEL` e limita o pool por instância (`max: 5`, `idleTimeoutMillis: 10s`, `allowExitOnIdle: true`) para trabalhar em conjunto com o pooler (`-pooler`) do Neon.
- **Scale-to-zero do Neon Free:** após alguns minutos sem tráfego, o compute do Neon entra em suspensão; a primeira requisição após pausa pode levar ~1–3s para acordar o banco. O `connectionTimeoutMillis: 15_000` no servidor e o retry automático em requisições `GET` no cliente absorvem esse despertar.
- **Timeouts na Vercel:** rotas pesadas (`/api/migration` e `/api/backup`) exportam `maxDuration = 60`. No plano **Vercel Hobby**, o limite máximo de duração efetivo depende das políticas vigentes do plano (verifique os logs da função se importar backups muito extensos).
- **Motor de cálculo:** `CalculationEngine` permanece desabilitado (`"Pendente de cálculo"` / `status: "pending"`), sem alterações de fórmulas na Fase F.
