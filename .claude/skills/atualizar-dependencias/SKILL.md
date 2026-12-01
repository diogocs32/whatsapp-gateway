---
name: atualizar-dependencias
description: Use quando o dono pedir para atualizar as engines do WhatsApp (Baileys, whatsapp-web.js), as dependências npm, o Node/nginx das imagens, as actions do CI ou a infra de dev do ConexoZenvo, ou para zerar o workflow de advisories. Cobre medição, regras de versão (TS 5.9.3, CLI 11, sem pré-release fora o Baileys), documentation-first, patches de engine, armadilhas do npm (override em workspace, allowScripts), gates e a trilha documental R3/R9. Não use para feature nova nem para deploy (deploy é do dono).
---

# Atualizar dependências e engines (ConexoZenvo)

Produto em produção com contrato público em `/api` (node n8n publicado). Uma atualização não muda
rota, payload, migration nem env. Se precisar mudar, vira etapa própria. Última rodada:
[DONE 30/11/2026](../../../docs/sessions/DONE-2026-11-30-2136-atualizacao-geral.md) e D-054.

## 0. Preparar

- Ler `docs/ESTADO.md`, `docs/SESSOES.md` (avisos e as 5 últimas sessões) e `docs/PENDENCIAS.md`
  (R9). Começar pelas pendências da rodada anterior: P-112 a P-116.
- Trabalhar numa worktree própria a partir da `origin/main`:
  `git worktree add ../conexozenvo-atualizacao-AAAA-MM -b feature/atualizacao-geral-AAAA-MM origin/main`,
  depois `npm ci && npm run gateway:generate`. Copiar os `.env` de dev (são ignorados pelo git).
- **Proibido:** deploy/Dokploy, sessão WhatsApp real (QR, envio), consultas à produção,
  `prisma migrate reset`/`db push`, editar migration aplicada, `docker compose up/down` da infra
  compartilhada sem combinar, e `git push`/PR sem pedido do dono.
- Antes de criar P/D/B novos, conferir as reservas de branches abertas:
  `git log --all --oneline -S 'P-1NN'`. Em 30/11 a A5 reservava E29, D-052, P-109 e B-008.

## 1. Medir a linha de base

```bash
GITHUB_TOKEN=$(gh auth token) node scripts/checar-advisories.mjs   # advisories de REPOSITÓRIO
npm audit --json > /tmp/audit-base.json                            # base GLOBAL (o checar não vê)
npm outdated -ws --long                                            # candidatos
```

- Rodar todos os gates da §5 e guardar as contagens (arquivos/testes, módulos do depcruise). É
  com elas que se prova "sem regressão".
- Engines:
  - Baileys: `npm view @whiskeysockets/baileys dist-tags time`. Correções sem release saem de
    `gh api 'repos/WhiskeySockets/Baileys/commits?per_page=30'`; candidatas a backport no patch.
  - wwebjs: `gh api repos/wwebjs/whatsapp-web.js/releases` e `gh api repos/wwebjs/whatsapp-web.js/compare/<instalada>...main`.
  - Catálogo de builds do WA Web (wa-version `versions.json`) contra o default de
    `wwebjs.engine.ts` (P-115), e issues abertas sobre QR/login.

## 2. Regras de versão (duras)

- **TypeScript fica no override 5.9.3**: TS 6/7 quebram o `nest build`. `@nestjs/cli` e schematics
  ficam na 11, salvo prova documentada de que a 12 roda com TS 5.9.3.
- **Nenhuma pré-release** (alpha, beta, rc, next, canary, dev). A exceção é o Baileys, que só publica rc.
- **Major estável** só entra com o guia de migração ou changelog da versão ALVO lido e os gates
  verdes. Sem isso, adiar como P-xxx com motivo e gatilho.
- **Nunca seguir o `fixAvailable` do npm audit sem ler o `via`.** Em 30/11 ele propôs
  `whatsapp-web.js@1.34.2` e `prisma@6.12.0`, os dois DOWNGRADE.
- O jobId do BullMQ continua sem `:`. Conferir em cada versão nova (`node_modules/bullmq/dist/cjs/classes/job.js`).

## 3. Documentation-first (regra do projeto)

Para cada alvo, ler as release notes, o CHANGELOG ou o guia de migração da versão ALVO e citar a
fonte no commit (URL ou arquivo:linha):

- `gh api repos/<org>/<repo>/releases`, `gh api repos/<org>/<repo>/compare/vA...vB`
- `npm view <pkg>@<x> dependencies peerDependencies engines`; o CHANGELOG do tarball via `npm pack <pkg>@<x>`
- Context7 (`resolve-library-id` e depois `query-docs`)
- Advisories: `gh api repos/<o>/<r>/security-advisories` (repo) e
  `gh api '/advisories?ghsa_id=GHSA-…'` (global, com `first_patched_version`)

## 4. Aplicar em blocos (um commit por bloco, diff de lock isolado)

Ordem que funcionou: gateway (Nest, Fastify, undici, Prisma, BullMQ, SDKs) → engines (patch do
Baileys, wwebjs, proxy-chain) → painel e tooling → infra (Node das imagens e do CI, nginx, actions,
compose) → `npm update` dentro das faixas, por último.

Armadilhas já pagas:

- **Pacote patchado mudando de versão:** rode `git rm patches/<pkg>+<velha>.patch` ANTES do install.
  Senão o postinstall `patch-package --error-on-fail` tenta aplicar o patch velho na versão nova. Depois,
  regenere com `npx patch-package <pkg>` e reavalie hunk a hunk: o que o upstream incorporou sai.
- **Somar correção a um patch existente:** edite o `node_modules/...` por cima do patch aplicado e
  rode `npx patch-package <pkg>`. Ele compara com o tarball limpo.
- **Marcador de guarda** (`scripts/guardas-build.sh`) tem que ter 0 ocorrências no tarball ORIGINAL.
  Correção incorporada upstream vira checagem de "fix upstream presente". Prova negativa obrigatória:
  `patch -R -p1 < patches/X.patch`, ver a guarda e o teste falharem, e reaplicar.
- **Tarball git para registry:** `npm install <pkg>@X --save-exact -w apps/gateway`. Antes, rode
  `diff -rq` do src do tarball npm contra a tag e o compare do commit preso (ahead/behind).
- **allowScripts:** pacote com script de install que muda de versão exige a entrada nova
  (`msgpackr-extract@x`, `@swc/core@x`, `prisma@x`). Prove com
  `npx -y npm@<npm do Node da imagem> ci --strict-allow-scripts`; o npm de cada Node está em
  `nodejs.org/dist/index.json`.
- **Override de transitivo pinado pelo pai** (ex.: `@fastify/middie` pinado pelo platform-fastify):
  o npm 11.12.1 NÃO aplica override novo a dependência de workspace quando o lock já existe, e apagar
  a entrada do lock re-resolve a versão velha. Confira com `npm ls <pkg>`. Se não pegou:
  1. edite a entrada do lock (`version`, `resolved`, `integrity` de `npm view <pkg>@x dist`), só se
     as deps forem iguais;
  2. prove com `npm ci` + `npm install`; a versão não pode voltar;
  3. ponha um piso em `scripts/verificar-deps-runtime.cjs`;
  4. abra uma P-xxx para remover o override quando o pai atualizar, porque senão ele rebaixa. O
     `npm ls` passa a acusar `invalid` nessa entrada.
- **`npm update <nomes>`** atualiza todas as cópias do lock. Compare o lock antes e depois com um
  script sobre `packages` e confira que nenhuma versão listada no `allowScripts` mudou.
- **Dependência ESM-only no gateway CommonJS:** o Node 26 carrega via `require(esm)`. Pacote com
  `exports` só em `'.'` não expõe `./package.json`; leia o arquivo do disco.
- **Node das imagens:** tag exata + digest do índice multiarch (`docker buildx imagetools inspect`)
  nos 3 `FROM` e no `ci.yml`/`advisories.yml`. O checar-advisories avalia o undici EMBUTIDO no
  `FROM` do estágio final, então mantenha o undici direto igual ao embutido
  (`how-to/checar-advisories.md` §6).
- **Compose com imagem nova** recria os containers de dev compartilhados com outras worktrees. Não
  rode `infra:up` por conta própria; a prova fica com o CI.
- **Major de React Router:** troque os imports em todos os arquivos e valide no navegador. O smoke
  headless não substitui o login real do dono.

## 5. Gates (raiz da worktree, todos verdes e comparados com a linha de base)

```bash
npx -y npm@<npm da imagem> ci --strict-allow-scripts   # os 2 patches aplicam
npm run gateway:generate
npx tsc --noEmit -p apps/gateway/tsconfig.json && npx tsc --noEmit -p apps/dashboard/tsconfig.json
npm run lint && npm run format:check && npm run depcruise
npm run test:unit
npm run test -w apps/gateway          # unit+e2e, usa a infra de dev (~5 min)
npm run gateway:build && bash scripts/guardas-build.sh deps apps/gateway/dist && bash scripts/guardas-build.sh patches
npm run dashboard:build
node scripts/mapa-codigo.mjs --check  # se falhar: node scripts/mapa-codigo.mjs
```

- Imagens: `docker build -f apps/gateway/Dockerfile .` e `-f apps/dashboard/Dockerfile .`, em
  background. É a única prova do prune e dos binários linux (sharp). Remova as imagens depois.
- Smokes HTTP sem Docker, com o dist local e um banco descartável:
  1. `CREATE DATABASE <tmp>` no Postgres de dev (5436) e `prisma migrate deploy` com
     `DATABASE_URL` apontando para ele.
  2. `env -i PATH=$PATH HOME=$HOME NODE_ENV=production DATABASE_URL=… REDIS_URL=redis://localhost:6382/9 JWT_SECRET=… DASHBOARD_USERNAME=admin DASHBOARD_PASSWORD=… CORS_ORIGIN=http://localhost:5173 PORT=3999 S3_*=… node apps/gateway/dist/main.js`
  3. Repetir os passos de smoke do job `imagens` do `ci.yml`: `/health` ok, API key inválida 401,
     login 201 com cookie, 10 variantes de login 401 e a 11ª 429.
  4. Parar o processo, `DROP DATABASE` e `redis-cli -n 9 flushdb`. Use um db do Redis vazio.
- Flaky conhecido, que não é regressão: `proxy-affinity` "dois PUT SINGLE concorrentes" com timeout
  do pg-pool no primeiro arquivo frio. O g6 pode falhar por dead-letters órfãs no banco de dev.

## 6. Fechar (R3/R9): "o que este diff tornou falso?"

- `CLAUDE.md` (§Stack) e `BASE_CONEXOZENVO.md` (STACK REAL), mais o README (pré-requisitos e stack).
- `docs/MAPA-CODIGO.md`: nota de topo da rodada, linhas de estado atual (patch, Dockerfiles, CI) e o
  inventário regenerado.
- `docs/DECISOES.md`: D nova da rodada e uma nota datada nas decisões que ela supera. O arquivo é
  append-only: nunca reescreva entrada antiga.
- `docs/PENDENCIAS.md`: uma P-xxx por adiado (motivo e gatilho), aceites propostos ao dono e 📎 nas
  P afetadas. Aceite em `checar-advisories.config.json` é decisão do DONO.
- `docs/ESTADO.md`, `docs/SESSOES.md` (aviso, histórico e arquivamento da 16ª linha), `CHANGELOG.md`
  e `docs/how-to/checar-advisories.md` (Node e undici).
- O DONE da sessão leva o checkpoint, com BLOQUEADO EM VOCÊ e DOCS TOCADAS.
- Commits em Conventional Commits pt-BR, terminando com `Co-Authored-By`. Nunca `git add -A`: confira
  `git status` e não inclua `.env`, `dist/` nem `node_modules`.
- Deploy é do dono (D-027), gateway antes do painel. Liste o que conferir no boot: `Runtime: Node vX`
  no log do gateway e `nginx -v` no painel.
