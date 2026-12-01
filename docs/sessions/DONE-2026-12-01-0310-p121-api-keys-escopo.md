# Sessão: p121-api-keys-escopo

- **Status:** ✅ DONE — E32/P-121 em código (gateway + contracts + painel + testes + docs, D-055); PR #51 com a rodada de revisão aplicada; sem merge/deploy (merge e deploy são do dono).
- **Início:** 01/12/2026 03:10 BRT.
- **Pedido literal do dono (01/12):** "pode começar a etapa das chaves de API com permissão".
- **Objetivo:** P-121 — chave de API com escopo. Hoje toda `X-Api-Key` vale ADMIN
  (`iam/interface/roles.guard.ts:47-49`) e o `scopes` gravado em `wa_api_keys` não é lido por
  ninguém. Entregar: catálogo de escopos no domínio do iam (espelhado em `packages/contracts`),
  decorator `@RequiresScope` por rota, regra no `RolesGuard` (vazio = legado ADMIN; não vazio = só
  rotas com escopo contido e papel mínimo ≤ OPERATOR; rota sem escopo = 403), criação com `scopes`
  ou `preset` (aditivo), listagem com `scopes`, seletor de preset no painel e testes (unit, e2e
  real, painel).
- **Escopo:** módulo `iam` (domínio novo `api-key-scope.ts`, `RolesGuard`, `ApiKeyAuthGuard`,
  decorator, `ApiKeysController`, `ApiKeyService`); só o decorator nas rotas liberadas de
  `sessions`, `messaging` (mensagens + inbox), `contacts`, `guardrail` e `observability` (nenhuma
  regra de negócio dessas rotas muda); `packages/contracts` (ponto global); painel
  (`routes/ApiKeys.tsx`, lib pura nova + spec); docs R3/R9. Sem migration (a coluna
  `scopes String[] @default([])` já existe), sem env, sem dependência nova.
- **Fora do escopo:** escopo por sessão (chave só da sessão A), expiração de chave, editar escopos
  de uma chave existente, escopos para grupos/canais/campanhas/localização/enquete/reação/
  encaminhar, webhook por chave restrita, SSE por API key, node n8n (repo separado), deploy.
- **Branch:** `feature/p121-api-keys-escopo`, worktree `/Users/diogosantos/Projects/conexozenvo-p121`,
  criada da `origin/main=a7df8d8` (merge do PR #50, docs-ia-agentes). Sem upstream (sem push).

## ECO DE LEITURA (R9 v4.3)

- **ESTADO:** E31 (atualização geral, D-054) em código na `feature/atualizacao-geral-2026-11`, sem
  PR/deploy; produção no último SHA **documentado** `768fb26` (15/09), sem consulta ao vivo;
  auto-deploy desligado (D-027); deploy manual dos dois apps, gateway antes do painel, com B-004
  antes. A `origin/main` desta worktree (`a7df8d8`) já tem Nest 12.6.3/zod 3.25.76 no gateway.
- **SESSOES:** única ativa alheia é `lid-envio-wwebjs` (engine WWEBJS, `sessions/infrastructure/
wwebjs/`) — disjunta; `ATIVA-*` alheio intacto. Avisos absorvidos: **docs-ia-agentes (01/12)** —
  `docs/ia/ferramentas.json` espelha 11 rotas; quem mudar rota/limite atualiza o JSON e o guia no
  mesmo PR (aqui muda a AUTORIZAÇÃO dessas rotas, não rota/campo; o JSON e o guia passam a
  recomendar a chave "Atendimento / IA"); IDs P-118 a P-122 usados. **atualizacao-geral (D-054)** —
  não regenerar o lock às cegas (não mexo em dependência); IDs reservados para a A5: E29, D-052,
  P-109, B-008 (não uso). E30/D-053 (`PATCH /sessions/:id` ADMIN), E28/D-051, E27/D-037
  (`AuditInterceptor` usa `req.auditActor`/`req.apiKey.name` — preservar), E4/D-025, D-018
  (fronteiras no CI: controller de outro módulo só importa `iam/interface/*`, nunca `iam/domain`).
- **Histórico (5 últimas):** docs-ia-agentes (P-118..P-122), atualizacao-geral (D-054), E30b
  (P-111), E30 (D-053), E28 (D-051).
- **PENDENCIAS:** assumo **P-121**. Vizinhas: P-118 (MCP — o servidor MCP poderá usar a chave
  "Atendimento / IA"), P-119 (OpenAPI), P-120 (assinatura de webhook), P-122 (`presence`/`read`
  500 fora de WORKING — não corrijo aqui), P-033 (parcial: "escopos de API key, MFA e expiração"
  — escopos passam a existir; escopo por sessão e expiração seguem abertos), ABE-10 da
  auditoria-melhorias-2026-09. B-004/B-005/B-006/B-007 abertos com o dono (não bloqueiam código).
- **ARQUITETURA (iam):** dono de `wa_api_keys`; expõe `ApiKeyAuthGuard`, `RolesGuard`,
  `AuthGuard`; outros módulos usam os guards de `iam/interface`. A "decisão" antiga "API key =
  ADMIN" vivia só no comentário de `roles.guard.ts:23-24` (+ INTEGRACAO:11, MAPA-CODIGO, ABE-10);
  não há D-xxx — a nova será **D-055**.
- **Travas:** R0 (contrato `/api` só aditivo; chave legada e node n8n 0.4.1 intactos) · TS 5.9.3 ·
  sem `prisma migrate dev` · não derrubar a infra compartilhada (Postgres 5436/Redis 6382/MinIO 9000)
  · e2e g6 pode falhar por dead-letters órfãs do banco de dev.

## Fontes conferidas (documentation-first)

- Versões instaladas (01/12): `@nestjs/common`/`@nestjs/core` 12.6.3, zod do gateway 3.25.76
  (`apps/gateway/node_modules/zod`), TypeScript 5.9.3.
- NestJS (Context7 `/nestjs/docs.nestjs.com`, `content/fundamentals/execution-context.md`; o
  índice não tem a 12.6.3 e serviu a doc atual): decorator próprio com `SetMetadata`;
  `Reflector.get(key, context.getHandler())` lê só o handler; `getAllAndOverride` dá prioridade ao
  método sobre a classe. Conferido nas typings instaladas:
  `node_modules/@nestjs/core/services/reflector.service.d.ts:50-61,101-109` e
  `node_modules/@nestjs/common/decorators/core/set-metadata.decorator.d.ts`
  (`CustomDecorator = MethodDecorator & ClassDecorator`).
- zod 3.25.76 (Context7 `/colinhacks/zod`, `packages/docs/content/packages/v3.mdx`): `z.enum` com
  tupla `as const`, `.superRefine` com `ctx.addIssue({ code: custom, message })`, `.strict()`
  (não usado: o schema atual não é estrito e manter evita quebrar cliente que mande campo extra).

## Progresso

- 03:10 — leitura R9 (ESTADO, SESSOES completo, PENDENCIAS P-033/P-118..P-122, ARQUITETURA iam,
  BASE R0/R1/R3/R6/R9 + template); worktree da `origin/main=a7df8d8`; `.env` de dev copiados
  (ignorados); `npm ci` + `gateway:generate` ok. Mapeamento de todos os controllers feito.
- 03:15 — gateway: `iam/domain/api-key-scope.ts` (catálogo, presets, `decideApiKeyAccess`),
  `@RequiresScope` em `roles.decorator.ts`, `RolesGuard` aplicando a regra, `ApiKeyAuthGuard` pondo
  `scopes` em `req.apiKey`, `ApiKeyService.create` devolvendo `scopes`, `ApiKeysController` com
  `preset`/`scopes` (zod + `superRefine`) e `scopes` na listagem; decorator em 24 rotas de 6
  controllers; `packages/contracts` espelhado. tsc ok (inclui a prova de espelho).
- 03:18 — unit novos: domínio (catálogo/presets/regra, 11), guard com controllers reais (9),
  tabela rota → escopo varrendo todos os `*.controller.ts` (4), validação do create (13). Primeira
  rodada pegou a barra final do `@Get()` no montador de rotas do spec — corrigido.
- 03:22 — e2e real `test/api-key-scopes.e2e-spec.ts` (20): criação por preset/lista/só nome,
  listagem com `scopes`, 400s, "atendimento-ia" 200/201 permitidas e 403 nas proibidas (DELETE
  sessão, webhooks, PATCH guardrail/config, stop, QR, localização, inbox), rotas do painel 401 para
  qualquer chave, as 11 ferramentas de `docs/ia/ferramentas.json` passam (e uma chave só com
  `inbox:ler` recebe 403 citando o `http.escopo` do JSON), "somente-leitura" lê inbox e não envia,
  chave legada com acesso total (webhooks, guardrail/config, QR, PATCH sessão, stop, inbox).
- 03:25 — mutações (R6), todas recusadas: contracts com preset divergente → tsc exit 2; contracts
  com escopo renomeado → tsc exit 2; guard lendo escopo da classe (`getAllAndOverride`) → 1 unit
  vermelho; guard tratando negação como ADMIN → 5 vermelhos; sem a trava de papel ADMIN na regra →
  3 vermelhos; sem `@RequiresScope('presenca')` → tabela de rotas vermelha + e2e das 11 ferramentas
  vermelho; `ApiKeyAuthGuard` sem repassar `scopes` → 12 e2e vermelhos.
- 03:30 — painel: `lib/api-key-presets.ts` (+spec 9) e `routes/ApiKeys.tsx` (radio com fieldset/
  legend, "Atendimento / IA" pré-selecionado, selo de permissão por chave, aviso se o gateway não
  aplicar o preset).
- 03:40 — docs R3: INTEGRACAO §1/§1.1 (presets, regra, 403s, tabela rota → escopo, criação),
  `docs/ia` (README, ferramentas.md/.json com `http.escopo` e linhas `source` deslocadas pelos
  decorators, hermes.md, outros-agentes.md, llms.txt), skill do Hermes, DECISOES D-055, PENDENCIAS
  (P-121 ✅, P-033 atualizada, P-123 nova), ARQUITETURA (iam expõe `@RequiresScope`), MAPA-CODIGO
  (frases "API key = ADMIN" corrigidas), ROTEIRO (E32), CHANGELOG, ESTADO; mapa-codigo regenerado.
- 03:55 — 1ª suíte completa do gateway: 2038/2039 + 1 arquivo. (a) `nest12-contract` (E18) fixava a
  forma EXATA da criação de chave e agora há o campo aditivo `scopes` → teste atualizado para
  `scopes: []` (prova que só `name` = Completa, a chave do n8n). (b) `baileys-offline` (E7) contou 2
  webhooks: **resíduo meu** — a mutação M6 (chave restrita virando ADMIN) deixou o
  `POST /api/webhooks` passar e criou `https://example.com/h` no banco de dev às 06:20 UTC, que o e2e
  não limpava. Apaguei a linha (só ela; `guardrail_config` já estava vazio porque o g7 zera a tabela)
  e endureci o e2e: as rotas proibidas recebem corpo INVÁLIDO, então um guard quebrado devolve 400
  sem criar nada. M6 repetida: 12 vermelhos e banco limpo (0 webhooks, 0 chaves/sessões `p121-*`).
- 04:05 — 2ª suíte: `nest12-shutdown` recusou o Redis DB 10 por um job `delayed` — também
  **resíduo meu**: a 1ª suíte (com o webhook órfão ainda no banco) enfileirou uma entrega para
  `https://example.com/h` (HTTP 405, em retry). Removi só esse job do DB 10 e os 101 jobs do mesmo
  webhook no DB 0 (conferindo `webhookId` e `url` de cada um; os 80 `wait`/387 `failed` restantes no
  DB 0 são de execuções anteriores, intocados); 0 dead letters dele no Postgres.
- 04:15 — 3ª suíte completa do gateway: **127 arquivos, 2050/2050**. Harness visual (gateway real
  do `dist` com `NODE_ENV=test`, sem workers; Vite 5173; Chrome do Mac headless via puppeteer-core):
  **19/19** (3 presets na ordem, "Atendimento / IA" pré-selecionado, `fieldset`/`legend`,
  descrição por `aria-describedby`, POST com o `preset` escolhido, card "(Atendimento / IA)", sem
  alerta, selos na lista — chave só com `name` aparece "Completo" — e 390 px sem rolagem
  horizontal). Chaves do harness apagadas; servidores parados.

## Encerramento

### Commits

- `9cc04d4` — feat: chaves de API com escopo e preset no painel (código: gateway + contracts +
  painel + testes).
- o commit seguinte (docs) traz este DONE e a reconciliação documental.

### Resultado (para quem não participou)

A chave de API agora pode ter permissões. **Chave sem escopo continua ADMIN**, então nada muda para
as chaves já emitidas nem para o node n8n 0.4.1. Chave com escopo equivale a OPERATOR só nas 24
rotas marcadas com `@RequiresScope` do escopo dela. Toda outra rota responde 403 dizendo o motivo:
o escopo que falta, que a rota não está disponível para chave restrita, ou que é rota de
administração. Rota nova nasce negada para chave restrita. No painel, a criação oferece "Atendimento
/ IA" (recomendado, já marcado), "Somente leitura" e "Completo (acesso total, como hoje)", e a lista
mostra a permissão de cada chave. As 11 ferramentas de `docs/ia` cabem no "Atendimento / IA" e o e2e
prova isso lendo o JSON. Sem migration e sem env.

### Tabela rota → escopo

| Escopo                  | Rotas                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `sessoes:ler`           | `GET /api/sessions`, `GET /api/sessions/:id`, `GET /api/sessions/:id/config`                                                                    |
| `saude:ler`             | `GET /api/sessions/:id/health`, `GET /api/guardrail/config`, `GET /api/observability/{summary,timeline/:s,reply-rate/:s,new-recipients/:s}`     |
| `mensagens:ler`         | `GET /api/sessions/:id/messages`, `…/messages/conversations`, `…/messages/search`, `…/messages/:msgId/media`                                    |
| `mensagens:enviar`      | `POST /api/sessions/:id/messages/text`, `…/messages/media`, `…/messages/media-url`                                                              |
| `mensagens:marcar-lida` | `POST /api/sessions/:id/messages/:msgId/read`                                                                                                   |
| `presenca`              | `POST /api/sessions/:id/presence`                                                                                                               |
| `contatos:ler`          | `GET /api/sessions/:id/contacts/directory`                                                                                                      |
| `contatos:verificar`    | `POST /api/sessions/:id/contacts/check`, `GET …/contacts/check-quota`, `GET …/contacts/:jid/profile-picture` (foto movida na revisão do PR #51) |
| `inbox:ler`             | `GET /api/inbox/conversations`, `GET /api/inbox/messages`                                                                                       |

Presets: `atendimento-ia` = os 8 primeiros, sem `inbox:ler`. `somente-leitura` = `sessoes:ler`,
`saude:ler`, `mensagens:ler`, `contatos:ler` e `inbox:ler`. `completo` = `[]`.

### Decisões tomadas aqui (D-055) e em aberto para o dono (P-123)

- `contatos:verificar` separado de `contatos:ler`: a verificação fala com o WhatsApp, consome a cota
  e é sinal de risco, então o "Somente leitura" não a tem.
- `saude:ler` inclui as leituras de observabilidade e `GET /guardrail/config`. Exclui
  `GET /guardrail/{sessao}`, que com `GUARDRAIL_ENFORCE=true` pode mudar o estado.
- `mensagens:enviar` cobre só texto, mídia e mídia por URL, como no desenho aprovado. Localização,
  enquete, reação e encaminhar ficaram fora: incluir depois é aditivo, tirar quebraria quem já usa.
  Inclui o primeiro contato (`cold: true`), e o guard-rail (423) vale igual.
- Webhook sem escopo nenhum: é rota ADMIN e permitiria exfiltrar o conteúdo das mensagens.
- `preset` e `scopes` juntos dão 400, e `scopes: []` dá 400, para que "vazio" nunca vire acesso
  total por engano.
- **Em aberto (P-123):** escopo por sessão (hoje a chave restrita alcança todas as sessões),
  expiração, editar escopos de uma chave existente e mais rotas em escopos.

### Riscos de compatibilidade

- **Rollback do gateway** para um SHA anterior ignora `scopes` e trata TODA chave restrita como
  ADMIN. Antes de voltar versão, revogue as chaves restritas emitidas.
- Painel novo com gateway antigo: o gateway ignora `preset` e cria a chave Completa. O painel
  detecta isso pela resposta e mostra um alerta para revogar. Ordem de deploy: gateway antes do
  painel.
- Painel antigo com gateway novo: cria só chave Completa, como hoje.
- `GET/POST /api/api-keys` ganharam o campo `scopes` (aditivo). O único teste que fixava a forma
  exata, o E18 `nest12-contract`, foi atualizado. O node n8n 0.4.1 não usa essas rotas.

### Pendências

P-123 (nova; ampliações e decisão do dono). P-033 atualizada (escopos ✅; MFA aberto). Nenhum
`Docs-n/a`.

### Reconciliação documental (R9 · mapa de gatilhos do R3)

`git diff --name-only origin/main`. Rotas `/api` mudaram (autorização + payload de api-keys):
`packages/contracts` e INTEGRACAO §1/§1.1 foram atualizados no mesmo commit. Provider público
novo do iam (`@RequiresScope`): ARQUITETURA e o aviso 📢 em SESSOES. Decisão cara de reverter:
D-055. Onda concluída: ESTADO e ROTEIRO (E32). Frases que viraram falsas foram corrigidas: "papel
ADMIN" em INTEGRACAO §1, `docs/ia` (README, hermes, ferramentas, outros-agentes, llms.txt), a skill
do Hermes e MAPA-CODIGO (5 trechos). Linhas `source` de `ferramentas.json` e as citações de
`docs/ia/README.md` foram recalculadas pelo diff dos decorators. Sem migration, sem env, sem script
novo.

## Rodada de revisão do PR #51 (01/12)

O coordenador abriu o PR #51 e rodou duas checagens independentes: uma revisão de código e uma
verificação de segurança. Resultado: núcleo aprovado, 180 rotas varridas, sem desvio da regra. Cada
achado e o que foi feito:

| Achado                                                                                                                        | Tratamento                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wa_api_keys.scopes` aceita NULL (migration `20260622021044_add_api_keys` sem NOT NULL); o Prisma entrega `[]`                | `PrismaApiKeyRepository.toDomain` normaliza `scopes ?? []` (NULL = Completa). Unit novo `prisma-api-key.repository.spec.ts` (2). Caso e2e insere uma linha NULL real no Postgres: `GET /api/webhooks` dá 200 e a lista mostra `[]`. Mutação sem o `?? []`: 2 vermelhos. **Sem** migration `SET NOT NULL` (drift com o DDL do Prisma). Marcador explícito de acesso total → **P-124**. |
| "+ Nova chave" mantinha o preset anterior (ex.: "Completo") escondido                                                         | `toggleCreateForm` em `lib/api-key-presets.ts`: abrir e fechar voltam a "Atendimento / IA". Spec +1; harness visual confere no Chrome.                                                                                                                                                                                                                                                |
| A skill do Hermes deixava o agente fazer ciclo de vida com ordem do operador                                                  | Seção "Nunca" (`SKILL.md`, 1.1.1): start/stop/restart/logout/new-qr/pairing-code/DELETE ficam fora do alcance da chave "Atendimento / IA" (403) e são do painel. `docs/ia/README.md` §6 alinhado.                                                                                                                                                                                     |
| `presenca` aceita `available`/`unavailable`, que mudam a presença GLOBAL (`baileys.engine.ts:1854`)                           | Rótulo do painel, descrição do preset, INTEGRACAO §1.1 e `docs/ia/README.md` dizem isso. A ferramenta `conexozenvo_digitando` já expõe só `composing`/`recording`/`paused`. Restringir para chave restrita → opção (5) da **P-123**.                                                                                                                                                  |
| `GET …/contacts/:jid/profile-picture` em `contatos:ler` faz consulta ao vivo (`baileys.engine.ts:2433`) e serve para enumerar | Movida para `contatos:verificar` (decorator, `api-key-scope-routes.spec.ts`, unit do guard: leitura 403 e atendimento-ia passa; INTEGRACAO §1.1, `docs/ia`, rótulos do painel). Nenhuma das 11 ferramentas usa a rota. "Somente leitura" deixou de consultar o WhatsApp.                                                                                                              |
| `cold` declarado pelo cliente escapa do G5 (`messages.controller.ts:67`), anterior ao PR                                      | Registrado em **P-125**, sem implementar: derivar o cold no servidor para chave restrita, como o forward (`forward.service.ts:202`).                                                                                                                                                                                                                                                  |
| `to` com `@` aceita grupo, `@newsletter` e `status@broadcast` (`baileys.engine.ts:2637`), anterior ao PR                      | Registrado em **P-126**, sem implementar: só destino 1:1 para chave restrita.                                                                                                                                                                                                                                                                                                         |
| O e2e deixa cerca de 13 linhas em `wa_audit_logs` e 1 em `refresh_tokens` por execução                                        | Registrado em **P-127**, sem implementar (é o mesmo padrão dos outros e2e com login e mutação).                                                                                                                                                                                                                                                                                       |

Docs da rodada: D-055 (nota), PENDENCIAS (P-121, P-123, P-124 a P-127), CHANGELOG, INTEGRACAO §1.1,
`docs/ia/{README,hermes}.md`, skill do Hermes, ESTADO/SESSOES/ROTEIRO (PR #51) e este DONE.
Gates e SHAs desta rodada estão no fim do arquivo.

## ✅ CHECKPOINT — E32 (onda 9, produto) · SESSÃO 2026-12-01-0310-p121-api-keys-escopo

- **O QUE FOI FEITO:** escopos de chave de API (catálogo no iam + espelho em contracts), decorator
  `@RequiresScope` em 24 rotas, regra no `RolesGuard` (sem escopo = ADMIN; com escopo = OPERATOR só
  nas rotas do escopo; o resto 403), criação com `preset`/`scopes` e listagem com `scopes`, seletor
  de preset e selo de permissão no painel, testes (unit, e2e real, painel, harness visual) e docs.
- **ARQUIVOS CRIADOS/ALTERADOS:**
  - **gateway:** `iam/domain/api-key-scope.ts` (+spec), `iam/interface/{roles.decorator,roles.guard,
api-key-auth.guard,api-keys.controller}.ts` (+ specs `roles.guard`, `api-keys.controller`,
    `api-key-scope-routes`), `iam/application/api-key.service.ts`, decorators em
    `sessions/interface/sessions.controller.ts`, `messaging/interface/{messages,inbox}.controller.ts`,
    `contacts/interface/contacts.controller.ts`, `guardrail/guardrail.controller.ts` e
    `observability/observability.controller.ts`; `test/api-key-scopes.e2e-spec.ts` (novo) e
    `test/nest12-contract.e2e-spec.ts`.
  - **contracts:** `packages/contracts/src/index.ts`.
  - **painel:** `apps/dashboard/src/lib/api-key-presets.ts` (+spec) e `routes/ApiKeys.tsx`.
  - **docs:** listados em DOCS TOCADAS.
- **PACOTES ADICIONADOS:** nenhum. TypeScript segue em 5.9.3, lock intacto.
- **DECISÕES REGISTRADAS:** D-055 (substitui a regra antiga "API key = ADMIN", que nunca virou D-xxx
  e vivia no comentário de `roles.guard.ts:23-24` até `a7df8d8`).
- **EFEITO DE DEPLOY:** nenhuma migration nem env. Deploy manual dos dois apps (D-027), gateway antes
  do painel. Chaves existentes seguem Completas. Rollback do gateway trata chave restrita como ADMIN.
- **AÇÕES OPERACIONAIS PARA O USUÁRIO:**
  1. Revisar o diff e publicar (push/PR são do dono).
  2. Depois do merge, fazer o deploy manual do gateway e depois o do painel.
  3. No painel, criar a chave "Atendimento / IA" para cada agente (Hermes etc.).
  4. Conferir: `curl -s -o /dev/null -w '%{http_code}' $URL/api/webhooks -H "X-Api-Key: <chave IA>"`
     deve dar 403.
  5. Revogar as chaves Completas que estiverem com agentes.
- **CLASSE DE ERRO INTRODUZÍVEL E GATE QUE A CAPTURA:**
  - Rota nova sem escopo ou escopo trocado: `api-key-scope-routes.spec.ts` compara a tabela exata;
    pela regra, rota sem escopo já nasce negada.
  - Contracts divergente do domínio: `npx tsc --noEmit -p apps/gateway/tsconfig.json`
    (`api-key-scope.spec.ts`).
  - Guard lendo escopo da classe, restrita virando ADMIN ou a trava de papel ADMIN removida:
    `roles.guard.spec.ts` e `api-key-scope.spec.ts`.
  - `ApiKeyAuthGuard` sem repassar `scopes`, ou ferramenta de `docs/ia` fora do preset:
    `api-key-scopes.e2e-spec.ts`.
  - Cada classe foi validada por mutação: 6 de 6 recusadas, M6 repetida depois de endurecer o e2e.
- **BLOQUEADO EM VOCÊ:** nenhum B-xxx impede esta etapa. Seguem abertos B-004 (stop-first, antes de
  qualquer deploy), B-005, B-006 e B-007.
- **DOCS TOCADAS PELO DIFF:** INTEGRACAO.md, DECISOES.md (D-055), PENDENCIAS.md (P-121, P-033,
  P-123), ARQUITETURA.md, MAPA-CODIGO.md, ROTEIRO-ONDAS-2026-09.md, ESTADO.md, SESSOES.md,
  CHANGELOG.md, docs/ia/{README.md, ferramentas.md, ferramentas.json, hermes.md, outros-agentes.md,
  llms.txt}, integracoes/hermes/conexozenvo-whatsapp/SKILL.md (versão 1.1.0),
  docs/reference/mapa-codigo/* (regenerado) e este DONE.
- **COMANDOS PARA VALIDAR (resultados de 01/12, Node 26 no macOS):**
  - `npm run gateway:generate` → Prisma Client 7.10.1, exit 0.
  - `npx tsc --noEmit -p` gateway, dashboard e contracts → 0 erros nos três.
  - `npm run lint` → exit 0, sem apontamentos.
  - `npm run format:check` → "All matched files use Prettier code style!".
  - `npm run depcruise` → 313 módulos, 1204 dependências, 0 violações.
  - `npm run test:unit` → gateway 1350/1350 (74 arquivos) + painel 372/372 (19).
  - `npm run test -w apps/gateway` → **2050/2050 (127 arquivos)**: base 1993 + 37 unit novos + 20 e2e
    novos. Antes disso, duas rodadas vermelhas, explicadas no Progresso: o shape do E18 e o meu
    resíduo de mutação no banco e no Redis.
  - `npm run test -w apps/dashboard` → 372/372 (19 arquivos; +9).
  - `npm run gateway:build` → ok, `guardas-build.sh dist` OK.
  - `npm run dashboard:build` → ok.
  - `node scripts/mapa-codigo.mjs --check` → em dia (21 arquivos).
- **SESSÃO ATUALIZADA:** sim. **ESTADO.md:** sim (entrada curta, sem deploy).
- **PARA CONTINUAR EM NOVA CONVERSA:** "Leia docs/ESTADO.md e docs/SESSOES.md; a E32/P-121 está na
  `feature/p121-api-keys-escopo` esperando revisão, push e PR do dono; depois do merge, deploy manual
  do gateway e do painel. Próximo: E21/P-022 baseline, ou a P-123 se o dono decidir."

## Gates e commits da rodada de revisão do PR #51 (01/12)

- `npm run gateway:generate` → Prisma Client 7.10.1, exit 0.
- `npx tsc --noEmit -p` gateway, dashboard e contracts → 0 erros nos três.
- `npm run lint` → exit 0. `npm run format:check` → "All matched files use Prettier code style!".
- `npm run depcruise` → 314 módulos, 1209 dependências, 0 violações.
- `npm run test:unit` → gateway 1353/1353 (75 arquivos; +3) + painel 373/373 (19; +1).
- `npm run test -w apps/gateway` → **2054/2054 (128 arquivos)**: +2 unit do repositório, +1 unit
  do guard, +1 e2e com linha NULL. Verde na primeira rodada.
- `npm run test -w apps/dashboard` → 373/373.
- `npm run gateway:build` → ok; `guardas-build.sh dist` OK. `npm run dashboard:build` → ok.
- `node scripts/mapa-codigo.mjs --check` → em dia (regenerado).
- Mutação: sem o `?? []` no repositório → 2 vermelhos.
- Harness visual (gateway real do `dist` com `NODE_ENV=test`, Vite, Chrome headless) → **21/21**,
  com 2 verificações novas: reabrir o formulário volta a "Atendimento / IA" e a descrição cita a
  presença online/offline.
- Resíduo no dev: 0 webhooks, 0 chaves/sessões `p121-*`, `guardrail_config` vazio, nada pendente no
  Redis DB 10. As chaves do harness foram apagadas e os servidores parados.
- Commits: `ae52d80` (fix: código e testes da rodada) e o commit de docs que traz este bloco.
