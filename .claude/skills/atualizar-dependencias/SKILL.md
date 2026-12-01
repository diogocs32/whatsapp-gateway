---
name: atualizar-dependencias
description: Use quando o dono pedir para atualizar dependências do ConexoZenvo (engines do WhatsApp Baileys/whatsapp-web.js, pacotes npm do gateway, painel ou tooling, Node/nginx das imagens Docker, actions do CI, imagens da infra de dev) ou quando o workflow Advisories falhar. Não use para feature nova, mudança de rota/payload de /api, migration, troca de stack nem deploy (deploy é do dono).
---

# Atualizar dependências e engines (ConexoZenvo)

Produto em produção com contrato público em `/api` (node n8n publicado). Uma rodada de versões não
muda rota, payload, migration nem env; se precisar, vira etapa própria. Última rodada: E31/D-054,
[DONE 30/11/2026](../../../docs/sessions/DONE-2026-11-30-2136-atualizacao-geral.md). Comece pelas
pendências que ela deixou: P-112 a P-117.

## 1. Regras duras

- **R0:** não quebrar produção nem o contrato de `/api`. Nada de deploy, Dokploy, sessão WhatsApp
  real (QR, pareamento, envio), consulta à produção, `git push` ou PR sem pedido do dono.
- **TypeScript fica no override 5.9.3** (TS 6/7 quebram o `nest build`). Os `^5.8.0` dos workspaces
  resolvem para 5.9.3 pelo override. `@nestjs/cli`/schematics ficam na 11: a 12 declara
  `typescript ~6.0.2`. Só sobe com prova documentada de que roda com 5.9.3.
- **Nenhuma pré-release** (alpha, beta, rc, next, canary, dev). Única exceção: o Baileys, que só
  publica rc. Prisma: a dist-tag `latest` é 8.0.0-rc; use a linha 7 estável e ignore o banner do
  `prisma generate` que manda instalar `@latest`.
- **PostgreSQL 18** (só a minor muda, por digest, no dev/CI) e **Redis 7** até a B-007. Produção é
  do dono.
- **Major estável** só entra com o changelog ou guia de migração da versão ALVO lido e os gates
  verdes. Sem isso, vira P-xxx com motivo e gatilho.
- **Documentation-first:** cite a fonte (URL ou arquivo:linha) no commit. Os piores bugs do
  projeto vieram de suposição: jobId do BullMQ com `:` é recusado e o TS 6 quebrou o build.
- **Nunca siga o `fixAvailable` do npm audit sem ler o `via`.** Em 30/11 ele propôs
  `whatsapp-web.js@1.34.2` e `prisma@6.12.0`, os dois DOWNGRADE.
- Proibido também: `prisma migrate reset`, `db push`, `prisma migrate dev` (pede reset), editar
  migration aplicada, mexer em `docs/sessions/ATIVA-*` alheio, commitar `.env`, `git add -A` às
  cegas e `docker compose up/down` da infra compartilhada.

## 2. Medir o ponto de partida

```bash
git fetch origin
git worktree add ../conexozenvo-atualizacao-AAAA-MM -b feature/atualizacao-geral-AAAA-MM origin/main
cd ../conexozenvo-atualizacao-AAAA-MM && npm ci && npm run gateway:generate  # e copiar os .env de dev
gh run list --workflow Advisories --limit 10        # desde quando o alarme está vermelho
GITHUB_TOKEN=$(gh auth token) node scripts/checar-advisories.mjs --informativo  # advisories de REPOSITÓRIO
npm audit --json > $SCRATCH/audit-base.json        # base GLOBAL (zod, effect): o checar não vê
npm outdated --all --long > $SCRATCH/outdated.txt
npm view <pacote> dist-tags time                    # latest pode ser rc
```

- Rode todos os gates da §7 e anote as contagens (arquivos/testes, módulos do depcruise, tamanho
  do bundle). É com elas que se prova "sem regressão".
- Engines: `npm view @whiskeysockets/baileys dist-tags`,
  `gh api repos/WhiskeySockets/Baileys/compare/v<instalada>...master` (correções sem release),
  `gh api repos/wwebjs/whatsapp-web.js/releases` e `.../compare/v<instalada>...main`, o catálogo
  `wppconnect-team/wa-version` contra o default de `wwebjs.engine.ts` (P-115) e as issues abertas
  de QR/login.
- IDs: antes de criar P/D/B/E, `git log --all --oneline -S 'P-1NN'`. Branches abertas reservam
  números (em 30/11 a A5 reservava E29, D-052, P-109 e B-008).
- Branches não mergeadas que tocam os mesmos arquivos:
  `git show <branch>:.github/workflows/ci.yml | grep uses:` e liste os conflitos no DONE.

## 3. Orquestração com vários agentes

- Tudo numa worktree dedicada. Nunca no checkout do dono nem em outra worktree. A infra de dev é
  compartilhada (projeto compose `whatsapp-gateway-dev`: Postgres 5436, Redis 6382, MinIO 9000):
  reutilize, não suba outra nem derrube.
- **Fase A, pesquisa em PARALELO** (só leitura, sem install no repo): três agentes, um para
  gateway (Nest, Fastify, Prisma, BullMQ, undici, SDKs), um para engines (Baileys, wwebjs,
  puppeteer, proxy-chain, patches) e um para painel + tooling + infra (React, Router, Vite,
  Tailwind, ESLint, Node, nginx, actions, compose). Cada um entrega uma tabela
  pacote/de/para/tipo/decisão/fonte/risco/specs sensíveis. Experimentos vão para cópias no
  scratchpad (`npm pack`, `package.json` + lock copiados).
- **Fase B, aplicação em SEQUÊNCIA:** o `package-lock.json` e o `node_modules` são únicos no
  monorepo e os e2e são sequenciais no mesmo Postgres/Redis. Um agente por vez: gateway → engines
  → painel/tooling → infra. Cada trilha começa conferindo o que a anterior já aplicou (`git log` e
  diff do lock).
- **Fase C, verificação independente:** agente novo, do zero
  (`rm -rf node_modules apps/*/node_modules packages/*/node_modules && npm ci`), que não corrige
  nada e devolve achados com severidade.
- **Fase D:** corrigir os achados importantes; se mexeu em lock ou código, nova verificação.
- **Fase E, R9:** um agente fecha docs, skill e commit (§9).
- Pode rodar em paralelo: pesquisa, leitura de docs e changelogs, `gh api`. Nunca em paralelo:
  `npm install/ci/update`, edição de `package.json`/lock, e2e, `docker compose`, docker build
  disputando o mesmo `node_modules`.

## 4. Aplicar em blocos

Um commit por bloco, com diff de lock isolado. Antes de cada install,
`cp package-lock.json $SCRATCH/lock-pre-<bloco>.json`; se o lock estragar, restaure e repita os
mesmos comandos (são deterministas) em vez de remendar o JSON. Ordem que funcionou:

1. Gateway: Nest + Fastify juntos, undici, Prisma, BullMQ, SDKs, tooling de teste.
2. Engines: backport no patch (sem install) → troca do pacote patchado → majors com install →
   `npm update` dentro das faixas por último.
3. Painel/tooling: patch/minor com e2e completo (o vite muda o que o vitest usa) → majors só de dev
   isolados → major de código (Router) com smoke no navegador.
4. Infra: Node do `FROM` e do CI com docker build das 2 imagens → nginx/actions → compose.

Armadilhas do npm já pagas:

- **Override novo não pega em workspace com lock existente** (npm 11.12.1 e 11.19.1). Apagar a
  entrada do lock re-resolve a versão velha; apagar só a do filho a deixa ausente. Confira sempre
  com `npm ls <pkg>` (o "up to date" não prova nada). Se não pegou: edite a entrada do lock
  (`version`, `resolved`, `integrity` de `npm view <pkg>@x dist`) só se as deps forem iguais, prove
  com `npm ci` + `npm install` (a versão não volta), ponha um piso em
  `scripts/verificar-deps-runtime.cjs` e abra P-xxx para remover o override quando o pai subir
  (senão ele rebaixa). Caso real: middie e find-my-way, P-112.
- **Resolução canônica:** copie o `package.json` da raiz, os dos workspaces e o lock para o
  scratchpad, rode `npm install --package-lock-only --ignore-scripts` e reproduza no lock real só
  a diferença.
- **`npm update <transitivo>`** fecha advisory quando a faixa do pai aceita a versão corrigida e
  atualiza TODAS as cópias. Também deduplica (`@types/node`, `vite`: subir no painel deixou 8.3.1
  no topo; confira com `npm ls vite`). Não use `npm dedupe`: ele mexeu em ~126 versões.
- **allowScripts é por versão exata** (prisma, `@prisma/engines`, `@swc/core`, `msgpackr-extract`,
  protobufjs; puppeteer fica `false`). Prove com
  `PUPPETEER_SKIP_DOWNLOAD=true npx -y npm@<npm do Node da imagem> ci --strict-allow-scripts` e um
  teste negativo (entrada velha → `ESTRICTALLOWSCRIPTS`). O npm local 11.12.1 não aplica a flag.
  Depois de todo `npm ci`, rode `npm run gateway:generate`.
- **`scripts/verificar-deps-runtime.cjs`** fixa a linha minor do Nest por regex e tem pisos (Nest,
  middie). Todo bump minor de `@nestjs/*` ajusta regex, piso e mensagem. Só o build da imagem e o
  CI pegam isso.
- **vitest e `@vitest/coverage-v8` têm peer exato:** gateway, painel e raiz no mesmo commit;
  prove com `npx vitest run --project unit --coverage` dentro de `apps/gateway`.
- **`npm ls --all` acusa `invalid`** com override aninhado, mesmo no lock gerado do zero. Não é
  gate: confira versões lendo `require('./package-lock.json').packages` com node.
- **ESM-only no gateway CommonJS** (proxy-chain 3): o Node 26 carrega por `require(esm)`. Pacote
  com `exports` só em `'.'` não expõe `./package.json`; scripts que leem versão leem do disco.

## 5. Engines

- **Baileys:** só rc publicada. Correção mergeada sem release vira backport no
  `patches/@whiskeysockets+baileys+<versão>.patch`: aplique o diff do PR em `node_modules` por
  cima do patch existente (`patch -p1`), rode `npx patch-package @whiskeysockets/baileys`, porte o
  teste upstream para `baileys.patch.spec.ts` e ponha marcador na guarda. Confira se o PR afeta a
  nossa config (o #2741 só vale com `syncFullHistory` e browser Desktop; o gateway não usa).
  `@cacheable/node-cache`, `@hapi/boom`, protobufjs e `whatsapp-rust-bridge` seguem a faixa do
  Baileys: uma segunda cópia não traz ganho.
- **whatsapp-web.js:** prefira release do registry a tarball de commit. Antes, prove
  equivalência: `gh api repos/wwebjs/whatsapp-web.js/compare/<sha-preso>...v<X>` (behind_by 0) e
  `diff -rq` do src do tarball npm contra a tag. Depois,
  `npm install whatsapp-web.js@X --save-exact -w apps/gateway`. A main sem release não entra
  (arrisca as builds fixadas). Compare `src/structures` e `Client.js`: o `Reaction.msgId` continua
  cru, por isso o `serializedOf` de `wwebjs-content.ts` fica.
- **Pacote patchado mudando de versão:** `git rm patches/<pkg>+<velha>.patch` ANTES do install
  (senão o postinstall `patch-package --error-on-fail` quebra), reaplique só o que o upstream não
  incorporou e regenere com `npx patch-package <pkg>`. As linhas `index` mudam de hash entre
  máquinas; é cosmético.
- **Guardas (`scripts/guardas-build.sh patches`):** um marcador por correção, com 0 ocorrências no
  tarball ORIGINAL (`npm pack <pkg>@<v>`, sha1 de `npm view <pkg>@<v> dist.shasum`, `grep -c`).
  Correção incorporada upstream vira checagem de "fix upstream presente". Prova negativa
  obrigatória: `patch -R -p1 < patches/X.patch`, ver guarda e teste FALHAREM, reaplicar.
- **Puppeteer/Chromium:** o wwebjs fixa o puppeteer exato (24.38.0 na 1.34.8). A imagem usa o
  Chromium do apt (`executablePath`), `PUPPETEER_SKIP_DOWNLOAD=true` e `allowScripts` do puppeteer
  `false`, então a cadeia basic-ftp/extract-zip do npm audit é download de browser que não roda
  (P-114/P-062).
- **`WWEBJS_WEB_VERSION` / default da build:** confira o catálogo e as issues, mas trocar a build
  exige canário com chip, que é operação do dono (P-115). Nunca nesta skill.

## 6. Imagens, CI e Node

- **Node:** 3 `FROM` (gateway build e production, painel build), `node-version` no `ci.yml` (2x) e
  no `advisories.yml`. Prefira release de segurança (`https://nodejs.org/dist/index.json`, campos
  `security` e `npm`) que já tenha imagem no Docker Hub. Trocar o Node troca o npm embutido
  (26.10.0 = 11.19.1, 26.13.1 = 11.20.0): prove o lock com esse npm.
- **Digest:** `docker buildx imagetools inspect node:<versão>-bookworm-slim` (o índice precisa
  listar amd64 da produção e arm64 do Mac) e use `tag@sha256:...`. O mesmo vale para nginx,
  postgres e redis.
- **undici:** o embutido sai de
  `gh api "repos/nodejs/node/contents/deps/undici/src/package.json?ref=vX.Y.Z" --jq .content | base64 -d`
  e o da imagem de
  `docker run --rm --entrypoint node <img> -e 'console.log(process.version, process.versions.undici)'`.
  Mantenha o undici direto = embutido (D-034/D-036) e o comentário do Dockerfile em dia. O
  checar-advisories avalia o undici do `FROM` final (`docs/how-to/checar-advisories.md` §6).
- **Actions por SHA:** `gh api repos/<org>/<repo>/git/ref/tags/<tag> --jq .object` (precisa ser
  `commit`; se for `tag`, desreferencie), confira `runs.using` no `action.yml` e leia as notas das
  majors intermediárias. Só o CI do PR prova.
- **Compose:** imagem nova recria os containers no próximo `npm run infra:up` (mesmos volumes).
  Valide com `docker compose config --images` e avise no DONE e em SESSOES. Se algum arquivo cita
  `docker-compose.yml:<linha>` (devCi do checar-advisories), recalcule as linhas.
- **docker build local** (`docker build --progress=plain -f apps/gateway/Dockerfile -t teste-gw .`,
  em background) é a única prova do prune e dos binários linux (sharp). No Mac sai arm64; a
  produção é amd64. Remova as imagens de teste no fim.

## 7. Gates

```bash
PUPPETEER_SKIP_DOWNLOAD=true npx -y npm@<npm da imagem> ci --strict-allow-scripts  # 2 patches aplicam
npm run gateway:generate
npx tsc --noEmit -p apps/gateway/tsconfig.json && npx tsc --noEmit -p apps/dashboard/tsconfig.json
npm run lint && npm run format:check && npm run depcruise
npm run test:unit
npm run test -w apps/gateway      # unit+e2e, ~5 min, sequencial na infra de dev
npm run test -w apps/dashboard
npm run gateway:build && sh scripts/guardas-build.sh dist && sh scripts/guardas-build.sh deps apps/gateway/dist
sh scripts/guardas-build.sh patches && sh scripts/guardas-build.sh prisma
npm run dashboard:build
node scripts/mapa-codigo.mjs --check   # não roda no CI; se falhar: node scripts/mapa-codigo.mjs
```

- **Todo bloco:** install estrito (se mexeu no lock), generate, tsc, lint, format, depcruise,
  test:unit e as guardas. Se a contagem do depcruise mudar, compare o Set de `modules[].source`
  do `--output-type json` antes de chamar de regressão (a 18.9 deduplicou stubs: 309 → 307).
- **Suíte completa do gateway:** nos blocos de núcleo (Nest/Fastify, Prisma, tooling de teste) e
  no HEAD final. Nos outros, e2e direcionado:
  `npx vitest run --project e2e <filtros> --root apps/gateway` (BullMQ: `bullmq campaign webhook`;
  undici: `media proxy`; rate-limit: `auth`; engines: `wwebjs-engine -t "proxy-chain"`).
- **Engines, Node, nginx e HEAD final:** docker build das 2 imagens (§6).
- **HEAD final:** suíte completa, mapa, smoke HTTP, checar-advisories e npm audit.
- **Smoke HTTP sem Docker:** `CREATE DATABASE <tmp>` no Postgres de dev, `prisma migrate deploy`
  apontando para ele, boot do `apps/gateway/dist/main.js` com `env -i` e as envs do job `imagens`
  do `ci.yml` (Redis em `redis://localhost:6382/9`, cwd na raiz para o ConfigModule não ler o
  `.env` do gateway), depois `/health` ok, API key inválida 401, login 201 com cookie, 10 logins
  errados 401 e o 11º 429. No fim, `DROP DATABASE` e `redis-cli -n 9 flushdb`.
- **Smokes por pacote:** AWS SDK com put/get/presign/delete num bucket descartável do MinIO de dev;
  major do Router com navegação no Chrome headless contra um gateway falso (fixtures mínimas de
  `/api/branding` e `/health`); concurrently com as flags do script `dev` e scripts inofensivos.
  Nunca rode `npm run dev` contra a infra compartilhada (consome filas e reconecta sessões).
- Rode o checar-advisories DEPOIS de aplicar: advisory novo aparece no meio (o GHSA-4c7f do middie
  saiu em 26/11, entre a pesquisa e a aplicação). `gh api /advisories/<GHSA>` dá o
  `first_patched_version`.
- Flaky conhecido: `proxy-affinity` "dois PUT SINGLE concorrentes" com timeout do pg-pool no
  primeiro arquivo frio. Reexecute antes de chamar de regressão.

## 8. Armadilhas conhecidas

- jobId do BullMQ com `:` é recusado (já causou 24 h de webhooks mudos). TS 6 quebra o
  `nest build`. `nest build` com o watch rodando corrompe `dist/`.
- O e2e g6 pode falhar por dead-letters órfãs no banco de dev. `prisma migrate dev` pede reset.
- zsh: `--include='*.ts'` entre aspas; `for f in $files` não separa palavras (use `xargs`).
- `perl` interpola `@sha256` e grava acento em dupla codificação: troque strings com node
  (split/join, conferindo a contagem) ou com a ferramenta Edit.
- prettier transforma em blockquote a linha de lista que começa com `>=`: escreva "no mínimo".
- Commit parcial sem `git add -p`: `git hash-object -w <tmp>` +
  `git update-index --cacheinfo 100644,<blob>,<path>`.
- Runbooks de deploy já executados (`docs/how-to/deploy-*.md`) são históricos: não reescreva.
  `docs/DECISOES.md` é append-only (decisão superada ganha "Nota DD/MM/AAAA"). O histórico do
  `docs/SESSOES.md` guarda 15 linhas; a mais antiga vai para `docs/SESSOES_ARQUIVO.md`.

## 9. Fechar (R3/R9): "o que este diff tornou falso?"

Rode `git diff --name-only origin/main...HEAD` contra o mapa de gatilhos do R3 e `grep` pelas
versões antigas em `*.md` (fora DONE, CHANGELOG e DECISOES antigos). Docs que costumam mudar:
`CLAUDE.md` §Stack e `BASE_CONEXOZENVO.md` STACK REAL, README, `docs/MAPA-CODIGO.md` (nota de topo
e linhas de estado atual), `docs/motores-whatsapp.md`, `docs/agent-whatzapp_api.md`,
`docs/how-to/checar-advisories.md`, `docs/DECISOES.md` (D nova + notas), `docs/PENDENCIAS.md`
(uma P por adiado, aceites propostos ao dono), `docs/ESTADO.md`, `docs/SESSOES.md` (aviso +
histórico), `CHANGELOG.md`, `docs/ROTEIRO-ONDAS-2026-09.md` (linha da etapa e diário) e o DONE.

Checklist final:

- [ ] Gates da §7 verdes e iguais ou melhores que a linha de base, com números no DONE.
- [ ] Advisories antes/depois no DONE; residual em P-xxx. Aceite em
      `scripts/checar-advisories.config.json` é decisão do DONO; com correção patch-level, corrija.
- [ ] DONE com checkpoint do R1: BLOQUEADO EM VOCÊ, DOCS TOCADAS e `Docs-n/a` com motivo.
- [ ] Commits Conventional pt-BR terminando com `Co-Authored-By`; `git status` limpo, sem `.env`,
      `dist/` nem `node_modules`.
- [ ] PR só quando o dono pedir; CI verde (`ci`, `imagens`, `advisories`) é o que prova as actions.
- [ ] Deploy é do dono (D-027): B-004 `stop-first` antes (sem ele o Dokploy faz start-first e abre
      as contas duas vezes), um Deploy só sem restart em rajada, gateway antes do painel, conferir
      `Runtime: Node vX` no boot, `nginx -v` e a navegação do painel com login real.
