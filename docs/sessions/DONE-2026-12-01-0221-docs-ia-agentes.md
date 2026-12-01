# Sessão: docs-ia-agentes

- **Status:** ✅ DONE — só documentação; commit único na branch `feature/docs-ia-agentes`, **sem
  push e sem PR** (o dono revisa e publica); sem deploy.
- **Início:** 01/12/2026 02:21 BRT, worktree nova `conexozenvo-docs-ia` criada da
  `origin/main=b2f7ebc` (merge do PR #49).
- **Pedido do dono (01/12):** "me dê também uma documentação para usabilidade de IA no Hermes e em
  qualquer outro local".
- **Objetivo:** documentação para agentes de IA usarem o ConexoZenvo com segurança: guia
  universal, `llms.txt`, ferramentas de function calling (OpenAI, Anthropic, Gemini), skill do
  Hermes Agent v0.23.2 e orientação para Claude Code/Desktop, ChatGPT, n8n AI Agent e clientes MCP.
- **Escopo:** `docs/ia/` (novo), `integracoes/hermes/conexozenvo-whatsapp/SKILL.md` (novo),
  `docs/INTEGRACAO.md` (link + omissões conferidas no código), docs R9 (PENDENCIAS, SESSOES,
  SESSOES_ARQUIVO, MAPA, CHANGELOG, este DONE).
- **Fora do escopo:** qualquer código, rota, payload, migration ou env; implementar o servidor MCP
  ou a especificação OpenAPI (viraram P-118 e P-119); instalar a skill ou alterar `~/.hermes`;
  rodar o Hermes com prompt; ler `~/.hermes/auth.json`/`config.yaml` ou segredos; regenerar o mapa
  do código.

## ECO DE LEITURA (R9 v4.3)

- **ESTADO:** produção no último SHA documentado `768fb26` (15/09); deploy manual dos dois apps
  (D-027); E31/D-054 (atualização geral) mergeada no PR #49 = base desta worktree.
- **SESSOES:** ativa alheia `lid-envio-wwebjs` (`modules/sessions/infrastructure/wwebjs/`),
  intocada. Avisos lidos: E31 (IDs P-112 a P-117 usados; reservados para a A5: E29, D-052, P-109 e
  B-008), E30b, E30 (renomear sessão: o nome antigo dá 404 — citado no guia), E28, E21, E23 (grupo:
  responder ao `chatJid`, nunca ao `senderJid` — virou regra 9), E22 (reação não é `message` e não é
  handoff — regras 6 e 10), E8 (423 também na restrição nativa, inclusive `cold: false` — regra 4).
  Últimas 5 do histórico: E31, E30b, E30, E28, E21/P-106.
- **PENDENCIAS:** próximo livre conferido em todas as branches locais e remotas = P-118. Crio
  P-118 a P-122. Relacionadas: P-040 (contracts incompletos, base da P-119), P-113 (zod sem limite
  em `events` do webhook, não muda nada aqui).

## Fontes conferidas

- Código do gateway (cada rota, schema e resposta citados nas seções "Fontes" de `docs/ia/*.md`).
- Skill local `~/.claude/skills/conexozenvo-n8n-node/` (só leitura; não modificada).
- Hermes v0.23.2 em `~/.hermes/hermes-agent`: `cli-config.yaml.example` (`skills.external_dirs`,
  `mcp_servers`), `agent/skill_utils.py`, `tools/skills_tool_setup.py`,
  `tools/skill_manager_tool.py`, docs em `website/docs/` (creating-skills, skills, configuration,
  secrets, security, messaging/webhooks). Nenhum segredo lido; nada alterado em `~/.hermes`.
- Oficiais (acesso em 01/12/2026): WhatsApp Messaging Guidelines; OpenAI function calling e
  Chat Completions; OpenAI GPT Actions (exige OpenAPI); Anthropic define-tools; Gemini
  `generateContent`/`FunctionDeclaration` (via Context7); llmstxt.org. Espelhos locais: Claude Code
  (skills, settings, mcp, desktop-quickstart), MCP spec 2025-11-25 (transports), n8n
  (`usableAsTool`), Node 26 `crypto`, Python 3.16 `hmac`.

## Progresso

- 02:21 — worktree, `npm ci`, leitura R9 (ESTADO, SESSOES completo, PENDENCIAS), INTEGRACAO inteiro,
  controllers/DTOs de sessions, messaging, contacts, webhooks, guardrail, observability, iam;
  `packages/contracts`.
- Hermes: formato de skill, `required_environment_variables` (prompt seguro, `.env`, passthrough ao
  terminal), `external_dirs` (varredura recursiva), skills de projeto, aprovações, webhooks de
  entrada (recusam assinatura só-corpo).
- Escrita de `docs/ia/` e da skill. Função `cz` da skill testada em bash e zsh contra servidor HTTP
  local de eco (chave falsa, sem tocar produção): header `X-Api-Key` chega, corpo JSON com acento,
  apóstrofo e aspas chega íntegro. Scanner de skills do próprio Hermes (`tools/skills_guard.py`,
  `HERMES_HOME` apontado para o scratchpad) → veredito `safe`.
- `INTEGRACAO.md` §intro/§3/§4/§7: link para `docs/ia` e quatro omissões corrigidas contra o código.

## Divergências INTEGRACAO × código encontradas

1. §3 não dizia o formato do header (`sha512=<hex>` do corpo bruto) nem as unidades do `timestamp`
   (envelope em ms, payload em s) nem os campos opcionais do cadastro (`sessionId` por ID ou nome,
   `headers`, `maxAttempts` 1–20, `enabled`; `secret` 8–128). **Corrigido.**
2. §4 omitia `sessionId`, `reliable`, `delivery_rate`, `read_rate` e `quarentena_desde` da resposta
   do `/health`. **Corrigido.**
3. §7 omitia `recording` nos tipos de presença. **Corrigido.**
4. Não documentado e não corrigido (é código): `presence` e `read` com a sessão fora de `WORKING`
   respondem 500 → P-122. Fora do INTEGRACAO, a skill n8n do dono mostra o `timestamp` do envelope
   em segundos (é ms) e diz que `cold: false` "sempre passa" (a restrição nativa da E8 barra
   também); a skill não foi alterada (pedido explícito).

## ✅ CHECKPOINT — DOCUMENTAÇÃO · SESSÃO docs-ia-agentes

- **O QUE FOI FEITO:** guia universal para agentes (`docs/ia/README.md`); `docs/ia/llms.txt`;
  `docs/ia/ferramentas.json` (11 ferramentas, `body_fixed` fixa o `cold`) e `docs/ia/ferramentas.md`
  (OpenAI Chat Completions e Responses, Anthropic, Gemini com `parametersJsonSchema`, executor
  mínimo); skill do Hermes `integracoes/hermes/conexozenvo-whatsapp/SKILL.md` e `docs/ia/hermes.md`
  (instalação por cópia ou `external_dirs`, segredo pelo prompt seguro do Hermes, teste em degraus);
  `docs/ia/outros-agentes.md` (Claude Code/Desktop, ChatGPT, n8n AI Agent, MCP com proposta).
- **ARQUIVOS CRIADOS/ALTERADOS:** `docs/ia/README.md`, `docs/ia/llms.txt`,
  `docs/ia/ferramentas.json`, `docs/ia/ferramentas.md`, `docs/ia/hermes.md`,
  `docs/ia/outros-agentes.md`, `integracoes/hermes/conexozenvo-whatsapp/SKILL.md`,
  `docs/INTEGRACAO.md`, `docs/PENDENCIAS.md`, `docs/SESSOES.md`, `docs/SESSOES_ARQUIVO.md`,
  `docs/MAPA.md`, `CHANGELOG.md`, este DONE.
- **PACOTES ADICIONADOS:** nenhum.
- **DECISÕES REGISTRADAS:** nenhuma D-xxx (nada caro de reverter). Escolhas de desenho no próprio
  guia: duas ferramentas de texto por intenção (responder × primeiro contato) em vez de expor `cold`
  ao modelo; nenhuma ferramenta de ciclo de vida, guard-rail ou webhook.
- **EFEITO DE DEPLOY:** nenhum. Nenhum arquivo de código, rota ou payload mudou.
- **AÇÕES OPERACIONAIS PARA O USUÁRIO:** opcionais, quando quiser usar: criar uma chave
  `hermes-<nome>` no painel e instalar a skill conforme `docs/ia/hermes.md`.
- **CLASSE DE ERRO INTRODUZÍVEL E GATE QUE A CAPTURA:** deriva entre `ferramentas.json`/guia e as
  rotas reais. Hoje sem gate automático: mitigação = `source` arquivo:linha em cada ferramenta,
  aviso 📢 em SESSOES e a regra no `ferramentas.md` §6. O gate estrutural é a P-119 (especificação
  gerada dos schemas zod e conferida no CI). Formato: `npm run format:check` e o `JSON.parse`.
- **BLOQUEADO EM VOCÊ:** — (nada bloqueia esta entrega). Para seguir com P-118, decidir onde
  publicar o servidor MCP.
- **DOCS TOCADAS PELO DIFF:** as listadas acima. Mapa de gatilhos do R3: nenhum gatilho de código
  disparou (sem rota, payload, migration, env, script ou decisão). `ESTADO.md` fica para depois do
  merge (R9 passo 6).
- **COMANDOS PARA VALIDAR:** `npm run format:check` ✅ · `npm run lint` ✅ ·
  `node -e "JSON.parse(require('fs').readFileSync('docs/ia/ferramentas.json','utf8'))"` ✅.
  `node scripts/mapa-codigo.mjs --check` acusa `gateway-e2e.md` e `gateway-infra.md`
  desatualizados **já na `origin/main` `b2f7ebc`** (conferido com as mudanças guardadas em stash);
  não regenerado aqui por ser inventário de código e fora do escopo. Não é passo do CI.
- **SESSÃO ATUALIZADA:** sim · **ESTADO.md:** não (após o merge).
- **PENDÊNCIAS:** P-118 (servidor MCP), P-119 (OpenAPI), P-120 (assinatura de webhook com
  timestamp, compatível com Hermes/Standard Webhooks), P-121 (chave de API com escopo), P-122
  (`presence`/`read` com 500).
- **PARA CONTINUAR EM NOVA CONVERSA:** "Leia docs/ESTADO.md e docs/SESSOES.md; a documentação de
  IA está em docs/ia/ (branch feature/docs-ia-agentes, aguardando revisão do dono)."
